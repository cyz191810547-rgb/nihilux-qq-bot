// A transient projection of the conversation. Never persist image URLs or
// bytes, nor promote uploaded material into instructions or writable memory.
import {historicalImages} from './qq-history38.mjs';
import {trustedQQFileUrl,MAX_FILE_BYTES} from './files.mjs';
import {downloadFileBytes} from './model-files.mjs';
const bound=new WeakMap();

export function rememberEarlier(input,proof,task){
  if(proof&&task?.id)bound.set(input,{proof,id:task.id});
}

export async function attachEarlier(c,task,prepared,input,{room,count,imageType}){
  const entry=bound.get(prepared.input);
  if(!entry||entry.id!==task.id||prepared.web||prepared.reader||prepared.material
      ||prepared.context?.runtimeFacts?.webSearch||count>=4||room<1||!input[0]?.content
      ||!Number.isFinite(c.deadline)||c.deadline-c.now()<11000)return 0;
  const {proof}=entry;
  const expected=proof.inputs.reduce((sum,x)=>sum+x.images,0);
  if(!expected||expected+count>4)return 0;
  const deadline=Math.min(c.deadline-7500,c.now()+3500);
  const prior=[];
  try{
    const files=await historicalImages(c,task,proof);
    if(files.length!==expected)return 0;
    // Publish the set atomically. A partially reloaded comparison can
    // silently change which picture "the second one" refers to.
    for(const f of files){
      if(!room||deadline-c.now()<1500||c.canSpend&&!c.canSpend({http:1,reserve:6}))return 0;
      const buf=await downloadFileBytes({...c,deadline},trustedQQFileUrl(f.source_url),Math.min(room,MAX_FILE_BYTES),{},true);
      if(!buf.length||imageType(buf)!==f.mime||c.now()>deadline)return 0;
      room-=buf.length;
      prior.push({type:'input_text',text:JSON.stringify({先前图片来自:'event:'+f.order,该条第几张:f.fileIndex+1})},
        {type:'input_image',image_url:'data:'+f.mime+';base64,'+buf.toString('base64')});
    }
  }catch{return 0;}
  input[0].content.splice(1,0,...prior,{type:'input_text',text:'接下来是对方这次发的消息。'});
  return expected;
}

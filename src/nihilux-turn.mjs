// Request-local join of two authorized projections. A reader either
// submits once or finishes without submitting. No wait based on elapsed
// time, no global queue and no access to raw memories or private diaries.
import {matchSystem} from './nihilux-experience.mjs';
import {memoryMatchSystem} from './nihilux-meaning.mjs';
import {uniqueKeys} from './json-keys.mjs';

export const jointMatchSystem=memoryMatchSystem.replace('只返回 JSON {"same":[],"past":[]}','记忆关联放入 same、past 两个数组')+`
只返回 JSON {"same":[],"past":[],"scene":null}，按上述要求填两组编号对。同一旧项即便关联多个分句也只填一次，选择最能决定其现状的那一项。另有一个独立问题。conditions 中每项的 id 是处境编号，when 是适用条件。只对照 now，判断当事人实际面临的选择、关系、处境是否符合条件。不可由旧事、相同字眼或假想的遭遇推断。无关或不明时 scene 为 null。否则填 {"pick":处境编号,"cue":"本轮原话中的短语"}。若另一处境也成立并带来独立视角，才在 scene 中增添 pair，格式同上。各短语二至十二字。处境编号与旧项号、事件号各自独立。`;

function parse(opts,system,now){
  if(!opts||opts.system!==system||typeof opts.user!=='string'||opts.user.length>2500)return;
  const v=JSON.parse(opts.user);
  if(v?.now!==now||!uniqueKeys(opts.user))return;
  if(system===memoryMatchSystem)return Array.isArray(v.index)&&v.index.length&&Array.isArray(v.events)&&v.events.length?v:null;
  return Array.isArray(v.conditions)&&v.conditions.length&&v.conditions.every((e,j)=>e?.id===j&&typeof e.when==='string')?v:null;
}

function sceneResult(value,conditions,now){
  if(value===null)return {content:'{"pick":null,"cue":""}'};
  function item(v){
    if(!Number.isSafeInteger(v?.pick)||!conditions[v.pick]||typeof v.cue!=='string'||
       v.cue.trim().length<2||v.cue.length>12||v.cue.includes('\n')||!now.includes(v.cue))return;
    return {pick:v.pick,cue:v.cue};
  }
  const a=item(value),b=item(value?.pair);
  if(!a)return null;
  if(b&&b.pick!==a.pick)a.pair=b;
  return {content:JSON.stringify(a)};
}

async function resolve(c,text,requests){
  const [memory,scene]=requests;
  const a=parse(memory,memoryMatchSystem,text),b=parse(scene,matchSystem,text);
  if(!a&&!b)return [];
  if(c.now&&c.deadline-c.now()<11000||c.canSpend&&!c.canSpend({http:1,reserve:9}))return [];
  if(!a||!b){
    const out=await c.matchCondition(c.env,a?memory:scene);
    return a?[out]:[null,out];
  }
  // Both lists were already bounded by their individual envelopes.
  // Carry only approved descriptors. The interpreter never sees an
  // experience's stake, expected outcome, private wish or source text.
  const user=JSON.stringify({now:text,events:a.events,index:a.index,
    conditions:b.conditions.map(({id,when})=>({id,when}))});
  if(user.length>5000)return [];
  const r=await c.matchCondition(c.env,{system:jointMatchSystem,user});
  const s=r?.content;
  if(typeof s!=='string'||s.length>640||!uniqueKeys(s))return [];
  const out=JSON.parse(s);
  if(!out||Object.keys(out).some(k=>!['same','past','scene'].includes(k)))return [];
  return [{content:JSON.stringify({same:out.same,past:out.past})},sceneResult(out.scene,b.conditions,text)];
}

export async function readTurn(c,text,memoryReader,subjectReader){
  if(typeof c.matchCondition!=='function')return Promise.all([memoryReader(),subjectReader()]);
  const waits=[Promise.withResolvers(),Promise.withResolvers()];
  const requests=Array(2),done=[false,false];
  let path;
  function ready(i,request){
    if(done[i])return;
    done[i]=true;requests[i]=request;
    if(!done[0]||!done[1])return;
    path=requests[0]?(requests[1]?'joint':'memory'):requests[1]?'experience':undefined;
    resolve(c,text,requests).catch(()=>[]).then(values=>waits.forEach((slot,j)=>slot.resolve(values[j]??null)));
  }
  async function reader(fn,i){
    try{
      return await fn((env,request)=>{
        if(env!==c.env||done[i])return Promise.resolve(null);
        ready(i,request);
        return waits[i].promise;
      });
    }finally{ready(i)}
  }
  const pair=await Promise.all([reader(memoryReader,0),reader(subjectReader,1)]);
  return [...pair,path];
}

// Native, stateless Astra replay. The caller admits history from QQ receipts
// before this module runs. A cache hit can restore API structure, never text.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {paginateChatBubbles} from './chat-format.mjs';
import {deliveredNote} from './qq-conversation.mjs';

const lifetime=30*60*1000, limit=64*1024;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
// Bind the exact input to the admitted state. A turn with disposable notes
// can only advance the public transcript. Its output objects never qualify
// for native replay, including if a caller accidentally invokes the wrong save.
const admitted=new WeakMap();
const responseId=id=>typeof id==='string'&&/^resp_[A-Za-z0-9_-]{1,240}$/.test(id);
const eventId=id=>typeof id==='string'&&/^event:[1-9]\d*$/.test(id)&&Number.isSafeInteger(Number(id.slice(6)));
const only=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const empty=v=>v==null||Array.isArray(v)&&v.length===0;
const complete=o=>(o.status==null||o.status==='completed')
  &&(o.id==null||typeof o.id==='string'&&/^[A-Za-z0-9_-]{1,256}$/.test(o.id));
const reasoning=o=>only(o,['type','id','status','encrypted_content','summary','content'])
  &&o.type==='reasoning'&&complete(o)&&empty(o.summary)&&empty(o.content)
  &&typeof o.encrypted_content==='string'&&o.encrypted_content.length<=limit&&!!o.encrypted_content.trim();
const shell=(m,withText)=>only(m,['type','id','status','phase','role','content'])
  &&m.type==='message'&&m.role==='assistant'&&complete(m)&&(m.phase==null||m.phase==='final_answer')
  &&Array.isArray(m.content)&&m.content.length>0&&m.content.every(p=>
    only(p,['type','annotations','logprobs','text'])&&p.type==='output_text'&&empty(p.annotations)&&empty(p.logprobs)
    &&(withText?typeof p.text==='string':!Object.hasOwn(p,'text')));

// All messages in a burst share the lead event. An interrupted, reordered
// or reframed exchange cannot provide the positions for native API items.
function intact(view,source){
  if(view.reframed||!eventId(source)||!view.current?.length
      ||!view.current.every(m=>m.role==='user'&&typeof m.content==='string'&&m.content.trim())
      ||view.past.length!==view.history.length)return false;
  let prior;
  for(const [i,m] of view.history.entries()){
    if(!eventId(m.source)||typeof m.content!=='string'||!m.content.trim()
        ||m.role!==view.past[i]?.role||m.content!==view.past[i].content)return false;
    if(prior?.role==='user'){
      if(m.source!==prior.source||!['user','assistant'].includes(m.role))return false;
    }else if(m.role!=='user'||prior&&Number(m.source.slice(6))<=Number(prior.source.slice(6)))return false;
    prior=m;
  }
  return !prior||prior.role==='assistant'&&view.last===prior.source&&Number(source.slice(6))>Number(prior.source.slice(6));
}

// Lengths count UTF-16 units, just like link.receiptLengths and qqBubbleCuts.
// Only a verified page boundary can change between one and two line breaks.
function split(text,lengths){
  if(!Array.isArray(lengths)||!lengths.length||!lengths.every(n=>Number.isSafeInteger(n)&&n>0&&n<=text.length))return;
  const gap=text.length-lengths.reduce((a,b)=>a+b,0);
  const join=gap===lengths.length-1?'\n':gap===2*(lengths.length-1)?'\n\n':null;
  if(!join)return;
  const parts=[];
  let start=0;
  for(const n of lengths){
    const part=text.slice(start,start+n);
    if(part.trim()!==part)return;
    parts.push(part);
    start+=n+join.length;
  }
  if(parts.join(join)===text)return parts;
}

function keyFor(scope,history,id,receipts){
  const lines=history.map(m=>[m.source,m.role,m.content]);
  if(receipts!=null){
    if(!Array.isArray(receipts)||receipts.length<2||receipts.length>4)return;
    const pages=split(lines.at(-1)[2],receipts);
    if(!pages)return;
    lines.at(-1)[2]=pages;
  }
  return 'https://engine.internal/nihilux-resume-31/'+digest([id,scope,lines]);
}

// stageTextReply retains at most three explicit cuts. If the speaker wrote
// more messages, the fourth page contains the remaining paragraphs verbatim.
function pageLengths(lengths){
  if(!lengths||lengths.length===1)return null;
  if(lengths.length<=4)return lengths;
  return [...lengths.slice(0,3),lengths.slice(3).reduce((a,b)=>a+b+2)];
}

// Keep only JSON whitespace and punctuation between tokens. Rebuilding
// must match the provider byte for byte, including quoting and escapes.
function render(shape,parts){
  if(!Array.isArray(shape)||shape.length!==parts.length+2
      ||!shape.every(s=>typeof s==='string'&&!/[^ \r\n\t{}\[\]:,]/u.test(s))
      ||shape[0].trim()!=='{'||!/^:\s*\[$/u.test(shape[1].trim())
      ||!shape.slice(2,-1).every(s=>s.trim()===',')||!/^\]\s*\}$/u.test(shape.at(-1).trim()))return;
  let raw=shape[0]+'"qq_messages"'+shape[1];
  for(const [i,text] of parts.entries())raw+=JSON.stringify(text)+shape[i+2];
  return raw;
}

function projection(result){
  const {text,qqBubbleCuts:cuts=[]}=result;
  if(typeof text!=='string'||!text.trim()||text.trim()!==text
      ||!Array.isArray(cuts)||cuts.length>3)return;
  const pages=paginateChatBubbles(text,cuts).map(p=>p.text);
  if(pages.length!==cuts.length+1||pages.join('\n\n')!==text)return;
  let start=0;
  for(const [i,cut] of cuts.entries()){
    if(cut!==start+pages[i].length)return;
    start=cut+2;
  }
  return pages;
}

function layout(raw,result){
  const {text,qqBubbleCuts:cuts=[]}=result,pages=projection(result);
  if(!raw||raw.length>24000||!pages)return;
  if(raw===text&&!cuts.length&&!/^\{\s*"/u.test(raw))return {pages};
  const parts=JSON.parse(raw)?.qq_messages;
  if(!Array.isArray(parts)||!parts.length||parts.some(p=>typeof p!=='string'||!p||p.trim()!==p)
      ||parts.join('\n\n')!==text)return;
  const lengths=parts.map(p=>p.length);
  if(JSON.stringify(pageLengths(lengths))!==JSON.stringify(cuts.length?pages.map(p=>p.length):null))return;
  const shape=raw.split(/"(?:[^"\\]|\\.)*"/gu);
  if(render(shape,parts)===raw)return {pages,lengths,shape};
}

function restore(record,text){
  const {opaque,envelope,lengths,shape,sizes}=record;
  if(!only(record,['index','opaque','envelope','lengths','shape','sizes'])||!shell(envelope,false)
      ||!Array.isArray(opaque)||!opaque.length||!opaque.every(reasoning))return;
  let raw=text;
  if(lengths||shape){
    const pages=split(text,pageLengths(lengths)||[text.length]);
    if(!pages)return;
    const combined=pages.join('\n\n'),parts=split(combined,lengths);
    if(!parts||parts.join('\n\n')!==combined)return;
    raw=render(shape,parts);
    if(!raw)return;
  }
  if(!Array.isArray(sizes)||sizes.length!==envelope.content.length
      ||!sizes.every(n=>Number.isSafeInteger(n)&&n>=0)||sizes.reduce((a,b)=>a+b,0)!==raw.length)return;
  let pos=0;
  const content=envelope.content.map((p,i)=>{
    const start=pos;
    pos+=sizes[i];
    return {...p,text:raw.slice(start,pos)};
  });
  return [...opaque,{...envelope,content}];
}

// A DeepSeek call never opens or writes an Astra cache. It may identify
// one intervening *visible* exchange. The next Astra call needs the exact
// older cache entry, its own current permission, and both delivered pages.
// This digest is only an equality check. It grants no access on its own.
function visibleDigest(stable,anchor,source,input,pages){
  return digest(['visible43',stable.key,stable.revision,anchor.turnId,anchor.previous,
    anchor.receiptLengths??null,source,input,pages]);
}
// Match the release receipt before even offering the public bridge.
export function confirmedBridge(row){
  if(!Array.isArray(row)||row.length!==5)return;
  const [proof,id,submission,seal,exposure]=row;
  if(typeof proof==='string'&&/^[a-f0-9]{64}$/u.test(proof)&&/^ds:[A-Za-z0-9_-]{1,160}$/u.test(id)
      &&/^[a-f0-9]{64}$/u.test(submission)&&exposure?.version===43&&exposure.mode==='full'
      &&!exposure.boundary&&digest([submission,id,exposure])===seal)return proof;
}
export function visibleBridge(prepared,stable,result){
  const link=prepared.link,items=prepared.context?.inputs;
  if(prepared.provider!=='deepseek'||!link?.previous||!responseId(link.turnId)
      ||prepared.previous?.length||prepared.web||prepared.material||prepared.reader
      ||prepared.mediaThread||prepared.intent==='repair'||items?.length!==1
      ||!stable?.authored||!result?.turnId?.startsWith('ds:')||result.status!=='completed'
      ||result.turnStatus!=='completed'||!items[0].userText)return;
  const pages=projection(result);
  if(pages)return visibleDigest(stable,link,link.source,items[0].userText,pages);
}
function priorAnchor(view,link,stable){
  if(!link.bridge)return responseId(link.turnId)?{history:view.history,edge:link}:null;
  const {bridge}=link,history=view.history.slice(0,-2),user=view.history.at(-2),reply=view.history.at(-1);
  if(link.turnId||!stable||!responseId(bridge.turnId)||!history.length
      ||history.at(-1).role!=='assistant'||history.at(-1).source!==bridge.previous
      ||user?.role!=='user'||user.source!==link.previous||reply?.role!=='assistant'
      ||reply.source!==link.previous)return;
  const sizes=link.receiptLengths;
  const pages=sizes==null?[reply.content]:Array.isArray(sizes)&&sizes.length>=2&&sizes.length<=4&&split(reply.content,sizes);
  if(!pages||bridge.proof!==visibleDigest(stable,bridge,link.previous,user.content,pages))return;
  return {history,edge:bridge};
}

export async function resumeEncounter(c,task,prepared,view,profile,readOnly=false,stable=null){
  const link=prepared?.link,request=prepared?.request,frame=prepared?.route?.turnFrame;
  if(!view||!link||!globalThis.caches?.open||!c.env?.OPENAI_PROJECT_ID||!task?.owner_openid
      ||!Number.isSafeInteger(task.epoch)||!profile?.hash||!request?.model||prepared.previous?.length
      ||prepared.provider!=='astra'||prepared.web||prepared.material||prepared.reader
      ||request.store!==false||!empty(request.tools)||request.previous_response_id||request.conversation
      ||frame?.decision?.continuity==='close'||frame?.speechAct==='closure')return;
  try{
    const {当前时间:clock,...background}=view.background;
    const scope=[c.env.OPENAI_PROJECT_ID,task.owner_openid,task.epoch,request.model,profile.hash,background];
    // The caller must supply the currently approved snapshot anew. Neither
    // key nor fields are recovered from a cache hit. Even an unchanged key
    // cannot reopen an old interpretation after its wording was revised.
    if(stable)scope.push(digest(['stable-32',stable.key,stable.fields,stable.revision]));
    const cache=await caches.open('nihilux-resume-31');
    // No prefix means no bridge. A one-use turn cannot open a new chain.
    const fresh=readOnly?undefined:{scope,cache,records:[],mode:'fresh'};
    if(fresh)admitted.set(fresh,{readOnly:false,source:link.source,fresh:digest([scope,view.current])});
    if(!intact(view,link.source)||!link.previous||link.previous!==view.last
        ||!view.history.length||frame?.speechAct==='feedback'||prepared.intent==='repair'&&!prepared.encounter?.sameExchange
        ||['new_topic','repair'].includes(frame?.decision?.continuity))return fresh;
    const anchor=priorAnchor(view,link,stable);
    if(!anchor)return fresh;
    const {history,edge}=anchor;
    const key=keyFor(scope,history,edge.turnId,edge.receiptLengths);
    const saved=key&&await cache.match(key);
    if(!saved)return fresh;
    const raw=await saved.text();
    if(Buffer.byteLength(raw)>limit)return fresh;
    const {until,records,checksum}=JSON.parse(raw),now=c.now();
    if(!Number.isSafeInteger(until)||until<=now||until>now+lifetime
        ||!Array.isArray(records)||!records.length||records.length>history.length
        ||checksum!==digest([key,until,records]))return fresh;
    const past=[],last=history.length-1;
    let cursor=0;
    for(const [i,m] of view.past.entries()){
      if(i>last||i<records[0].index||m.role==='user'){past.push(m);continue;}
      const record=records[cursor++];
      if(record?.index!==i)return fresh;
      if(Object.hasOwn(record,'visible')){
        // No message ID, API envelope or completion from this turn exists in
        // the packet. Supply the assistant's *delivered* text as an ordinary
        // role turn. All text still comes from this request's QQ receipts.
        const sizes=record.visible;
        if(cursor===1||!only(record,['index','visible'])
            ||sizes!==null&&(!Array.isArray(sizes)||sizes.length<2||sizes.length>4||!split(m.content,sizes))
            ||i===last&&JSON.stringify(sizes)!==JSON.stringify(edge.receiptLengths??null))return fresh;
        past.push(m);
        continue;
      }
      if(i===last&&JSON.stringify(pageLengths(record.lengths))!==JSON.stringify(edge.receiptLengths??null))return fresh;
      const items=restore(record,m.content);
      if(!items)return fresh;
      past.push(...items);
    }
    if(cursor!==records.length||records.at(-1).index!==last)return fresh;
    // Rebuild the same chronological note that the first native turn saw.
    // It must never turn back into assistant demonstrations on a cache hit.
    // Only the verified suffix, including its first input burst, is native.
    const observed=view.observed
      ?view.history.findIndex(m=>m.source===view.history[records[0].index].source):0;
    const note=observed?deliveredNote(view.background,view.past.slice(0,observed)):view.note;
    const state={scope,cache,mode:'resumed',records,until,observed,input:[note,...past.slice(observed),...view.current]};
    // Do this only after validating the original cache packet. Do not
    // refresh the first grant's lifetime or persist any DS output object.
    if(link.bridge){
      records.push({index:view.history.length-1,visible:link.receiptLengths??null});
      state.viaVisible=true;
    }
    const proof=link.bridge?{joined:digest([link,view.history,scope,until,records])}:{checksum};
    admitted.set(state,{...proof,readOnly,source:link.source,input:digest([state.input,view.current])});
    return state;
  }catch{return;}
}

function validPrefix(state,prepared,view,readOnly){
  const grant=admitted.get(state);
  if(!grant||grant.readOnly!==readOnly||grant.source!==prepared.link.source)return false;
  if(grant.fresh)return state.mode==='fresh'&&!state.input&&!state.records.length&&!state.until
    &&grant.fresh===digest([state.scope,view.current]);
  if(grant.input!==digest([state.input,view.current])||prepared.link.previous!==view.last)return false;
  if(grant.joined)return grant.joined===digest([prepared.link,view.history,state.scope,state.until,state.records]);
  const prior=keyFor(state.scope,view.history,prepared.link.turnId,prepared.link.receiptLengths);
  return !!prior&&grant.checksum===digest([prior,state.until,state.records]);
}

async function append(c,state,view,source,id,pages,record){
  const history=view.history.concat(view.current.map(m=>({...m,source})),
    {source,role:'assistant',content:pages.join('\n')});
  const key=keyFor(state.scope,history,id,pages.length>1?pages.map(p=>p.length):null);
  const records=[...state.records,{index:history.length-1,...record}];
  const now=c.now(),until=state.until??now+lifetime,ttl=Math.floor((until-now)/1000);
  if(!key||!Number.isSafeInteger(until)||ttl<1||until>now+lifetime)return false;
  const raw=JSON.stringify({until,records,checksum:digest([key,until,records])});
  if(Buffer.byteLength(raw)>limit)return false;
  await state.cache.put(key,new Response(raw,{headers:{
    'Content-Type':'application/json','Cache-Control':'max-age='+ttl
  }}));
  return true;
}

// Carry the verified prefix across a disposable turn. This function never
// receives the provider body. The new key can be reopened only after the
// full public exchange, including every QQ page, is independently admitted.
export async function bridgeEncounter(c,prepared,view,state,result){
  try{
    if(state?.mode!=='resumed'||!state.records.length||!prepared?.link||!view
        ||result?.status!=='completed'||result.turnStatus!=='completed'||!responseId(result.turnId)
        ||!intact(view,prepared.link.source)||!validPrefix(state,prepared,view,true))return false;
    const pages=projection(result);
    if(!pages)return false;
    return await append(c,state,view,prepared.link.source,result.turnId,pages,
      {visible:pages.length>1?pages.map(p=>p.length):null});
  }catch{return false;}
}

export async function rememberEncounter(c,prepared,view,state,body,result){
  if(!state||!view||!prepared?.link||result?.status!=='completed'||result.turnStatus!=null&&result.turnStatus!=='completed'
      ||!responseId(body?.id)||result.turnId!=null&&result.turnId!==body.id||body.status!=null&&body.status!=='completed'
      ||body.error!=null||body.incomplete_details!=null||!Array.isArray(body.output))return false;
  try{
    const source=prepared.link.source;
    const message=body.output.at(-1),opaque=body.output.slice(0,-1);
    if(!intact(view,source)||!shell(message,true)||!opaque.length||!opaque.every(reasoning))return false;
    if(!validPrefix(state,prepared,view,false))return false;
    const wire=layout(message.content.map(p=>p.text).join(''),result);
    if(!wire)return false;
    const {pages,...format}=wire;
    const sizes=message.content.map(p=>p.text.length);
    const envelope={...message,content:message.content.map(({text,...rest})=>rest)};
    return await append(c,state,view,source,body.id,pages,{opaque,envelope,sizes,...format});
  }catch{return false;}
}

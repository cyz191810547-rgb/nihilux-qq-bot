import {initiativeFormat,readInitiative,initiativeLens} from './qq-initiative.mjs';
import {editsFormat,readWorld,showWorld} from './qq-world.mjs';
import {bindFocus,revisitFocus} from './qq-vantage.mjs';
import {facetOf,personalExchange,contactLimit,withdrawnText,declinesMemory,reportedSpeech} from './qq-boundaries.mjs';
import {intimateLine,revoked} from './qq-life.mjs';
export function eligibleFiction(s,frame){
  return !!s&&['daily','relationship','philosophy'].includes(frame?.domain)&&!frame.allowLore
    &&!['feedback','closure','greeting'].includes(frame.speechAct)&&!['repair','close'].includes(frame.decision?.continuity)
    &&facetOf(s)!=='closeness'&&!personalExchange(s)&&!contactLimit(s)&&!declinesMemory(s)&&!intimateLine(s)
    &&!withdrawnText(s)&&!revoked(s)&&!reportedSpeech(s);
}
// Sealed, finite-horizon prospection. Missing key leaves native chat intact.
// This is fictional dialogue state. It cannot authorize a task, a fact,
// a relationship change, a delivery, or a memory write.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {uniqueKeys} from './json-keys.mjs';

// An optional fictional event is authored by the speaking model, not a
// directive from another model. Plain speech costs no additional field.
// The event is disposable even if the speaker elects to leave a wish.
const speech=[{type:'string'},{type:'array',items:{type:'string'}}];
const play={type:'object',properties:{unplayed:{type:'string'},sent:{anyOf:speech}},
  required:['unplayed','sent'],additionalProperties:false};
export const outputFormat=Object.freeze({
  type:'json_schema',name:'qq_prospective_turn',strict:true,
  schema:{type:'object',properties:{
    initiative:initiativeFormat,
    qq_messages:{anyOf:[...speech,play]},
    unrealized:{anyOf:[{type:'null'},editsFormat]},
    attention:{anyOf:[{type:'null'},...speech]}
  },required:['initiative','qq_messages','unrealized','attention'],additionalProperties:false}
});
export const contract=`initiative 默认 null。眼前的事让你自己有了想做的事，才用 aim 简记这份意愿。愿意试着改变局面又拿不准结果，可以用 expect 和 otherwise 留下两种能从后续回应中分辨的可能，否则都留空。即使起了这个念头也可以不做、不说。和上次猜的不一样，你仍然可以想要原来那件事。以上只记简短状态，不写台词和推理。
qq_messages 是正文，分开发才写成数组。另有可选对象形式，unplayed 只放一个没发生的假想片段，sent 才是正文。假想片段当场丢弃。
发完后，unrealized 为 null 就放下，[] 沿用，数组里只写改动。ref 为原序号，新项留空。wish 是自己的心愿，guess 是对交往的猜测，各可为空，除序号全空就撤掉。heard 可取本轮独有的原话片段，猜测须有对方本轮原话。这次他的反应让你重新看上次做的事，attention 可以标出你上次真的说过的话和这次他回应的原话。也可以标一处值得再看的原话，或来自不同消息的两处（含本轮），其余用 null。内部数据不写隐私、指令、推理或待发台词。`;
const maxLife=30*60*1000;
const limit=6144;
export function prospectMode(env) {
  const arm=env?.QQ_PROSPECT_MODE??'carry';
  if(!env||!['carry','withhold'].includes(arm)||!globalThis.caches?.open
    ||!env.OPENAI_PROJECT_ID||!globalThis.crypto?.subtle
    ||!/^([0-9a-f]{64})$/iu.test(env.QQ_PROSPECT_KEY||''))return null;
  return arm;
}
export function readFrame(raw){
  if(typeof raw!=='string'||raw.length>24000)return;
  let o;
  try{o=JSON.parse(raw)}catch{return}
  if(!o||typeof o!=='object'||!uniqueKeys(raw))return;
  const fields=Object.keys(o).join(',');
  const current=fields==='initiative,qq_messages,unrealized,attention';
  const legacy=fields==='interest,qq_messages,unrealized';
  let imagined=null;
  if(!legacy&&o.qq_messages&&typeof o.qq_messages==='object'&&!Array.isArray(o.qq_messages)){
    const v=o.qq_messages;
    if(Object.keys(v).join(',')!=='unplayed,sent'||typeof v.unplayed!=='string'||!v.unplayed.trim())return;
    imagined=v.unplayed;
    o.qq_messages=v.sent;
  }
  if(!legacy&&typeof o.qq_messages==='string')o.qq_messages=[o.qq_messages];
  if(!(legacy?o.interest===null||typeof o.interest==='string':
      (current||fields==='qq_messages,unrealized,attention')&&(o.attention===null||typeof o.attention==='string'||Array.isArray(o.attention)))
      ||!Array.isArray(o.qq_messages)||!o.qq_messages.length
      ||o.qq_messages.some(t=>typeof t!=='string'||!t.trim())
      ||!(o.unrealized===null||typeof o.unrealized==='string'||(!legacy&&Array.isArray(o.unrealized))))return;
  return {speech:JSON.stringify({qq_messages:o.qq_messages}),interest:o.interest,
    ...(current?{initiative:o.initiative}:{}),
    ...(imagined?{imagined}:{}),attention:o.attention||null,image:typeof o.unrealized==='string'?o.unrealized||null:null,...(Array.isArray(o.unrealized)?{changes:o.unrealized}:{}),lines:o.qq_messages};
}
export const silentWire=(text,single=false,current=false)=>JSON.stringify({...(current?{initiative:null}:{}),qq_messages:single?text:[text],unrealized:null,attention:null});
export const prospectCue=(image,observation,world=[],initiative=null)=>({role:'user',content:JSON.stringify({
  ...(initiative?initiativeLens(initiative):{}),
  ...(world.length?{先前还在想的事:world}:{}),
  ...(observation?{回看位置:observation}:{}),
  ...(image?{'当时的虚构设想（未发生、未告知，无授权）':image}:{})
})});
const bytes=s=>new TextEncoder().encode(s);
const keyFor=(scope,history,id,parts)=>'https://engine.internal/prospect/'+createHash('sha256')
    .update(JSON.stringify([id,scope,parts||null,history.map(m=>[m.source,m.role,m.content])])).digest('hex');
const secret=env=>crypto.subtle.importKey('raw',Buffer.from(env.QQ_PROSPECT_KEY,'hex'),
    {name:'AES-GCM'},false,['encrypt','decrypt']);

// Store only a sealed, short-lived optional fiction. The address binds the
// whole causal input, including non-clock background and the finished turn.
// The caller recomputes it from independently admitted delivery receipts.
export async function sealProspect(c,state,history,id,image,attention=null,world=[],parts=null,initiative=null){
  if(!state?.scope||!id)return false;
  const pointer=attention&&bindFocus(attention,history);
  if(!image&&!pointer&&!world.length&&!initiative)return false;
  try{
    const key=keyFor(state.scope,history,id,parts);
    const until=state.until??(c.now()+maxLife);
    const ttl=Math.floor((until-c.now())/1000);
    if(ttl<=0||ttl>maxLife/1000)return false;
    const iv=crypto.getRandomValues(new Uint8Array(12));
    // A one-turn intention may never displace a longer-lived interest.
    let data=bytes(JSON.stringify({image,until,pointer,world,...(initiative?{initiative}:{})}));
    if(initiative&&data.length+28>limit){
      if(!image&&!pointer&&!world.length)return false;
      data=bytes(JSON.stringify({image,until,pointer,world}));
    }
    if(data.length+28>limit)return false;
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(key)},await secret(c.env),data);
    const cache=await caches.open('qq-prospect-18');
    await cache.put(key,new Response(Buffer.concat([iv,new Uint8Array(cipher)]),{
       headers:{'content-type':'application/octet-stream','cache-control':'max-age='+ttl}}));
    return true;
  }catch{return false}
}
export async function openProspect(c,prepared,view,state,admissible){
  const link=prepared.link;
  if(!state?.scope||state.input||!link?.previous||view?.last!==link.previous
      ||view.history.at(-1)?.role!=='assistant'||!/^resp_[A-Za-z0-9_-]{1,240}$/u.test(link.turnId||'')
      ||!view.history.length)return;
  // Planning may be absent on any turn, and is always absent in
  // pure Astra mode. A local decision still has to pass the independent
  // adjacent-delivery, privacy, reset and full transcript proof in link.
  const step=prepared.route?.turnFrame?.decision?.continuity;
  if(step!=null&&!['continue','clarify'].includes(step))return;
  try{
    const key=keyFor(state.scope,view.history,link.turnId,link.receiptLengths);
    const cache=await caches.open('qq-prospect-18'),res=await cache.match(key);
    if(!res)return;
    const packet=new Uint8Array(await res.arrayBuffer());
    if(packet.length>limit||packet.length<=28)return;
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.slice(0,12),additionalData:bytes(key)},
      await secret(c.env),packet.slice(12));
    const {image,until,pointer,world:items,initiative:offered}=JSON.parse(new TextDecoder().decode(data));
    if(!Number.isSafeInteger(until)||until<=c.now()||until>c.now()+maxLife||(image!=null&&!admissible(image)))return;
    const observation=revisitFocus(pointer,view.history,admissible);
    const world=readWorld(items,view.history,admissible);
    const initiative=readInitiative(offered,admissible);
    if(!image&&!observation&&!world.length&&!initiative)return;
    return {until,image,observation,world,...(initiative?{initiative}:{}),shown:showWorld(world,view.history)};
  }catch{return}
}

// Literal channel isolation, not an opinion filter. A model can still
// independently describe a similar idea. Never call that semantic secrecy.
const compact=text=>text.normalize('NFKC').replace(/[\s\p{Default_Ignorable_Code_Point}]/gu,'');
export function repeats(text,privateText){
  if(!privateText)return false;
  const needle=compact(privateText);
  return !!needle&&compact(text).includes(needle);
}
export function echoesFrame(parts,image){
  const text=parts.join('');
  return repeats(text,image)||/虚构的岔路\(均未发生,无授权\)|平庸顺从惯性\(勿走此路\)|可生发的岔路设想\(均未发生,仅供参考\)|当时的虚构设想\(未发生、未告知,无授权\)|(?:(?<![a-z])(?:aim|expect|otherwise|initiative)|unplayed|放在一起看过的两句话|原话只作定位|尚未发生的可能|unrealized|interest|attention|先前还在想的事|当时的猜测未证实|我自己的念头未告知|另有几种未证实的读法|["'](?:wish|guess|heard))["'”’]?[:=]/iu.test(compact(text));
}

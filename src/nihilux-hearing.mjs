// Contrast belongs to private reflection. Only a separately authored
// change in one's own position may travel with a particular concern.
import {bearingRoom,reviseBearing} from './nihilux-bearing.mjs';
import {createHash} from 'node:crypto';
import {overlaps} from './nihilux-attention.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)
  &&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const budget=1120;
const pair=x=>[x.a,x.b];
const normalized=s=>s.normalize('NFKC').replace(/[\p{Z}\p{Cf}\s]/gu,'');
const shape=(x,ok)=>[x.a,x.b].every(s=>typeof s==='string'&&ok(s)&&s.trim()===s&&s.length>1)
  &&bytes(pair(x))<=240&&normalized(x.a)!==normalized(x.b);
// Describe only the sources actually present. All three paths use the
// same hearing format. A page with no new evidence can still release a
// previous interpretation. No example furnished here is a line of speech.
const listen=`
当时那句话想邀请对方做什么？他接的可能是另一层意思。自己的兴致让你听见了什么，又错过了什么？听懂一句话和猜中一个人是两回事。`;
const pairGuide='listening.pairs 的 n 表示第 n 轮对方开口前你上一轮的话已送达，未必相关，编号如 pair1。';
const noteGuide='listening.sources 列出可用的旧材料编号。';
const ownGuide='listening.own 只列你先后送达的两次发言，编号如 own1。往来有省略，不能推断或补写对方的话。';
const contrast='若分清原本容易听混的两件事，可交 hearing 数组，每项 {"via":"材料编号","a":"一种交谈用意","b":"另一种可能"}。两边简短、具体、同样可能，离开原事能懂，也可能都不对。不留答案、个人信息、原话、故事、揣测、命令、台词或处事法则。';
const priorGuide='listening.prior 是旧的辨别，想放下哪项可用 releaseHearing 编号数组，从 1 起。没有新发现就省略。';
export const hearingGuide=listen+pairGuide+noteGuide+ownGuide+contrast+priorGuide;
export function hearingFor(info){
  const sources=(info?.pairs?.length?pairGuide:'')+(info?.sources?.length?noteGuide:'')+(info?.own?.length?ownGuide:'');
  const prior=info?.prior?.length?priorGuide:'';
  return sources||prior?listen+(sources?sources+contrast:'')+prior:'';
}

// Only immediately adjacent, authorised, actually delivered speech can
// support a new comparison. A repair can have a predecessor without ever
// being a response to a prediction. No adjacency confers a right to act.
export function withOwn(room,changes){
  if(!changes.length)return room;
  const r=room??{refs:new Map(),info:{}};
  r.orders=changes.flatMap(x=>x.orders);
  r.info.own=changes.map((x,i)=>{
    r.refs.set('own'+(i+1),{source:hash(['own',x.orders,x.words]),kind:'exchange'});
    return x.words;
  });
  return r;
}
export function listeningWindow(doc,material,earlier,lines){
  const refs=new Map(),pairs=[];
  material.forEach((t,i)=>{
    const p=i?material[i-1]:earlier;
    if(!p||!t.fresh||!t.complete||!p.complete||t.readOnly||p.readOnly||
       t.heardAfter!==p.order||t.at<=p.delivered||p.orders.at(-1)+1!==t.order||
       lines[i]?.other!==t.user||lines[i].me!==t.bot||
       i&&(lines[i-1]?.other!==p.user||lines[i-1]?.me!==p.bot))return;
    pairs.push(i+1);
    refs.set('pair'+(i+1),{source:hash(['exchange',p.orders,p.user,p.bot,t.orders,t.user]),kind:'exchange'});
  });
  const prior=doc.hearing46?.map(pair);
  return bearingRoom(doc,pairs.length||prior?.length?{refs,info:{pairs,...(prior?{prior}:{})}}:undefined);
}

// A single private rereading or an already due quiet pass can use an old
// self-authored distinction. Don't attach any private prose to the view.
function notes(doc){
  const d=doc.development;
  return [...(d?.history??[]).filter(h=>h.kind!=='legacy'),...(d?.last?[d.last]:[])];
}
function anchors(doc){
  const a=(doc.focus41?.lines??doc.here??[]).map((text,i)=>({text,id:'here'+(i+1),key:hash(['here',text])}));
  return [...a,...notes(doc).map((n,i)=>({id:'note'+(i+1),text:n.learn,key:hash(['note',n.evidence,n.learn])}))];
}
export function readingRoom(doc){
  const a=anchors(doc),refs=new Map();
  for(const x of a)if(a.filter(y=>x.key===y.key).length===1)refs.set(x.id,{source:x.key,kind:'writing'});
  return {refs,info:{sources:[...refs.keys()],prior:(doc.hearing46??[]).map(pair)},
    notes:notes(doc).map(x=>x.learn)};
}
export function remaining(doc,rows){
  const a=anchors(doc);
  return rows.filter(x=>x.kind==='exchange'||x.kind==='writing'&&a.filter(y=>x.source===y.key).length===1);
}
export function validHearing(doc,ok){
  const rows=doc.hearing46;
  return rows===undefined||doc.version===39&&Array.isArray(doc.development?.attention)
    &&Array.isArray(rows)&&rows.length>0&&bytes(rows)<=budget&&rows.every(x=>
      exact(x,['kind','source','a','b'])&&typeof x.source==='string'&&/^[0-9a-f]{64}$/u.test(x.source)&&shape(x,ok))
    &&new Set(rows.map(x=>x.source)).size===rows.length&&remaining(doc,rows).length===rows.length;
}

// Include same-pass and rejected drafts, not only the earlier diary.
function protectedMaterial(...pages){
  const values=new Set();
  for(const page of pages)if(page!=null)JSON.stringify(page,(_,v)=>{
    if(typeof v==='string'&&v.length>=5)values.add(v);
    return v;
  });
  return [...values];
}
export function reviseHearing(doc,draft,raw,room,ok,spoken,through){
  if(!draft||!doc.hearing46&&!doc.bearing47&&!room)return draft;
  const {hearing46:_,...body}=draft;
  if(!body.development?.attention||body.version!==39)return draft.hearing46?body:draft;
  const prior=doc.hearing46??[];
  const drop=room?.info.prior&&Array.isArray(raw.releaseHearing)?raw.releaseHearing:[];
  let rows=remaining(body,prior.filter((_,i)=>!drop.includes(i+1)));
  const {bearing,hearing,...rest}=raw;
  const {bearing47:previous,...old}=doc,{bearing47:unused,...next}=body;
  const hidden=bearing||hearing?protectedMaterial(spoken,room?.info.own,old,next,rest):[];
  if(room&&Array.isArray(raw.hearing)){
    for(const x of raw.hearing){
      const ref=room.refs.get(x?.via);
      if(!ref||!exact(x,['via','a','b'])||!shape(x,ok)||
         pair(x).some(s=>hidden.some(t=>overlaps(s,t))))continue;
      const entry={...ref,a:x.a,b:x.b};
      if(!remaining(body,[entry]).length||rows.some(y=>pair(y).every(s=>pair(x).includes(s))))continue;
      rows=rows.filter(y=>y.source!==entry.source);
      rows.push(entry);
      while(bytes(rows)>budget)rows.shift();
    }
  }
  const result=JSON.stringify(rows)===JSON.stringify(draft.hearing46??[])?draft:
    rows.length?{...body,hearing46:rows}:body;
  const avoid=bearing?[...hidden,...protectedMaterial(hearing)]:[];
  return reviseBearing(doc,result,raw,room,through,s=>ok(s)&&!avoid.some(t=>overlaps(s,t)));
}

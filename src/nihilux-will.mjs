// Desire and endorsement can diverge. A revision affects what can
// motivate the speaker. It cannot establish an event, capability,
// prediction, consent, obligation or permission to contact someone.
import {createHash} from 'node:crypto';
// Ignore only typographical changes to a unique anchor. Never fuzzy
// match meanings: even one negation can reverse the intended choice.
const priorId=line=>createHash('sha256').update(JSON.stringify(
  line.normalize('NFKC').trim().replace(/[。.!！]+$/u,'').trim()||line)).digest('hex');
// We can read and verify 48.0 pages. Roll back only the unverified
// positional decisions, never the underlying wishes or their lessons.
// On the next write the verified page replaces those drafts.
const id=line=>'q'+priorId(line);
const lines=doc=>doc.focus41?.lines??doc.here??[];
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const allBytes=12000,liveBytes=6000;
const latest=rows=>new Map(rows.map(r=>[r.source,r]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export const willGuide=`
还想要，未必肯让它替你决定。做不成也未必是改意。standing 旧取舍。可交 will 数组 [{"about":"旧here中唯一的连续原文，至少六字，短的照录","now":null,"why":"可省，私下缘由"}]。now 为 null 只留心里，true 认领原愿，写简短第一人称心愿则换动机。保留原记录。只写自己，不带事实断言、他人信息、原话、命令或台词。`;

export function motivated(doc){
  const wishes=lines(doc);
  if(!doc.will48)return wishes;
  const map=new Map(doc.will48.map(r=>[r.source,r.now]));
  const keys=wishes.map(id);
  return wishes.map((line,i)=>{
    const now=map.get(keys[i]);
    // Do not distribute a prior replacement to ambiguous duplicates,
    // or revive a withdrawn interest by copying it with new punctuation.
    if(now!==undefined&&now!==true&&keys.indexOf(keys[i])!==keys.lastIndexOf(keys[i]))return null;
    return now===undefined||now===true?line:now;
  });
}
// Indices below are local to our own projection. The author writes by
// unique contiguous text from the original page, never a position.
export function standing(doc){
  const keys=lines(doc).map(id);
  return [...latest(doc.will48??[]).values()].filter(r=>keys.includes(r.source)&&keys.indexOf(r.source)===keys.lastIndexOf(r.source)).map(({source,rev,...x})=>({i:keys.indexOf(source)+1,...x}));
}
export function priorChoices(doc){
  const here=lines(doc);
  return standing(doc).map(({i,...x})=>{
    const line=here[i-1];
    let n=12;
    while(n<line.length&&here.some((s,j)=>j!==i-1&&s.includes(line.slice(0,n))))n+=8;
    return {about:Array.from(line).slice(0,n).join(''),...x};
  });
}
const validText=(x,ok)=>typeof x==='string'&&x.trim()===x&&x.length>0&&bytes(x)<=360&&ok(x);
const allowed=(r,ok)=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.hasOwn(r,'now')&&
  (r.now===null||r.now===true||validText(r.now,ok))&&(r.why===undefined||validText(r.why,ok));
export function validWill(doc,ok){
  const rows=doc.will48;
  if(rows===undefined)return true;
  if(doc.version!==39||!doc.development?.attention||!Array.isArray(rows)||!rows.length||bytes(rows)>allBytes)return false;
  const keys=new Set(lines(doc).flatMap(line=>[id(line),priorId(line)]));
  return rows.every((r,i)=>allowed(r,ok)&&Object.keys(r).every(k=>['source','now','why','rev'].includes(k))
    &&keys.has(r.source)&&Number.isSafeInteger(r.rev)&&r.rev>(rows[i-1]?.rev??0))
    &&bytes([...latest(rows).values()])<=liveBytes;
}
export function reviseWill(doc,draft,raw,open,ok,safe){
  if(!doc.will48&&(!open||!Array.isArray(raw.will)||!raw.will.length))return draft;
  const {will48:_,...body}=draft;
  if(!draft.development?.attention||draft.version!==39)return body;
  const keys=lines(doc).map(id),nextKeys=lines(draft).map(id),active=new Set(nextKeys);
  const old=(doc.will48??[]).filter(r=>active.has(r.source));
  const edits=latest(old);
  let rev=old.at(-1)?.rev??0;
  if(open&&Array.isArray(raw.will)){
    const invalid=new Set(),proposed=new Map();
    for(const r of raw.will){
      if(typeof r?.about!=='string'||!r.about.trim())continue;
      const quote=r.about.trim();
      const hits=lines(doc).filter(s=>s.includes(quote));
      if(hits.length!==1||quote!==hits[0]&&Array.from(quote.replace(/\s/gu,'')).length<6)continue;
      const source=id(hits[0]);
      if(!active.has(source)||keys.indexOf(source)!==keys.lastIndexOf(source)||nextKeys.indexOf(source)!==nextKeys.lastIndexOf(source))continue;
      if(proposed.has(source))invalid.add(source);
      const {why,...choice}=r;
      if(!allowed(choice,ok)||Object.keys(choice).some(k=>!['about','now'].includes(k))
         ||typeof r.now==='string'&&!safe(r.now)){
        invalid.add(source);continue;
      }
      const note=validText(why,ok)&&safe(why,true)?{why}:{};
      proposed.set(source,{source,now:r.now,...note});
    }
    for(const [key,r] of proposed)if(!invalid.has(key)){
      const prior=edits.get(key);
      if(prior?.now===r.now&&(prior?.why===r.why||!r.why))continue;
      edits.set(key,{...r,rev:++rev});
    }
  }
  let current=[...edits.values()];
  if(bytes(current)>liveBytes){
    current=current.map(r=>old.includes(r)?r:{source:r.source,now:r.now,rev:r.rev});
    if(bytes(current)>liveBytes)current=[...latest(old).values()];
  }
  // Keep superseded choices with their original source slots. Withdrawing
  // a later edit recovers the last surviving choice, never its explanation
  // from the withdrawn interval. Compact old history before live entries.
  const log=old.filter(r=>!current.includes(r));
  while(log.length&&bytes([...current,...log])>allBytes)log.shift();
  const rows=[...log,...current].sort((a,b)=>a.rev-b.rev);
  if(same(rows,draft.will48??[]))return draft;
  return rows.length?{...body,will48:rows}:body;
}

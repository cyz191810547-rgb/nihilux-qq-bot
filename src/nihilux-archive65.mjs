// Private chapters. The live author page is a working set, not a lifetime
// storage quota. No chapter is on the foreground path or a source of facts,
// permissions, plans, assigned motives, or statements by the other person.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {traceSelf,certifiedSelf} from './nihilux-provenance.mjs';
import {originChoices,retainedExpressions} from './nihilux-bearing.mjs';
import {standing} from './nihilux-will.mjs';
import {indexOfPage} from './nihilux-attention.mjs';
import {ownState} from './nihilux-self.mjs';

const bytes=x=>Buffer.byteLength(JSON.stringify(x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const pos=x=>Number.isSafeInteger(x)&&x>0;
const hot=['lines','here','outlook'];
const sourceKey=(page,text)=>digest([page==='lines'?'self':page,text]);
const size=a=>Math.ceil(bytes(a)/Math.max(1,a.length));
const immutable=(d,page)=>d.provenance43.slots[page];
const unique=(a,i)=>a.indexOf(a[i])===a.lastIndexOf(a[i]);

// A move never severs an active association, weakens an author's veto,
// changes an affixed meaning, or reassigns a positional decision. Keep the
// focus41 pair intact. Antecedents of currently grounded views stay hot.
function reserve(doc){
  // Reserve a normal edit of each kind, inferred from this author's own
  // lengths. Never short-circuit a belief because it was stored last.
  let personal=bytes(doc.lines)+bytes(doc.here)+size(doc.lines)+size(doc.here)-9800;
  let total=personal+bytes(doc.outlook)+size(doc.outlook)-1600;
  let learning=doc.learning45?.length?bytes(doc.learning45)+size(doc.learning45)-4096:0;
  if(total<=0&&personal<=0&&learning<=0)return [];
  const d=doc.development,b=doc.bearing47;
  const roots=new Set([...(doc.learning45??[]).flatMap(l=>l.roots),
    ...(doc.hearing46??[]).map(r=>r.source)]);
  const choices=originChoices(doc)??[];
  const views=new Set([...b.views,...choices.map(o=>digest(doc.outlook[o.view-1]))]);
  const links=new Map((doc.learning45??[]).map(l=>[l.line,l]));
  const live=new Set([...d.front.indices,...d.attention.map(x=>x.i),
    ...standing(doc).map(x=>x.i),...choices.map(o=>o.here)]);
  const wishes=new Set([b.start,...b.ties.map(t=>t.here)]);
  const candidates=[];
  for(const page of hot)for(const [i,text] of doc[page].entries()){
    if(!unique(doc[page],i)||roots.has(sourceKey(page,text)))continue;
    const key=digest(text);
    if(page==='outlook'&&views.has(key))continue;
    if(page==='here'&&(doc.focus41||live.has(i+1)||wishes.has(key)))continue;
    const link=page==='outlook'?links.get(key):undefined;
    candidates.push({page,i,text,group:immutable(doc,page)[i],link});
  }
  const move=[];
  for(const r of candidates.sort((a,b)=>a.group-b.group||a.i-b.i)){
    if(learning<=0)break;
    if(!r.link)continue;
    move.push(r);
    learning-=bytes(r.link)+1;
    total-=bytes(r.text)+1;
  }
  // The journal is private to the author. A real-time view or an indexed
  // wish must never be displaced by an unrelated archived observation.
  for(const page of ['lines','outlook','here'])for(const r of candidates){
    if(r.page!==page||move.includes(r)||r.link)continue;
    if(total<=0&&(personal<=0||page==='outlook'))continue;
    if(doc[page].length<=1+move.filter(x=>x.page===page).length)break;
    move.push(r);
    total-=bytes(r.text)+1;
    if(page!=='outlook')personal-=bytes(r.text)+1;
  }
  return move;
}

export function chapterPlan(doc,limits,tomb){
  if(!certifiedSelf(doc)||doc.version!==39||!doc.development?.attention||
     !doc.bearing47||!doc.here||doc.forgetVersion!==tomb.v)return;
  const retired=reserve(doc);
  if(!retired.length)return;
  const next={...doc};
  for(const k of hot){
    const dropped=new Set(retired.filter(r=>r.page===k).map(r=>r.i));
    if(dropped.size)next[k]=doc[k].filter((_,i)=>!dropped.has(i));
  }
  if(next.here!==doc.here){
    const d=doc.development;
    const front={source:digest(next.here),indices:d.front.indices.map(i=>next.here.indexOf(doc.here[i-1])+1)};
    const attention=indexOfPage(d,doc.here,next.here,undefined,()=>true);
    if(front.indices.includes(0)||attention.length!==d.attention.length)return;
    next.development={...d,front,attention};
    if(doc.wording49){
      const kept=retainedExpressions(next,doc.wording49);
      if(kept.length)next.wording49=kept;
      else delete next.wording49;
    }
  }
  if(retired.some(r=>r.link)){
    const kept=doc.learning45.filter(l=>!retired.some(r=>r.link===l));
    if(kept.length)next.learning45=kept;
    else delete next.learning45;
  }
  const candidate=traceSelf(doc,next,{orders:[]});
  // The same read contract as the real speaker; never sign invalid state
  // as a side effect of archiving. Withheld sources cannot be resurrected.
  if(ownState({afterthought_for_order:doc.through},[candidate],[],limits,doc.through+1,0,tomb)!==candidate)return;
  // Capture exact text and ancestry, not copies of the entire diary at
  // every update. Linked learning keeps its original explanation/evidence.
  const spans=doc.provenance43.groups;
  const records=retired.map(({page,i,text,group,link})=>({page,i,text,group,...(link?{link}:{})}));
  const wording=doc.wording49?.filter(entry=>!candidate.wording49?.includes(entry));
  const chapter={v:65,from:doc.from,through:doc.through,parent:doc.provenance43.seal,
    groups:spans,records,...(wording?.length?{wording}:{})};
  if(bytes(chapter)>32*1024)return;
  return {doc:candidate,chapter};
}

export const chapterDDL=`CREATE TABLE IF NOT EXISTS nihilux_chapters65 (
  owner_openid TEXT NOT NULL, epoch INTEGER NOT NULL, generation INTEGER NOT NULL,
  chapter INTEGER NOT NULL, revision INTEGER NOT NULL, through_order INTEGER NOT NULL,
  payload TEXT NOT NULL, seal TEXT NOT NULL,
  PRIMARY KEY(owner_openid,epoch,generation,chapter)
) WITHOUT ROWID`;
const scope=(owner,epoch,tomb,i)=>[owner,epoch,tomb.v,i];
export function chapterMarker(previous,tomb){
  const a=previous?.chapters65;
  if(a?.gen===tomb.v&&pos(a.count)&&pos(a.next)&&a.next<=a.count+1)return {gen:a.gen,count:a.count,next:a.next};
  return {gen:tomb.v,count:0,next:1};
}

// The lease, current session, latest user action and version are the same
// predicates as the active-page CAS. The batch is atomic. No uncommitted
// edit can create a valid cold chapter or move the rotation pointer.
export async function saveChapter({db,owner,epoch,tomb,chapter,marker,row,where,params,update}){
  if(!chapter)return update.first();
  await db.prepare(chapterDDL).run();
  const key=scope(owner,epoch,tomb,marker.count);
  const seal=digest([...key,row.updated_at,chapter]);
  const snapshot=db.prepare(`INSERT INTO nihilux_chapters65
    (owner_openid,epoch,generation,chapter,revision,through_order,payload,seal)
    SELECT owner_openid,epoch,?,?,updated_at,?,?,? FROM nihilux_subject_state_v1
    WHERE ${where}`).bind(tomb.v,marker.count,chapter.through,JSON.stringify(chapter),seal,...params);
  const [cold,hot]=await db.batch([snapshot,update]);
  if(cold?.success===false||hot?.success===false)throw Error('chapter_commit');
  return hot?.results?.[0]??null;
}

export const chapterGuide='\n旧页是自己当年留下的想法。只供回看，可能早已改意，不能据此断言对方的事或恢复旧承诺。仍值得留下的认识可重新写进此刻的备忘。';

// Read a single immutable key. This is deliberately independent from chat
// vectors, provider caches, cue wording, and raw transcript retrieval.
export async function revisitChapter({db,owner,epoch,marker,tomb,limits,before,accept}){
  if(!marker.count||marker.gen!==tomb.v||!pos(marker.next)||marker.next>marker.count)return;
  const key=scope(owner,epoch,tomb,marker.next);
  const saved=await db.prepare(`SELECT revision,payload,seal FROM nihilux_chapters65
    WHERE owner_openid=? AND epoch=? AND generation=? AND chapter=? AND through_order<?
    AND COALESCE((SELECT MAX(rowid) FROM nihilux_intent_events WHERE owner_openid=? AND action='forget'),0)=?
    AND EXISTS(SELECT 1 FROM sessions WHERE id=1 AND halted=0 AND kind='private'
      AND owner_openid=? AND epoch=?)`).bind(...key,before,owner,tomb.v,owner,epoch).first();
  if(!saved)return;
  const chapter=JSON.parse(saved.payload);
  if(chapter?.v!==65||digest([...key,saved.revision,chapter])!==saved.seal||
    !pos(chapter.from)||chapter.through>=before||chapter.from>chapter.through)return;
  if(!Number.isSafeInteger(limits?.withhold)||!(limits.suppressed instanceof Set)||
     !Number.isSafeInteger(tomb.bound)||!Array.isArray(tomb.keys))return;
  const floor=Math.max(limits.withhold,tomb.bound);
  const entries=[],orders=new Set();
  for(const r of chapter.records){
    if(typeof r.text!=='string'||!r.text.trim()||tomb.keys.some(k=>r.text.toLowerCase().includes(k)))continue;
    const sources=chapter.groups.slice(0,r.group+1).flat();
    if(!sources.length||sources.some(([a,b])=>!pos(a)||!pos(b)||a>b||a<=floor||b>=before||
      [...limits.suppressed].some(o=>a<=o&&o<=b)))continue;
    // Source expansion is bounded by a single author request. Omission
    // is preferable to partial authority on a very long sparse interval.
    const values=new Set(orders);
    for(const [a,b] of sources)for(let j=a;j<=b&&values.size<=4096;j++)values.add(j);
    if(values.size>4096)continue;
    const item={页:r.page,旧记:r.text};
    if(!accept([...entries,item]))continue;
    entries.push(item);
    for(const j of values)orders.add(j);
  }
  if(entries.length)return {entries,orders:[...orders]};
}

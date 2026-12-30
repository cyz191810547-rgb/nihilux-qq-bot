// A durable outlook, a temporary initiative and a situated revision of
// one's own perspective have different lifetimes. No guesses about the
// current speaker or instructions to the delivery layer are stored here.
import {motivated} from './nihilux-will.mjs';
import {createHash} from 'node:crypto';
const id=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const lines=d=>d.focus41?.lines??d.here??[];
const memory=d=>d.hearing46??[];
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const at=(a,i)=>Number.isSafeInteger(i)&&i>0&&i<=a.length?a[i-1]:undefined;
// Resolve once per page. Ambiguous, missing and erased references all
// stay unresolved, including when two identical notes move together.
function locator(a){
  const slots=new Map();
  if(Array.isArray(a))a.forEach((v,i)=>{
    const key=id(v);
    slots.set(key,slots.has(key)?0:i+1);
  });
  return key=>slots.get(key)??0;
}
const locate=(a,k)=>locator(a)(k);
const ref=(a,i)=>{const x=at(a,i);return x&&locate(a,id(x))?id(x):null};
export const bearingGuide=`
可交 bearing 整页 {"views":[1],"ties":[{"via":1,"here":1,"change":"我为何改了主意"}]}。按旧页从1编号。views 选随身的 outlook，ties 连 listening.prior 的 via 项与 here，简记自己的条件与犹疑。数组可空。另加 start 选下轮想带的旧 here，0 不带，省略看本次 carry，未选不带。省略 bearing 沿用旧选择，start 只管下轮。`;
export const originGuide=`
哪段体会让你有了新愿望或改了主意？也许恰好想反着来。心愿写在 here。若有关，可交 origins 数组，逐项 {"here":新版编号,"view":原outlook编号}，初写按首版。源自这次 weave 则用 {"here":新版编号,"weave":本次第几项}。从1计，同一愿望可列多项重选，view 为0解开。也可以无关。`;

// The author's explanation is a directed link, never inferred from word
// overlap, position or embedding affinity. These identities are private.
// A new motive, or a new basis for the same wording, needs a new choice.
const originBudget=3600;
function anchors(doc,live=motivated(doc)){
  const basis=new Map((doc.learning45??[]).map(l=>[l.line,l]));
  const seen=lines(doc),page=doc.outlook??[];
  const unique=a=>{
    const counts=new Map();
    for(const v of a)counts.set(v,1+(counts.get(v)??0));
    return v=>counts.get(v)===1;
  };
  const original=unique(seen),current=unique(live),single=unique(page);
  const views=page.map(s=>single(s)?id([s,basis.get(id(s))??null]):null);
  const wishes=seen.map((s,i)=>live[i]&&original(s)&&current(live[i])?id([s,live[i]]):null);
  return {views,wishes};
}
function applicable({views,wishes},o){
  return !!o?.view&&!!o.source&&views.includes(o.view)&&wishes.includes(o.source);
}
export function retainedOrigins(doc,rows){
  if(!doc.development?.attention||!rows?.length)return [];
  const index=anchors(doc);
  return rows.filter(o=>applicable(index,o));
}
export function validOrigins(doc){
  const rows=doc.origins61;
  if(rows===undefined)return true;
  const slots=doc.provenance43?.slots?.origins61;
  return doc.version===39&&Array.isArray(rows)&&rows.length>0&&bytes(rows)<=originBudget&&
    Array.isArray(slots)&&slots.length===rows.length&&slots.every(i=>Number.isSafeInteger(i)&&i>=0&&i<doc.provenance43.groups.length)&&
    rows.every(o=>exact(o,['view','source'])&&typeof o.source==='string'&&typeof o.view==='string')&&
    distinct(rows.map(o=>o.source+o.view))&&
    retainedOrigins(doc,rows).length===rows.length;
}
export function originChoices(doc,live){
  if(!doc?.origins61?.length||!doc.development?.attention)return;
  const a=anchors(doc,live);
  return doc.origins61.filter(o=>applicable(a,o)).map(o=>({
    here:a.wishes.indexOf(o.source)+1,view:a.views.indexOf(o.view)+1
  })).sort((a,b)=>a.here-b.here||a.view-b.view);
}
function activeOrigins(doc,bearing,live){
  const map=new Map();
  for(const {here,view} of originChoices(doc,live)??[]){
    const position=bearing?bearing.views.indexOf(view)+1:view;
    if(!position)continue;
    if(!map.has(position))map.set(position,[]);
    map.get(position).push(here);
  }
  return map;
}
export function reviseOrigins(doc,next,raw,change,open,willOpen){
  const proposals=open&&Array.isArray(raw.origins)?raw.origins:[];
  if(!doc.origins61&&!proposals.length)return next;
  let entries=retainedOrigins(next,doc.origins61);
  if(proposals.length&&next.version===39&&next.development?.attention){
    const live=motivated(next),a=anchors(next,live);
    const here=lines(next),page=doc.outlook?.length?doc.outlook:change?[]:raw.outlook??[];
    const edits=new Map();
    for(const e of proposals){
      const source=at(a.wishes,e?.here);
      if(!source)continue;
      if(!edits.has(source))edits.set(source,new Set());
      const pending=edits.get(source);
      if(exact(e,['here','view'])&&e.view===0){pending.add(null);continue}
      const wish=at(here,e.here),now=at(live,e.here);
      if(wish!==now&&!willOpen)continue;
      // A rejected simultaneous correction must not be reinterpreted as
      // an explanation of the old motive.
      if(Array.isArray(raw.will)&&raw.will.some(r=>typeof r?.about==='string'&&wish.includes(r.about.trim())&&
         (r.now===true?wish:r.now)!==now))continue;
      let i;
      if(exact(e,['here','weave'])){
        const line=change?.admitted?.get(e.weave);
        if(!line||!next.learning45?.some(l=>l.line===line))continue;
        i=next.outlook.findIndex(s=>id(s)===line);
      }else if(exact(e,['here','view'])){
        const old=at(page,e.view);
        if(!old||page.indexOf(old)!==page.lastIndexOf(old))continue;
        i=next.outlook.indexOf(old);
      }
      if(a.views[i])pending.add(a.views[i]);
    }
    for(const [source,claims] of edits){
      // No arbitrary winner between an explicit release and a new link.
      if(!claims.size||claims.has(null)&&claims.size>1)continue;
      const other=entries.filter(o=>o.source!==source);
      if(claims.has(null)){entries=other;continue}
      if(entries.length-other.length===claims.size&&entries.every(o=>o.source!==source||claims.has(o.view)))continue;
      const proposed=[...other,...[...claims].map(view=>({view,source}))];
      if(bytes(proposed)<=originBudget)entries=proposed;
    }
  }
  if(JSON.stringify(entries)===JSON.stringify(next.origins61??[]))return next;
  const {origins61,...rest}=next;
  return entries.length?{...rest,origins61:entries}:rest;
}

export function asNumbers(doc){
  const b=doc.bearing47;
  if(!b)return;
  const view=locator(doc.outlook),here=locator(lines(doc)),heard=locator(memory(doc));
  return {views:b.views.map(view),
    start:b.start&&b.after===doc.through?here(b.start):0,
    ties:b.ties.map(t=>({via:heard(t.via),here:here(t.here),change:t.change}))};
}
export function bearingRoom(doc,room){
  if(!doc.development?.attention)return room;
  room??={info:{},refs:new Map()};
  room.info.bearing=asNumbers(doc)??null;
  return room;
}
// Reordering preserves meaning. Rewritten, duplicated or forgotten
// premises cannot pass their authority to the new occupant of a slot.
function surviving(doc,b){
  const view=locator(doc.outlook),here=locator(lines(doc)),heard=locator(memory(doc));
  return {...b,views:b.views.filter(view),
    start:b.start&&here(b.start)?b.start:null,
    ties:b.ties.filter(t=>here(t.here)&&heard(t.via))};
}
const distinct=a=>new Set(a).size===a.length;
export function validBearing(doc,ok){
  const b=doc.bearing47;
  if(b===undefined)return true;
  return doc.version===39&&!!doc.development?.attention&&exact(b,['views','start','after','ties'])
    &&Number.isSafeInteger(b.after)&&b.after>0&&b.after<=doc.through
    &&Array.isArray(b.views)&&distinct(b.views)&&Array.isArray(b.ties)&&bytes(b)<=2600
    &&b.ties.every(t=>exact(t,['via','here','change'])&&typeof t.change==='string'
      &&ok(t.change)&&bytes(t.change)<=240)&&distinct(b.ties.map(t=>t.here))
    &&JSON.stringify(surviving(doc,b))===JSON.stringify(b);
}
export function chosenViews(doc,b=asNumbers(doc)){
  return b?b.views.map(i=>doc.outlook[i-1]).filter(Boolean):doc.outlook;
}
// An optional, author-made rendering of the selected outlook. The
// original remains authoritative for all private learning and recall.
// The writer saw the entire set, so a change in ANY selection invalidates
// the whole rendering. A projection can never widen an empty selection.
export const outlookSource=doc=>id(chosenViews(doc));
export function speakingViews(doc,b=asNumbers(doc)){
  const v=chosenViews(doc,b);
  return doc.meaning49?.source===id(v)&&doc.meaning49.lines?.length===v.length?doc.meaning49.lines:v;
}
// Only a change in how the speaker reads a note. Recall, motive
// selection and the author's own subsequent revisions use original text.
export function expressionSources(doc,live=motivated(doc),bearing=asNumbers(doc)){
  const before=lines(doc),candidates=[];
  if(!doc.development?.attention)return [];
  for(const [index,t] of (bearing?.ties??[]).entries()){
    const i=t.here-1;
    if(live[i]&&live[i]===before[i])candidates.push({
      key:id(['tie',doc.bearing47.ties[index]]),value:t.change,i,relation:true});
  }
  for(const [i,value] of live.entries()){
    if(value)candidates.push({key:id(['wish',before[i],value]),value,i,relation:false});
  }
  const counts=new Map();
  for(const {value} of candidates)counts.set(value,(counts.get(value)||0)+1);
  return candidates.filter(x=>counts.get(x.value)===1);
}
export function retainedExpressions(doc,entries){
  if(!entries?.length)return [];
  const active=new Set(expressionSources(doc).map(x=>x.key));
  return entries.filter(e=>active.has(e.source));
}
export function speakerWording(doc,live,bearing){
  if(!doc.wording49?.length)return;
  const table=new Map(doc.wording49.map(entry=>[entry.source,entry.text]));
  const wishes=[],ties=[];
  for(const {key,i,relation} of expressionSources(doc,live,bearing)){
    if(table.has(key))(relation?ties:wishes)[i]=table.get(key);
  }
  return {wishes,ties};
}
// A short-lived join on an admitted revision, never a second store. Only
// an unchanged, live wish can carry its author-linked interpretation.
// The original and replacement stay distinct even when their meaning is
// similar. No diary, forecast, reading about the other person or private
// rationale is included. Build anew after each author edit or withdrawal.
export function speakerPage(doc,here=lines(doc)){
  const live=doc.will48?motivated(doc):here;
  const bearing=asNumbers(doc);
  const view=doc.version===39?speakingViews(doc,bearing):[];
  const wording=speakerWording(doc,live,bearing);
  const ties=new Map();
  for(const t of bearing?.ties??[]){
    const i=t.here-1;
    if(!t.via||!live[i]||live[i]!==here[i])continue;
    ties.set(t.here,{original:t.change,text:wording?.ties[i]??t.change});
  }
  return {live,bearing,view,wording,ties,origins:activeOrigins(doc,bearing,live)};
}
export function pendingExpressions(doc){
  const done=new Set(doc.wording49?.map(x=>x.source));
  const pending=expressionSources(doc).filter(t=>!done.has(t.key));
  // Keep independently triggered associations apart from the interests.
  return pending.filter(x=>x.relation===pending[0].relation).slice(0,7);
}
export function retainMeaning(prior,next){
  if(prior.wording49){
    const kept=retainedExpressions(next,prior.wording49);
    if(kept.length!==prior.wording49.length||next.wording49!==prior.wording49){
      const {wording49,...rest}=next;
      next=kept.length?{...rest,wording49:kept}:rest;
    }
  }
  const m=prior.meaning49;
  if(!m)return next;
  if(next.version===39&&m.source===outlookSource(next))return next.meaning49===m?next:{...next,meaning49:m};
  if(!next.meaning49)return next;
  const {meaning49,...rest}=next;
  return rest;
}
function read(doc,raw,through,ok){
  if(!exact(raw,['views','start','ties'])||!Array.isArray(raw.views)||!Array.isArray(raw.ties))return;
  const views=raw.views.map(i=>ref(doc.outlook,i)),start=raw.start===0?null:ref(lines(doc),raw.start);
  if(views.some(v=>!v)||(!start&&raw.start!==0))return;
  const ties=[];
  for(const t of raw.ties){
    if(!exact(t,['via','here','change'])||typeof t.change!=='string'||!ok(t.change))return;
    const via=ref(memory(doc),t.via),here=ref(lines(doc),t.here);
    if(!via||!here)return;
    ties.push({via,here,change:t.change});
  }
  const b={views,start,after:through,ties};
  if(validBearing({...doc,through,bearing47:b},ok))return b;
}
// Only the authoring transaction may identify a successor. The raw JSON
// cannot supply this map. Re-check uniqueness against the final page
// after source reconciliation, deletions and reordering.
const successors=new WeakMap();
export function bindViewEdits(doc,raw,change,amended){
  if(!Array.isArray(raw.outlook)||!Array.isArray(doc.outlook))return;
  const edits=new Map(),old=doc.outlook;
  function remember(i,value){
    if(!i||typeof value!=='string'||old.includes(value))return;
    const key=ref(old,i);
    if(key)edits.set(key,id(value));
  }
  if(change){
    // Only accepted in-place weave replacements have both an old
    // identity and a freshly validated source link. Appends have none.
    const accepted=new Set(change.links.map(l=>l.line));
    // The author can keep a revision private even when its predecessor
    // was selected. A rejected proposal with the same text has no vote.
    for(const [i,key] of change.admitted??[])
      if(raw.weave?.[i-1]?.present===false)accepted.delete(key);
    old.forEach((v,j)=>{
      if(change.page[j]!==v&&accepted.has(id(change.page[j])))remember(j+1,change.page[j]);
    });
  }else if(amended){
    for(const {i,text} of amended)remember(i,text);
  }else{
    // Older authors sent whole pages. Only an unambiguous one-for-one
    // substitution is backwards compatible. Never infer by array slot.
    const page=raw.outlook;
    if(page.length===old.length&&distinct(old)&&distinct(page)){
      const removed=old.filter(v=>!page.includes(v)),added=page.filter(v=>!old.includes(v));
      if(removed.length===1&&added.length===1)remember(old.indexOf(removed[0])+1,added[0]);
    }
  }
  if(edits.size)successors.set(raw,edits);
}
export function reviseBearing(doc,draft,raw,room,through,ok){
  if(!draft?.development?.attention||draft.version!==39)return draft;
  // Only an accepted choice on the finished page can name a new wish.
  // An explicit old-page start (even 0) always wins in this transaction.
  const d=draft.development;
  const carry=Array.isArray(raw.carry)&&d.initiatedAt===through&&
    JSON.stringify(raw.carry)===JSON.stringify(d.front.indices)?raw.carry:null;
  const delegated=exact(raw.bearing,['views','ties']);
  const proposed=raw.bearing&&room?.info&&Object.hasOwn(room.info,'bearing')?
    read(doc,delegated?{...raw.bearing,start:0}:raw.bearing,through,ok):null;
  const b=proposed||doc.bearing47;
  if(!b)return draft;
  const edits=successors.get(raw);
  const carried=edits?{...b,views:b.views.map(key=>edits.get(key)??key)}:b;
  const kept=surviving(draft,carried);
  // A later quiet choice can occur at exactly the same event cursor.
  // Keep the old views and ties without reviving its previous initiative.
  if(carry&&(proposed?delegated:raw.bearing==null&&kept.after===through))
    kept.start=carry.length===1?ref(lines(draft),carry[0]):null;
  if(JSON.stringify(kept)===JSON.stringify(draft.bearing47))return draft;
  return {...draft,bearing47:kept};
}

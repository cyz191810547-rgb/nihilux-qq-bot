// Private provenance. Only server-side order numbers, never references
// chosen by the model. Nothing here goes into an author or speaker prompt.
import {validWill} from './nihilux-will.mjs';
import {validBearing,asNumbers,outlookSource,retainedExpressions,retainedOrigins} from './nihilux-bearing.mjs';
import {remaining} from './nihilux-hearing.mjs';
import {retainedLinks} from './nihilux-internalization.mjs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const pos=n=>Number.isSafeInteger(n)&&n>0;
const span=e=>pos(e?.from)&&pos(e.through)&&e.from<=e.through;
const normalized=s=>s.normalize('NFKC').replace(/[\p{Cf}\s]/gu,'').toLowerCase();
const strings=(v,match)=>typeof v==='string'?match(v):
  v&&typeof v==='object'&&Object.entries(v).some(([k,x])=>!['evidence','view','id','source','kind','intent_id','ref','digest'].includes(k)&&strings(x,match));
const sections=['lines','here','outlook'];
const scope=e=>[[e.from,e.through]];
const contains=(ranges,n)=>ranges.some(([a,b])=>n>=a&&n<=b);
function union(ranges){
  const out=[];
  for(const [a,b] of [...ranges].sort((x,y)=>x[0]-y[0])){
    const last=out.at(-1);
    if(last&&a<=last[1]+1)last[1]=Math.max(last[1],b);
    else out.push([a,b]);
  }
  return out;
}

// A write sees the prior page in full. New material can depend on anything
// it saw, even when paraphrased. Unchanged entries keep their original
// provenance across reordering. A later edit cannot taint earlier entries.
// All items from a single unpartitioned inference share one source set.
function units(doc){
  const d=doc.development;
  return {
    lines:doc.lines,here:(doc.here??[]).map((line,i)=>[line,doc.focus41?.lines[i]??null]),
    outlook:doc.outlook??[],pending:d?.pending?[d.pending]:[],last:d?.last?[d.last]:[],
    history:d?.history??[],agenda:d?.agenda??[],attention:d?.attention??[],
    ...(d?.decisions?{decisions:d.decisions}:{}),
    ...(doc.will48?{will48:doc.will48}:{}),
    ...(doc.wording49?{wording49:doc.wording49}:{}),
    ...(doc.meaning49?{meaning49:[doc.meaning49]}:{}),
    ...(doc.bearing47?{bearing47:[doc.bearing47]}:{}),
    ...(doc.hearing46?{hearing46:doc.hearing46}:{}),
    ...(doc.origins61?{origins61:doc.origins61}:{}),
    ...(doc.thread61!==undefined?{thread61:[doc.thread61]}:{}),
    ...(doc.regard65!==undefined?{regard65:[doc.regard65]}:{}),
    ...(doc.horizon62!==undefined?{horizon62:[doc.horizon62]}:{}),
    ...(doc.learning45?{learning45:doc.learning45}:{})
  };
}
function legacy(doc){
  const slots=Object.fromEntries(Object.entries(units(doc)).map(([k,list])=>[k,list.map(()=>0)]));
  return {groups:[scope(doc)],slots};
}
// A separate binding for the limited route lets it validate and narrow
// outlook without ever selecting the diary, interests or attention cues.
// These checksums detect stale or damaged projections, not hostile DB writes.
const outlookSeal=(d,g,s,c,p)=>hash(['outlook43',d.from,d.through,d.forgetVersion,d.outlook,g,s,c,...(p===undefined?[]:[p])]);
function signed(doc,groups,slots,cleared=doc.provenance43?.cleared??0){
  const {provenance43:_,...body}=doc;
  const proof={groups,slots,cleared};
  if(slots.outlook.length||body.regard65){
    const rendering=body.meaning49;
    let pick=body.bearing47?{views:asNumbers(body).views,slot:slots.bearing47[0]}:undefined;
    // The detached reader can verify the same display without being
    // granted access to any additional field in the private document.
    if(rendering&&rendering.source===outlookSource(body)){
      const views=pick?.views??slots.outlook.map((_,i)=>i+1);
      pick={views,slot:Math.max(pick?.slot??0,slots.meaning49[0],...views.map(i=>slots.outlook[i-1])),rendering};
    }
    if(pick){
      // Only transmit a positional distinction on the views already
      // selected by the author. No episode IDs or hidden alternatives.
      const contextual=new Set((body.learning45??[]).map(x=>x.line));
      const conditional=pick.views.flatMap((i,k)=>contextual.has(hash(body.outlook[i-1]))?[k+1]:[]);
      if(conditional.length)pick.conditional=conditional;
      // Prove the older, shorter selection to the detached reader too.
      // Each slot covers both the choice and all of its renderings.
      const prior=[];
      for(let n=1;n<pick.views.length;n++){
        const b=body.bearing47?slots.prefix47?.at(-n):0,m=pick.rendering?slots.prefix49?.at(-n):0;
        if(b===undefined||m===undefined)break;
        prior.push(Math.max(b,m,...pick.views.slice(0,-n).map(i=>slots.outlook[i-1])));
      }
      if(prior.length)pick.prior=prior;
    }
    // The detached reader verifies just the authored general view and its
    // dependency boundary. No diary, motive, retrospective question or example.
    const stance=slots.regard65?.[0];
    const ids=slots.outlook,spans=groups.slice(0,Math.max(...ids,pick?.slot??0,stance??0)+1);
    proof.view={groups:spans,slots:ids,cleared,...(pick?{pick}:{}),seal:outlookSeal(body,spans,ids,cleared,pick)};
  }
  if(body.regard65!==undefined){
    const v=proof.view,slot=slots.regard65[0];
    v.regard={slot,digest:hash(['regard65',v.seal,slot,body.regard65])};
  }
  proof.seal=hash([body,groups,slots,cleared,proof.view]);
  return {...body,provenance43:proof};
}
const admittedForecast=new WeakSet();
function validForecast(e){
  if(e?.kind!=='possibility'||!span(e)||!e.provenance43)return false;
  const {provenance43:{cleared,seal},...body}=e;
  return Number.isSafeInteger(cleared)&&cleared>=0&&seal===hash(['forecast43',body,cleared]);
}
function clearForecast(e,tomb){
  const {provenance43:_,...body}={...e,forgetVersion:tomb.v};
  return {...body,provenance43:{cleared:tomb.bound,seal:hash(['forecast43',body,tomb.bound])}};
}
export function readablePossibility(e,limits,tomb){
  if(!e?.provenance43)return e;
  if(!validForecast(e)||e.forgetVersion!==tomb.v||!Number.isSafeInteger(tomb.bound)
      ||e.from<=tomb.bound&&e.provenance43.cleared<tomb.bound||!(e.from>limits.withhold)
      ||[...limits.suppressed].some(n=>n>=e.from&&n<=e.through))return;
  admittedForecast.add(e);
  return e;
}
export function certifiedSelf(doc){
  if(doc?.kind==='possibility')return admittedForecast.has(doc)&&validForecast(doc);
  if(doc?.kind!=='self'||!span(doc)||!doc.provenance43)return false;
  const {provenance43:{groups,slots,cleared,seal,view},...body}=doc;
  return Array.isArray(groups)&&groups.length>0&&!!slots&&Number.isSafeInteger(cleared)&&cleared>=0
    &&seal===hash([body,groups,slots,cleared,view]);
}
export function readableOutlook(page,view,limits,tomb){
  if(view==null)return page.regard65===undefined?page:null;
  const {groups,slots,cleared,seal,pick}=view;
  const personal=page.regard65!==undefined;
  const mark=view.regard;
  if(personal!==!!mark||personal&&(!Number.isInteger(mark.slot)||mark.slot<0||
      mark.slot>=groups?.length||mark.digest!==hash(['regard65',seal,mark.slot,page.regard65])))return null;
  const bind=chosen=>({...legacy(page).slots,outlook:chosen,...(personal?{regard65:[mark.slot]}:{})});
  let chosen=slots;
  if(!Array.isArray(page.outlook)||!Array.isArray(slots)||page.outlook.length!==slots.length
      ||!Array.isArray(groups)||seal!==outlookSeal(page,groups,slots,cleared,pick))return null;
  // The narrow reader receives only an attested subset and its ancestry.
  // It never needs the start, ties, history, cues or private comparison.
  if(pick!==undefined){
    if(!Array.isArray(pick?.views)||(!pick.views.length&&!personal)||!Number.isInteger(pick.slot)||pick.slot<0||pick.slot>=groups.length
      ||!pick.views.every(i=>pos(i)&&i<=slots.length))return null;
    page={...page,outlook:pick.views.map(i=>page.outlook[i-1])};
    let end=pick.views.length,slot=pick.slot;
    if(pick.prior&&limits?.suppressed instanceof Set){
      const stop=groups.findIndex(hiddenSource(limits));
      for(const prior of pick.prior){
        if(stop<0||slot<stop)break;
        slot=prior;
        end--;
      }
    }
    chosen=pick.views.slice(0,end).map(i=>Math.max(slot,slots[i-1]));
    if(pick.rendering){
      const {source,lines}=pick.rendering;
      if(source!==hash(page.outlook)||!Array.isArray(lines)||lines.length!==page.outlook.length)return null;
      // Check withdrawals against BOTH forms. An erased parent must
      // also remove its derived wording even if the words have changed.
      page={...page,outlook:page.outlook.slice(0,end)};
      const prior=bind(chosen);
      const check=readableSelf(signed(page,groups,prior,cleared),limits,tomb);
      if(!check||check.outlook.length!==end)return null;
      page={...page,outlook:lines};
    }
    if(end!==page.outlook.length)page={...page,outlook:page.outlook.slice(0,end)};
  }
  const proof=bind(chosen);
  return readableSelf(signed(page,groups,proof,cleared),limits,tomb);
}
function compact(doc,groups,slots){
  // Merge writes no longer represented by a surviving entry into the
  // next surviving descendant. This bounds the graph by the live page.
  const used=[...new Set(Object.values(slots).flat())].sort((a,b)=>a-b);
  if(!used.length)return signed(doc,[scope(doc)],slots);
  const merged=[],index=new Map();
  let start=0;
  for(const n of used){
    index.set(n,merged.length);
    const ranges=union(groups.slice(start,n+1).flat());
    merged.push(ranges);
    start=n+1;
  }
  const mapped=Object.fromEntries(Object.entries(slots).map(([k,a])=>[k,a.map(i=>index.get(i))]));
  // Bound long-lived sparse histories. Widening a source set may withhold
  // more in an ambiguous case, but never admits a withdrawn source.
  if(JSON.stringify(merged).length>8192){
    for(let i=0;i<merged.length;i++)if(merged[i].length>1)
      merged[i]=[[merged[i][0][0],merged[i].at(-1)[1]]];
  }
  const bounds=union(merged.flat());
  if(!bounds.length)return signed(doc,[scope(doc)],legacy(doc).slots);
  return signed({...doc,from:bounds[0][0]},merged,mapped);
}
export function traceSelf(previous,next,{orders,appendOnly=false}={}){
  if(!next||next===previous||next.kind!=='self')return next;
  if(!span(next))throw Error('invalid_document');
  const old=previous?.kind==='self'?previous:null;
  if(old?.provenance43&&!certifiedSelf(old))throw Error('invalid_document');
  const prior=old?units(old):{},proof=old?(old.provenance43??legacy(old)):{groups:[],slots:{}};
  const slots={};
  const n=proof.groups.length,source=n&&orders?.length===0?n-1:n;
  for(const [k,list] of Object.entries(units(next))){
    const saved=new Map();
    for(const [i,x] of (prior[k]??[]).entries()){
      // A duplicated line cannot shed its more recent ancestry by moving.
      const key=JSON.stringify(x);
      saved.set(key,Math.max(saved.get(key)??0,proof.slots[k]?.[i]??0));
    }
    slots[k]=list.map(x=>saved.get(JSON.stringify(x))??source);
  }
  // A much older wish can be chosen because of a newer encounter. Keep
  // the provenance of that choice separate from the text of the wish.
  // Reordering the underlying page alone doesn't renew the choice.
  if(old&&next.development?.attention&&next.development.front.indices.length){
    const selection=d=>d.development?.front.indices.map(i=>(d.focus41?.lines??d.here)[i-1]);
    if(next.development.initiatedAt!==old.development?.initiatedAt||
       JSON.stringify(selection(next))!==JSON.stringify(selection(old)))slots.initiative60=[source];
    else if(proof.slots.initiative60)slots.initiative60=proof.slots.initiative60;
  }
  // A retrospective may extend a previously selected and rendered page
  // by one view. Keep the signed source slots of each intact prefix, not
  // a duplicate of any words. Replacing a selection or rendering ends
  // this append-only ancestry. A withdrawal must not expose all the
  // outlooks that the old author had explicitly left out.
  for(const [k,base] of [['bearing47','prefix47'],['meaning49','prefix49']]){
    if(!old?.[k]||!next[k])continue;
    const earlier=proof.slots[base]??[];
    if(slots[k][0]===proof.slots[k][0]){
      if(earlier.length)slots[base]=earlier;
    }else if(appendOnly)slots[base]=[...earlier,proof.slots[k][0]];
  }
  // A later rewrite may supersede a restricted selection. Remember only
  // that a restriction existed, never the text or a guessed replacement.
  // A verified append already has a reversible, signed prefix.
  if(old?.bearing47&&next.bearing47){
    const floor=proof.slots.restricted60?.[0]??proof.slots.prefix47?.[0]??proof.slots.bearing47[0];
    if(proof.slots.restricted60||(!appendOnly&&slots.bearing47[0]!==proof.slots.bearing47[0]
        &&old.bearing47.views.length<old.outlook.length))slots.restricted60=[floor];
  }
  const extra=Array.isArray(orders)&&(orders.length||old)&&orders.every(x=>pos(x)&&x>=next.from&&x<=next.through)
    ?union(orders.map(x=>[x,x])):scope(next);
  return compact({...next,provenance43:proof},[...proof.groups,extra],slots);
}

function cut(doc,proof,limit){
  if(limit<1)return null;
  if(limit>=proof.groups.length)return doc;
  const out={...doc},kept={},map=new Map();
  for(const [k,list] of Object.entries(proof.slots))kept[k]=list.filter(n=>n<limit);
  const keep=k=>(_,i)=>proof.slots[k][i]<limit;
  for(const k of sections)if(Array.isArray(doc[k]))out[k]=doc[k].filter(keep(k));
  for(const [i,n] of proof.slots.here.entries())if(n<limit)map.set(i+1,map.size+1);
  if(doc.focus41){
    if(out.here?.length)out.focus41={source:hash(out.here),lines:doc.focus41.lines.filter(keep('here'))};
    else delete out.focus41;
  }
  if(doc.development){
    const old=doc.development;
    const front={source:hash(out.focus41?.lines??out.here??[]),
      indices:old.front.indices.filter(i=>map.has(i)).map(i=>map.get(i))};
    if(kept.initiative60&&!kept.initiative60.length){
      front.indices=[];
      delete kept.initiative60;
    }
    const d=out.development={...old,front};
    for(const k of ['pending','last'])if(!kept[k].length)d[k]=null;
    for(const k of ['history','agenda','decisions'])if(old[k])d[k]=old[k].filter(keep(k));
    if(old.attention&&(kept.here.length!==proof.slots.here.length||kept.attention.length!==old.attention.length)){
      d.attention=[];kept.attention=[];
    }
  }
  if(doc.hearing46){
    const rows=doc.hearing46.filter(keep('hearing46'));
    const surviving=remaining(out,rows);
    kept.hearing46=kept.hearing46.filter((_,i)=>surviving.includes(rows[i]));
    if(surviving.length)out.hearing46=surviving;
    else {delete out.hearing46;delete kept.hearing46}
  }
  // A later unrelated withdrawal cannot undo an earlier decision.
  // A choice which depended on a removed source cannot be rebound.
  for(const [k,base] of [['bearing47','prefix47'],['meaning49','prefix49']]){
    if(!kept[base])continue;
    if(!kept[k].length&&kept[base].length){
      const missing=1+proof.slots[base].length-kept[base].length;
      if(k==='bearing47')out[k]={...doc[k],views:doc[k].views.slice(0,-missing)};
      else out[k]={source:outlookSource(out),lines:doc[k].lines.slice(0,-missing)};
      kept[k]=[kept[base].pop()];
    }
    if(!kept[base].length)delete kept[base];
  }
  if(doc.bearing47&&(!kept.bearing47.length||!validBearing(out,()=>true))){
    delete out.bearing47;delete kept.bearing47;delete kept.prefix47;
    // Losing the new selection cannot authorize displaying the whole
    // private page. Keep it available to the author for a fresh choice.
    if(kept.restricted60?.length&&out.development?.attention){
      out.bearing47={views:[],start:null,after:out.through,ties:[]};
      kept.bearing47=[kept.restricted60[0]];
    }
  }
  if(!out.bearing47||!kept.restricted60?.length)delete kept.restricted60;
  if(doc.meaning49&&(!kept.meaning49.length||outlookSource(out)!==out.meaning49.source)){
    delete out.meaning49;delete kept.meaning49;delete kept.prefix49;
  }
  if(doc.will48){
    out.will48=doc.will48.filter(keep('will48'));
    if(!out.will48.length){delete out.will48;delete kept.will48}
    else if(!validWill(out,()=>true))return null;
  }
  if(doc.wording49){
    const candidates=doc.wording49.filter(keep('wording49'));
    const valid=retainedExpressions(out,candidates);
    kept.wording49=kept.wording49.filter((_,i)=>valid.includes(candidates[i]));
    if(valid.length)out.wording49=valid;
    else {delete out.wording49;delete kept.wording49}
  }
  if(doc.learning45){
    const links=doc.learning45.filter(keep('learning45'));
    if(links.length){
      out.learning45=links;
      if(retainedLinks(out).length!==links.length)return null;
    }else {delete out.learning45;delete kept.learning45}
  }
  if(doc.origins61){
    const candidates=doc.origins61.filter(keep('origins61'));
    const valid=retainedOrigins(out,candidates);
    kept.origins61=kept.origins61.filter((_,i)=>valid.includes(candidates[i]));
    if(valid.length)out.origins61=valid;
    else {delete out.origins61;delete kept.origins61}
  }
  if(doc.thread61!==undefined&&!kept.thread61.length){delete out.thread61;delete kept.thread61}
  if(doc.regard65!==undefined&&!kept.regard65.length){delete out.regard65;delete kept.regard65}
  if(doc.horizon62!==undefined&&!kept.horizon62.length){delete out.horizon62;delete kept.horizon62}
  if(!sections.some(k=>out[k]?.length)&&!out.thread61&&!out.horizon62&&!out.regard65)return null;
  return compact(out,proof.groups.slice(0,limit),kept);
}
// Roll back only a complete, uninterrupted series of retrospective
// appends. This is not a general undo operation. Every growth step must
// have seen exactly the same exchanges, including uncited inputs.
export function reviewPrefix57(doc,count,seen){
  if(!certifiedSelf(doc)||!pos(count))return;
  const proof=doc.provenance43,{groups,slots}=proof,start=groups.length-count;
  const spans=JSON.stringify(union(seen.flatMap(t=>t.orders.map(n=>[n,n]))));
  if(start<1||!slots.prefix47||slots.prefix47.length<count
      ||slots.bearing47?.[0]!==groups.length-1
      ||JSON.stringify(groups[start-1])===spans)return;
  for(let i=-count;i<0;i++){
    const slot=groups.length+i;
    if(slots.outlook.at(i)!==slot||slots.learning45?.at(i)!==slot
       ||JSON.stringify(groups[slot])!==spans||!doc.learning45?.at(i)?.contrast
       ||doc.learning45.at(i).line!==doc.bearing47?.views?.at(i))return;
  }
  // No later choice, forecast, or other independently authored item
  // may be removed as collateral of a replacement.
  for(const [key,values] of Object.entries(slots)){
    if(!['outlook','learning45','bearing47','prefix47','meaning49','prefix49'].includes(key)
       &&values.some(n=>n>=start))return;
  }
  return cut(doc,proof,start);
}
function firstHit(doc,proof,match,hidden){
  let stop=proof.groups.findIndex(hidden);
  if(stop<0)stop=proof.groups.length;
  if(match)for(const [k,list] of Object.entries(units(doc))){
    for(const [i,v] of list.entries())if(strings(v,match))stop=Math.min(stop,proof.slots[k][i]);
  }
  return stop;
}
// Validate before filtering. Missing metadata on an old page never turns a
// partially suppressed legacy interval into an independently readable line.
const hiddenSource=limits=>ranges=>ranges.some(([a])=>a<=limits.withhold)||
  [...limits.suppressed].some(n=>contains(ranges,n));
export function readableSelf(doc,limits,tomb){
  if(!doc||doc.forgetVersion!==tomb.v)return null;
  if(!doc.provenance43)return doc;
  if(!certifiedSelf(doc)||!Number.isSafeInteger(limits?.withhold)||limits.withhold<0
      ||!(limits.suppressed instanceof Set)||!Number.isSafeInteger(tomb.bound)||tomb.bound<0)return null;
  if(doc.from<=tomb.bound&&doc.provenance43.cleared<tomb.bound)return null;
  const keys=tomb.keys?.map(normalized).filter(Boolean);
  const match=keys?.length?s=>keys.some(k=>normalized(s).includes(k)):null;
  return cut(doc,doc.provenance43,firstHit(doc,doc.provenance43,match,hiddenSource(limits)));
}

// A retraction can be the only input in a review window. Persist its
// effect even then, without a model call or moving a stale cursor.
export function pruneWithdrawn(entries,row,limits){
  if(!limits.withhold&&!limits.suppressed?.size)return entries;
  const hidden=ranges=>ranges.some(([a])=>a<=limits.withhold)||
    [...limits.suppressed].some(n=>contains(ranges,n));
  let changed=false;
  const kept=[];
  for(const e of entries){
    if(e?.kind==='self'&&certifiedSelf(e)){
      const proof=e.provenance43;
      const next=cut(e,proof,firstHit(e,proof,null,hidden));
      if(next)kept.push(next);
      if(next!==e)changed=true;
    }else if(hidden(extraRanges(e,row)))changed=true;
    else kept.push(e);
  }
  return changed?kept:entries;
}

// Only a deletion does this look-up. The owner is fixed, ranges are merged
// and the nested joins use event keys. No transcript leaves the database.
// Include the separate physical delivery when a task kept only a draft.
export async function matchingSources(db,owner,epoch,ranges,keyword){
  const bounds=union(ranges);
  if(!bounds.length)return new Set();
  const q=await db.prepare(`WITH bounds AS (
      SELECT json_extract(value,'$[0]') lo,json_extract(value,'$[1]') hi FROM json_each(?)
    ), request AS (SELECT ? owner,? epoch,lower(?) term)
    SELECT DISTINCT e.rowid AS seq FROM request r CROSS JOIN bounds b
    CROSS JOIN events e ON e.owner_openid=r.owner AND e.rowid BETWEEN b.lo AND b.hi
    LEFT JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=r.owner AND i.epoch=r.epoch
    LEFT JOIN tasks t ON t.event_key=e.event_key AND t.owner_openid=r.owner AND t.epoch=r.epoch
    WHERE instr(lower(i.user_text),r.term)>0 OR instr(lower(i.raw_text),r.term)>0
       OR instr(lower(t.input_text),r.term)>0 OR instr(lower(t.output_text),r.term)>0
       OR EXISTS (SELECT 1 FROM chat_deliveries d WHERE d.event_key=e.event_key
          AND d.owner_openid=r.owner AND d.epoch=r.epoch AND instr(lower(d.content),r.term)>0)`)
    .bind(JSON.stringify(bounds),owner,epoch,keyword).all();
  if(q?.success===false||!Array.isArray(q?.results))throw Error('forget_source_unknown');
  return new Set(q.results.map(x=>x.seq));
}
function extraRanges(entry,row){
  if(span(entry))return scope(entry);
  // Opaque pre-document moments were authored in a batch. The pointer
  // identifies the quoted turn, not every turn which influenced the choice.
  if(entry?.kind==='moment'&&pos(row.afterthought_for_order))return [[1,row.afterthought_for_order]];
  const orders=[];
  function visit(o){
    if(!o||typeof o!=='object')return;
    for(const [k,v] of Object.entries(o)){
      if(['order','event_order','source','origin','after'].includes(k)&&pos(v))orders.push(v);
      else if(k==='orders'&&Array.isArray(v))orders.push(...v.filter(pos));
      else if(typeof v==='object')visit(v);
    }
  }
  visit(entry);
  return union(orders.map(n=>[n,n]));
}
const intersects=(ranges,hits)=>[...hits].some(n=>contains(ranges,n));
const size=doc=>doc?Object.entries(units(doc)).reduce((n,[k,a])=>n+(['attention','decisions'].includes(k)?0:a.length),0):0;
function restamp(doc,tomb){
  const {groups,slots}=doc.provenance43??legacy(doc);
  return signed({...doc,forgetVersion:tomb.v},groups,slots,tomb.bound);
}
function currentPage(doc,tomb){
  if(doc.forgetVersion===tomb.v)return true;
  return doc.forgetVersion===tomb.previous&&
    (doc.from>tomb.previousBound||(certifiedSelf(doc)||validForecast(doc))&&doc.provenance43.cleared>=tomb.previousBound);
}
export async function forgetPages(db,owner,row,wishes,views,kw,tomb){
  const key=normalized(kw);
  const match=s=>!!key&&normalized(s).includes(key);
  const all=[...wishes,...views],sources=new Map(),removed=[];
  for(const e of all){
    const spans=e?.kind==='self'&&certifiedSelf(e)?e.provenance43.groups.flat():extraRanges(e,row);
    sources.set(e,spans);
  }
  const hits=await matchingSources(db,owner,row.epoch,[...sources.values()].flat(),kw);
  const affected=ranges=>intersects(ranges,hits);
  const note=(n=1)=>{
    while(n-->0)removed.push({id:'subject:'+row.epoch+':'+removed.length,content:kw,
      layer:'subject',topic_key:'subject'});
  };
  const discard=new Set();
  for(const e of all)if(e?.kind!=='self'&&(strings(e,match)||affected(sources.get(e))))discard.add(e);
  // Keep older linked records only when independent. Some old nodes hold
  // an id without a copy of their parent's text.
  const references=(v,ids)=>typeof v==='string'?ids.has(v):
    !!v&&typeof v==='object'&&Object.values(v).some(x=>references(x,ids));
  for(let before=-1;before!==discard.size;){
    before=discard.size;
    const ids=new Set([...discard].map(e=>e?.id).filter(Boolean));
    if(ids.size)for(const e of all)if(e?.kind!=='self'&&references(e,ids))discard.add(e);
  }
  const replace=new Map();
  let pageHit=false;
  for(const doc of all.filter(e=>e?.kind==='self')){
    if(!span(doc)||doc.provenance43&&!certifiedSelf(doc)||!Array.isArray(doc.lines)
        ||['here','outlook'].some(k=>doc[k]!=null&&!Array.isArray(doc[k]))){
      // Do not sign damaged input, even when a new deletion has no hits.
      if(affected(sources.get(doc))||strings(doc,match)){replace.set(doc,null);pageHit=true;note()}
      continue;
    }
    const proof=doc.provenance43??legacy(doc);
    const stop=firstHit(doc,proof,match,affected);
    const next=cut(doc,proof,stop);
    if(next!==doc){pageHit=true;note(size(doc)-size(next))}
    // A stale or interrupted deletion is never authorized by a later one.
    if(next&&currentPage(doc,tomb))replace.set(doc,restamp(next,tomb));
    else if(!next||next!==doc)replace.set(doc,null);
  }
  const clean=entries=>entries.flatMap(e=>{
    if(replace.has(e))return replace.get(e)??[];
    if(e?.kind==='possibility'){
      if(pageHit||discard.has(e)){note();return []}
      if(currentPage(e,tomb)&&(!e.provenance43||validForecast(e)))return clearForecast(e,tomb);
    }
    if(discard.has(e)){note();return []}
    return [e];
  });
  return {wishes:clean(wishes),views:clean(views),removed,hits};
}

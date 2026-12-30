// Derived, disposable coordinates. No sentences in this table. Each use
// must pass current disclosure limits, a fresh delivery check and digest.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {witnessedTurns,safeSetting,continuedReceipt,receiptLink} from './nihilux-witness.mjs';
import {totals55} from './nihilux-binding.mjs';
import {privateIndex,packedCosine} from './nihilux-vectors.mjs';
import {invalidEvents,turnEvents} from './nihilux-events.mjs';
import {sensitive} from './qq-self.mjs';
import {latestLimits} from './qq-boundaries.mjs';

const block=32,valid=n=>Number.isSafeInteger(n)&&n>=0;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('base64');
const seal=t=>digest([t.order,t.orders,t.at,t.delivered,t.user,t.bot]);
// The receipt describes exposure only, never a claim of causation.
// Keep the key off the serializable speech object and outside its text.
const glimpses=new WeakMap(),continuations=new WeakMap();
export const followingExchange=pair=>continuations.get(pair);
const maxReceipts=6;
export function followingExchanges(pair){
  const result=[];
  for(let next=followingExchange(pair);next&&result.length<maxReceipts-1;next=followingExchange(next))
    result.push(next);
  return result;
}
// Preserve both legacy formats. Longer traces include a short opaque
// locator plus 192 bits binding every receipt, in order. The locator
// grants no authority and can only narrow the already accessible index.
function episodeKey(hashes){
  if(hashes.length===1)return hashes[0];
  if(hashes.length===2)return digest(['linked59',...hashes]);
  return hashes[0].slice(0,8)+digest(['linked61',...hashes]).slice(8);
}
// Scheduling hints contain only one bit per opaque receipt. They can
// save an unnecessary look behind or beyond a known boundary. They
// never cut a verified path short: disagreement requires fresh evidence
// or abstention. Eviction and isolate restart affect only the workset.
const edgeHints=new Map();
function rememberEdge(hash,turn){
  if(edgeHints.size>=256)edgeHints.delete(edgeHints.keys().next().value);
  edgeHints.set(hash,continuedReceipt(turn));
}
const linkedHints=new Map();
function rememberLink(trace,hash){
  if(linkedHints.size>=128)linkedHints.delete(linkedHints.keys().next().value);
  linkedHints.set(trace,hash);
  return trace;
}
function exposures(items,successor,queries){
  const traces=[...new Set(queries.map(q=>q.trace).filter(Boolean))].reverse();
  const byHash=new Map(items.map(i=>[i.hash,i])),found=new Map(),missing=new Set();
  for(const trace of traces){
    if(typeof trace!=='string'||trace.length!==44)continue;
    const single=byHash.get(trace);
    if(single){found.set(trace,[single]);continue;}
    const known=linkedHints.get(trace);
    if(!known){missing.add(trace);continue;}
    const a=byHash.get(known),b=a&&successor(a);
    if(b&&episodeKey([a.hash,b.hash])===trace)found.set(trace,[a,b]);
  }
  // Resolve new groups by prefix before the legacy two-receipt scan.
  // Only colliding prefixes need a digest. A withdrawn interior receipt
  // ends the path and never authorizes a shorter substitute.
  if(missing.size){
    const prefixes=new Set([...missing].map(t=>t.slice(0,8)));
    for(const a of items){
      if(!prefixes.has(a.hash.slice(0,8)))continue;
      const group=[a];
      for(let cur=successor(a);cur&&group.length<maxReceipts;cur=successor(cur)){
        group.push(cur);
        if(group.length<3)continue;
        const key=episodeKey(group.map(x=>x.hash));
        if(missing.delete(key))found.set(key,group.slice());
      }
      if(!missing.size)break;
    }
  }
  if(missing.size)for(const a of items){
    const b=successor(a);
    if(!b)continue;
    const key=episodeKey([a.hash,b.hash]);
    if(!missing.delete(key))continue;
    rememberLink(key,a.hash);
    found.set(key,[a,b]);
    if(!missing.size)break;
  }
  const selected=[];
  for(const trace of traces){
    const group=found.get(trace);
    if(!group)continue;
    if(!selected.length&&group.length>1)return {found,selected:group,linked:true};
    if(group.length===1)selected.push(group[0]);
    if(selected.length===2)break;
  }
  return {found,selected};
}
export const associationTrace=pair=>glimpses.get(pair);
const usable=c=>c?.db?.prepare&&typeof c.env?.AI?.run==='function'&&c.env.MAINTENANCE_MODE!=='1';
function context({owner,epoch,limits,tomb}){
  if(!owner||!valid(epoch)||epoch<1||!valid(limits?.withhold)||!(limits.suppressed instanceof Set)
    ||!valid(tomb?.bound)||!valid(tomb.v)||!Array.isArray(tomb.keys))throw Error('scope');
  const floor=Math.max(tomb.bound,limits.withhold);
  // A change to one disclosure boundary must not discard all experience.
  // Scope hard resets by owner/epoch/forget generation. Apply the live
  // floor and suppressed inputs BEFORE scoring, and re-check each receipt.
  const guard='v2.'+digest(['bge-m3-pair:1',owner,epoch,tomb.v,tomb.bound]);
  const old=digest(['bge-m3-pair:1',owner,epoch,tomb.v,floor,limits.relationship?.order||0,[...limits.suppressed].sort((a,b)=>a-b)]);
  // v1 encoded mutable boundaries in its guard. Its rows are PK scoped
  // and contain no romantic/private claims (safeRecallField). No relaxed
  // migration across a tombstone, malformed marker or future generation.
  const accepts=x=>x===guard||x===old||tomb.v===0&&!tomb.bound&&!tomb.keys.length
    &&typeof x==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(x);
  return {floor,guard,accepts};
}
function forgetStatement(db,owner){
  return db.prepare("SELECT rowid AS seq,note,evidence_orders_json FROM nihilux_intent_events WHERE owner_openid=? AND action='forget' ORDER BY rowid DESC LIMIT 129").bind(owner);
}
function readFence(r){
  if(!Array.isArray(r?.results)||r.results.length>128)throw Error('limits');
  const keys=[];let bound=0;
  for(const t of r.results){
    const orders=JSON.parse(t.evidence_orders_json||'[]');
    if(!Array.isArray(orders)||!orders.every(valid))throw Error('limits');
    bound=Math.max(bound,...orders);
    if(t.note?.trim())keys.push(t.note.trim().toLowerCase());
  }
  return {v:r.results[0]?.seq||0,bound,keys};
}
function pack(v){
  const b=Buffer.alloc(512),n=x=>Math.max(0,Math.min(14,Math.round(x*78)+7));
  for(let i=0;i<512;i++)b[i]=(n(v[2*i])<<4)|n(v[2*i+1]);
  return b.toString('base64');
}
function unpack(s){
  if(typeof s!=='string'||s.length!==684)throw Error('index');
  const b=Buffer.from(s,'base64');
  if(b.length!==512)throw Error('index');
  return b;
}
// Stop before opening private evidence when optional work is already
// exhausted. The binding still checks and reserves atomically before I/O.
function allowance(db){
  const day=Math.floor(Date.now()/86400000);
  return db.prepare(`SELECT
    NOT EXISTS(SELECT 1 FROM qq_d1_day24 WHERE day_utc=? AND
      (reads>=900000 OR writes>=28000 OR background_reads>=250000))
    AND NOT EXISTS(SELECT 1 FROM qq_ai55 WHERE day_utc=? AND
      (reserved>=? OR history>=? OR calls>=?)) AS ok`)
    .bind(day,day,totals55.all,totals55.history,totals55.calls);
}
async function room(db){
  return (await allowance(db).first())?.ok===1;
}
async function mayRecall(db,owner){
  const [budget,markers]=await db.batch([allowance(db),forgetStatement(db,owner)]);
  return budget?.results?.[0]?.ok===1?readFence(markers):null;
}
const current=`EXISTS(SELECT 1 FROM sessions WHERE id=1 AND kind='private' AND halted=0
  AND owner_openid=? AND epoch=? AND (target_id IS NULL OR target_id=owner_openid))
  AND COALESCE((SELECT MAX(rowid) FROM nihilux_intent_events WHERE owner_openid=? AND action='forget'),0)=?`;

// Keep the original two coordinates and reservation ceiling. Long text
// never becomes a row of its own. Only a nomination uses these extracts;
// a fresh, full receipt and its whole-text seal are mandatory for reading.
// Prefer a complete exchange, then complementary openings and endings.
// Include a middle passage when it would otherwise fall in a large gap.
function signal(text,n){
  if(text.length<=n)return text;
  const at=(i)=>/[\uDC00-\uDFFF]/u.test(text[i])?i-1:i;
  const end=(i)=>/[\uDC00-\uDFFF]/u.test(text[i])?i+1:i;
  const third=Math.floor((n-2)/3),mid=Math.floor((text.length-third)/2);
  const parts=[text.slice(0,at(third)),text.slice(end(mid),at(mid+third)),text.slice(end(text.length-third))];
  return parts.join('…');
}
function coordinates({user,bot}){
  const both=user+'\n'+bot;
  if(user.length<=240&&bot.length<=240)return [user,both];
  if(both.length<=481)return [signal(user,240),both];
  // Redistribute unused space between speakers without increasing the
  // aggregate input or constructing claims from different turns.
  const room=Math.min(user.length,480-Math.min(bot.length,240));
  const opening=signal(user,240);
  const remaining=user.length>room&&user.length<=room+240;
  const first=remaining?user.slice(0,240).replace(/[\uD800-\uDBFF]$/u,''):opening;
  let excerpt=user;
  if(remaining){
    excerpt=user.slice(-room).replace(/^[\uDC00-\uDFFF]/u,'');
  }else if(user.length>room){
    // The first coordinate already includes the ends and midpoint.
    // Spend the remaining space on the intervening stretches.
    const at=Math.floor((240-2)/3);
    const gap=Math.floor((user.length-at)/2);
    const half=Math.floor((room-1)/2);
    const left=user.slice(at,gap).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/gu,'');
    const right=user.slice(gap+at,-at).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/gu,'');
    excerpt=signal(left,half)+'…'+signal(right,room-half-1);
  }
  return [first,signal(excerpt,room)+'\n'+signal(bot,480-room)];
}

// A page contains roots only. The final member of a merged turn may
// belong to the next page. before is the stable journal head, not its page.
async function advance(c,scope){
  const {owner,epoch,through,tomb}=scope,{guard,floor,accepts}=context(scope);
  if(!usable(c)||!valid(through)||through<1||floor===Number.MAX_SAFE_INTEGER)return {status:'unavailable'};
  const db=c.db,scopeArgs=[owner,epoch,owner,tomb.v];
  let prev=await db.prepare('SELECT page,through_ord,guard,entries FROM nihilux_history55 WHERE owner_openid=? AND epoch=? ORDER BY page DESC LIMIT 1').bind(owner,epoch).first();
  if(prev&&!accepts(prev.guard))return {status:'superseded'};
  const from=Math.max(prev?.through_ord||0,floor);
  if(from>=through)return {status:'caught_up',through};
  const page=Math.floor(from/block),end=Math.min(through,(page+1)*block);
  const prior=new Map(prev?.page===page?JSON.parse(prev.entries).map(a=>[a[0],a]):[]);
  // Old entries never confer access. They are checked at read time.
  // A settled tail only needs *new* roots, even on a partly filled page.
  const turns=await witnessedTurns(db,{...scope,extended:true,after:from,through:end,before:through+1});
  const pending=[],entries=[...prior.values()].filter(([root,last])=>allowed(root,last,page,floor,end+8,scope.limits.suppressed));
  for(const t of turns){
    const e=[t.order,t.orders.at(-1),seal(t)];
    rememberEdge(e[2],t);
    entries.push(e);
    pending.push({e,text:coordinates(t)});
  }
  // Bound both the number of inputs and any new work in the existing
  // subject tick. Never commit a partial page after an inference failure.
  for(let i=0;i<pending.length;i+=6){
    if(c.deadline&&c.deadline-c.now()<9000)throw Error('budget');
    const batch=pending.slice(i,i+6);
    const {vectors}=await privateIndex(c,[],null,batch.flatMap(x=>x.text),false,true);
    batch.forEach(({e},j)=>e.push(pack(vectors[2*j]),pack(vectors[2*j+1])));
  }
  const saved=await db.prepare(`INSERT INTO nihilux_history55(owner_openid,epoch,page,through_ord,guard,items,entries)
    SELECT ?,?,?,?,?,?,? WHERE ${current}
    AND COALESCE((SELECT through_ord FROM nihilux_history55 WHERE owner_openid=? AND epoch=? ORDER BY page DESC LIMIT 1),0)=?
    ON CONFLICT(owner_openid,epoch,page) DO UPDATE SET guard=excluded.guard,through_ord=excluded.through_ord,items=excluded.items,entries=excluded.entries
    WHERE nihilux_history55.guard=? AND nihilux_history55.through_ord<excluded.through_ord
    RETURNING through_ord`).bind(owner,epoch,page,end,guard,entries.length,JSON.stringify(entries),...scopeArgs,owner,epoch,prev?.through_ord||0,prev?.guard||guard).first();
  return saved?{status:'indexed',through:end,items:entries.length}:{status:'superseded'};
}
export async function maintainHistory(c,scope){
  try{return usable(c)&&await room(c.db)?await advance(c,scope):{status:'deferred'}}catch{return {status:'unavailable'}}
}

// Sample a moving older window as the archive outgrows 2048 inputs.
// No global nearest-neighbour pool and no recent-turn requirement.
function allowed(root,end,page,floor,before,occupied){
  if(!valid(root)||!valid(end)||root<=floor||end>=before||end<root||end-root>=8||
      Math.floor((root-1)/block)!==page)return false;
  for(let i=root;i<=end;i++)if(occupied.has(i))return false;
  return true;
}
async function pages(db,{owner,epoch,before},accepts,floor){
  let high=Math.floor((before-2)/block),low=Math.floor(floor/block);
  if(high-low>=64){
    const actual=await db.prepare('SELECT page FROM nihilux_history55 WHERE owner_openid=? AND epoch=? AND page<=? ORDER BY page DESC LIMIT 1')
      .bind(owner,epoch,high).first();
    if(!actual)return [];
    high=actual.page;
  }
  const read=async (lo,hi,n)=>{
    const r=await db.prepare(`SELECT page,guard,entries FROM nihilux_history55 WHERE owner_openid=? AND epoch=?
      AND page BETWEEN ? AND ? ORDER BY page DESC LIMIT ?`).bind(owner,epoch,lo,hi,n).all();
    if(!Array.isArray(r?.results))throw Error('archive');
    return r.results.filter(row=>accepts(row.guard));
  };
  if(high-low<64)return read(low,high,64);
  const start=low+(before%(high-low-62));
  const [recent,earlier]=await Promise.all([read(high-39,high,40),read(start,start+23,24)]);
  return recent.concat(earlier);
}
// Pick separate cues for separate situations. In particular, the reply to
// one exchange is not context for another merely because both were in the
// same afterthought. A continuation is evidence about the CURRENT meaning,
// never a second independent query using the previous topic.
function interpretations(scope,speech){
  const {frame,text,prior,before,limits}=scope;
  if(!speech&&Array.isArray(scope.current)){
    const skip=Math.max(0,scope.current.length-3);
    const seen=scope.current.slice(skip).flatMap((t,i)=>typeof t?.user==='string'&&t.user.trim()&&
      typeof t.bot==='string'&&t.bot.trim()&&text.includes(t.user+'\n'+t.bot)
      ?[{main:t.user,scene:t.user+'\n'+t.bot,trace:t.trace,position:skip+i+1}]:[]);
    if(seen.length)return seen;
  }
  const events=turnEvents(frame,text);
  const cues=events.length?events.filter(e=>['user','self','both'].includes(e.who)
    &&!['reported','hypothetical','unknown'].includes(e.mode)).map(e=>({main:e.about,who:e.who,event:events.indexOf(e)})):[{main:text}];
  if(!speech)return cues;
  if(prior&&['continue','clarify'].includes(frame?.decision?.continuity)&&Array.isArray(prior.orders)
      &&prior.orders.length&&prior.orders.at(-1)===before-1&&prior.orders.every((n,i)=>valid(n)
        &&n===prior.order+i&&n>limits.withhold&&!limits.suppressed.has(n))
      &&[prior.user,prior.bot].every(s=>typeof s==='string'&&s.trim()&&s.length<=240&&!sensitive.test(s.normalize('NFKC')))){
    for(const q of cues){
      const scene=prior.user+'\n'+prior.bot+'\n'+q.main;
      if(scene.length<=650)q.scene=scene;
    }
  }
  return cues.slice(-4);
}
// Work solely on this turn's filtered window. An omitted indexed root
// is a barrier, not evidence that its predecessor stood uncorrected.
function timeline(rows,{before,exclude=[],limits,prior},floor){
  const items=[],occupied=new Set([...exclude,...limits.suppressed,...(prior?.orders||[])]);
  const blocked=new Set(limits.suppressed),byRoot=new Map(),byEnd=new Map();
  const pages=new Set(rows.map(r=>r.page)),lastPage=Math.max(...pages);
  for(const row of rows)for(const [root,end,hash,c1,c2] of JSON.parse(row.entries)){
    if(!allowed(root,end,row.page,floor,before,occupied)){
      if(root<before)blocked.add(root);
      continue;
    }
    if(byRoot.has(root)||byEnd.has(end)||typeof hash!=='string'||hash.length!==44)throw Error('index');
    const item={root,end,hash,a:unpack(c1),b:unpack(c2)};
    byRoot.set(root,item);byEnd.set(end,item);items.push(item);
  }
  const next=i=>byRoot.get(i.end+1),prev=i=>byEnd.get(i.root-1);
  const barrier=i=>blocked.has(i.end+1)||
    Math.floor(i.end/block)<lastPage&&!pages.has(Math.floor(i.end/block));
  return {items,byRoot,next,prev,barrier};
}
// Nomination chooses the starting point, never the boundaries. Allocate
// a single six-root receipt read around it, reserving a distinct rival
// when possible. Unread successors cannot be treated as topic changes.
function receiptBatch(selected,experienced,{next,prev}){
  const batch=new Set(experienced);
  const add=x=>{if(x&&batch.size<maxReceipts)batch.add(x);};
  function window(item){
    const result=[item];
    let left=item,right=item;
    function stepRight(){
      // Always include the first possible boundary itself, even on
      // a hint hit. Only a fresh delivery check can close the path.
      right=right&&(right===item||edgeHints.get(right.hash)!==false)?next(right):null;
      if(right)result.push(right);
    }
    stepRight();stepRight();
    while((left||right)&&result.length<maxReceipts){
      left=left&&edgeHints.get(left.hash)!==false?prev(left):null;
      if(left)result.push(left);
      stepRight();
    }
    return result;
  }
  const windows=selected.map(window);
  windows[0].slice(0,3).forEach(add);
  const rival=windows.find(w=>!batch.has(w[0]));
  if(rival)rival.slice(0,2).forEach(add);
  for(const w of windows)w.forEach(add);
  return batch;
}
// Read backward to the start of the selected exchange, then through
// every consecutive witnessed qualification. A gap, a failed receipt,
// an unverifiable transition or an overlong group invalidates the path.
// The same rule applies to the reviewed and direct semantic routes.
function episode(item,{next,prev,barrier},verified){
  let turn=verified.get(item.root);
  if(!turn)return;
  while(continuedReceipt(turn)){
    const parent=prev(item),earlier=parent&&verified.get(parent.root);
    if(!earlier||receiptLink(earlier,turn)!==true)return;
    item=parent;turn=earlier;
  }
  const path=[turn];
  while(!barrier(item)){
    const right=next(item);
    if(!right)return path;
    const another=verified.get(right.root);
    if(!another)return;
    const link=receiptLink(turn,another);
    if(link===false)return path;
    if(link!==true||path.length===maxReceipts)return;
    path.push(another);
    item=right;turn=another;
  }
}
function bundle(path,speech){
  if(path.length===1)return path;
  if(!speech)return Object.defineProperty(path,'linked',{value:true});
  for(let i=1;i<path.length;i++)continuations.set(path[i-1],path[i]);
  return [path[0]];
}
const paired=(x,y)=>.74*Math.max(x,y)+.26*Math.min(x,y);
const speechMargin=.045;
function related(q,item,speech){
  const x=packedCosine(q.main,item.a),y=packedCosine(q.main,item.b);
  // Self-attributed cues need evidence in the exchange, not just the
  // contact's assertion. Context can break a tie, but cannot rescue a
  // completely unrelated utterance by itself.
  const base=q.who==='self'?y:paired(x,y);
  if(!q.scene)return {item,base,score:base};
  const pair=packedCosine(q.scene,item.b);
  if(speech){
    const support=q.who==='self'?pair:paired(packedCosine(q.scene,item.a),pair);
    return {item,base,score:.30*base+.70*support};
  }
  // In a private comparison, the author's response and its consequences
  // matter too. A shift between what she said then and now is admissible.
  return {item,base,score:Math.max(.72*base+.28*pair,.36*base+.64*pair)};
}
function neighborhood(items,q,speech,reflect,near){
  const ranked=items.map(item=>related(q,item,speech));
  if(speech&&q.scene){
    // Use the conversation to disambiguate competing readings of the
    // present remark. A previous topic must not prevail on its own:
    // discount lifts outside the same neighbourhood as the best current
    // reading. Leave the evidence of the current remark intact.
    const strongest=ranked.reduce((m,x)=>Math.max(m,x.base),0);
    for(const r of ranked)if(r.score>r.base){
      const gap=Math.max(0,strongest-r.base-speechMargin);
      r.score=Math.max(r.base,Math.min(r.base*1.5,r.score-2*gap));
    }
  }
  ranked.sort((a,b)=>b.score-a.score);
  if(!ranked.length)return [];
  const best=ranked[0].score,mid=ranked[ranked.length>>1].score;
  const clear=ranked.length>=5&&best-ranked[1].score>=.065;
  const min=reflect ? .42 : speech ? (clear ? .55 : .59) : .53;
  const contrast=ranked.length<5?0:mid+(reflect ? .035 : speech&&!clear ? .105 : .075);
  if(speech&&ranked.length>=5&&best<.78&&best-ranked[4].score<.025)return [];
  const edge=Math.max(contrast,best-(speech ? speechMargin : .09));
  const floor=Math.max(min,edge);
  // Save weak but locally distinctive neighbourhoods only when the
  // original route failed on absolute similarity. A review can supply
  // corroboration, never override competing readings or the current scene.
  if(near&&best<min&&q.who!=='self'&&!(speech&&q.scene)){
    for(const {item,score} of ranked.slice(0,6))
      if(score>=Math.max(edge,min*.75))near.push({item,score,min,main:q.main});
  }
  return ranked.slice(0,6).filter(x=>x.score>=floor);
}
function nominate(items,vectors,queries,experienced,speech,reflect,near){
  const selected=[...experienced],groups=[];
  let j=0;
  for(const q of queries){
    const main=vectors[j++],scene=q.scene?vectors[j++]:null;
    groups.push(neighborhood(items,{main,scene,who:q.who},speech,reflect,near));
  }
  // One prolific subject should not crowd out the other experiences in
  // the same observation window. Retain the best per cue before alternates.
  for(let k=0;k<6&&selected.length<6;k++){
    const tier=groups.map(g=>g[k]).filter(Boolean).sort((a,b)=>b.score-a.score);
    for(const {item} of tier)if(!selected.includes(item)&&selected.length<6)selected.push(item);
  }
  return selected;
}
// Secondary index only. Select at most one review page using the existing
// raw neighbours. A review digest may reflect ANY turn on that page, so
// re-witness the entire input set before using even one derived coordinate.
// The caller receives only an original exchange, never the reviewer's gloss.
async function reviewedNeighbor(c,{owner,epoch,limits,before},tomb,archive,near,speech){
  if(!near?.length||c.canSpend&&!c.canSpend({d1:2,reserve:9})||
      c.now&&c.deadline&&c.deadline-c.now()<8500)return [];
  const rows=await c.db.prepare(`SELECT through_ord,after_ord,next_ord,reviewed,episodes,
      json_extract(data,'$.seen') AS seen,
      (SELECT json_group_array(json_array(json_extract(value,'$.roots'),json_extract(value,'$.code')))
         FROM json_each(data,'$.episodes')) AS cues
    FROM nihilux_revisit57 WHERE owner_openid=? AND epoch=? AND through_ord<? AND status='reviewed'
    ORDER BY through_ord DESC,after_ord DESC LIMIT 8`).bind(owner,epoch,before).all();
  if(rows?.success===false||!Array.isArray(rows?.results))return [];
  const indexed=archive.byRoot;
  let chosen;
  for(const row of rows.results){
    const {through_ord:through,after_ord:after,next_ord:next}=row;
    if(!valid(after)||!valid(next)||!valid(through)||after>=next||next>through||through>=before)continue;
    const seen=JSON.parse(row.seen),cues=JSON.parse(row.cues);
    if(!Array.isArray(seen)||!seen.length||seen.length>32||seen.length!==row.reviewed||
       !Array.isArray(cues)||!cues.length||cues.length>32||cues.length!==row.episodes)continue;
    const members=new Map();
    for(const pair of seen){
      if(!Array.isArray(pair)||pair.length!==2)break;
      const [root,hash]=pair,item=indexed.get(root);
      if(!item||root<=after||root>next||item.end>through||item.hash!==hash||members.has(root))break;
      members.set(root,item);
    }
    if(members.size!==seen.length)continue;
    const matches=[];
    for(const [roots,code] of cues){
      if(!Array.isArray(roots)||!roots.length||roots.length>seen.length||!roots.every(n=>members.has(n))
          ||typeof code!=='string'||code.length!==684)continue;
      for(const hit of near)if(roots.includes(hit.item.root))matches.push({hit,code});
    }
    const support=matches.reduce((m,x)=>Math.max(m,x.hit.score),0);
    if(support>(chosen?.support||0))chosen={support,members,matches};
  }
  if(!chosen)return [];
  const {members,matches}=chosen;
  const turns=await witnessedTurns(c.db,{extended:true,owner,epoch,limits,tomb,before,orders:[...members.keys()]});
  if(turns.length!==members.size)return [];
  const verified=new Map();
  for(const t of turns){
    const item=members.get(t.order);
    if(!item||item.end!==t.orders.at(-1)||item.hash!==seal(t)||verified.has(t.order))return [];
    verified.set(t.order,t);
  }
  // Both views must support this same cue. Never mix the best main
  // reading of one utterance with the best interpretation of another.
  let winner,strength=0;
  for(const {hit,code} of matches){
    const bytes=unpack(code);
    if(bytes.toString('base64')!==code)continue;
    const agreement=Math.sqrt(hit.score*Math.max(0,packedCosine(hit.main,bytes)));
    if(agreement>=hit.min&&agreement>strength){
      winner=verified.get(hit.item.root);
      strength=agreement;
    }
  }
  if(!winner)return [];
  const path=episode(indexed.get(winner.order),archive,verified);
  return path?bundle(path,speech):[];
}

async function recall(c,scope,speech){
  const {owner,epoch,limits,before,text,frame,reflect}=scope;
  if(!usable(c)||!valid(before)||before<2||!limits||typeof text!=='string'||!text.trim()||text.length>650||
      sensitive.test(text.normalize('NFKC'))||invalidEvents(frame,text)||
      c.now&&c.deadline&&c.deadline-c.now()<8500||
      c.canSpend&&!c.canSpend({d1:6,http:1,reserve:9}))return [];
  const queries=interpretations(scope,speech);
  if(!queries.length||queries.some(q=>sensitive.test(q.main.normalize('NFKC'))))return [];
  const tomb=speech?await mayRecall(c.db,owner):await room(c.db)?scope.tomb:null;
  if(!tomb)return [];
  const {accepts,floor}=context({...scope,tomb});
  if(speech&&scope.prior&&!safeSetting(scope.prior,limits,tomb))for(const q of queries)delete q.scene;
  if(before<=floor+1)return [];
  const rows=await pages(c.db,scope,accepts,floor);
  const archive=timeline(rows,scope,floor),{items,byRoot}=archive;
  if(!items.length)return [];
  // A confirmed delivery can reopen the very same experience even when
  // the final speaker changed the subject or left it entirely unspoken.
  // No receipt can override a missing source or withdrawal.
  const traced=!speech&&!reflect&&queries.some(q=>q.trace);
  const evidence=traced?exposures(items,archive.next,queries):null;
  const experienced=evidence?.selected??[];
  // Never replace a now unavailable exposure with a fresh search on the
  // same words. In particular, a retracted correction cannot turn an
  // incomplete fragment into the memory the speaker actually saw.
  if(traced&&!experienced.length)return [];
  // A short continuation belongs to its own adjacent conversation.
  // No alternate search can displace an actual exposure or direct match.
  const near=!speech||(!scope.prior&&frame?.decision?.continuity==='new_topic')?[]:null;
  let selected=experienced;
  if(experienced.length<2){
    const keys=queries.flatMap(q=>q.scene?[q.main,q.scene]:[q.main]);
    try{
      const {vectors}=await privateIndex(c,[],null,keys,false,true);
      if(speech)scope.situation?.contextualize(queries,vectors);
      selected=nominate(items,vectors,queries,experienced,speech,reflect,near);
    }catch{
      // Confirmed exposure needs no further inference. The original
      // permission checks and receipt match below are still mandatory.
      if(!experienced.length)return [];
    }
  }
  if(!selected.length)return reviewedNeighbor(c,scope,tomb,archive,near,speech);
  const batch=receiptBatch(selected,experienced,archive);
  const turns=await witnessedTurns(c.db,{extended:true,owner,epoch,limits,tomb,before,orders:[...batch].map(i=>i.root)});
  const verified=new Map();
  for(const t of turns){
    const item=byRoot.get(t.order);
    if(batch.has(item)&&item.end===t.orders.at(-1)&&seal(t)===item.hash){
      verified.set(t.order,t);
      rememberEdge(item.hash,t);
    }
  }
  // An older speaker may only have seen a prefix of today's corrected
  // history. Record exactly those sources, never the newer qualification.
  function witnessed(rows){
    if(!traced)return rows;
    const hashes=rows.map(t=>byRoot.get(t.order).hash);
    const seen=rows.map(()=>[]);
    for(const query of queries){
      const found=evidence.found.get(query.trace);
      if(!found||found.length>1&&!rows.linked)continue;
      const at=hashes.indexOf(found[0].hash);
      if(at<0||!found.every((item,i)=>item.hash===hashes[at+i]))continue;
      found.forEach((_,i)=>seen[at+i].push(query.position));
    }
    if(!seen.some(a=>a.length))return [];
    rows.forEach((row,i)=>{
      if(!seen[i].length)return;
      Object.defineProperty(row,'seenDuring',{value:Object.freeze(seen[i])});
      observed.set(row,{current:scope.current,hash:hashes[i]});
    });
    return rows;
  }
  const scored=[],seen=new Set();
  for(const item of selected){
    const path=episode(item,archive,verified);
    if(evidence?.linked){
      if(!path||!experienced.every(i=>path.includes(verified.get(i.root))))return [];
      return witnessed(bundle(path,false));
    }
    if(!path||seen.has(path[0]))continue;
    seen.add(path[0]);
    if(path.length>1&&!speech){
      if(!scored.length)return witnessed(bundle(path,false));
      continue;
    }
    scored.push(...bundle(path,speech));
  }
  if(speech)return scored;
  const out=[];
  for(const turn of scored){
    if(!out.some(other=>other.user===turn.user||other.bot===turn.bot))out.push(turn);
    if(out.length===2)break;
  }
  return witnessed(out.sort((a,b)=>a.order-b.order));
}
export async function historyForSpeech(c,scope,{defer=false}={}){
  try{
    let candidates=await recall(c,{...scope,reflect:false},true);
    if(!candidates.length)return null;
    // A late choice is local to this one request. Only the selected pair
    // can have a trace. Never put the candidate list on a prompt or record.
    function choose(accept){
      const batch=candidates;
      candidates=[];
      // A personal ranking may permute eligible groups. It may not
      // introduce a new record or bypass any constituent's visibility.
      const eligible=new Set(batch);
      if(scope.situation?.order)for(const pair of batch){
        for(const turn of [pair,...followingExchanges(pair)]){
          Object.freeze(turn.orders);
          Object.freeze(turn);
        }
      }
      const ordered=scope.situation?.order?.(batch,followingExchanges)??batch;
      for(const pair of ordered){
        if(!eligible.delete(pair))continue;
        const path=[pair,...followingExchanges(pair)];
        // The old six-receipt envelope is still the full speech budget.
        // Never silently drop a correction or shorten an original reply.
        if(path.reduce((n,t)=>n+t.user.length+t.bot.length,0)>maxReceipts*480||!path.every(accept))continue;
        const hashes=path.map(seal),trace=episodeKey(hashes);
        glimpses.set(pair,path.length===2?rememberLink(trace,hashes[0]):trace);
        return pair;
      }
      return null;
    }
    return defer?choose:choose(()=>true);
  }catch{return null}
}
export async function historyForAuthor(c,scope){
  try{return await recall(c,scope,false)}catch{return []}
}

// Keep this capability local to the very same page. A raw object from
// another lookup, a clone, or a modified source cannot assert exposure.
const observed=new WeakMap();
Object.defineProperty(historyForAuthor,'seen',{value:(row,current)=>{
  const proof=observed.get(row);
  if(proof&&proof.current===current&&proof.hash===seal(row))return row.seenDuring;
}});

// Authenticated, one-shot maintenance only. The task cannot choose a user,
// supply content, send a message, change the author, or schedule a successor.
export async function backfillHistory(env,r,withdrawal){
  const db=env.DB,now=Date.now(),c={env,db,now:Date.now,deadline:now+52000,invocationBudget:{http:0}};
  if(!usable(c)||r?.index55!==true||r.cursor!==r.head||!valid(r.cursor)||r.cursor<1)return {status:'unavailable'};
  let pages=0,through=0,items=0;
  try{
    if(!await room(db))return {status:'allowance'};
    const row=await db.prepare(`SELECT s.owner_openid AS owner,s.epoch FROM sessions s
      JOIN nihilux_subject_state_v1 z ON z.owner_openid=s.owner_openid AND z.epoch=s.epoch
      WHERE s.id=1 AND s.kind='private' AND s.halted=0 AND s.target_id=s.owner_openid AND s.epoch=?
      AND z.afterthought_for_order=? AND z.updated_at=? AND COALESCE(z.lease_until,0)<=?
      AND (SELECT rowid FROM events NOT INDEXED ORDER BY rowid DESC LIMIT 1)=?
      AND NOT EXISTS(SELECT 1 FROM tasks WHERE owner_openid=s.owner_openid AND active=1)
      AND NOT EXISTS(SELECT 1 FROM outbox WHERE owner_openid=s.owner_openid AND state IN ('pending','sending'))`)
      .bind(r.epoch,r.head,r.revision,now,r.head).first();
    if(!row)return {status:'superseded'};
    const {owner,epoch}=row;
    const boundary=await withdrawal({db,modelMode:true},{owner_openid:owner,epoch},{received_at:now,event_order:r.head}).first();
    const limits=latestLimits(boundary,now,r.head),tomb=readFence(await forgetStatement(db,owner).all());
    for(;pages<5&&Date.now()<c.deadline-9500;){
      if(pages&&c.invocationBudget.http>=6)break;
      const result=await advance(c,{owner,epoch,limits,tomb,through:r.head});
      through=result.through||through;
      if(result.status!=='indexed')return {status:result.status,pages,through,items};
      items+=result.items;pages++;
      if(through===r.head)break;
    }
    return {status:through===r.head?'caught_up':'indexed',pages,through,items};
  }catch(e){
    const why=e?.message==='allowance'?'allowance':/vector|embedd|AI|inference|neurons/i.test(e?.message)?'embedding':/D1|SQL|database/i.test(e?.message)?'storage':'unavailable';
    return {status:why,pages,through,items};
  }
}

// Review and live recall must agree on archive membership and erasure.
export {pack as packReview57,block as historyBlock,seal as historySeal,context as historyContext,
  forgetStatement,readFence,allowed as historyAllowed};

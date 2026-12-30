// One-shot private review reads the existing archive in journal order.
// The archive supplies pointers only. It cannot grant access, supply text,
// join adjacent exchanges, or certify that a reply reached the other side.
import {historyBlock as block,historySeal,historyContext,historyAllowed,
  forgetStatement,readFence} from './nihilux-history.mjs';
import {witnessedTurns} from './nihilux-witness.mjs';
import {withdrawal} from './qq-persona-store.mjs';
import {latestLimits} from './qq-boundaries.mjs';

const valid=n=>Number.isSafeInteger(n)&&n>=0;
const pageOf=n=>Math.floor((n-1)/block);
const maxPageSpan=32;
function session(db,owner,epoch){
  return db.prepare(`SELECT
      (SELECT rowid FROM events NOT INDEXED ORDER BY rowid DESC LIMIT 1) AS head,
      (SELECT received_at FROM events NOT INDEXED ORDER BY rowid DESC LIMIT 1) AS headAt,
      COALESCE((SELECT MAX(rowid) FROM nihilux_intent_events WHERE owner_openid=? AND action='forget'),0) AS fence
    FROM sessions WHERE id=1 AND kind='private' AND halted=0
      AND owner_openid=? AND epoch=? AND target_id=owner_openid`).bind(owner,owner,epoch);
}
function pointers(db,owner,epoch,start,end,ids){
  // Do not deserialize or transfer either vector. Both index paths seek
  // by the WITHOUT ROWID primary key, including non-contiguous rechecks.
  const where=ids?'page IN (SELECT value FROM json_each(?))':'page BETWEEN ? AND ?';
  const args=ids?[JSON.stringify([...new Set(ids.map(pageOf))])]:[start,end];
  return db.prepare(`SELECT page,through_ord,guard,items,
      (SELECT json_group_array(json_array(json_extract(value,'$[0]'),
        json_extract(value,'$[1]'),json_extract(value,'$[2]'))) FROM json_each(h.entries)) AS refs
    FROM nihilux_history55 h WHERE owner_openid=? AND epoch=? AND ${where}
    ORDER BY page LIMIT 64`).bind(owner,epoch,...args);
}
async function snapshot(db,{owner,epoch,now},pointer){
  if(typeof owner!=='string'||!owner.trim()||!valid(epoch)||!epoch||!valid(now)||!now)
    throw Error('review_scope');
  // A fixed archive cutoff must never freeze disclosure rights. Use the
  // latest committed journal, including withdrawals AFTER the cutoff.
  const results=await db.batch([
    session(db,owner,epoch),forgetStatement(db,owner),
    withdrawal({db,modelMode:true},{owner_openid:owner,epoch},
      {received_at:now,event_order:Number.MAX_SAFE_INTEGER}),
    ...(pointer?[pointer]:[])
  ]);
  if(!Array.isArray(results)||results.length!==(pointer?4:3))throw Error('review_read');
  const [active,forgotten,bounds,index]=results;
  for(const r of results)
    if(r?.success===false||!Array.isArray(r?.results))throw Error('review_read');
  const {head,headAt,fence}=active.results[0]||{},tomb=readFence(forgotten);
  if(!valid(head)||!head||!valid(head+1)||fence!==tomb.v||!valid(headAt)||headAt>now)return null;
  // No pending user input here. The last event is already part of the past.
  const limits=latestLimits(bounds.results[0],now,head+1);
  if(!limits)throw Error('review_limits');
  return {head,tomb,limits,...(pointer?{index}:{})};
}

export async function reviewScope(db,{owner,epoch,now=Date.now()}){
  const scope=await snapshot(db,{owner,epoch,now});
  if(!scope)throw Error('review_superseded');
  return scope;
}

async function source(db,{owner,epoch,through,after,take,now=Date.now()},ids){
  if(!valid(through)||!through||!valid(through+1)||!valid(after)||after>through||
     !valid(take)||!take||take>(ids?64:32))throw Error('review_scope');
  const start=pageOf(after+1),end=Math.min(pageOf(through),start+maxPageSpan-1);
  const requested=ids&&new Set(ids);
  const live=await snapshot(db,{owner,epoch,now},pointers(db,owner,epoch,start,end,ids));
  if(!live||live.head<through){
    if(ids)return {turns:[]};
    throw Error('review_superseded');
  }
  const {limits,tomb,head,index}=live;
  const {floor,accepts}=historyContext({owner,epoch,limits,tomb});
  const candidates=new Map();
  for(const {page,guard,through_ord,items,refs} of index.results){
    const admitted=accepts(guard);
    const entries=JSON.parse(refs);
    if(!Array.isArray(entries)||entries.length!==items||items>block)throw Error('review_index');
    for(const [root,last,seal] of entries){
      if(!valid(root)||pageOf(root)!==page||root>through_ord)throw Error('review_index');
      if(root<=after||root>through||requested&&!requested.has(root))continue;
      if(candidates.has(root))throw Error('review_duplicate');
      const ok=admitted&&typeof seal==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(seal)&&
        historyAllowed(root,last,page,floor,through+1,limits.suppressed);
      candidates.set(root,ok?{last,seal}:null);
    }
  }
  const roots=[...candidates.keys()].sort((a,b)=>a-b).slice(0,take);
  const orders=roots.filter(root=>candidates.get(root));
  const verified=await witnessedTurns(db,{extended:true,owner,epoch,limits,tomb,before:through+1,orders});
  const turns=[];
  for(const t of verified){
    const ref=candidates.get(t.order);
    if(ref&&t.orders.at(-1)===ref.last&&t.delivered<=now&&historySeal(t)===ref.seal)
      turns.push({...t,seal:ref.seal});
  }
  if(orders.length){
    const current=await session(db,owner,epoch).first();
    if(current?.head!==head||current.fence!==tomb.v){
      if(ids)return {turns:[]};
      throw Error('review_superseded');
    }
  }
  // Advance past rejected roots as well. An empty page need not be the last.
  const next=ids?through:candidates.size>take?roots.at(-1):Math.min(through,(end+1)*block);
  return {turns,next,done:next===through,scanned:roots.length,skipped:roots.length-turns.length,
    head,forgetVersion:tomb.v};
}

export async function reviewPage(db,{owner,epoch,through,after=0,take=32,now}){
  return source(db,{owner,epoch,through,after,take,now});
}
export async function reviewByOrders(db,{owner,epoch,through,orders,now}){
  if(!Array.isArray(orders)||orders.length>64||orders.some(n=>!valid(n)||!n||n>through))
    throw Error('review_orders');
  if(!orders.length)return [];
  return (await source(db,{owner,epoch,through,after:0,take:64,now},orders)).turns;
}

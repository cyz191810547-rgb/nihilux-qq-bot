// Private, signed SG maintenance. Never install a schema inside a QQ handler.
import {idleAllowance} from './d1-usage.mjs';
import {activityDDL25,refreshActivity25} from './activity25.mjs';
import {archiveDDL25,buildArchive25} from './archive-index25.mjs';
import {memoryDDL25} from './memory-index25.mjs';
import {spendDDL25,refreshSpend25} from './spend-index25.mjs';

const metadata=`CREATE TABLE IF NOT EXISTS qq_schema25 (
  feature TEXT PRIMARY KEY, verified_at INTEGER NOT NULL
) WITHOUT ROWID`;
export const groups25=Object.freeze({activity:activityDDL25,memory:memoryDDL25,archive:archiveDDL25,spend:spendDDL25});
export const schema25=Object.freeze([metadata,...Object.values(groups25).flat()]);
const receipt='SELECT feature,verified_at FROM qq_schema25';
const normalize=sql=>sql.replace(/\bIF NOT EXISTS\s+/ig,'').replace(/\s+/g,' ').replace(/;$/,'').trim();
const definitions=new Map(schema25.map(q=>[q.match(/EXISTS (\w+)/)[1],normalize(q)]));
const names=Array.from(definitions.keys());
const verifySQL='SELECT name,sql FROM sqlite_schema WHERE name IN ('+names.map(()=>'?').join(',')+')';
const signature=rows=>new Map(rows.map(r=>[r.name,normalize(r.sql)]));
const valid=(actual,ddl)=>ddl.every(sql=>{
  const name=sql.match(/EXISTS (\w+)/)[1];
  return actual.get(name)===definitions.get(name);
});
const reset={
  // A missing guard might have allowed an edit to slip past a materialized result.
  // Keep the source data. Invalidate only the rebuildable derivative.
  spend:['DELETE FROM qq_spend25'],
  archive:['UPDATE nihilux_archive25_state SET generation=generation+1,pages=0,high=NULL,done=0 WHERE id=1'],
  // A cursor cannot be restored without its matching counters. Rebuild both
  // only when one of the two tables was lost, never for a missing view.
  activity:['DELETE FROM qq_cursor25','DELETE FROM qq_activity25']
};
const DAY=86400000;
export async function ensureStorage25(db,now=Date.now(),blocked=()=>false){
  const ready=new Set(),failed=[];
  let receipts;
  try{receipts=(await db.prepare(receipt).all()).results}
  catch(e){
    if(blocked()||!/no such table: (?:main\.)?qq_schema25\b/i.test([e?.message,e?.cause?.message].join(' ')))throw e;
    await db.prepare(metadata).run();
    receipts=[];
  }
  for(const r of receipts)if(Object.hasOwn(groups25,r.feature)&&r.verified_at<=now&&now-r.verified_at<DAY)ready.add(r.feature);
  if(ready.size===Object.keys(groups25).length)return {ready,failed};
  const check=()=>db.prepare(verifySQL).bind(...names);
  const actual=signature((await check().all()).results);
  if(!valid(actual,[metadata]))throw Error('schema25_metadata');
  for(const [key,ddl] of Object.entries(groups25)){
    if(ready.has(key))continue;
    try{
      if(!valid(actual,ddl)){
        const cleanup=key==='activity'&&valid(actual,ddl.slice(0,2))?[]:reset[key]||[];
        const ops=[...ddl,...cleanup].map(q=>db.prepare(q));
        const res=await db.batch([...ops,check()]);
        if(res.length!==ops.length+1||res.some(r=>r.success===false)||!valid(signature(res.at(-1).results),ddl))
          throw Error('schema25_check');
      }
      await db.prepare('INSERT INTO qq_schema25(feature,verified_at) VALUES(?,?) ON CONFLICT(feature) DO UPDATE SET verified_at=excluded.verified_at').bind(key,now).run();
      ready.add(key);
    }catch(err){
      if(blocked())throw err;
      failed.push(key);
    }
  }
  return {ready,failed};
}

// SQL, bound values, provider messages and user identifiers stay out of logs.
function reason25(e){
  const msg=[e?.message,e?.cause?.message].join(' ');
  if(/too many terms in compound SELECT/i.test(msg))return 'compound_select';
  if(/too many SQL variables|bindings? for SQL|parameter count/i.test(msg))return 'parameters';
  if(/too many arguments on function/i.test(msg))return 'function_args';
  if(/no such (table|column|index|function)/i.test(msg))return 'schema';
  if(/constraint/i.test(msg))return 'constraint';
  if(/too (large|long|big)|size limit/i.test(msg))return 'size';
  if(/time.?out|timed out|overload/i.test(msg))return 'timeout';
  if(/archive25_invalid_page/.test(msg))return 'invalid_page';
  if(/archive25_batch_failed/.test(msg))return 'batch';
  return 'unavailable';
}

// Each signed wake is independent of the subject tick. A failed projection
// cannot invalidate an already sent reply or consume the main tick's D1 calls.
export async function storageTick25(db,meter,part,now=Date.now()){
  if(!await idleAllowance(db,now))return {status:'deferred_usage',more:false};
  const {ready,failed}=await ensureStorage25(db,now,()=>!!meter.blocked);
  const out={ready:ready.size,failed,more:false};
  const step=async (key,job)=>{
    if(!ready.has(key))return;
    try{out[key]=await job(db,now)}
    catch(e){
      if(meter.blocked)throw e;
      failed.push(key+'_job');
      (out.errors??={})[key]=reason25(e);
    }
  };
  if(part===0){
    await step('activity',refreshActivity25);
    await step('spend',refreshSpend25);
  }
  await step('archive',buildArchive25);
  if(out.archive?.unguarded)failed.push('archive_guard');
  out.more=!failed.length&&out.archive?.done===false&&out.archive?.indexed>0;
  out.status=failed.length?'partial':'ok';
  return out;
}

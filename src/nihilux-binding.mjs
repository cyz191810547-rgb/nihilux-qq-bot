// Workers AI is shared by both Workers. Reserve on D1 *before* sending
// any text, including retries and timeouts. A failed lookup costs nothing
// downstream. A failed inference keeps its reservation until the UTC reset.
import {Buffer} from 'node:buffer';
const bge='@cf/baai/bge-m3',reranker='@cf/baai/bge-reranker-base';
const bytes=s=>{
  if(typeof s!=='string'||!s.trim())throw Error('input');
  return Buffer.byteLength(s,'utf8')+64;
};
function input(name,body){
  if(name===bge&&Array.isArray(body?.text))return body.text.reduce((n,x)=>n+bytes(x),0);
  if(name===reranker&&Array.isArray(body?.contexts)){
    const question=bytes(body.query);
    return body.contexts.reduce((n,x)=>n+bytes(x.text)+question,0);
  }
  throw Error('unmetered model');
}
// Units are padded input bytes, not billable Neurons. Use the more
// expensive of the two models as the allowance reference. Reranking
// includes the query for every pair. Ceiling accounts for small calls.
export const totals55=Object.freeze({all:2000000,history:550000,calls:1800});
const reserve=`INSERT INTO qq_ai55(day_utc,reserved,history,calls)
  SELECT ?1,?2,?3,1 WHERE ?2<=?4 AND ?3<=?5
  AND NOT EXISTS(SELECT 1 FROM qq_d1_day24 WHERE day_utc=?1 AND
    (reads>=2000000 OR writes>=45000 OR (?3>0 AND (reads>=900000 OR writes>=28000 OR background_reads>=250000))))
  ON CONFLICT(day_utc) DO UPDATE SET reserved=reserved+excluded.reserved,
    history=history+excluded.history,calls=calls+1
  WHERE reserved+excluded.reserved<=?4 AND history+excluded.history<=?5 AND calls<?6
  RETURNING calls`;

// Both production entry points pass a D1 binding. Small embedders can
// also run without Cloudflare in the air-gapped, in-memory test harness.
export async function boundAI(c,name,body,historical=false){
  const db=c.env?.DB?.prepare&&(c.db||c.env.DB);
  if(c.env?.MAINTENANCE_MODE==='1'||c.canSpend&&!c.canSpend({d1:db?1:0,http:1,reserve:8}))throw Error('AI unavailable');
  if(Number.isSafeInteger(c.invocationBudget?.http))c.invocationBudget.http++;
  if(db){
    const day=()=>Math.floor(Date.now()/86400000),today=day();
    const cost=Math.max(256,input(name,body));
    const ticket=await db.prepare(reserve).bind(today,cost,historical?cost:0,totals55.all,totals55.history,totals55.calls).first();
    if(!ticket?.calls||day()!==today)throw Error('allowance');
  }
  return c.env.AI.run(name,body);
}

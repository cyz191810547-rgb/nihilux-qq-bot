// Keep the OAuth cache keyed by Cloudflare's original binding set across invocations.
const parents=new WeakMap();
export const grantIdentity=env=>parents.get(env)||env;

// Bounds apply to observed bot usage. Manual SQL and other services have
// their own traffic. No counter can abort a statement that D1 already ran.
const DAY=86400000;
export const OPTIONAL_READ_LIMIT=3_000_000;
export const BACKGROUND_READ_LIMIT=350_000;
const WARN=20_000;
const dayOf=now=>Math.floor(now/DAY);
const addUsage=`INSERT INTO qq_d1_day24(day_utc,reads,writes,background_reads,max_statement,samples)
 VALUES(?,?,?,?,?,1)
 ON CONFLICT(day_utc) DO UPDATE SET reads=reads+excluded.reads,writes=writes+excluded.writes,
 background_reads=background_reads+excluded.background_reads,
 max_statement=MAX(max_statement,excluded.max_statement),samples=samples+1
 RETURNING reads,writes,background_reads,samples`;
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
function quota(error){
  for(let i=0;i<3&&error;i++,error=error.cause){
    if(/daily (?:row )?(?:reads?|writes?) limit|(?:daily|free tier).{0,70}(?:row read|row write|rows read|rows written).{0,45}(?:limit|exceed)|(?:exceeded|reached).{0,55}(?:daily|free tier).{0,35}(?:reads?|writes?|rows?)/i.test(String(error?.message||'')))return true;
  }
  return false;
}
function hot(rows){
  return rows?.reads>=OPTIONAL_READ_LIMIT||rows?.background_reads>=BACKGROUND_READ_LIMIT;
}
// Embedded copy of the additive migrations. Only the authenticated SG tick
// can enter this function. The sentinel is outside all valid service days.
export const migration24=Object.freeze([
  "CREATE INDEX IF NOT EXISTS tasks_owner_state24 ON tasks(state,owner_openid,epoch)",
  "CREATE INDEX IF NOT EXISTS outbox_task24 ON outbox(task_id) WHERE task_id IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS outbox_event24 ON outbox(event_key,msg_seq)",
  "CREATE INDEX IF NOT EXISTS context_pending24 ON context_inputs(owner_openid,epoch,state) WHERE state='captured'",
  "CREATE INDEX IF NOT EXISTS workspace_pending24 ON workspace_events(processed_at,task_id) WHERE processed_at IS NULL",
  "CREATE INDEX IF NOT EXISTS model_pending24 ON model_events(processed_at,task_id) WHERE processed_at IS NULL",
  "CREATE INDEX IF NOT EXISTS events_owner24 ON events(owner_openid)",
  "CREATE INDEX IF NOT EXISTS events_received24 ON events(owner_openid,received_at) WHERE proactive=0",
  "CREATE INDEX IF NOT EXISTS workspace_spend24 ON workspace_task_runs(owner_openid,created_at) WHERE admitted=1",
  "CREATE INDEX IF NOT EXISTS proactive_spend24 ON proactive_runs(owner_openid,created_at,budget_micros) WHERE settled=1 AND schema_version=2",
  "CREATE TABLE IF NOT EXISTS qq_d1_day24 (\n  day_utc INTEGER PRIMARY KEY,\n  reads INTEGER NOT NULL,\n  writes INTEGER NOT NULL,\n  background_reads INTEGER NOT NULL,\n  max_statement INTEGER NOT NULL,\n  samples INTEGER NOT NULL\n)",
  "CREATE INDEX IF NOT EXISTS workset_origin24 ON context_worksets(created_input_id) WHERE accepted_cursor=1 AND submitted_cursor=0 AND closed_at IS NULL",
  "CREATE INDEX IF NOT EXISTS archive_medium24 ON nihilux_archive13_47(medium)\nWHERE medium='语音' OR medium='技能' OR medium='阅读物'"
]);
const revision=-24;
const readStatus=`SELECT EXISTS(SELECT 1 FROM qq_d1_day24 WHERE day_utc=-24) AS ready,
  m.reads, m.background_reads FROM (SELECT 1) LEFT JOIN qq_d1_day24 m ON m.day_utc=?`;
const normalizeDDL=s=>s.replace(/IF NOT EXISTS\s+/ig,'').replace(/\s+/g,' ').trim();

export async function idleAllowance(db,now=Date.now()){
  const read=()=>db.prepare(readStatus).bind(dayOf(now)).first();
  let row;
  try{row=await read()}
  catch(e){
    if(quota(e)||!/no such table: (?:main\.)?qq_d1_day24\b/i.test([e?.message,e?.cause?.message].join(' ')))throw e;
  }
  if(!row?.ready){
    const ddl=migration24.map(q=>db.prepare(q));
    const results=await db.batch(ddl);
    if(results.length!==ddl.length||results.some(r=>r.success===false))throw Error('schema_batch_failed');
    const expected=new Map(migration24.map(q=>[q.match(/EXISTS (\w+)/)[1],normalizeDDL(q)]));
    const names=[...expected.keys()];
    const actual=await db.prepare('SELECT name,sql FROM sqlite_schema WHERE name IN ('+names.map(()=>'?').join(',')+')').bind(...names).all();
    if(actual.results.length!==expected.size||!actual.results.every(r=>expected.get(r.name)===normalizeDDL(r.sql))){
      throw Error('schema_readback_failed');
    }
    await db.prepare('INSERT OR IGNORE INTO qq_d1_day24 VALUES(?,0,0,0,0,0)').bind(revision).run();
    console.log(JSON.stringify({code:'qq_d1_migrated',indexes:expected.size-1}));
    row=await read();
  }
  if(!row?.ready)throw Error('missing_schema_receipt');
  return !hot(row);
}

// A fresh wrapper per execution, with no per-tenant mutable state in the isolate.
// Keep the prepared statement objects native when passing a transaction to D1.
function observe(db,meter,now){
  const originals=new WeakMap();
  function fail(e){
    if(quota(e))meter.blocked=e;
    throw e;
  }
  function run(op,call){
    if(meter.blocked)throw meter.blocked;
    const day=dayOf(now());
    meter.calls++;
    function seen(value){
      for(const result of Array.isArray(value)?value:[value]){
        const info=result?.meta;
        if(!info||(!Number.isSafeInteger(info.rows_read)&&!Number.isSafeInteger(info.rows_written)))continue;
        let m=meter.days.get(day);
        if(!m){m={read:0,written:0,max:0,statements:0};meter.days.set(day,m)}
        const n=count(info.rows_read);
        m.read+=n;m.written+=count(info.rows_written);m.statements++;m.max=Math.max(m.max,n);
        if(n>=WARN)meter.log({code:'qq_d1_expensive',op,rows:n,phase:meter.phase});
      }
      return value;
    }
    let value;
    try{value=call()}catch(e){return fail(e)}
    return typeof value?.then==='function'?Promise.resolve(value).then(seen,fail):seen(value);
  }
  const passthrough=(t,k)=>{const v=Reflect.get(t,k,t);return typeof v==='function'?v.bind(t):v};
  function wrap(stmt,op){
    const wrapped=new Proxy(stmt,{get(t,k){
      if(k==='bind')return (...a)=>wrap(t.bind(...a),op);
      if(k==='first')return (...a)=>{
        // D1 .first() runs the same SQL but discards the native metrics.
        if(a.length||typeof t.all!=='function')return run(op,()=>t.first(...a));
        const value=run(op,()=>t.all());
        const one=r=>r?.results?.[0]??null;
        return typeof value?.then==='function'?value.then(one):one(value);
      };
      if(k==='all'||k==='run'||k==='raw')return (...a)=>run(op,()=>t[k](...a));
      return passthrough(t,k);
    }});
    originals.set(wrapped,stmt);
    return wrapped;
  }
  return new Proxy(db,{get(t,k){
    if(k==='prepare')return (sql,...a)=>{
      // Never log SQL, parameters, prompts or identifiers.
      const op=/^\s*(SELECT|UPDATE|INSERT|DELETE|WITH|CREATE)\b/i.exec(sql)?.[1]?.toLowerCase()||'other';
      return wrap(t.prepare(sql,...a),op);
    };
    if(k==='batch')return (items,...a)=>run('batch',()=>t.batch(items.map(s=>originals.get(s)||s),...a));
    if(k==='exec')return (...a)=>run('exec',()=>t.exec(...a));
    return passthrough(t,k);
  }});
}

export async function withD1Usage(env,ctx,phase,work,{now=Date.now,log=v=>console.log(JSON.stringify(v))}={}){
  if(!env?.DB)return work(env,ctx,{phase});
  const meter={phase,calls:0,days:new Map(),blocked:null,log};
  const local={...env,DB:observe(env.DB,meter,now)};
  parents.set(local,grantIdentity(env));
  const pending=[];
  const canWait=typeof ctx?.waitUntil==='function';
  const scope=canWait?new Proxy(ctx,{get(t,k){
    if(k==='waitUntil')return p=>{pending.push(Promise.resolve(p));t.waitUntil(p)};
    const v=Reflect.get(t,k,t);
    return typeof v==='function'?v.bind(t):v;
  }}):ctx;
  async function flush(){
    // Tasks can schedule further waitUntil work. Never compete with a send
    // or turn success into a retry because telemetry failed.
    while(pending.length)await Promise.allSettled(pending.splice(0));
    if(meter.blocked)log({code:'qq_d1_quota',phase:meter.phase,calls:meter.calls});
    for(const [day,m] of meter.days){
      const info={code:'qq_d1_usage',phase:meter.phase,day,...m,calls:meter.calls};
      if(!meter.blocked&&meter.calls<49&&(m.read||m.written)&&!(meter.phase==='cron'&&meter.calls===1&&m.read<=2&&m.written===0)){
        try{
          const total=await env.DB.prepare(addUsage).bind(day,m.read,m.written,meter.phase==='cron'?m.read:0,m.max).first();
          if(total){info.dailyReads=total.reads;info.dailyBackground=total.background_reads;info.protect=hot(total)}
        }catch{info.unrecorded=true}
      }else if(meter.calls>=49)info.unrecorded=true;
      log(info);
    }
  }
  try{return await work(local,scope,meter)}
  finally{
    if(pending.length||meter.calls){
      const finish=flush().catch(()=>{});
      if(canWait){try{ctx.waitUntil(finish)}catch{await finish}}
      else await finish;
    }
  }
}

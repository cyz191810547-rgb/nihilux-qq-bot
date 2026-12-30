// A single derived prefix for the active private owner. Detailed receipts remain
// authoritative. The UTC+8 model day is independent of D1's UTC reset window.
const DAY=86_400_000, OFFSET=8*3_600_000;
export const beijingDayStart=now=>Math.floor((now+OFFSET)/DAY)*DAY-OFFSET;
export const localDay=now=>new Date(now+OFFSET).toISOString().slice(0,10);
const prefixTable=`CREATE TABLE IF NOT EXISTS qq_spend25 (
  id INTEGER PRIMARY KEY CHECK(id=1),
  owner TEXT NOT NULL, day_start INTEGER NOT NULL, cutoff INTEGER NOT NULL,
  micros INTEGER NOT NULL CHECK(typeof(micros)='integer' AND micros BETWEEN 0 AND 9007199254740991),
  guards TEXT NOT NULL CHECK(json_valid(guards)),
  CHECK(day_start<cutoff AND cutoff<=day_start+86400000)
)`;

function guards(table,keys,fields) {
  const covered=a=>`(${a}.owner_openid=qq_spend25.owner AND ${a}.created_at>=day_start AND ${a}.created_at<cutoff)`;
  return ['INSERT','UPDATE','DELETE'].map(event=>{
    const update=event==='UPDATE';
    const changed=key=>`NEW.${key} IS NOT OLD.${key}`;
    const checks=[];
    if(event!=='INSERT')checks.push(covered('OLD'));
    if(event!=='DELETE'){
      checks.push(covered('NEW'));
      // REPLACE may silently remove a *different* owner's row even with delete
      // triggers disabled. Check all possible unique conflicts before writing.
      for(const key of keys)checks.push(`(${update?changed(key)+' AND ':''}EXISTS(
        SELECT 1 FROM ${table} v WHERE v.${key}=NEW.${key} AND ${covered('v')}))`);
    }
    const when=update?' WHEN '+[...keys,'owner_openid','created_at',...fields].map(changed).join(' OR '):'';
    return `CREATE TRIGGER IF NOT EXISTS spend25_${table}_${event.toLowerCase()}
  BEFORE ${event} ON ${table}${when}
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND (${checks.join(' OR ')}); END`;
  });
}
const triggers=[
  ...guards('workspace_task_runs',['task_id','rowid'],['admitted','snapshot_json','result_json']),
  ...guards('proactive_runs',['task_id','response_id','rowid'],['settled','schema_version','budget_micros'])
];
export const spendDDL25=Object.freeze([prefixTable,...triggers]);
const definitions=triggers.map(q=>q.replace(' IF NOT EXISTS',''));

// Validate actual stored definitions once when starting a prefix. Thereafter
// the six schema rowids are point reads in the *same* snapshot as the cost.
// A changed, moved or missing trigger automatically selects the full range.
// Any installation/repair must empty qq_spend25 in the same DDL transaction.
const checked=owner=>`prior AS MATERIALIZED (
  SELECT cutoff,micros,guards FROM qq_spend25 r
  WHERE id=1 AND r.owner=${owner} AND day_start=?2
    AND (SELECT count(*) FROM json_each(r.guards) g
         CROSS JOIN sqlite_schema s ON s.rowid=CAST(g.key AS INTEGER)
         WHERE s.type='trigger' AND s.sql=g.value)=${triggers.length}
)`;

// Keep one cost definition across the baseline, open tail and checkpoint.
// The live read deliberately has no upper bound (as in earlier releases).
function sum(owner,from,until) {
  const range=a=>`${a}.owner_openid=${owner} AND ${a}.created_at>=${from}${until?' AND '+a+'.created_at<'+until:''}`;
  return `COALESCE((
        SELECT SUM(CASE
          WHEN json_type(CASE WHEN json_valid(w.result_json) THEN w.result_json END,'$.dialogueAttempts')='array' THEN (
            SELECT COALESCE(SUM(CASE WHEN json_extract(j.value,'$.provider')='astra'
                AND json_type(j.value,'$.charge.micros')='integer'
              THEN json_extract(j.value,'$.charge.micros') ELSE 0 END), 0)
            FROM json_each(w.result_json,'$.dialogueAttempts') j WHERE j.type='object'
          )
          WHEN json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.settings.model')='gpt-6.3-astra'
            AND json_type(CASE WHEN json_valid(w.result_json) THEN w.result_json END,'$.native_accounting.baseAmountMicros')='integer'
          THEN json_extract(w.result_json,'$.native_accounting.baseAmountMicros')
          ELSE 0 END)
        FROM workspace_task_runs w
        WHERE ${range('w')} AND w.admitted=1
      ), 0) + COALESCE((
        SELECT SUM(p.budget_micros) FROM proactive_runs p
        WHERE ${range('p')} AND p.settled=1 AND p.schema_version=2
      ), 0)`;
}
const outreach=` + COALESCE((
        SELECT SUM(o.astra_micros) FROM nihilux_proactive_outreach_v1 o
        WHERE o.owner_openid=?1 AND o.day=?3 AND o.astra_micros>0
      ), 0) AS total, EXISTS(
        SELECT 1 FROM nihilux_proactive_outreach_v1 o WHERE o.owner_openid=?1 AND o.day=?3
          AND o.provider='astra' AND o.error_code IN ('astra_pending','astra_usage_unknown')
      ) AS unresolved`;
const floor='COALESCE((SELECT cutoff FROM prior),?2)';
const carried='COALESCE((SELECT micros FROM prior),0)';
const full='SELECT '+sum('?1','?2');
const fast=`WITH ${checked('?1')} SELECT ${carried} + ${sum('?1',floor)}${outreach}`;
const message=e=>[e?.message,e?.cause?.message].join(' ');
export async function spendRow25(db,owner,now){
  const start=beijingDayStart(now);
  const read=sql=>db.prepare(sql).bind(owner,start,localDay(now)).first();
  try{
    try{return await read(fast)}
    catch(e){
      if(!/(?:no such table: (?:main\.)?(?:qq_spend25|sqlite_schema)\b|no such column: s\.rowid|(?:sqlite_(?:schema|master).*prohibited)|not authorized|SQLITE_AUTH)/i.test(message(e)))throw e;
      return await read(full+outreach);
    }
  }catch(e){
    // Only databases predating outreach may omit this part of the sum.
    if(!/no such table: (?:main\.)?nihilux_proactive_outreach_v1\b/i.test(message(e)))throw e;
    return db.prepare(full+' AS total').bind(owner,start).first();
  }
}

// Preselect at most 129 timestamps per index. An exclusive upper bound keeps
// timestamp ties together. A large tie that cannot fit stays on the raw path.
// Avoid first-time registration for small days. After the first 16 tasks or
// 16 classification rows, count either kind toward subsequent increments.
const owner='(SELECT owner_openid FROM target)';
const refresh=`WITH target AS MATERIALIZED (
    SELECT owner_openid FROM sessions WHERE id=1 AND kind='private' AND halted=0 AND owner_openid IS NOT NULL
  ), ${checked(owner)},
  w_times AS MATERIALIZED (
    SELECT created_at FROM workspace_task_runs INDEXED BY workspace_spend24
    WHERE owner_openid=${owner} AND admitted=1 AND created_at>=${floor} AND created_at<?1
    ORDER BY created_at LIMIT 129
  ), p_times AS MATERIALIZED (
    SELECT created_at FROM proactive_runs INDEXED BY proactive_spend24
    WHERE owner_openid=${owner} AND settled=1 AND schema_version=2 AND created_at>=${floor} AND created_at<?1
    ORDER BY created_at LIMIT 129
  ), window_end AS MATERIALIZED (
    SELECT min(coalesce((SELECT created_at FROM w_times ORDER BY created_at LIMIT 1 OFFSET 128),?1),
               coalesce((SELECT created_at FROM p_times ORDER BY created_at LIMIT 1 OFFSET 128),?1)) AS stop
    WHERE (SELECT count(*) FROM w_times)>=16 OR (SELECT count(*) FROM p_times)>=16
       OR (EXISTS(SELECT 1 FROM prior) AND (SELECT count(*) FROM w_times)+(SELECT count(*) FROM p_times)>=16)
  ), confirmed AS MATERIALIZED (
    SELECT stop, coalesce((SELECT guards FROM prior),(
      SELECT json_group_object(rowid,sql) FROM sqlite_schema
      WHERE type='trigger' AND sql IN (?3,?4,?5,?6,?7,?8) HAVING count(*)=6
    )) AS receipt FROM window_end WHERE stop>${floor}
  )
  INSERT INTO qq_spend25(id,owner,day_start,cutoff,micros,guards)
  SELECT 1,${owner},?2,stop,${carried} + ${sum(owner,floor,'confirmed.stop')},receipt
  FROM confirmed WHERE receipt IS NOT NULL
  ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,day_start=excluded.day_start,
    cutoff=excluded.cutoff,micros=excluded.micros,guards=excluded.guards
  WHERE excluded.day_start>qq_spend25.day_start OR
      (excluded.day_start=qq_spend25.day_start AND
       (excluded.owner<>qq_spend25.owner OR excluded.cutoff>qq_spend25.cutoff))
  RETURNING 1 AS refreshed`;
export async function refreshSpend25(db,now=Date.now()){
  const start=beijingDayStart(now);
  // Leave in-flight generations in the live tail. Any later change to a sealed
  // receipt invalidates the prefix transactionally, regardless of its age.
  const until=now-120_000;
  if(until<=start)return {refreshed:0};
  const row=await db.prepare(refresh).bind(until,start,...definitions).first();
  return {refreshed:row?.refreshed===1?1:0};
}

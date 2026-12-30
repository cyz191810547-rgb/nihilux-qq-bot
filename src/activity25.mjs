// Aggregate the append-only event and delivery streams separately. No message,
// identifier, embedding or prompt is copied into either of these tables.
// Persist BOTH cursors and both deltas in one D1 transaction. Retries see the
// previous commit and never re-count those receipts. No trigger on live chat.
export const activityDDL25=Object.freeze([
  `CREATE TABLE IF NOT EXISTS qq_cursor25 (
    stream INTEGER PRIMARY KEY CHECK(stream IN (1,2)),
    high INTEGER NOT NULL CHECK(high>=0)
  )`,
  `CREATE TABLE IF NOT EXISTS qq_activity25 (
    day_utc INTEGER PRIMARY KEY,
    private_inputs INTEGER NOT NULL DEFAULT 0, group_inputs INTEGER NOT NULL DEFAULT 0,
    unmentioned_group INTEGER NOT NULL DEFAULT 0,
    first_replies INTEGER NOT NULL DEFAULT 0, task_bubbles INTEGER NOT NULL DEFAULT 0,
    other_receipts INTEGER NOT NULL DEFAULT 0, timed_replies INTEGER NOT NULL DEFAULT 0,
    first_ms INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE VIEW IF NOT EXISTS qq_daily25 AS
    SELECT k.day_utc, date(k.day_utc*86400,'unixepoch') AS date_utc,
    coalesce(a.private_inputs,0) AS private_inputs,coalesce(a.group_inputs,0) AS group_inputs,
    coalesce(a.unmentioned_group,0) AS unmentioned_group,coalesce(a.first_replies,0) AS first_replies,coalesce(a.task_bubbles,0) AS task_bubbles,
    coalesce(a.other_receipts,0) AS other_receipts,coalesce(a.timed_replies,0) AS timed_replies,
    CASE WHEN a.timed_replies>0 THEN round(1.0*a.first_ms/a.timed_replies) END AS avg_first_ms,
    u.reads,u.writes,u.background_reads,u.max_statement,u.samples
    FROM (SELECT day_utc FROM qq_activity25 UNION SELECT day_utc FROM qq_d1_day24 WHERE day_utc>=0) k
    LEFT JOIN qq_activity25 a ON a.day_utc=k.day_utc
    LEFT JOIN qq_d1_day24 u ON u.day_utc=k.day_utc`
]);
const chunk=256;
const high=s=>`coalesce((SELECT high FROM qq_cursor25 WHERE stream=${s}),0)`;
const page=(s,fields)=>`SELECT rowid AS seq,${fields} FROM ${s===1?'events':'chat_deliveries'} NOT INDEXED
  WHERE rowid>${high(s)} ORDER BY rowid LIMIT ${chunk}`;
const advance=s=>`INSERT INTO qq_cursor25(stream,high)
  SELECT ${s},max(seq) FROM (${page(s,'1')}) HAVING count(*)>0
  ON CONFLICT(stream) DO UPDATE SET high=excluded.high`;
const inbound=`WITH items AS MATERIALIZED (${page(1,'received_at,conversation_kind,proactive')})
 INSERT INTO qq_activity25(day_utc,private_inputs,group_inputs,unmentioned_group)
 SELECT CAST(received_at/86400000 AS INTEGER),sum(conversation_kind='private' AND proactive=0),
  sum(conversation_kind='group' AND proactive=0),sum(conversation_kind='group' AND proactive=1)
 FROM items WHERE received_at>=0 GROUP BY 1
 ON CONFLICT(day_utc) DO UPDATE SET private_inputs=private_inputs+excluded.private_inputs,
   group_inputs=group_inputs+excluded.group_inputs,
   unmentioned_group=unmentioned_group+excluded.unmentioned_group`;
// Use the earliest inserted receipt for a given task, even if later pages
// arrive on a different day. Distinct receipts are never joined to input lists.
const outbound=`WITH items AS MATERIALIZED (
 ${page(2,"event_key,source_task_id,owner_openid,epoch,delivered_at,trim(message_id)<>'' AS valid")}
), receipts AS MATERIALIZED (
 SELECT d.*, d.source_task_id IS NOT NULL AND d.epoch>0 AS is_task,
   d.source_task_id IS NOT NULL AND d.epoch>0 AND NOT EXISTS(
      SELECT 1 FROM chat_deliveries x INDEXED BY chat_deliveries_event_source
       WHERE x.event_key=d.event_key AND x.source_task_id=d.source_task_id AND x.owner_openid=d.owner_openid
         AND x.epoch=d.epoch AND x.rowid<d.seq AND trim(x.message_id)<>''
    ) AS is_first
 FROM items d WHERE d.valid AND d.delivered_at>=0
), times AS MATERIALIZED (
 SELECT d.*, CASE WHEN is_first THEN d.delivered_at-(
    SELECT e.received_at FROM events e WHERE e.event_key=d.event_key AND e.owner_openid=d.owner_openid
 ) END AS elapsed FROM receipts d
)
 INSERT INTO qq_activity25(day_utc,first_replies,task_bubbles,other_receipts,timed_replies,first_ms)
 SELECT CAST(delivered_at/86400000 AS INTEGER),sum(is_first),sum(is_task),sum(NOT is_task),
   count(CASE WHEN elapsed>=0 THEN 1 END),sum(CASE WHEN elapsed>=0 THEN elapsed ELSE 0 END)
 FROM times WHERE 1 GROUP BY 1
 ON CONFLICT(day_utc) DO UPDATE SET first_replies=first_replies+excluded.first_replies,
   task_bubbles=task_bubbles+excluded.task_bubbles,other_receipts=other_receipts+excluded.other_receipts,
   timed_replies=timed_replies+excluded.timed_replies,first_ms=first_ms+excluded.first_ms`;
const status=`SELECT EXISTS(SELECT 1 FROM events WHERE rowid>${high(1)}) AS events_pending,
   EXISTS(SELECT 1 FROM chat_deliveries WHERE rowid>${high(2)}) AS receipts_pending`;
const steps=[inbound,advance(1),outbound,advance(2),status];
export async function refreshActivity25(db){
  const runs=await db.batch(steps.map(sql=>db.prepare(sql)));
  if(runs.length!==steps.length||runs.some(r=>r.success===false))throw Error('stats_batch');
  const row=runs.at(-1)?.results?.[0];
  if(!row)throw Error('stats_receipt');
  return {backlog:!!(row.events_pending||row.receipts_pending)};
}
// This is a private operational report, not an HTTP endpoint.
export const dailySQL25='SELECT * FROM qq_daily25 WHERE day_utc BETWEEN ? AND ? ORDER BY day_utc DESC LIMIT 31';

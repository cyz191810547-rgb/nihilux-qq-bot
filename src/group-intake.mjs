// Shared SQL for independent group reception. No model, credential or network code.
// Keep conjunctions grouped: D1 limits expression depth to 100, including callers
// that nest these full ownership, receipt and FIFO proofs inside other guards.
const statement = (c, sql, values = []) => c.db.prepare(sql).bind(...values);
const responseId = column => `(${column} GLOB 'resp_*' AND length(${column}) BETWEEN 6 AND 245
  AND ${column} NOT GLOB '*[^A-Za-z0-9_-]*')`;
const alias = value => { if (!['t', 'tasks'].includes(value)) throw new TypeError('invalid task SQL alias'); return value; };
export const GROUP_INTAKE_ACK_TEXT = '已收到，你的问题已排队，我会按顺序处理。';
const ACTIVE_RECEIPT_MS = 7 * 24 * 3600000;
const INPUT_ERRORS = ['file_url_invalid','file_source_unsupported','file_count_limit','file_metadata_invalid',
  'file_type_unsupported','file_size_limit','file_total_limit','input_text_limit','input_empty'];

/** New positive decisions have a distinct proof; legacy direct receipts stay unchanged. */
export function acceptedGroupIntakeSql(task = 't') {
  alias(task);
  return `EXISTS(SELECT 1 FROM proactive_runs ip JOIN events ie ON ie.event_key=${task}.event_key
    AND ie.owner_openid=${task}.owner_openid JOIN sessions iss ON iss.owner_openid=${task}.owner_openid
    JOIN task_notifications ino ON ino.task_id=${task}.id AND ino.owner_openid=${task}.owner_openid AND ino.epoch=${task}.epoch
    JOIN outbox iq ON iq.id='ack:queued:'||ie.event_key AND iq.task_id=${task}.id AND iq.owner_openid=${task}.owner_openid
      AND iq.event_key=ie.event_key
    JOIN outbox_delivery idl ON idl.outbox_id=iq.id AND idl.purpose='queued_ack'
    LEFT JOIN context_worksets iw ON iw.id=${task}.context_workset_id AND iw.owner_openid=${task}.owner_openid AND iw.epoch=${task}.epoch
    LEFT JOIN context_inputs ii ON ii.intake_task_id=${task}.id AND ii.owner_openid=${task}.owner_openid AND ii.epoch=${task}.epoch
    LEFT JOIN context_workset_inputs iwi ON iwi.workset_id=iw.id AND iwi.input_id=ii.id
    WHERE (ip.task_id=${task}.id AND ip.owner_openid=${task}.owner_openid AND ip.epoch=${task}.epoch)
      AND (ip.state='decided' AND ip.should_reply=1 AND ip.accepted_at IS NOT NULL AND ${responseId('ip.response_id')})
      AND (iss.epoch=${task}.epoch AND iss.kind='group' AND iss.proactive_enabled=1 AND iss.halted=0 AND ${task}.cancel_requested=0)
      AND (ie.conversation_kind='group' AND (ie.proactive=1 OR ((ip.schema_version=2 AND ${task}.context_version=2 AND ii.state='classified')
        AND (iw.closed_at IS NULL AND iwi.input_id IS NOT NULL AND (iw.current_task_id=${task}.id OR iw.next_task_id=${task}.id)))) AND ie.processed=1
        AND ie.event_key='group:'||ie.target_id||':'||ie.msg_id AND ie.target_id=iss.target_id)
      AND (${task}.owner_openid='group:'||ie.target_id
      AND length(ie.target_id) BETWEEN 1 AND 128 AND ie.target_id NOT GLOB '*[^A-Za-z0-9_-]*'
      AND length(ie.actor_openid) BETWEEN 1 AND 128 AND ie.actor_openid NOT GLOB '*[^A-Za-z0-9_-]*')
      AND (${task}.created_at=ie.received_at AND ${task}.created_at<ie.reply_deadline
        AND ip.created_at>=${task}.created_at AND ip.accepted_at>=ip.created_at)
      AND (ino.created_at=ip.accepted_at AND idl.created_at=ip.accepted_at)
      AND ((idl.mode='passive' AND ip.accepted_at<ie.reply_deadline AND iq.msg_id=ie.msg_id)
        OR (idl.mode='active' AND ip.accepted_at>=ie.reply_deadline AND iq.msg_id='active:queued_ack:'||${task}.id||':accepted')))`;
}

/** A later positive decision cannot pass an earlier unresolved reception in this group. */
export function earlierGroupIntakeSql(task = 't') {
  alias(task);
  return `EXISTS(SELECT 1 FROM tasks it JOIN events ibe ON ibe.event_key=it.event_key AND ibe.owner_openid=it.owner_openid
    JOIN events ice ON ice.event_key=${task}.event_key AND ice.owner_openid=${task}.owner_openid
    JOIN sessions isi ON isi.owner_openid=it.owner_openid AND isi.epoch=it.epoch
    WHERE (it.owner_openid=${task}.owner_openid AND it.epoch=${task}.epoch AND it.id<>${task}.id)
      AND (it.state='deciding' AND it.active=0 AND it.cancel_requested=0 AND isi.kind='group' AND (isi.proactive_enabled=1 OR ibe.proactive=0) AND isi.halted=0)
      AND (ibe.conversation_kind='group' AND (ibe.proactive=1 OR it.context_version=2) AND ibe.processed=1 AND ibe.target_id=isi.target_id)
      AND (it.owner_openid='group:'||ibe.target_id AND ibe.event_key='group:'||ibe.target_id||':'||ibe.msg_id)
      AND (it.created_at=ibe.received_at AND it.created_at<ibe.reply_deadline AND it.id NOT LIKE 'acceptance-%')
      AND (length(ibe.target_id) BETWEEN 1 AND 128 AND ibe.target_id NOT GLOB '*[^A-Za-z0-9_-]*'
        AND length(ibe.actor_openid) BETWEEN 1 AND 128 AND ibe.actor_openid NOT GLOB '*[^A-Za-z0-9_-]*')
      AND ibe.rowid<ice.rowid)`;
}

/** An input rejection is a real result, but never admission to paid main execution. */
export function groupIntakeErrorSql(task = 't') {
  alias(task);
  const context = "CASE WHEN json_valid(ip.request_json) THEN json_extract(ip.request_json,'$.input[0].content') ELSE NULL END";
  const errorField = field => `CASE WHEN json_valid(${context}) THEN json_extract(${context},'$.input_error.${field}') ELSE NULL END`;
  return `EXISTS(SELECT 1 FROM proactive_runs ip JOIN events ie ON ie.event_key=${task}.event_key
    AND ie.owner_openid=${task}.owner_openid JOIN sessions iss ON iss.owner_openid=${task}.owner_openid
    JOIN task_notifications ino ON ino.task_id=${task}.id AND ino.owner_openid=${task}.owner_openid AND ino.epoch=${task}.epoch
    JOIN outbox iq ON iq.id='reply:intake-error:'||ie.event_key AND iq.task_id=${task}.id AND iq.owner_openid=${task}.owner_openid
      AND iq.event_key=ie.event_key
    JOIN outbox_delivery idl ON idl.outbox_id=iq.id AND idl.purpose='result'
    WHERE (ip.task_id=${task}.id AND ip.owner_openid=${task}.owner_openid AND ip.epoch=${task}.epoch)
      AND (ip.state='decided' AND ip.should_reply=1 AND ip.accepted_at IS NULL AND ${responseId('ip.response_id')})
      AND (${task}.state='failed' AND ${task}.active=0 AND ${task}.cancel_requested=0
        AND ${task}.error_code IN ('${INPUT_ERRORS.join("','")}'))
      AND (${errorField('source')}='service_validation' AND ${errorField('code')}=${task}.error_code)
      AND (iss.epoch=${task}.epoch AND iss.kind='group' AND iss.proactive_enabled=1 AND iss.halted=0)
      AND (ie.conversation_kind='group' AND ie.proactive=1 AND ie.processed=1
        AND ie.event_key='group:'||ie.target_id||':'||ie.msg_id AND ie.target_id=iss.target_id)
      AND (${task}.owner_openid='group:'||ie.target_id
      AND length(ie.target_id) BETWEEN 1 AND 128 AND ie.target_id NOT GLOB '*[^A-Za-z0-9_-]*'
      AND length(ie.actor_openid) BETWEEN 1 AND 128 AND ie.actor_openid NOT GLOB '*[^A-Za-z0-9_-]*')
      AND (${task}.created_at=ie.received_at AND ${task}.created_at<ie.reply_deadline AND ip.created_at>=${task}.created_at)
      AND (ino.created_at=idl.created_at AND idl.created_at>=ip.created_at)
      AND ((idl.mode='passive' AND idl.created_at<ie.reply_deadline AND iq.msg_id=ie.msg_id)
        OR (idl.mode='active' AND idl.created_at>=ie.reply_deadline AND iq.msg_id='active:result:'||${task}.id||':input-error')))`;
}

export function groupIntakeInputError(task) {
  return task?.state === 'deciding' && INPUT_ERRORS.includes(task.error_code) ? task.error_code : null;
}

function inputErrorText(code) {
  if (code === 'input_text_limit') return '这条消息太长，暂时无法处理。请保存为文本文件后重新发送。';
  if (code === 'file_count_limit') return '这次附件数量超过了可处理范围，请每次最多发送4个附件后重试。';
  if (code === 'file_size_limit' || code === 'file_total_limit') return '这次附件太大，暂时无法处理。请缩小附件后重新发送。';
  if (code === 'file_type_unsupported') return '这个附件格式暂时不能处理，请改为PDF、Word、Excel、文本或常见图片后重发。';
  if (code === 'input_empty') return '没有收到可处理的文字或附件，请把问题和需要使用的文件重新发来。';
  return '这次附件信息无效，暂时无法读取。请把需要处理的附件重新发来。';
}

/** Append after the guarded positive gate UPDATE, in the same transaction. */
export function groupIntakeResultStatements(c, task, acceptedAt, inputError = null) {
  const now = acceptedAt;
  const error = inputError && groupIntakeInputError({ state: 'deciding', error_code: inputError });
  const guard = `(t.id=? AND t.owner_openid=? AND t.epoch=? AND t.state='deciding' AND t.active=0)
    AND (t.lease_token=? AND t.lease_until>? AND t.cancel_requested=0)
    AND (s.epoch=t.epoch AND s.kind='group' AND s.proactive_enabled=1 AND s.halted=0)
    AND (e.owner_openid=t.owner_openid AND e.conversation_kind='group' AND e.proactive=1 AND e.processed=1)
    AND (e.target_id=s.target_id AND t.owner_openid='group:'||e.target_id
      AND e.event_key='group:'||e.target_id||':'||e.msg_id AND t.id NOT LIKE 'acceptance-%')
    AND (length(e.target_id) BETWEEN 1 AND 128 AND e.target_id NOT GLOB '*[^A-Za-z0-9_-]*'
      AND length(e.actor_openid) BETWEEN 1 AND 128 AND e.actor_openid NOT GLOB '*[^A-Za-z0-9_-]*')
    AND (p.owner_openid=t.owner_openid AND p.epoch=t.epoch AND p.state='decided' AND p.should_reply=1)
    AND (${responseId('p.response_id')} AND t.created_at=e.received_at AND t.created_at<e.reply_deadline AND p.created_at>=t.created_at)
    AND ${error ? 'p.accepted_at IS NULL' : 'p.accepted_at=?'}`;
  const join = 'FROM tasks t JOIN events e ON e.event_key=t.event_key JOIN sessions s ON s.owner_openid=t.owner_openid JOIN proactive_runs p ON p.task_id=t.id';
  const args = () => [task.id, task.owner_openid, task.epoch, task.lease_token, now, ...(!error ? [now] : [])];
  const receiptId = error ? `reply:intake-error:${task.event_key}` : `ack:queued:${task.event_key}`;
  const purpose = error ? 'result' : 'queued_ack';
  const activeKey = error ? `active:result:${task.id}:input-error` : `active:queued_ack:${task.id}:accepted`;
  const text = error ? inputErrorText(error) : GROUP_INTAKE_ACK_TEXT;
  const result = [
    statement(c, `INSERT OR IGNORE INTO outbox(id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,t.id,t.owner_openid,CASE WHEN e.reply_deadline>? THEN e.msg_id ELSE ? END,
        CASE WHEN e.reply_deadline>? THEN (SELECT COALESCE(MAX(o.msg_seq),0)+1 FROM outbox o
          WHERE o.owner_openid=t.owner_openid AND o.msg_id=e.msg_id
            AND NOT EXISTS(SELECT 1 FROM outbox_delivery od WHERE od.outbox_id=o.id AND od.mode='active')) ELSE 1 END,
        ?,?,CASE WHEN e.reply_deadline>? THEN e.reply_deadline ELSE ? END ${join} WHERE ${guard}`,
    [receiptId, now, activeKey, now, text, now, now, now + ACTIVE_RECEIPT_MS, ...args()]),
    statement(c, `INSERT OR IGNORE INTO outbox_delivery(outbox_id,mode,purpose,created_at)
      SELECT o.id,CASE WHEN e.reply_deadline>? THEN 'passive' ELSE 'active' END,?,? ${join}
      JOIN outbox o ON o.id=? AND o.task_id=t.id AND o.owner_openid=t.owner_openid WHERE ${guard}`,
    [now, purpose, now, receiptId, ...args()]),
    statement(c, `INSERT OR IGNORE INTO task_notifications(task_id,owner_openid,epoch,created_at)
      SELECT t.id,t.owner_openid,t.epoch,? ${join} JOIN outbox o ON o.id=? AND o.task_id=t.id AND o.owner_openid=t.owner_openid
      JOIN outbox_delivery d ON d.outbox_id=o.id AND d.purpose=? AND d.created_at=? WHERE ${guard}`,
    [now, receiptId, purpose, now, ...args()]),
    statement(c, `UPDATE model_events SET processed_at=COALESCE(processed_at,?) WHERE task_id=?
      AND response_id=(SELECT response_id FROM proactive_runs WHERE task_id=?)
      AND EXISTS(SELECT 1 ${join} WHERE ${guard})`, [now, task.id, task.id, ...args()]),
    statement(c, `UPDATE tasks SET state=?,active=0,output_text=?,error_code=?,settled=?,budget_micros=0,reserved_micros=0,
      next_run_at=?,updated_at=?,lease_until=0 WHERE id IN (SELECT t.id ${join} WHERE ${guard}
        AND EXISTS(SELECT 1 FROM outbox o JOIN outbox_delivery d ON d.outbox_id=o.id
          WHERE o.id=? AND o.task_id=t.id AND o.owner_openid=t.owner_openid AND d.purpose=? AND d.created_at=?))`,
    [error ? 'failed' : 'waiting', error ? text : null, error || null, error ? 1 : 0, now, now, ...args(), receiptId, purpose, now]),
  ];
  return result;
}

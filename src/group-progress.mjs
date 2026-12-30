import { first, rows, stmt, admittedWorkSql } from './state.mjs';
import { FILE_RETENTION_MS } from './files.mjs';
import { acceptedGroupIntakeSql } from './group-intake.mjs';

export const GROUP_PROGRESS_INTERVAL_MS = 120000;
export const GROUP_WAITING_ACK_TEXT = '已收到，你的问题已排队，前面还有任务在处理。';

const JOINS = `FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
  JOIN sessions s ON s.owner_openid=t.owner_openid`;
const GROUP_SCOPE = `e.conversation_kind='group' AND s.kind='group' AND e.processed=1
  AND e.event_key='group:'||e.target_id||':'||e.msg_id AND t.id NOT LIKE 'acceptance-%'
  AND e.target_id=s.target_id AND t.owner_openid='group:'||e.target_id
  AND length(e.target_id) BETWEEN 1 AND 128 AND e.target_id NOT GLOB '*[^A-Za-z0-9_-]*'
  AND length(e.actor_openid) BETWEEN 1 AND 128 AND e.actor_openid NOT GLOB '*[^A-Za-z0-9_-]*'
  AND t.epoch=s.epoch AND t.cancel_requested=0 AND s.halted=0`;
const CURRENT = `${GROUP_SCOPE} AND t.active=1 AND t.state IN ('queued','running','delegating','rendering')
  AND (e.proactive=0 OR (e.proactive=1 AND s.proactive_enabled=1 AND EXISTS(
    SELECT 1 FROM proactive_runs p WHERE p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
      AND p.state='decided' AND p.should_reply=1)))`;
// Shared with the sender; its outer task alias is t.
export const GROUP_NOTICE_HEALTHY_SQL = `(t.error_code IS NULL OR (t.error_code='workspace_action_pending' AND t.context_version=2
  AND EXISTS(SELECT 1 FROM workspace_task_runs waiting
    JOIN workspace_roots root ON root.id=waiting.workspace_id AND root.owner_openid=waiting.owner_openid AND root.epoch=waiting.epoch
    JOIN agent_context_function_calls action ON action.task_id=waiting.task_id AND action.workspace_id=waiting.workspace_id
      AND action.session_id=root.session_id AND action.turn_id=waiting.turn_id
    JOIN delegation_runs child ON child.task_id=waiting.task_id AND child.call_id=action.call_key
    WHERE (waiting.task_id=t.id AND waiting.owner_openid=t.owner_openid AND waiting.epoch=t.epoch)
      AND (waiting.state='running' AND waiting.admitted=1 AND root.state='created' AND root.project_id=waiting.project_id)
      AND (action.name='delegate_tasks' AND action.state='executing' AND action.result_json IS NULL AND action.error_code IS NULL)
      AND (child.owner_openid=t.owner_openid AND child.epoch=t.epoch AND child.kind='child' AND child.privacy='shared' AND child.round_id IS NULL)
      AND (child.state='running' AND child.error_code IS NULL AND child.response_id GLOB 'resp_*'
        AND length(child.response_id) BETWEEN 6 AND 245 AND child.response_id NOT GLOB '*[^A-Za-z0-9_-]*'))))
  AND NOT EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id
  AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
  AND (w.state IN ('submitting','submission_unknown','creation_unknown') OR w.install_pending=1))
  AND (t.state<>'rendering' OR EXISTS(SELECT 1 FROM math_render_runs mr WHERE mr.task_id=t.id AND mr.owner_openid=t.owner_openid
    AND mr.epoch=t.epoch AND mr.error_code IS NULL AND mr.parent_finalized_at IS NULL AND mr.state IN ('prepared','running','collecting')))`;
const HEALTHY = GROUP_NOTICE_HEALTHY_SQL;
const NOTICE = `(d.purpose IN ('ack','queued_ack','progress') OR (d.outbox_id IS NULL AND o.id='ack:'||t.event_key))`;
// An unsent queue receipt becomes stale when execution begins. Its separate ID must
// not suppress the accurate start ACK; a confirmed delivery still counts as a receipt.
const COUNTED_NOTICE = `${NOTICE} AND NOT (COALESCE(d.purpose,'')='queued_ack' AND o.state IN ('pending','cancelled')
  AND NOT EXISTS(SELECT 1 FROM chat_deliveries receipt WHERE receipt.outbox_id=o.id
    AND receipt.owner_openid=t.owner_openid AND receipt.epoch=t.epoch))`;
const DELIVERY_JOIN = `LEFT JOIN chat_deliveries cd ON cd.outbox_id=o.id AND cd.owner_openid=t.owner_openid AND cd.epoch=t.epoch`;
const NOTICE_TIME = `CASE WHEN o.state='sent' OR (d.purpose='queued_ack' AND cd.outbox_id IS NOT NULL)
  THEN COALESCE(cd.delivered_at,d.created_at,t.created_at)
  ELSE COALESCE(d.created_at,t.created_at) END`;
const SOURCE_SEQUENCE = `(SELECT COALESCE(MAX(q.msg_seq),0) FROM outbox q
  WHERE q.owner_openid=t.owner_openid AND q.msg_id=e.msg_id
    AND NOT EXISTS(SELECT 1 FROM outbox_delivery qd WHERE qd.outbox_id=q.id AND qd.mode='active'))`;
const NO_BROKEN_NOTICE = `NOT EXISTS(SELECT 1 FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id
  WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND ${NOTICE} AND o.state IN ('unknown','failed','blocked'))`;
const NO_PENDING_NOTICE = `NOT EXISTS(SELECT 1 FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id
  WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND ${NOTICE} AND o.state IN ('pending','sending'))`;

function cleanup(c, taskId) {
  return [
    stmt(c, `UPDATE outbox SET state='cancelled',lease_until=0,error_code='task_notice_inactive'
      WHERE task_id=? AND owner_openid LIKE 'group:%' AND state='pending'
        AND (id LIKE 'ack:%' OR EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=outbox.id AND d.purpose IN ('ack','queued_ack','progress')))
        AND ((NOT EXISTS(SELECT 1 ${JOINS} WHERE t.id=outbox.task_id AND t.owner_openid=outbox.owner_openid AND ${CURRENT} AND ${HEALTHY}
            AND NOT EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=outbox.id AND d.purpose='queued_ack'))
          AND NOT EXISTS(SELECT 1 ${JOINS} WHERE t.id=outbox.task_id AND t.owner_openid=outbox.owner_openid AND ${GROUP_SCOPE} AND ${HEALTHY}
            AND t.state='waiting' AND t.active=0
            AND outbox.event_key=t.event_key AND outbox.id='ack:queued:'||e.event_key
            AND ((e.proactive=0 AND outbox.msg_id=e.msg_id
              AND EXISTS(SELECT 1 FROM task_notifications n WHERE n.task_id=t.id AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch)
              AND EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=outbox.id AND d.mode='passive' AND d.purpose='queued_ack'))
              OR ${acceptedGroupIntakeSql('t')})))
          OR (EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=outbox.id AND d.mode='active')
            AND NOT EXISTS(SELECT 1 FROM sessions s WHERE s.owner_openid=outbox.owner_openid AND s.proactive_enabled=1)))`, [taskId]),
    stmt(c, `UPDATE task_notifications SET next_wakeup_at=0,wakeup_claim_until=0,wakeup_claim_token=NULL
      WHERE task_id=? AND NOT EXISTS(SELECT 1 ${JOINS} WHERE t.id=task_notifications.task_id
        AND t.owner_openid=task_notifications.owner_openid AND t.epoch=task_notifications.epoch AND ${CURRENT} AND ${HEALTHY})`, [taskId]),
  ];
}

async function currentTask(c, taskId) {
  return first(c, `SELECT t.id,t.owner_openid,t.epoch,t.event_key,t.created_at,t.state,e.msg_id,e.reply_deadline,s.proactive_enabled,
    ${SOURCE_SEQUENCE} AS used_sequence ${JOINS} WHERE t.id=? AND ${CURRENT} AND ${HEALTHY}
      AND (e.reply_deadline>? OR ${admittedWorkSql('t')})`, [taskId, c.now()]);
}

async function progressText(c, task) {
  if (task.state === 'rendering') return '讲解内容已整理好，正在排版公式图片并检查显示效果。';
  const phase = await first(c, `SELECT
    (SELECT COUNT(*) FROM delegation_runs r WHERE r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.kind='child') children,
    (SELECT COUNT(*) FROM delegation_runs r WHERE r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.kind='child' AND r.state='completed') completed,
    EXISTS(SELECT 1 FROM delegation_runs r WHERE r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch
      AND r.call_id='finalization' AND r.state IN ('prepared','running')) finalizing,
    (SELECT state FROM workspace_task_runs w WHERE w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch) workspace_state,
    EXISTS(SELECT 1 FROM memory_runs m WHERE m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch AND m.state='running') memory_running
    FROM tasks t WHERE t.id=?`, [task.id]);
  if (phase.finalizing || ['collecting','finishing'].includes(phase.workspace_state)) return '正在整理并检查最终结果。';
  if (phase.children) return `任务正在继续，已完成 ${phase.completed} 个子任务，正在${phase.completed === phase.children ? '核对汇总结果' : '处理其余部分'}。`;
  if (phase.workspace_state) return '我还在处理，暂时没有新的结果。';
  if (phase.memory_running) return '正在梳理已有资料，随后继续处理任务。';
  return '任务正在处理中，结果还在整理。';
}

/** Atomically records notifications; sending belongs exclusively to the existing outbox worker. */
export async function queueGroupProgress(c, taskId) {
  const now = c.now(), task = await currentTask(c, taskId), statements = cleanup(c, taskId);
  if (!task) { await c.db.batch(statements); return { queued: false }; }
  const previous = await rows(c, `SELECT o.id,o.state,${NOTICE_TIME} last_notice_at
    FROM tasks t JOIN outbox o ON o.task_id=t.id AND o.owner_openid=t.owner_openid
    LEFT JOIN outbox_delivery d ON d.outbox_id=o.id ${DELIVERY_JOIN}
    WHERE t.id=? AND ${COUNTED_NOTICE} ORDER BY last_notice_at,o.id`, [taskId]);
  const blocked = previous.some(row => ['pending','sending','unknown','failed','blocked'].includes(row.state));
  const due = !previous.length || now - previous.at(-1).last_notice_at >= GROUP_PROGRESS_INTERVAL_MS;
  const mode = task.reply_deadline > now && task.used_sequence < 3 ? 'passive' : task.proactive_enabled === 1 ? 'active' : null;
  statements.push(stmt(c, `INSERT OR IGNORE INTO task_notifications(task_id,owner_openid,epoch,created_at)
    SELECT t.id,t.owner_openid,t.epoch,? ${JOINS} WHERE t.id=? AND ${CURRENT} AND ${HEALTHY}
      AND (e.reply_deadline>? OR ${admittedWorkSql('t')})`, [now, taskId, now]));
  // Existing receipts remain exactly as delivered, and acquire only explicit passive metadata.
  statements.push(stmt(c, `INSERT OR IGNORE INTO outbox_delivery(outbox_id,mode,purpose,created_at)
    SELECT o.id,'passive','ack',t.created_at ${JOINS} JOIN outbox o ON o.task_id=t.id AND o.owner_openid=t.owner_openid
    WHERE t.id=? AND o.id='ack:'||t.event_key AND ${CURRENT}`, [taskId]));
  let insertion = -1, id, purpose;
  if (!blocked && due && mode) {
    purpose = previous.length ? 'progress' : 'ack';
    const slot = Math.floor(now / GROUP_PROGRESS_INTERVAL_MS);
    id = purpose === 'ack' ? `ack:${task.event_key}` : `progress:${taskId}:${slot}`;
    const content = purpose === 'ack' ? '收到，这个任务我来处理。' : await progressText(c, task);
    const noticeCondition = purpose === 'ack'
      ? `NOT EXISTS(SELECT 1 FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND ${COUNTED_NOTICE})`
      : `EXISTS(SELECT 1 FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND ${COUNTED_NOTICE})
        AND NOT EXISTS(SELECT 1 FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id ${DELIVERY_JOIN}
          WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND ${COUNTED_NOTICE} AND ${NOTICE_TIME}>${now - GROUP_PROGRESS_INTERVAL_MS})`;
    insertion = statements.length;
    statements.push(stmt(c, `INSERT OR IGNORE INTO outbox(id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,t.id,t.owner_openid,${mode === 'passive' ? 'e.msg_id' : '?'},${mode === 'passive' ? `${SOURCE_SEQUENCE}+1` : '1'},?,?,
        ${mode === 'passive' ? 'e.reply_deadline' : '?'} ${JOINS}
      JOIN task_notifications n ON n.task_id=t.id AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch
      WHERE t.id=? AND ${CURRENT} AND ${HEALTHY} AND t.lease_until<=? AND ${NO_BROKEN_NOTICE} AND ${NO_PENDING_NOTICE}
        AND ${noticeCondition} AND ${mode === 'passive' ? `e.reply_deadline>? AND ${SOURCE_SEQUENCE}<3`
          : `(e.reply_deadline<=? OR ${SOURCE_SEQUENCE}>=3) AND s.proactive_enabled=1`}
        AND (e.reply_deadline>? OR ${admittedWorkSql('t')}) RETURNING id`,
    [id, ...(mode === 'active' ? [`active:${purpose}:${taskId}:${purpose === 'ack' ? 'ack' : slot}`] : []), content, now,
      ...(mode === 'active' ? [now + FILE_RETENTION_MS] : []), taskId, now, now, now]));
    statements.push(stmt(c, `INSERT OR IGNORE INTO outbox_delivery(outbox_id,mode,purpose,created_at)
      SELECT id,?,?,? FROM outbox WHERE id=? AND task_id=? AND owner_openid=?`, [mode, purpose, now, id, taskId, task.owner_openid]));
  }
  const result = await c.db.batch(statements);
  return { queued: insertion >= 0 && !!result[insertion]?.results?.length, ...(id ? { outboxId: id, mode, purpose } : {}) };
}

/** Pure eligibility check; the runtime owns the separate durable queue-wakeup claim. */
export async function groupProgressWaiting(c, taskId) {
  return !!await first(c, `SELECT t.id ${JOINS} JOIN task_notifications n
      ON n.task_id=t.id AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch
    WHERE t.id=? AND ${CURRENT} AND ${HEALTHY} AND ${NO_BROKEN_NOTICE}
      AND (e.reply_deadline>? OR ${admittedWorkSql('t')})
      AND (s.proactive_enabled=1 OR (e.reply_deadline>? AND ${SOURCE_SEQUENCE}<3)
        OR EXISTS(SELECT 1 FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id
          WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND ${NOTICE} AND o.state IN ('pending','sending')))`, [taskId, c.now(), c.now()]);
}

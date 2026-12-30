import { first } from './state.mjs';

// Coordinator metadata only. Model execution and credentials stay in Engine.
export async function mathRenderTaskHandoffReady(c, taskId) {
  const record = await first(c, `SELECT m.state,m.response_id,m.error_code,m.parent_finalized_at,n.session_id,n.turn_id,n.state AS native_state
    FROM math_render_runs m LEFT JOIN math_render_native_runs n ON n.task_id=m.task_id WHERE m.task_id=?`, [taskId]);
  if (!record) return null;
  if (record.parent_finalized_at != null) return record.session_id && await first(c,
    'SELECT webhook_id FROM workspace_events WHERE task_id=? AND session_id=? AND processed_at IS NULL LIMIT 1', [taskId, record.session_id]) ? false : null;
  const task = await first(c, 'SELECT active,cancel_requested FROM tasks WHERE id=?', [taskId]);
  if (!task?.active || task.cancel_requested || record.error_code || record.state !== 'running') return false;
  if (record.session_id) return record.native_state === 'running' && !!record.turn_id && !await first(c,
    `SELECT webhook_id FROM workspace_events WHERE task_id=? AND session_id=? AND processed_at IS NULL
      UNION ALL SELECT id FROM outbox WHERE task_id=? AND state IN ('pending','sending') LIMIT 1`, [taskId, record.session_id, taskId]);
  if (!record.response_id) return false;
  return !await first(c, `SELECT webhook_id FROM model_events WHERE task_id=? AND response_id=? AND processed_at IS NULL
    UNION ALL SELECT id FROM outbox WHERE task_id=? AND state IN ('pending','sending') LIMIT 1`, [taskId, record.response_id, taskId]);
}

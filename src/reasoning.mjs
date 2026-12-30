import { first, RemoteError, stmt } from './state.mjs';

export const REASONING_EFFORTS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']);
// Keep the historical fallback for tasks created before effort snapshots existed.
export const DEFAULT_REASONING_EFFORT = 'max';
export const defaultReasoningEffort = env => env?.ADMIN_ONLY === '1' ? 'xhigh' : DEFAULT_REASONING_EFFORT;
const supported = new Set(REASONING_EFFORTS);
const aliases = { 低: 'low', 中: 'medium', 高: 'high', 很高: 'xhigh', 最高: 'max' };

export function parseReasoningCommand(text) {
  if (typeof text !== 'string') return null;
  const value = text.trim();
  const command = /^\/(?:think|reasoning)(?:\s+([\s\S]*))?$/i.exec(value)
    || /^思考力度\s*([\s\S]*)$/.exec(value);
  if (!command) return null;
  const argument = (command[1] || '').trim().toLowerCase();
  if (!argument || ['show', '查看', '显示'].includes(argument)) return { type: 'show' };
  const effort = Object.hasOwn(aliases, argument) ? aliases[argument] : argument;
  return supported.has(effort) ? { type: 'set', effort } : { type: 'invalid' };
}

export async function reasoningPreference(c, owner) {
  const preference = owner === undefined
    ? await first(c, 'SELECT effort FROM reasoning_options WHERE id=1')
    : await first(c, 'SELECT o.effort FROM reasoning_options o JOIN sessions s ON s.id=o.id WHERE s.owner_openid=?', [owner]);
  return supported.has(preference?.effort) ? preference.effort : defaultReasoningEffort(c.env);
}

export function reasoningPreferenceStatement(c, eventKey, effort) {
  if (!supported.has(effort)) throw new RemoteError('reasoning_effort_invalid');
  return stmt(c, `INSERT INTO reasoning_options(id,effort)
    SELECT s.id,? FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
      WHERE e.event_key=? AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
        AND e.processed=0 AND e.reply_deadline>?
    ON CONFLICT(id) DO UPDATE SET effort=excluded.effort`,
  [effort, eventKey, c.now()]);
}

// V2 admits into deciding before classification. Freeze the main effort here, independent of Luna.
export function taskReasoningStatement(c, taskId) {
  return stmt(c, `INSERT OR IGNORE INTO task_reasoning(task_id,effort)
    SELECT t.id,COALESCE(o.effort,?) FROM tasks t
    JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    LEFT JOIN reasoning_options o ON o.id=s.id
    WHERE t.id=? AND t.state IN ('queued','waiting','deciding') AND t.response_id IS NULL AND t.request_json IS NULL
      AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%') AND e.processed=0 AND e.reply_deadline>?`,
  [defaultReasoningEffort(c.env), taskId, c.now()]);
}

function snapshotEffort(task) {
  if (typeof task?.request_json !== 'string') return null;
  try {
    const effort = JSON.parse(task.request_json)?.reasoning?.effort;
    return supported.has(effort) ? effort : null;
  } catch { return null; }
}

export function frozenReasoningEffort(task) {
  return snapshotEffort(task) || DEFAULT_REASONING_EFFORT;
}

export async function taskReasoningEffort(c, task, pinned) {
  const frozen = snapshotEffort(task);
  if (frozen) return frozen;
  if (!task?.id) return DEFAULT_REASONING_EFFORT;
  if (pinned !== undefined) return supported.has(pinned) ? pinned : DEFAULT_REASONING_EFFORT;
  const saved = await first(c, 'SELECT effort FROM task_reasoning WHERE task_id=?', [task.id]);
  return supported.has(saved?.effort) ? saved.effort : DEFAULT_REASONING_EFFORT;
}

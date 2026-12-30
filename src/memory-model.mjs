import { tierMultiplier, astraTokenMicros, MAX_INPUT_TOKENS, MODEL_OUTPUT_CAPACITY, MONTHLY_LIMIT, POLL_MS, RemoteError, first, run, singaporeMonth, stmt, budgetEnforced, admittedWorkSql } from './state.mjs';
import { BUDGET_TOTAL_SQL, MEMORY_RESERVE_MICROS, memoryCommitStatements, memoryPlanFromRun, validateMemoryResponse } from './memory.mjs';

const OPENAI = 'https://api.openai.com/v1';
const TERMINAL = ['completed', 'failed', 'cancelled', 'incomplete'];
const LEASE = 'EXISTS(SELECT 1 FROM tasks t WHERE t.id=? AND t.lease_token=? AND t.lease_until>?)';
const ADMISSION = `EXISTS(SELECT 1 FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
  WHERE t.id=? AND t.lease_token=? AND t.lease_until>? AND t.state='queued' AND t.active=1
    AND t.response_id IS NULL AND t.cancel_requested=0 AND s.halted=0
    AND t.owner_openid=memory_runs.owner_openid AND t.epoch=memory_runs.epoch
    AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch
    AND (${admittedWorkSql('t')} OR (t.event_key NOT LIKE 'c2c:%' AND t.event_key NOT LIKE 'group:%')
      OR EXISTS(SELECT 1 FROM events e WHERE e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.reply_deadline>?)))`;

function leaseArgs(c, task) { return [task.id, task.lease_token, c.now()]; }

async function currentParent(c, task) {
  return first(c, `SELECT t.*,s.owner_openid AS session_owner,s.epoch AS session_epoch,s.halted AS session_halted,${admittedWorkSql('t')} AS work_admitted,
    (SELECT reply_deadline FROM events WHERE event_key=t.event_key) AS reply_deadline
    FROM tasks t LEFT JOIN sessions s ON s.owner_openid=t.owner_openid WHERE t.id=? AND t.lease_token=? AND t.lease_until>?`, leaseArgs(c, task));
}

function unsubmitted(task) { return task.state === 'queued' && task.active === 1 && !task.response_id; }
function stopped(task) { return task.cancel_requested || task.owner_openid !== task.session_owner || task.epoch !== task.session_epoch; }
function expired(c, task) { return !task.work_admitted && /^(?:c2c|group):/.test(task.event_key) && !(task.reply_deadline > c.now()); }
function errorCode(error, fallback) {
  return typeof error?.code === 'string' && /^[a-z0-9_]{1,70}$/.test(error.code)
    ? error.code.startsWith('memory_') ? error.code : `memory_${error.code}` : fallback;
}

async function releaseParent(c, task, delay = 0, resetAttempts = false, code = null) {
  await run(c, `UPDATE tasks SET lease_until=0,next_run_at=CASE WHEN cancel_requested=1 THEN ? ELSE ? END,
    attempts=CASE WHEN ? THEN 0 ELSE attempts END,updated_at=?,
    error_code=CASE WHEN state='queued' AND active=1 AND response_id IS NULL THEN ? ELSE error_code END
    WHERE id=? AND lease_token=? AND lease_until>?`,
  [c.now(), c.now() + delay, resetAttempts ? 1 : 0, c.now(), code, ...leaseArgs(c, task)]);
}

async function finishParent(c, task, io, code, state = 'failed') {
  const current = await currentParent(c, task);
  if (!current) return { status: 'lease_lost' };
  if (!unsubmitted(current)) {
    await releaseParent(c, current);
    return { status: 'settled' };
  }
  if (stopped(current)) { state = 'cancelled'; code = 'memory_cancelled'; }
  // This parent has not started its ordinary answer. Memory fees remain in their own ledger.
  await io.finish(c, current, state, null, code, true);
  return { status: state, code };
}

async function defer(c, task, memoryRun, code, resetAttempts = false) {
  if (!await currentParent(c, task)) return { status: 'lease_lost', ...(memoryRun ? { runId: memoryRun.id } : {}) };
  if (memoryRun) await run(c, `UPDATE memory_runs SET error_code=?,updated_at=? WHERE id=? AND ${LEASE}`,
    [code, c.now(), memoryRun.id, ...leaseArgs(c, task)]);
  await releaseParent(c, task, POLL_MS, resetAttempts, code);
  return { status: resetAttempts ? 'running' : 'deferred', ...(memoryRun ? { runId: memoryRun.id } : {}) };
}

// Legacy, unmarked default summaries retain their original hold. The newer
// request explicitly records its cache policy, including on standard service.
const LEGACY_MEMORY_RESERVE_MICROS = Math.ceil(MAX_INPUT_TOKENS * 2.5 + MODEL_OUTPUT_CAPACITY * 10);
const ASTRA = /^gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/;
function pricedAstra(request) {
  return ASTRA.test(request?.model) && (['fast', 'priority'].includes(request.service_tier)
    || (request.service_tier === 'default' && request.prompt_cache_options?.ttl === '30m'));
}

function usage(body, memoryRun) {
  const input = body?.usage?.input_tokens;
  const output = body?.usage?.output_tokens;
  if (!Number.isSafeInteger(input) || input < 0 || !Number.isSafeInteger(output) || output < 0) return null;
  // The frozen request forbids tools. Unexpected tool records cannot be priced as a text-only call.
  if (body.output !== undefined && (!Array.isArray(body.output)
    || body.output.some(item => !item || !['message', 'reasoning'].includes(item.type)))) return null;
  let request;
  try { request = JSON.parse(memoryRun.request_json); }
  catch { return null; }
  const astra = pricedAstra(request);
  if (astra && ((body.model && !ASTRA.test(body.model))
    || ![undefined, null, 'default', 'fast', 'priority'].includes(body.service_tier))) return null;
  const multiplier = tierMultiplier(request?.service_tier, body.service_tier);
  const micros = astra ? astraTokenMicros(body.usage, request, multiplier) : Math.ceil((input * 2.5 + output * 10) * multiplier);
  return Number.isSafeInteger(micros) ? { input, output, micros } : null;
}

async function settle(c, task, memoryRun, io, state, body = null, code = null, knownNoCharge = false) {
  const current = await currentParent(c, task);
  if (!current) return { status: 'lease_lost', runId: memoryRun.id };
  const charge = usage(body, memoryRun);
  const amount = charge ? charge.micros : knownNoCharge ? 0 : memoryRun.budget_micros;
  const settled = !!charge || knownNoCharge;
  const mismatch = budgetEnforced(c.env) && amount > memoryRun.reserved_micros;
  let result;
  if (state === 'completed' && !memoryRun.committed_version && !mismatch) {
    if (unsubmitted(current) && !stopped(current) && !current.session_halted) {
      try { result = validateMemoryResponse(body, memoryPlanFromRun(memoryRun)); }
      catch (error) { state = 'failed'; code = errorCode(error, 'memory_output_invalid'); }
    } else { state = 'superseded'; code = 'memory_superseded'; }
  }
  if (memoryRun.committed_version && state === 'completed') code = null;
  if (mismatch) { state = 'budget_mismatch'; code = 'memory_budget_mismatch'; }
  if (!settled && !code) code = 'memory_usage_unconfirmed';
  const now = c.now();
  const statements = result ? memoryCommitStatements(c, current, memoryRun, result) : [];
  statements.push(stmt(c, `UPDATE memory_runs SET
    state=CASE WHEN ?=1 AND committed_version IS NULL THEN 'superseded' ELSE ? END,
    error_code=CASE WHEN ?=1 AND committed_version IS NULL THEN 'memory_superseded' ELSE ? END,
    settled=?,budget_micros=?,settled_month=?,input_tokens=COALESCE(?,input_tokens),output_tokens=?,updated_at=?
    WHERE id=? AND ${LEASE}`,
  [result ? 1 : 0, state, result ? 1 : 0, code, settled ? 1 : 0, amount,
    settled ? singaporeMonth(now) : null, charge?.input ?? null, charge?.output ?? null, now, memoryRun.id, ...leaseArgs(c, current)]));
  if (mismatch) statements.push(stmt(c, `UPDATE sessions SET halted=1 WHERE owner_openid=? AND ${LEASE}`, [current.owner_openid, ...leaseArgs(c, current)]));
  statements.push(stmt(c, `UPDATE model_events SET processed_at=COALESCE(processed_at,?)
    WHERE task_id=? AND response_id=? AND ${LEASE}`, [now, current.id, memoryRun.response_id, ...leaseArgs(c, current)]));
  await c.db.batch(statements);
  const saved = await first(c, 'SELECT * FROM memory_runs WHERE id=?', [memoryRun.id]);
  if (saved.state === 'completed' && saved.committed_version) {
    await releaseParent(c, current, 0, true);
    return { status: 'completed', runId: saved.id };
  }
  const outcome = await finishParent(c, current, io, saved.error_code || 'memory_response_failed',
    saved.state === 'cancelled' || saved.state === 'cancelled_unknown' ? 'cancelled' : 'failed');
  return { ...outcome, runId: saved.id };
}

function responseMatches(body, memoryRun) {
  if (!body || body.id !== memoryRun.response_id) throw new RemoteError('memory_response_invalid');
  if (![...TERMINAL, 'queued', 'in_progress'].includes(body.status)) throw new RemoteError('memory_response_invalid');
}

async function consumeResponse(c, task, memoryRun, io, body, cancelling = false) {
  responseMatches(body, memoryRun);
  if (TERMINAL.includes(body.status)) return settle(c, task, memoryRun, io, body.status, body,
    body.status === 'completed' ? null : `memory_response_${body.status}`);
  if (cancelling && task.attempts >= 3) return settle(c, task, memoryRun, io, 'cancelled_unknown', null, 'memory_cancelled_unknown');
  return defer(c, task, memoryRun, cancelling ? 'memory_cancel_pending' : null, !cancelling);
}

async function poll(c, task, memoryRun, io, pendingEvent) {
  const current = await currentParent(c, task);
  if (!current) return { status: 'lease_lost', runId: memoryRun.id };
  const url = `${OPENAI}/responses/${encodeURIComponent(memoryRun.response_id)}`;
  const cancelling = !pendingEvent && (stopped(current) || !unsubmitted(current));
  if (cancelling) {
    let cancelError;
    try {
      const body = await io.fetch(c, `${url}/cancel`, { method: 'POST', headers: io.headers });
      return await consumeResponse(c, current, memoryRun, io, body, true);
    } catch (error) { cancelError = error; }
    // A cancellation may have raced a terminal response. Reconcile that same response, never create another.
    try {
      const body = await io.fetch(c, url, { headers: io.headers });
      responseMatches(body, memoryRun);
      if (TERMINAL.includes(body.status)) return await consumeResponse(c, current, memoryRun, io, body, true);
    } catch (error) {
      if ([400, 401, 403, 404, 410].includes(error.status)) {
        return settle(c, current, memoryRun, io, 'response_unknown', null, 'memory_response_unavailable');
      }
    }
    if (current.attempts >= 3 || (cancelError.status >= 400 && cancelError.status < 500 && ![408, 429].includes(cancelError.status))) {
      return settle(c, current, memoryRun, io, 'cancelled_unknown', null, 'memory_cancelled_unknown');
    }
    return defer(c, current, memoryRun, errorCode(cancelError, 'memory_cancel_pending'));
  }
  try {
    const body = await io.fetch(c, url, { headers: io.headers });
    return await consumeResponse(c, current, memoryRun, io, body);
  } catch (error) {
    if ([400, 401, 403, 404, 410].includes(error.status) || current.attempts >= 3) {
      return settle(c, current, memoryRun, io, 'response_unknown', null,
        [400, 401, 403, 404, 410].includes(error.status) ? 'memory_response_unavailable' : 'memory_response_unknown');
    }
    return defer(c, current, memoryRun, errorCode(error, 'memory_poll_failed'));
  }
}

async function submitPrepared(c, task, memoryRun, io) {
  const current = await currentParent(c, task);
  if (!current) return { status: 'lease_lost', runId: memoryRun.id };
  if (!unsubmitted(current) || stopped(current)) return settle(c, current, memoryRun, io, 'cancelled', null, 'memory_cancelled', true);
  let reserve;
  try {
    const { request } = memoryPlanFromRun(memoryRun);
    reserve = pricedAstra(request) ? MEMORY_RESERVE_MICROS * tierMultiplier(request.service_tier) : LEGACY_MEMORY_RESERVE_MICROS;
    if (!Array.isArray(request.tools) || request.tools.length || request.tool_choice !== 'none'
      || !Number.isSafeInteger(memoryRun.input_tokens) || memoryRun.input_tokens < 0 || memoryRun.input_tokens > MAX_INPUT_TOKENS
      || (request.max_output_tokens != null && (!Number.isSafeInteger(request.max_output_tokens)
        || request.max_output_tokens < 1 || request.max_output_tokens > MODEL_OUTPUT_CAPACITY))) {
      throw new RemoteError('memory_run_invalid');
    }
  }
  catch { return settle(c, current, memoryRun, io, 'failed', null, 'memory_run_invalid', true); }
  const month = singaporeMonth(c.now());
  const reserved = await first(c, `UPDATE memory_runs SET state='submitting',reserved_micros=?,budget_micros=?,budget_month=?,updated_at=?
    WHERE id=? AND state='prepared' AND ${ADMISSION}
      AND base_version=COALESCE((SELECT version FROM conversation_memories m WHERE m.owner_openid=memory_runs.owner_openid AND m.epoch=memory_runs.epoch),0)
      AND (?=0 OR (${BUDGET_TOTAL_SQL})+?<=?) RETURNING *`,
  [reserve, reserve, month, c.now(), memoryRun.id,
    ...leaseArgs(c, current), c.now(), budgetEnforced(c.env) ? 1 : 0, month, month, reserve, MONTHLY_LIMIT]);
  if (!reserved) {
    const latest = await currentParent(c, current);
    if (!latest) return { status: 'lease_lost', runId: memoryRun.id };
    const observed = await first(c, 'SELECT state FROM memory_runs WHERE id=?', [memoryRun.id]);
    if (observed?.state !== 'prepared') return { status: 'lease_lost', runId: memoryRun.id };
    return settle(c, latest, memoryRun, io, 'failed', null,
      stopped(latest) ? 'memory_cancelled' : expired(c, latest) ? 'memory_reply_window_expired' : 'memory_budget_blocked', true);
  }
  let body;
  try { body = await io.fetch(c, `${OPENAI}/responses`, { method: 'POST', headers: io.headers, body: reserved.request_json }); }
  catch (error) {
    const rejected = (error.status >= 400 && error.status < 500 && error.status !== 408) || error.code === 'pump_deadline_exhausted';
    return settle(c, current, reserved, io, rejected ? 'failed' : 'submission_unknown', null,
      rejected ? 'memory_submission_rejected' : 'memory_submission_unknown', rejected);
  }
  if (typeof body?.id !== 'string' || !/^resp_[A-Za-z0-9_-]{1,240}$/.test(body.id)) {
    return settle(c, current, reserved, io, 'submission_unknown', null, 'memory_submission_unknown');
  }
  // Recording the unique POST's known identity remains safe after lease loss; it permits late fee reconciliation.
  // Checkpoint, parent state, and financial writes still require the current parent lease.
  const saved = await first(c, `UPDATE memory_runs SET response_id=?,state='running',error_code=NULL,updated_at=?
    WHERE id=? AND response_id IS NULL AND state IN ('submitting','submission_unknown') RETURNING *`, [body.id, c.now(), reserved.id]);
  if (!saved) return { status: 'lease_lost', runId: reserved.id };
  if (TERMINAL.includes(body.status)) return settle(c, current, saved, io, body.status, body,
    body.status === 'completed' ? null : `memory_response_${body.status}`);
  return defer(c, current, saved, null, true);
}

async function advanceRun(c, task, memoryRun, io) {
  if (memoryRun.state === 'prepared') return submitPrepared(c, task, memoryRun, io);
  if (memoryRun.state === 'submitting') return settle(c, task, memoryRun, io, 'submission_unknown', null, 'memory_submission_interrupted');
  const event = memoryRun.response_id && await first(c,
    'SELECT webhook_id FROM model_events WHERE task_id=? AND response_id=? AND processed_at IS NULL LIMIT 1', [task.id, memoryRun.response_id]);
  if (memoryRun.state === 'running' || (event && !memoryRun.settled)) return poll(c, task, memoryRun, io, !!event);
  if (event) await run(c, `UPDATE model_events SET processed_at=COALESCE(processed_at,?) WHERE task_id=? AND response_id=? AND ${LEASE}`,
    [c.now(), task.id, memoryRun.response_id, ...leaseArgs(c, task)]);
  if (memoryRun.state === 'completed' && memoryRun.committed_version) {
    await releaseParent(c, task);
    return { status: 'settled', runId: memoryRun.id };
  }
  return { ...await finishParent(c, task, io, memoryRun.error_code || 'memory_response_failed',
    memoryRun.state.startsWith('cancelled') ? 'cancelled' : 'failed'), runId: memoryRun.id };
}

export async function beginMemoryRun(c, task, plan, io) {
  const existing = await first(c, 'SELECT * FROM memory_runs WHERE task_id=? AND base_version=?', [task.id, plan.baseVersion]);
  if (existing) return advanceRun(c, task, existing, io);
  const current = await currentParent(c, task);
  if (!current) return { status: 'lease_lost' };
  if (!unsubmitted(current) || stopped(current)) return finishParent(c, current, io, 'memory_cancelled', 'cancelled');
  if (current.session_halted || expired(c, current)) return finishParent(c, current, io,
    current.session_halted ? 'memory_budget_blocked' : 'memory_reply_window_expired');
  let count;
  try {
    const { model, instructions, input, reasoning, tools, tool_choice, text } = plan.request;
    count = await io.fetch(c, `${OPENAI}/responses/input_tokens`, { method: 'POST', headers: io.headers,
      body: JSON.stringify({ model, instructions, input, reasoning, tools, tool_choice, text }) });
  } catch (error) {
    if (['network_unknown', 'response_read_unknown', 'pump_deadline_exhausted'].includes(error.code)
      || error.status === 429 || error.status >= 500) return defer(c, current, null, errorCode(error, 'memory_count_failed'));
    return finishParent(c, current, io, 'memory_count_failed');
  }
  if (!Number.isSafeInteger(count?.input_tokens) || count.input_tokens < 0) return finishParent(c, current, io, 'memory_count_invalid');
  if (count.input_tokens > MAX_INPUT_TOKENS) return { status: 'too_large', inputTokens: count.input_tokens };
  await run(c, `INSERT OR IGNORE INTO memory_runs
    (id,task_id,owner_openid,epoch,base_version,source_task_ids_json,source_digest,request_json,input_tokens,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE ${LEASE}`,
  [c.uuid(), current.id, current.owner_openid, current.epoch, plan.baseVersion, JSON.stringify(plan.sourceTaskIds),
    plan.sourceDigest, JSON.stringify(plan.request), count.input_tokens, c.now(), c.now(), ...leaseArgs(c, current)]);
  const saved = await first(c, 'SELECT * FROM memory_runs WHERE task_id=? AND base_version=?', [current.id, plan.baseVersion]);
  return saved ? advanceRun(c, current, saved, io) : { status: 'lease_lost' };
}

export async function advanceMemoryRun(c, task, io) {
  const memoryRun = await first(c, `SELECT r.* FROM memory_runs r WHERE r.task_id=? AND (
    r.state IN ('prepared','submitting','running')
    OR EXISTS(SELECT 1 FROM model_events e WHERE e.task_id=r.task_id AND e.response_id=r.response_id AND e.processed_at IS NULL)
    OR (r.state<>'completed' AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=r.task_id AND t.state='queued' AND t.active=1 AND t.response_id IS NULL)))
    ORDER BY EXISTS(SELECT 1 FROM model_events e WHERE e.task_id=r.task_id AND e.response_id=r.response_id AND e.processed_at IS NULL) DESC,
      r.base_version DESC,r.created_at DESC,r.id DESC LIMIT 1`, [task.id]);
  return memoryRun ? advanceRun(c, task, memoryRun, io) : false;
}

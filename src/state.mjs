import { Buffer } from 'node:buffer';
import { uniqueKeys } from './json-keys.mjs';
import { acceptedGroupIntakeSql } from './group-intake.mjs';
import { acceptedContextIntakeSql } from './context-inputs.mjs';

export { MODEL } from './qq-model-policy.mjs';
export const QQ_SERVICE_TIER = 'default';
// Prefer the provider's actual tier when it reports one. A requested Fast
// tier is only a conservative estimate if the reply omits billing details.
export function tierMultiplier(requested, actual) {
  const tier = actual ?? requested;
  return tier === 'fast' || tier === 'priority' ? 2 : 1;
}
export const LEGACY_MODEL = 'gpt-6.1-sol';
export const MONTHLY_LIMIT = 100_000_000;
export const MAX_INPUT_TOKENS = 98304;
// Provider capacity for conservative reservations only; new requests omit max_output_tokens.
export const MODEL_OUTPUT_CAPACITY = 128000;
export const MAX_OUTPUT_TOKENS = MODEL_OUTPUT_CAPACITY; // Legacy export, not an application output limit.
export const LEASE_MS = 120_000;
export const POLL_MS = 60_000;

export function budgetEnforced(env) { return env?.BUDGET_ENFORCEMENT !== 'off'; }
export function maintenanceEnabled(env) { return env?.MAINTENANCE_MODE === '1'; }

// Standard USD per million tokens equals microdollars per token. Reads and writes are disjoint.
// https://developers.openai.com/api/docs/models/gpt-6.3-astra
// https://developers.openai.com/api/docs/guides/prompt-caching
export function astraTokenMicros(usage, request, multiplier) {
  const { input_tokens: input, output_tokens: output, input_tokens_details: details = {} } = usage;
  if (!details || typeof details !== 'object' || Array.isArray(details)) return null;
  const { cached_tokens: read = 0, cache_write_tokens: written = 0, cache_write_tokens_details: split } = details;
  if (![read, written].every(n => Number.isSafeInteger(n) && n >= 0) || read + written > input) return null;
  let shortWrites = written, longWrites = 0;
  if (split !== undefined) {
    shortWrites = split?.ttl_30m_tokens;
    longWrites = split?.ttl_12h_tokens;
    if (![shortWrites, longWrites].every(n => Number.isSafeInteger(n) && n >= 0) || shortWrites + longWrites !== written) return null;
  } else if (written) {
    const ttl = request?.prompt_cache_options?.ttl ?? '30m';
    if (ttl === '12h') { longWrites = written; shortWrites = 0; }
    else if (ttl !== '30m') return null;
  }
  const long = input > 272000;
  return ((input - read - written) * 8 + shortWrites * 10 + longWrites * 20) * (long ? 2 : 1) * multiplier
    + Math.ceil(read * (long ? 4 : 2) * multiplier / 5) + output * (long ? 60 : 40) * multiplier;
}

// A passive reply deadline limits new admission and delivery, not work already accepted.
// Durable same-task/scope evidence qualifies; snapshots and monetary holds do not.
// A new direct group request explicitly receipted into its queue before the passive
// deadline can start later when that group has opted into active delivery.
export function admittedWorkSql(task = 't') {
  if (!['t', 'tasks'].includes(task)) throw new TypeError('invalid task SQL alias');
  // The delegation check is for one task, not the owner's approval list.
  // Unary + keeps SQLite from selecting the owner/epoch index for this
  // predicate. Both sides are TEXT and the ownership check stays in place.
  const response = column => `(${column} GLOB 'resp_*' AND length(${column}) BETWEEN 6 AND 245
    AND ${column} NOT GLOB '*[^A-Za-z0-9_-]*')`;
  return `COALESCE((${response(`${task}.response_id`)}
    OR EXISTS(SELECT 1 FROM memory_runs m WHERE m.task_id=${task}.id AND m.owner_openid=${task}.owner_openid
      AND m.epoch=${task}.epoch AND ${response('m.response_id')})
    OR EXISTS(SELECT 1 FROM delegation_runs d WHERE d.task_id=${task}.id AND +d.owner_openid=${task}.owner_openid
      AND d.epoch=${task}.epoch AND ${response('d.response_id')})
    OR EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=${task}.id AND w.owner_openid=${task}.owner_openid
      AND w.epoch=${task}.epoch AND w.admitted=1)
    OR ${acceptedGroupIntakeSql(task)}
    OR ${acceptedContextIntakeSql(task)}
    OR EXISTS(SELECT 1 FROM task_notifications n JOIN events ne ON ne.event_key=${task}.event_key
      AND ne.owner_openid=${task}.owner_openid JOIN sessions ns ON ns.owner_openid=${task}.owner_openid
      JOIN outbox no ON no.id='ack:queued:'||ne.event_key AND no.task_id=${task}.id
      AND no.owner_openid=${task}.owner_openid AND no.event_key=ne.event_key AND no.msg_id=ne.msg_id
      JOIN outbox_delivery nd ON nd.outbox_id=no.id AND nd.mode='passive' AND nd.purpose='queued_ack'
      WHERE (n.task_id=${task}.id AND n.owner_openid=${task}.owner_openid AND n.epoch=${task}.epoch)
        AND (ns.epoch=${task}.epoch AND ns.kind='group' AND ns.proactive_enabled=1 AND ns.halted=0 AND ${task}.cancel_requested=0)
        AND (ne.conversation_kind='group' AND ne.proactive=0 AND ne.processed=1
          AND ne.event_key='group:'||ne.target_id||':'||ne.msg_id AND ne.target_id=ns.target_id)
        AND (${task}.owner_openid='group:'||ne.target_id
          AND length(ne.target_id) BETWEEN 1 AND 128 AND ne.target_id NOT GLOB '*[^A-Za-z0-9_-]*'
          AND length(ne.actor_openid) BETWEEN 1 AND 128 AND ne.actor_openid NOT GLOB '*[^A-Za-z0-9_-]*')
        AND (n.created_at=${task}.created_at AND nd.created_at=n.created_at
          AND n.created_at>=ne.received_at AND n.created_at<ne.reply_deadline))),0)`;
}

export function singaporeMonth(ms) {
  return new Date(ms + 8 * 3600_000).toISOString().slice(0, 7);
}

export function textLimit(text, count) {
  let result = '';
  let length = 0;
  for (const character of text) {
    if (length++ === count) break;
    result += character;
  }
  return result;
}

export { resultPage } from './chat-format.mjs';

const rawStatements = new WeakMap();
const D1_EXECUTION_METHODS = new Set(['all', 'run', 'first', 'raw']);
export function createInvocationBudget() { return { d1: 0, http: 0, d1Ms:0 }; }

// Count actual binding executions, not prepare/bind calls or statements inside one batch.
// Durable phases reserve room before external mutations; the meter never discards a
// known response by throwing only after a successful POST has already happened.
function meteredDatabase(db, budget, now) {
  if (!db) return db;
  // Sum elapsed binding time, not SQL statement counts or CPU time.
  // Keep synchronous test adapters synchronous and propagate failures.
  const measure=call=>{
    budget.d1++;
    const start=now();
    const finish=()=>{budget.d1Ms=(budget.d1Ms||0)+Math.max(0,now()-start);};
    let value;
    try{value=call();}catch(e){finish();throw e;}
    if(typeof value?.then==='function')return Promise.resolve(value).finally(finish);
    finish();return value;
  };
  const wrap = statement => {
    const original = rawStatements.get(statement) || statement;
    const proxy = new Proxy(original, { get(target, property) {
      if (property === 'bind') return (...args) => wrap(target.bind(...args));
      if (D1_EXECUTION_METHODS.has(property) && typeof target[property] === 'function') {
        return (...args) => measure(()=>target[property](...args));
      }
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    } });
    rawStatements.set(proxy, original);
    return proxy;
  };
  return new Proxy(db, { get(target, property) {
    if (property === 'prepare') return (...args) => wrap(target.prepare(...args));
    if (property === 'batch') return (statements, ...args) => {
      return measure(()=>target.batch(statements.map(statement => rawStatements.get(statement) || statement), ...args));
    };
    if (property === 'exec') return (...args) => measure(()=>target.exec(...args));
    const value = Reflect.get(target, property, target);
    return typeof value === 'function' ? value.bind(target) : value;
  } });
}

export function context(env, options = {}) {
  const budget = options.invocationBudget || createInvocationBudget();
  const fetchImpl = options.fetch || ((...args) => globalThis.fetch(...args));
  const result = {
    env, db: meteredDatabase(env.DB, budget, options.now||Date.now), invocationBudget: budget,
    fetch: (...args) => {
      if (maintenanceEnabled(env)) {
        const url = new URL(args[0] instanceof Request ? args[0].url : args[0]);
        if (url.origin !== 'https://api.bot.qq.com' || (url.pathname !== '/app/getAppAccessToken'
          && !/^\/v2\/(?:users|groups)\/[A-Za-z0-9_-]{1,128}\/messages$/.test(url.pathname))) throw new RemoteError('maintenance');
      }
      budget.http++; return fetchImpl.apply(result, args);
    },
    now: options.now || Date.now,
    uuid: options.uuid || (() => crypto.randomUUID()),
    deadline: options.deadline ?? Infinity,
    ctx: options.ctx || null,
    completionEvent: options.completionEvent === true,
    ...(typeof options.overrideStance === 'function' ? { overrideStance: options.overrideStance } : {}),
    remainingD1Calls: () => Math.max(0, 50 - budget.d1),
    remainingHttpCalls: () => Math.max(0, 50 - budget.http),
    remainingSubrequests: () => Math.max(0, 50 - budget.d1 - budget.http),
    canSpend: ({ d1 = 0, http = 0, reserve = 6 } = {}) => [d1, http, reserve].every(value => Number.isSafeInteger(value) && value >= 0)
      && budget.d1 + d1 + reserve <= 50 && budget.http + http + reserve <= 50
      && budget.d1 + budget.http + d1 + http + reserve <= 50,
  };
  result.fetchJson = (url, init, service, meta, timeoutMs, timing) => fetchJson(result, url, init, service, meta, timeoutMs, timing);
  return result;
}

export function stmt(c, sql, args = []) { return c.db.prepare(sql).bind(...args); }
export async function rows(c, sql, args = []) { return (await stmt(c, sql, args).all()).results || []; }
export async function first(c, sql, args = []) { return (await rows(c, sql, args))[0] || null; }
export async function run(c, sql, args = []) { return stmt(c, sql, args).run(); }

// One QQ app owns this database. Legacy private scope keys stay unchanged;
// disjoint group keys cannot collide with validated platform identifiers.
export function messageRoute(payload) {
  const d = payload?.d;
  const kind = payload?.t === 'C2C_MESSAGE_CREATE' ? 'private'
    : ['GROUP_AT_MESSAGE_CREATE', 'GROUP_MESSAGE_CREATE'].includes(payload?.t) ? 'group' : null;
  const valid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
  const actor = kind === 'private' ? d?.author?.user_openid : d?.author?.member_openid;
  const target = kind === 'private' ? actor : d?.group_openid;
  if (!kind || d?.author?.bot === true || !valid(actor) || !valid(target) || typeof d?.id !== 'string'
    || !d.id || d.id.length > 256 || /[\s\u0000-\u001f\u007f]/u.test(d.id)
    || (d.content !== undefined && typeof d.content !== 'string')) return null;
  const mentionsSelf = Array.isArray(d.mentions) && d.mentions.some(mention => mention
    && typeof mention === 'object' && !Array.isArray(mention) && mention.is_you === true);
  return { owner: kind === 'private' ? target : `group:${target}`, actor, kind, target,
    key: `${kind === 'private' ? 'c2c' : 'group'}:${target}:${d.id}`, msg: d.id,
    replyMs: kind === 'private' ? 3_600_000 : 300_000,
    proactive: payload.t === 'GROUP_MESSAGE_CREATE' && !mentionsSelf,
    role: kind === 'group' && ['member', 'admin', 'owner'].includes(d.author.member_role) ? d.author.member_role : 'member' };
}

// A completed local export has no model callback. Its saved QQ event must still belong to the bound private administrator.
export async function pendingMemoryExport(c, owner, key) {
  return first(c, `SELECT t.id FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch
    JOIN events e ON e.owner_openid=t.owner_openid AND t.event_key='memory-export:'||e.event_key
    JOIN outbox o ON o.task_id=t.id AND o.owner_openid=t.owner_openid AND o.event_key=e.event_key AND o.msg_id=e.msg_id
    WHERE s.id=1 AND s.kind='private' AND s.owner_openid=? AND e.event_key=?
      AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private' AND e.actor_openid=s.owner_openid
      AND e.target_id=s.owner_openid AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
      AND t.input_text='/memory export' AND t.active=0 AND t.state='completed' AND t.cancel_requested=0
      AND o.state IN ('pending','sending') LIMIT 1`, [owner, key]);
}

// Manual retrieval can span several QQ posts. Only the original completed
// private task can carry this control's delivery across queue invocations.
export async function pendingPrivateResult(c, owner, key) {
  return first(c, `SELECT t.id,COUNT(*) AS parts FROM events e
    JOIN sessions s ON s.id=1 AND s.kind='private' AND s.owner_openid=e.owner_openid
    JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=s.owner_openid AND i.epoch=s.epoch
    JOIN outbox o ON o.event_key=e.event_key AND o.owner_openid=s.owner_openid AND o.msg_id=e.msg_id
    JOIN tasks t ON t.id=o.task_id AND t.owner_openid=s.owner_openid AND t.epoch=s.epoch
    JOIN events src ON src.event_key=t.event_key AND src.owner_openid=t.owner_openid
    WHERE e.event_key=? AND e.owner_openid=? AND e.processed=1 AND e.conversation_kind='private'
      AND e.proactive=0 AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid
      AND (s.target_id IS NULL OR s.target_id=s.owner_openid) AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
      AND src.processed=1 AND src.proactive=0 AND src.actor_openid=s.owner_openid AND src.conversation_kind='private'
      AND src.target_id=s.owner_openid AND src.event_key='c2c:'||s.owner_openid||':'||src.msg_id AND src.rowid<e.rowid
      AND i.state='control' AND i.actor_openid=s.owner_openid AND i.intake_task_id IS NULL
      AND (i.user_text IN ('继续','/result') OR i.user_text GLOB '/result *')
      AND t.context_version=2 AND t.active=0 AND t.state='completed' AND t.cancel_requested=0
      AND substr(o.id,1,length(e.event_key)+7)='reply:'||e.event_key||':'
      AND o.state IN ('pending','sending') AND o.deadline>?
    GROUP BY t.id`, [key, owner, c.now()]);
}

// A reset can race a send. Retain its original delivery record without making a
// stopped, previous-epoch task wait for a reply that can no longer be claimed.
const PENDING_DELIVERY = `o.state IN ('pending','sending') AND NOT EXISTS(
  SELECT 1 FROM tasks stopped JOIN sessions s ON s.owner_openid=stopped.owner_openid
  WHERE stopped.id=o.task_id AND stopped.owner_openid=o.owner_openid
    AND stopped.cancel_requested=1 AND stopped.epoch<s.epoch)`;

export async function messageHandoffReady(payload, env, options = {}) {
  const c = context(env, options);
  const route = messageRoute(payload);
  if (!route) return false;
  // Maintenance only needs the original event and its own notice. A normal
  // handoff checks task, workspace and delivery in the same D1 snapshot.
  const maintenance = maintenanceEnabled(env);
  const event = await first(c, maintenance
    ? 'SELECT event_key,processed FROM events WHERE owner_openid=? AND msg_id=?'
    : `SELECT e.event_key,e.processed,t.id AS task_id,t.state,t.response_id,
        EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id) AS workspace,
        CASE WHEN t.id IS NOT NULL THEN EXISTS(SELECT 1 FROM outbox o WHERE o.event_key=e.event_key
          AND ${PENDING_DELIVERY}) END AS pending
      FROM events e LEFT JOIN tasks t ON t.event_key=e.event_key
      WHERE e.owner_openid=? AND e.msg_id=?`, [route.owner, route.msg]);
  if (!event?.processed) return false;
  const key = event.event_key;
  if (maintenance) return !await first(c,
    "SELECT id FROM outbox WHERE id=? AND event_key=? AND state IN ('pending','sending') LIMIT 1", [`maintenance:${key}`, key]);
  if (event.task_id != null) {
    const enqueued = options.enqueuedTaskIds?.includes(event.task_id);
    if (!enqueued && (['deciding', 'queued', 'submitting'].includes(event.state)
      || (event.state === 'running' && !event.response_id && !event.workspace))) return false;
    return !event.pending;
  }
  if (route.kind === 'private' && key === route.key && options.enqueuedTaskIds?.some(id => id.startsWith('memory-export-'))) {
    const pending = await pendingMemoryExport(c, route.owner, key);
    if (pending && options.enqueuedTaskIds.includes(pending.id)) return true;
  }
  if (route.kind === 'private' && key === route.key && env.ADMIN_ONLY === '1'
    && env.CONTEXT_RUNTIME_VERSION === '2' && options.enqueuedTaskIds?.length) {
    const pending = await pendingPrivateResult(c, route.owner, key);
    if (pending && options.enqueuedTaskIds.includes(pending.id)) return true;
  }
  return !await first(c, `SELECT o.id FROM outbox o WHERE o.event_key=? AND ${PENDING_DELIVERY} LIMIT 1`, [key]);
}

export async function finishModelEvent(webhookId, env, options = {}) {
  const c = context(env, options);
  const completed = await first(c, `UPDATE model_events SET processed_at=COALESCE(processed_at,?)
    WHERE webhook_id=?
      AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=model_events.task_id AND t.active=0
        AND t.state IN ('completed','failed','incomplete','cancelled','budget_mismatch','response_unknown','cancelled_unknown'))
      AND NOT EXISTS(SELECT 1 FROM outbox o WHERE o.task_id=model_events.task_id AND ${PENDING_DELIVERY})
    RETURNING webhook_id`, [c.now(), webhookId]);
  return !!completed;
}

export async function taskHandoffReady(taskId, env, options = {}) {
  const c = context(env, options);
  const { mathRenderTaskHandoffReady } = await import('./math-render-state.mjs');
  const math = await mathRenderTaskHandoffReady(c, taskId);
  if (math !== null) return math;
  const { proactiveTaskHandoffReady } = await import('./proactive.mjs');
  const proactive = await proactiveTaskHandoffReady(c, taskId);
  if (proactive !== null) return proactive;
  const { delegationTaskHandoffReady } = await import('./delegation.mjs');
  const delegated = await delegationTaskHandoffReady(c, taskId);
  if (delegated !== null) return delegated;
  const task = await first(c, 'SELECT state,response_id,active,cancel_requested FROM tasks WHERE id=?', [taskId]);
  if (!task) return true;
  const memory = await first(c, `SELECT r.state,r.response_id,
      EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=r.task_id AND m.response_id=r.response_id AND m.processed_at IS NULL) AS pending_event
    FROM memory_runs r WHERE r.task_id=? AND (r.state IN ('prepared','submitting','running')
      OR EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=r.task_id AND m.response_id=r.response_id AND m.processed_at IS NULL))
    ORDER BY pending_event DESC,r.created_at LIMIT 1`, [taskId]);
  if (memory) return memory.state === 'running' && !!memory.response_id && !memory.pending_event
    && !!task.active && !task.cancel_requested;
  const { workspaceTaskHandoffReady } = await import('./workspace-runtime.mjs');
  const workspaceReady = await workspaceTaskHandoffReady(c, taskId);
  if (workspaceReady !== null) return !(task.active && task.cancel_requested) && workspaceReady
    && !await first(c, `SELECT o.id FROM outbox o WHERE o.task_id=? AND ${PENDING_DELIVERY} LIMIT 1`, [taskId]);
  if (['queued', 'submitting'].includes(task.state) || (task.state === 'running' && !task.response_id)) return false;
  const terminal = task.active === 0 && ['completed', 'failed', 'incomplete', 'cancelled', 'budget_mismatch', 'response_unknown', 'cancelled_unknown'].includes(task.state);
  if (!terminal && task.active && task.cancel_requested) return false;
  if (!terminal && await first(c, 'SELECT webhook_id FROM model_events WHERE task_id=? AND processed_at IS NULL LIMIT 1', [taskId])) return false;
  return !await first(c, `SELECT o.id FROM outbox o WHERE o.task_id=? AND ${PENDING_DELIVERY} LIMIT 1`, [taskId]);
}

export async function finishTaskModelEvents(taskId, env, options = {}) {
  const c = context(env, options);
  // A retry must not rewrite already settled callbacks.
  await run(c, `UPDATE model_events SET processed_at=? WHERE task_id=? AND processed_at IS NULL
    AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=model_events.task_id AND t.active=0
      AND t.state IN ('completed','failed','incomplete','cancelled','budget_mismatch','response_unknown','cancelled_unknown'))
    AND NOT EXISTS(SELECT 1 FROM outbox o WHERE o.task_id=model_events.task_id AND ${PENDING_DELIVERY})`,
  [c.now(), taskId]);
}

export class RemoteError extends Error {
  constructor(code, status = 0) { super(code); this.code = code; this.status = status; }
}

// Only direct conversations may switch speakers. An error envelope must
// not contain a nested completion, usage, or a conflicting failure code.
function errorOnly(body) {
  const error=body?.error;
  return !!error&&typeof error==='object'&&!Array.isArray(error)&&Object.keys(body).length===1
    &&Object.entries(error).every(([k,v])=>['code','message','type','param'].includes(k)
      &&(v===null||typeof v==='string'));
}
function refusedForCredit(provider,url,status,body) {
  if(!errorOnly(body))return false;
  const error=body.error;
  if(error.type!=null&&!['invalid_request_error','insufficient_quota','insufficient_balance',
    'credit_balance_exhausted','billing_error'].includes(error.type))return false;
  if(provider==='openai'&&url==='https://api.openai.com/v1/responses')
    return [400,402,403,429].includes(status)&&['credit_balance_exhausted','insufficient_quota'].includes(error.code);
  // DeepSeek also reports an HTTP 402 with a generic invalid_request_error
  // code or just a message. A missing/empty error object is inconclusive.
  return provider==='deepseek'&&url==='https://api.deepseek.com/chat/completions'&&status===402
    &&(error.code==null?!!error.message?.trim():['insufficient_balance','invalid_request_error'].includes(error.code));
}

export async function fetchJson(c, url, init = {}, provider = 'openai', receipt = null, timeoutMs = 10_000, timing=null) {
  if (maintenanceEnabled(c.env) && provider !== 'qq') throw new RemoteError('maintenance');
  const remaining = c.deadline - c.now() - 500;
  if (remaining < 1000) throw new RemoteError('pump_deadline_exhausted');
  let response,signal;
  const waitMs=Math.floor(Math.min(timeoutMs,remaining));
  // Preserve the failure stage independently of the provider's error code.
  // Only our own signal proves that our clock ran out. A dropped connection
  // (including one near the deadline) says nothing about provider billing.
  const interrupted=()=>{
    if(!timing)return;
    timing.failedAt=c.now();
    timing.localAbort=signal?.aborted===true?1:0;
  };
  try {
    if(timing){
      timing.sentAt=c.now();
      timing.waitMs=waitMs;
      timing.d1Calls=c.invocationBudget?.d1||0;
      timing.d1Ms=c.invocationBudget?.d1Ms||0;
    }
    if(receipt?.kind==='qq_message')receipt.attempted=true;
    signal=AbortSignal.timeout(waitMs);
    response = await c.fetch(url, { ...init, redirect: 'manual', signal });
    if(timing)timing.headersAt=c.now();
  } catch { interrupted(); throw new RemoteError('network_unknown'); }
  if (response.status >= 300 && response.status < 400) {
    try { void response.body?.cancel().catch(() => {}); } catch { /* Cleanup must not change the rejection. */ }
    throw new RemoteError('unexpected_redirect', response.status);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new RemoteError('empty_response', response.status);
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1024 * 1024) { await reader.cancel(); throw new RemoteError('response_too_large', response.status); }
      chunks.push(value);
    }
  } catch (e) {
    if (e instanceof RemoteError) throw e;
    interrupted();
    throw new RemoteError('response_read_unknown', response.status);
  } finally { reader.releaseLock(); }
  if(timing)timing.responseAt=c.now();
  // Direct speech can authorize a charge, a QQ post or a memory write.
  // Require a final HTTP result, exact text and unambiguous fields. Keep
  // the other Responses, QQ grant, upload and tool transports unchanged.
  const checked=receipt?.kind==='dialogue'||receipt?.kind==='qq_message'||['deepseek','mihoyo'].includes(provider)&&response.ok;
  if(checked&&response.ok&&response.status!==200)throw new RemoteError('incomplete_completion',response.status);
  const data=Buffer.concat(chunks,bytes);
  let body,raw;
  try {
    raw=checked?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data):data.toString('utf8');
    body=JSON.parse(raw);
  }
  catch { throw new RemoteError('invalid_response_json', response.status); }
  if(checked&&!uniqueKeys(raw))throw new RemoteError('ambiguous_completion',response.status);
  if (!response.ok) {
    const rawCode = body?.error?.code;
    const qqCode = body?.err_code ?? body?.code;
    const code = typeof rawCode === 'string' && /^[a-z0-9_]{1,80}$/.test(rawCode) ? rawCode
      : provider === 'qq' && Number.isSafeInteger(Number(qqCode)) && Number(qqCode) !== 0 ? `qq_${Number(qqCode)}` : 'http_error';
    const error = new RemoteError(code, response.status);
    // A status by itself is inconclusive (e.g. a 503 followed by a broken
    // stream). Only a fully decoded, error-only response can qualify for
    // the speaker's existing transient-refusal retry.
    if(receipt?.kind==='dialogue'&&init.method==='POST'
        &&(response.status===429||response.status>=500&&response.status<=599)
        &&errorOnly(body)
        &&(body.error.code?.trim()||body.error.message?.trim()))error.transientRefusal=true;
    if(receipt?.kind==='dialogue'&&provider==='openai'&&[400,422].includes(response.status)
       &&body?.error?.type==='invalid_request_error'&&!body.output&&!body.usage&&!body.id
       &&(/^(?:input|reasoning|include)(?:$|[.\[])/u.test(body.error.param||'')
          ||['invalid_encrypted_content','unsupported_parameter','context_length_exceeded'].includes(code)))
      error.rejectedContext=true;
    // Only a complete, unambiguous refusal of this exact chat POST
    // authorizes a different model to handle the same input. An error
    // code by itself, a 2xx error, a timeout or partial usage cannot.
    if (receipt?.kind==='dialogue' && init.method==='POST'
      && refusedForCredit(provider,url,response.status,body)) error.creditDenied=true;
    if (c.debugProviderErrors === true && typeof body?.error?.message === 'string') {
      let message = body.error.message;
      for (const name of ['OPENAI_API_KEY', 'OPENAI_PUBLIC_API_KEY', 'OPENAI_PROJECT_ID', 'OPENAI_PUBLIC_PROJECT_ID', 'OPENAI_ORG_ID', 'DEEPSEEK_API_KEY', 'QQ_APP_SECRET']) {
        const value = c.env?.[name];
        if (typeof value === 'string' && value) message = message.replaceAll(value, '[redacted]');
      }
      error.providerMessage = message.replace(/(?:sk-[A-Za-z0-9_-]+|Bearer\s+\S+)/g, '[redacted]').slice(0, 1200);
    }
    for (const [field, header] of [['requestId', 'x-request-id'], ['cfRay', 'cf-ray']]) {
      const value = response.headers.get(header);
      if (value && /^[A-Za-z0-9_-]{1,160}$/.test(value)) error[field] = value;
    }
    throw error;
  }
  if (receipt && provider === 'openai' && response.status === 200) {
    const id = response.headers.get('x-request-id');
    if (id && /^[A-Za-z0-9_-]{1,160}$/.test(id)) receipt.requestId = id;
  }
  return body;
}

export function parseModelWebhookHeaders(headers, now = Date.now()) {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!id || !/^[A-Za-z0-9_-]{1,256}$/.test(id) || !timestamp || !/^\d{1,16}$/.test(timestamp)
    || !signatures || signatures.length > 2048) return null;
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Math.floor(now / 1000) - seconds) > 300) return null;
  const candidates = signatures.split(/\s+/).slice(0, 8).flatMap(value => {
    const match = /^v1,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!match) return [];
    const candidate = Buffer.from(match[1], 'base64');
    return candidate.length === 32 ? [candidate] : [];
  });
  return candidates.length ? { id, timestamp, candidates } : null;
}

export async function readBody(request, maxBytes = 16 * 1024, timeoutMs = 5000) {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  let cancelled = false;
  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    // A stalled cancellation hook must not extend the request's lifetime.
    try { void reader.cancel().catch(() => {}); } catch { /* Best-effort cleanup. */ }
  };
  const expires = Date.now() + timeoutMs;
  let timer, onAbort;
  try {
    if (request.signal?.aborted) throw new RemoteError('request_body_aborted', 400);
    const declared = request.headers?.get('content-length');
    if (declared && /^\d+$/.test(declared) && Number(declared) > maxBytes) { cancel(); return null; }
    const interrupted = new Promise((_, reject) => {
      timer = setTimeout(() => { reject(new RemoteError('request_body_timeout', 408)); cancel(); }, timeoutMs);
      onAbort = () => { reject(new RemoteError('request_body_aborted', 400)); cancel(); };
      request.signal?.addEventListener('abort', onAbort, { once: true });
    });
    while (true) {
      if (request.signal?.aborted) throw new RemoteError('request_body_aborted', 400);
      if (Date.now() >= expires) throw new RemoteError('request_body_timeout', 408);
      const { done, value } = await Promise.race([interrupted, reader.read()]);
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch (error) {
    cancel();
    throw error;
  } finally {
    clearTimeout(timer);
    if (onAbort) request.signal?.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

// Prove only the fresh private waiting case in one read. A miss still needs
// taskHandoffReady; activation and the next lease remain separate operations.
export async function privateIntakeReady(c, taskId) {
  if (c.env.ADMIN_ONLY !== '1' || c.env.CONTEXT_RUNTIME_VERSION !== '2' || maintenanceEnabled(c.env)) return false;
  return !!await first(c, `SELECT 1 FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.id=? AND t.state='waiting' AND t.active=0 AND t.cancel_requested=0 AND t.lease_until=0
      AND t.error_code IS NULL AND t.request_json IS NULL AND t.response_id IS NULL
      AND s.id=1 AND s.kind='private' AND s.target_id=s.owner_openid AND s.epoch=t.epoch AND s.halted=0
      AND e.conversation_kind='private' AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid
      AND e.processed=1 AND e.proactive=0 AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
      AND ${acceptedContextIntakeSql('t')}
      AND NOT EXISTS(SELECT 1 FROM math_render_runs WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM delegation_rounds WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM delegation_runs WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM memory_runs WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM workspace_task_runs WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM model_events WHERE task_id=t.id AND processed_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM workspace_events WHERE task_id=t.id AND processed_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM outbox WHERE task_id=t.id AND state IN ('pending','sending'))`, [taskId]);
}

import { enabled as modelRouting, hasDeepSeek } from './qq-models.mjs';
import { Buffer } from 'node:buffer';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { parseModelWebhookHeaders, readBody, maintenanceEnabled } from './state.mjs';
import { acceptModelEvent, runModelTask } from './model-runtime.mjs';
import { invokeSubjectLLM, subjectTimeoutCap } from './nihilux-subject.mjs';

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function failure(state, status) {
  console.log(JSON.stringify({ code: state }));
  return json({ status: 'rejected', state }, status);
}

export function verifyModelSignature(request, rawBody, secret) {
  const envelope = parseModelWebhookHeaders(request.headers);
  if (!envelope) return null;
  const { id, timestamp, candidates } = envelope;
  const key = Buffer.from(secret.slice(6), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.`).update(rawBody).digest();
  for (const candidate of candidates) {
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) return id;
  }
  return null;
}

export async function handleEngineRequest(request, env, ctx, options = {}) {
  const path = new URL(request.url).pathname;
  if (path === '/model-status' && request.method==='GET' && modelRouting(env))
    {
      console.log(JSON.stringify({code:'qq_engine_status',placement:(request.headers.get('cf-placement')||'unknown').slice(0,64)}));
      const health={deepseek:hasDeepSeek(env)};
      if(request.headers.get('x-qq-probe')==='context-v1'){
        // Only a random marker, through the same cache namespace as live turns.
        health.contextCache=false;
        try{
          const cache=await caches.open('qq-dialogue-17');
          const key='https://engine.internal/turn/probe-'+crypto.randomUUID();
          await cache.put(key,new Response('ok',{headers:{'Cache-Control':'max-age=60'}}));
          const hit=await cache.match(key);
          health.contextCache=!!hit&&await hit.text()==='ok';
          await cache.delete(key);
        }catch{}
      }
      return json(health);
    }
  if (path === '/subject-llm' && request.method === 'POST' && modelRouting(env)) {
    if (maintenanceEnabled(env)) return failure('maintenance', 503);
    let raw;
    try { raw = await readBody(request, 24 * 1024); }
    catch { return failure('unreadable_body', 400); }
    if (raw === null) return failure('body_too_large', 413);
    let body;
    try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); }
    catch { return failure('invalid_json', 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)
      || !['afterthought', 'proactive_compose'].includes(body.kind)
      || !['deepseek', 'astra'].includes(body.provider)
      || !['low', 'medium', 'high'].includes(body.effort)
      || typeof body.system !== 'string' || body.system.length > 4000
      || typeof body.user !== 'string' || body.user.length > 8000) {
      return failure('invalid_subject_llm_request', 400);
    }
    try {
      const result = await invokeSubjectLLM(env, {
        kind: body.kind,
        provider: body.provider,
        effort: body.effort,
        json: body.json === true,
        system: body.system,
        user: body.user,
        timeoutMs: Math.min(subjectTimeoutCap(body), Math.max(5_000, Number(body.timeoutMs) || 22_000))
      });
      if (!result) return json({ ok: false, error: 'provider_unavailable' }, 503);
      return json({ ok: true, content: result.content, provider: result.provider, astraMicros: result.astraMicros || 0,
        ...(result.incomplete ? { incomplete:result.incomplete } : {}) });
    } catch (e) {
      const error = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'provider_timeout'
        : e instanceof SyntaxError ? 'provider_envelope'
        : /^(deepseek|astra)_http_429$/.test(e?.message) ? 'provider_rate_limit'
        : /^(deepseek|astra)_http_4\d\d$/.test(e?.message) ? 'provider_rejected' : 'provider_failed';
      // Report only a matching transport's bounded numeric status.
      // Response bodies can quote private text; never relay them.
      const hit=/^(deepseek|astra)_http_([45]\d\d)$/.exec(e?.message);
      return json({ ok: false, error,
        ...(hit&&hit[1]===body.provider?{httpStatus:Number(hit[2])}:{}) }, 502);
    }
  }
  const intakeOnly=path==='/admit' && modelRouting(env);
  if (!intakeOnly && path !== '/run' && path !== '/completion') return failure('not_found', 404);
  if (request.method !== 'POST') return failure('method_not_allowed', 405);
  const now = options.now || Date.now;
  const deadline = Math.min(options.deadline ?? Infinity, now() + (path==='/run' && modelRouting(env) ? 89_000 : 24_000));
  if (path === '/run'||intakeOnly) {
    let raw;
    try { raw = await readBody(request, 1024); }
    catch { return failure('unreadable_body', 400); }
    if (raw === null) return failure('body_too_large', 413);
    let body;
    try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); }
    catch { return failure('invalid_json', 400); }
    if (!body || Array.isArray(body) || typeof body !== 'object' || Object.keys(body).length !== 1
      || typeof body.taskId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(body.taskId)) return failure('invalid_task_request', 400);
    if (maintenanceEnabled(env)) return json({ status: 'idle', taskId: body.taskId, state: 'maintenance' });
    try {
      const work = runModelTask(body.taskId, env, { ...options, deadline, ctx, intakeOnly });
      if (ctx) ctx.waitUntil(work.catch(() => console.log(JSON.stringify({ code: 'engine_step_failed' }))));
      const result = await work;
      return json(result, result.state === 'not_found' ? 404 : 200);
    } catch { return failure('engine_step_failed', 503); }
  }

  const secret = env.OPENAI_WEBHOOK_SECRET;
  if (typeof secret !== 'string' || !/^whsec_[A-Za-z0-9+/]+={0,2}$/.test(secret)
    || Buffer.from(secret.slice(6), 'base64').length < 16) return failure('model_webhook_unconfigured', 503);
  if (!parseModelWebhookHeaders(request.headers)) return failure('invalid_model_signature', 401);
  let rawBody;
  try { rawBody = await readBody(request); }
  catch { return failure('unreadable_body', 400); }
  if (rawBody === null) return failure('body_too_large', 413);
  const webhookId = verifyModelSignature(request, rawBody, secret);
  if (!webhookId) return failure('invalid_model_signature', 401);
  let event;
  try { event = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody)); }
  catch { return failure('invalid_json', 400); }
  if (!event || Array.isArray(event) || event.object !== 'event' || typeof event.type !== 'string') return failure('invalid_model_event', 400);
  if (maintenanceEnabled(env)) return json({ status: 'ignored', maintenance: true });
  try {
    const accepted = await acceptModelEvent(event, webhookId, env, { ...options, deadline });
    if (!accepted) return json({ status: 'ignored' });
    if (accepted.done) return json({ status: 'done', taskId: accepted.taskId, state: 'done' });
    if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') return failure('queue_unconfigured', 503);
    // This HTTP callback only authenticates and persists/enqueues. Model I/O happens later in /run.
    await env.AI_TASKS.send({ taskId: accepted.taskId });
    return json({ status: 'accepted', taskId: accepted.taskId, state: 'enqueued' });
  } catch (error) {
    // Keep signed event data, session IDs, provider text and user content out of logs.
    const reasons = ['model_response_not_ready','workspace_event_invalid','workspace_event_session_not_ready',
      'workspace_event_task_not_ready','workspace_event_conflict','workspace_event_task_changed','model_event_conflict'];
    const reason = reasons.find(key => key===error.code || key===error.message) || 'other';
    console.log(JSON.stringify({code:'model_event_retry', reason,
      family:event.type.startsWith('agent.session.')?'agent':event.type.startsWith('response.')?'response':'other'}));
    return json({ status:'rejected',state:'model_event_retry' },503);
  }
}

import { withD1Usage } from './d1-usage.mjs';
export default {
  fetch(request, env, ctx) {
    return withD1Usage(env,ctx,'engine',(local,scope)=>handleEngineRequest(request,local,scope));
  },
};

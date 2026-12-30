import {previewChapters65} from './nihilux-subject.mjs';
import {storageTick25} from './storage25.mjs';
import { withdrawal } from './qq-persona-store.mjs';
import { revisit57, reviewRequest57 } from './nihilux-revisit.mjs';
import { backfillHistory } from './nihilux-history.mjs';
import { withD1Usage, idleAllowance } from './d1-usage.mjs';
import { Buffer } from 'node:buffer';
import { createPrivateKey, createPublicKey, sign, verify, createHmac, timingSafeEqual } from 'node:crypto';
import { PRIVATE_DANGLING_MS } from './qq-pacing.mjs';
import { advanceIntake, processQueuedTask, acceptMessage, consumeTasks, enqueueMessageTasks, forwardModelCompletion, messageHandoffReady, pump, runPrivateSubjectTick } from './runtime.mjs';
import { parseModelWebhookHeaders, readBody, createInvocationBudget, maintenanceEnabled } from './state.mjs';

const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function configured(env) {
  return typeof env.QQ_APP_SECRET === 'string' && env.QQ_APP_SECRET.length > 0
    && typeof env.QQ_APP_ID === 'string' && env.QQ_APP_ID.length > 0;
}

function privateKey(secret) {
  const bytes = Buffer.from(secret, 'utf8');
  const seed = Buffer.alloc(32);
  for (let i = 0; i < seed.length; i++) seed[i] = bytes[i % bytes.length];
  return createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
    format: 'der',
    type: 'pkcs8',
  });
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function reject(code, status) {
  console.log(JSON.stringify({ code }));
  return json({ error: code }, status);
}

async function modelWebhook(request, env, ctx, options) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!parseModelWebhookHeaders(request.headers)) return reject('invalid_model_signature', 401);
  if (maintenanceEnabled(env)) return json({ error: 'maintenance' }, 503);
  let rawBody;
  try { rawBody = await readBody(request); }
  catch { return reject('unreadable_body', 400); }
  if (rawBody === null) return reject('body_too_large', 413);
  const deadline = Date.now() + 24_000;
  try {
    const accepted = await forwardModelCompletion(rawBody, request.headers, env, { ...options, deadline });
    if (accepted.status === 'ignored' || accepted.status === 'done') return json({ ok: true });
    if (accepted.status !== 'accepted' || !accepted.taskId) return reject('model_event_retry', 503);
    console.log(JSON.stringify({ code: 'model_event_enqueued' }));
    return json({ ok: true });
  } catch (error) {
    return reject('model_event_retry', [400, 401, 405, 413].includes(error.status) ? error.status : 503);
  }
}

// Queue events do not honor region hints. Only the signed task envelope
// crosses the self-binding. Cloudflare's original message handle stays here.
const dispatchURL='https://qq-queue.internal/dispatch';
const validTask=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const validResume=r=>object(r)&&(
  reviewRequest57(r)||
  Object.keys(r).length===4&&r.cursor<r.head||
  Object.keys(r).length===5&&(r.index55===true||r.history55===true||r.inherit===true||r.focus41===true||r.orient42===true||r.orient43===true||r.hear46===true||r.orient47===true||r.orient48===true||r.render49===true||r.render49==='notes')&&r.cursor===r.head||
  Object.keys(r).length===5&&r.connect45===true&&r.cursor<=r.head)
  &&[r.epoch,r.cursor,r.head,r.revision].every(k=>Number.isSafeInteger(k)&&k>0);
const signWake=(key,body)=>createHmac('sha256',key).update('qq-queue/v1\n').update(body).digest();
// The response, not request.cf.colo, identifies the placement hop.
const placed=response=>{
  const location=response.headers.get('cf-placement');
  return /^(?:remote|local)-[A-Z]{3}$/i.test(location||'')?location:'unknown';
};
async function runWake(request,env,ctx,options,meter){
  const auth=request.headers.get('x-qq-wake');
  if(!env.QQ_DISPATCH_KEY||request.method!=='POST'||!/^([0-9a-f]{64})$/.test(auth||''))return json({},404);
  const raw=await readBody(request,768);
  if(!raw||!timingSafeEqual(signWake(env.QQ_DISPATCH_KEY,raw),Buffer.from(auth,'hex')))return json({},404);
  const {at,taskId,attempts,timestamp,probe,cronTick,part,loneWake,resume,backup,successor}=JSON.parse(raw.toString('utf8'));
  if(!Number.isSafeInteger(at)||Math.abs(Date.now()-at)>60000)return json({},403);
  if(validTask(backup)){
    await advanceIntake(backup,env,{...options,ctx,deadline:Date.now()+19000});
    return json({action:'done'});
  }
  if(validTask(successor)){
    // Only the original Queue consumer may spend a second model window.
    // The successor already has its own durable, independently acked wake.
    await processQueuedTask(successor,env,{...options,deadline:Date.now()+115000,ctx,queueContinuation:{}});
    return json({action:'done'});
  }
  if(cronTick==='storage-v25'&&Number.isInteger(part)&&part>=0&&part<3){
    meter.phase='cron';
    if(maintenanceEnabled(env))return json({status:'maintenance'},503);
    try{
      const summary=await storageTick25(env.DB,meter,part);
      console.log(JSON.stringify({code:'qq_storage25',part,...summary}));
      return json({status:summary.status,more:summary.more},summary.status==='partial'?503:200);
    }catch{
      const status=meter.blocked?'quota':'storage_unavailable';
      console.log(JSON.stringify({code:'qq_storage25',part,status}));
      return json({status},503);
    }
  }
  if(cronTick==='subject-v20'||validResume(resume)) {
    meter.phase='cron';
    try{
      if(!await idleAllowance(env.DB)){
        console.log(JSON.stringify({code:'qq_subject_tick',status:'deferred_usage'}));
        return json({action:'ack',status:'deferred_usage'});
      }
    }catch(error){
      const code=['schema_readback_failed','schema_batch_failed','missing_schema_receipt'].includes(error?.message)?error.message:'storage_unavailable';
      // No speculative writes, model calls or automatic messages if D1 is unavailable.
      console.log(JSON.stringify({code:'qq_subject_tick',status:meter.blocked?'quota':code}));
      return json({status:meter.blocked?'quota':'storage_unavailable'},503);
    }
    if(reviewRequest57(resume)){
      const summary=await revisit57(env,resume);
      console.log(JSON.stringify({code:'qq_revisit57',...summary}));
      return json({action:'ack',...summary});
    }
    if(resume?.index55===true){
      const summary=await backfillHistory(env,resume,withdrawal);
      console.log(JSON.stringify({code:'qq_history55',...summary}));
      return json({action:'ack',...summary});
    }
    const tickSummary=await runPrivateSubjectTick(env,ctx,{...options,resume,deadline:Date.now()+90_000});
    if(meter.blocked)return json({status:meter.blocked?'quota':'storage_unavailable'},503);
    return json({action:'ack',...tickSummary});
  }
  if(probe===true) {
    const r=await env.AI_ENGINE.fetch('https://engine.internal/model-status',{headers:{'x-qq-probe':'context-v1'}});
    if(!r.ok)throw Error('engine_unavailable');
    const {contextCache}=await r.json();
    const start=Date.now();
    const row=await env.DB.prepare('SELECT 1 AS alive').all();
    const profile=env.ADMIN_ONLY==='1'&&env.QQ_LIFE
      ?await previewChapters65(env.DB,Date.now(),withdrawal).catch(()=>({phase:65,preview:'unavailable'})):undefined;
    console.log(JSON.stringify({code:'qq_sg_probe',profile,engine:placed(r),dbMs:Date.now()-start,database:row.meta?.served_by_colo||'unknown',contextCache}));
    return json({action:'ack'});
  }
  if(!validTask(taskId)||!Number.isSafeInteger(attempts)||attempts<1||!Number.isSafeInteger(timestamp))return json({},400);
  let result;
  const wake={body:{taskId},attempts,timestamp:new Date(timestamp),
    ack(){result={action:'ack'};},
    retry(opts={}){result={action:'retry',delaySeconds:opts.delaySeconds};}};
  // Only the signed runner knows whether a wait would hold up another
  // delivery from the same batch. Never sleep in the public webhook.
  const waitBurst=loneWake===true?ms=>new Promise(resolve=>setTimeout(resolve,ms)):null;
  let next;
  await consumeTasks({messages:[wake]},env,{...options,deadline:Date.now()+240_000,ctx,waitBurst,released:id=>{next=id}});
  if(result?.action==='ack'&&validTask(next))result.next=next;
  return result?json(result):json({},503);
}

// Reuse the private SG path for a bounded operator-initiated catch-up.
// Both entry points honour the same read allowance, maintenance state and
// commit guards. No arbitrary SQL, user, task, URL or page number is accepted.
async function storagePass(env,archiveOnly){
  if(maintenanceEnabled(env)||!env.SG_RUNNER||!env.QQ_DISPATCH_KEY)return;
  for(let i=0;i<3;i++){
    const part=archiveOnly?1:i;
    const body=JSON.stringify({at:Date.now(),cronTick:'storage-v25',part});
    try{
      const r=await env.SG_RUNNER.fetch(dispatchURL,{method:'POST',redirect:'manual',
        headers:{'x-qq-wake':signWake(env.QQ_DISPATCH_KEY,body).toString('hex')},body});
      const result=await r.json();
      const success=r.ok&&result.status==='ok';
      const deferred=r.ok&&result.status==='deferred_usage';
      console.log(JSON.stringify({code:success||deferred?'qq_storage_hop25':'qq_storage_hop_failed',
        part,placement:placed(r),status:r.status,archiveOnly}));
      if(!success||result.more!==true)return;
    }catch{
      console.log(JSON.stringify({code:'qq_storage_hop_failed',part,status:'unavailable',archiveOnly}));
      return;
    }
  }
}

async function assist(env,task){
  try{
    if(task.backup)await new Promise(resolve=>setTimeout(resolve,PRIVATE_DANGLING_MS));
    const body=JSON.stringify({at:Date.now(),...task});
    const r=await env.SG_RUNNER.fetch(dispatchURL,{method:'POST',redirect:'manual',
      headers:{'x-qq-wake':signWake(env.QQ_DISPATCH_KEY,body).toString('hex')},body});
    if(!r.ok||(await r.json()).action!=='done')throw Error();
  }catch{console.log(JSON.stringify({code:'qq_admission_deferred',origin:task.backup?'ingress':'successor'}));}
}

async function dispatch(message,env,loneWake){
  const {body}=message;
  const single=body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).length===1;
  if(single&&body.maintenance==='archive-v33'){
    // Never automatically redrive a failed build. The next pass reads the
    // committed cursor and the ordinary schedule remains the recovery path.
    await storagePass(env,true);
    message.ack();
    return;
  }
  // Operator-only, one attempt, no timer or automatic redelivery. A recovery
  // carries only cursor coordinates, never speech, a target or an instruction.
  if(single&&validResume(body.resumeReview)){
    try{
      if(!loneWake||message.attempts!==1||!env.QQ_DISPATCH_KEY||!env.SG_RUNNER)throw Error();
      const data=JSON.stringify({at:Date.now(),resume:body.resumeReview});
      const r=await env.SG_RUNNER.fetch(dispatchURL,{method:'POST',redirect:'manual',
        headers:{'x-qq-wake':signWake(env.QQ_DISPATCH_KEY,data).toString('hex')},body:data});
      console.log(JSON.stringify({code:'qq_review_resume',status:r.status,placement:placed(r)}));
    }catch{console.log(JSON.stringify({code:'qq_review_resume',status:'skipped'}));}
    message.ack();
    return;
  }
  const probe=single&&body.placementProbe==='sg-v1';
  if(!probe&&(!single||!validTask(body.taskId))){
    console.log(JSON.stringify({code:'invalid_task_queue_message'}));message.ack();return;
  }
  if(!env.SG_RUNNER||!env.QQ_DISPATCH_KEY)throw Error('runner_unconfigured');
  const data=JSON.stringify({at:Date.now(),...(probe?{probe}:{taskId:body.taskId,
    attempts:message.attempts,timestamp:message.timestamp.valueOf(),...(loneWake?{loneWake:true}:{})})});
  const response=await env.SG_RUNNER.fetch(dispatchURL,{method:'POST',redirect:'manual',
    headers:{'x-qq-wake':signWake(env.QQ_DISPATCH_KEY,data).toString('hex')},body:data});
  if(probe) console.log(JSON.stringify({code:'qq_runner_probe',placement:placed(response),status:response.status}));
  if(!response.ok)throw Error('runner_http_'+response.status);
  const result=await response.json();
  if(result.action==='ack'){
    message.ack();
    if(loneWake&&!probe&&validTask(result.next)&&result.next!==body.taskId)await assist(env,{successor:result.next});
    return;
  }
  if(result.action==='retry'&&Number.isInteger(result.delaySeconds)&&result.delaySeconds>=0&&result.delaySeconds<=43200){
    message.retry({delaySeconds:result.delaySeconds});return;
  }
  throw Error('runner_unconfirmed');
}

async function handleWebhook(request,env,ctx,meter){
    const arrived=Date.now();
    const options = { invocationBudget: createInvocationBudget() };
    const path = new URL(request.url).pathname;
    if (request.url===dispatchURL) return runWake(request,env,ctx,options,meter);
    if (path === '/openai-webhook') return modelWebhook(request, env, ctx, options);
    if (path === '/health') {
      if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      return json({ status: configured(env) ? 'ready' : 'unconfigured',
        check: 'configuration_only', database: 'not_checked',
        ...(maintenanceEnabled(env) ? { maintenance: true, ai_available: false } : {}) }, configured(env) ? 200 : 503);
    }
    if (path !== '/qq-webhook') return json({ error: 'not_found' }, 404);
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!configured(env)) return reject('missing_configuration', 503);
    if (request.headers.get('X-Bot-Appid') !== env.QQ_APP_ID) return reject('invalid_app_id', 401);
    const timestamp = request.headers.get('X-Signature-Timestamp');
    const signature = request.headers.get('X-Signature-Ed25519');
    if (!timestamp || !/^\d{1,20}$/.test(timestamp) || !signature || !/^[a-fA-F0-9]{128}$/.test(signature)) {
      return reject('invalid_signature_headers', 401);
    }

    let rawBody;
    try {
      rawBody = await readBody(request, 256 * 1024);
    } catch {
      return reject('unreadable_body', 400);
    }
    if (rawBody === null) return reject('body_too_large', 413);

    // Authenticate every request before signing a challenge with the same key.
    const key = privateKey(env.QQ_APP_SECRET);
    const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), rawBody]);
    if (!verify(null, message, createPublicKey(key), Buffer.from(signature, 'hex'))) {
      return reject('invalid_signature', 401);
    }

    let payload;
    try {
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
    } catch {
      return reject('invalid_json', 400);
    }
    if (!object(payload) || !object(payload.d)) return reject('invalid_payload', 400);

    if (payload.op === 13) {
      const { plain_token: token, event_ts: timestamp } = payload.d;
      if (typeof token !== 'string' || token.length === 0 || token.length > 1024
        || typeof timestamp !== 'string' || !/^\d{1,20}$/.test(timestamp)
        || Object.keys(payload.d).some(name => name !== 'plain_token' && name !== 'event_ts')) {
        return reject('invalid_challenge', 400);
      }
      const signature = sign(null, Buffer.from(timestamp + token, 'utf8'), key).toString('hex');
      console.log(JSON.stringify({ code: 'verified_challenge_responded' }));
      return json({ plain_token: token, signature });
    }

    if (payload.op !== 0 || typeof payload.t !== 'string' || !/^[A-Z0-9_]{1,64}$/.test(payload.t)) {
      return reject('invalid_event', 400);
    }
    try {
      const verified = Date.now();
      let saved = verified, queued = verified;
      const ingress = (async () => {
        const accepted = await acceptMessage(payload, env, options);
        if (!accepted) return true;
        saved = Date.now();
        const enqueuedTaskIds = await enqueueMessageTasks(payload, env, options);
        queued = Date.now();
        const work = pump(env, options);
        const bgPump = work.catch(() => console.log(JSON.stringify({ code: 'runtime_step_failed' })));
        if (ctx) ctx.waitUntil(bgPump);
        if (!enqueuedTaskIds.length || options.reportReply || !ctx) await work;
        return messageHandoffReady(payload, env, { ...options, enqueuedTaskIds });
      })();
      if (ctx) ctx.waitUntil(ingress.catch(() => console.log(JSON.stringify({ code: 'ingress_background_failed' }))));
      if (!await ingress) return reject('event_handoff_pending', 503);
      // Only after admission and durable enqueue. The isolated backup may
      // finish a local classification or unblock an answer, never speak.
      if(ctx?.waitUntil&&validTask(options.intakeBackup))
        ctx.waitUntil(assist(env,{backup:options.intakeBackup}));
      const budget = options.invocationBudget;
      console.log(JSON.stringify({ code: 'qq_ingress_timing', verifyMs: verified - arrived, admitMs: saved - verified,
        enqueueMs: queued - saved, handoffMs: Date.now() - queued, d1Calls: budget.d1, d1Ms: budget.d1Ms }));
    } catch {
      return reject(meter.blocked?'database_quota':'event_persistence_failed', 503);
    }
    console.log(JSON.stringify({ code: 'verified_event_acknowledged', event_type: payload.t }));
    return json({ op: 12, d: 0 });
}

export default {
  fetch(request,env,ctx){
    const phase=request.url===dispatchURL?'dispatch':'ingress';
    return withD1Usage(env,ctx,phase,(local,scope,meter)=>handleWebhook(request,local,scope,meter));
  },
  async queue(batch, env, ctx) {
    for(const message of batch.messages){
      try { await dispatch(message,env,batch.messages.length===1); }
      catch(error) {
        const reason=String(error?.message||'');
        const kind=/^runner_(?:unconfigured|unconfirmed|http_[0-9]{3})$/.test(reason)?reason
          : /redirect/i.test(reason)?'redirect':/loop/i.test(reason)?'loop':/binding/i.test(reason)?'binding'
          : /fetch/i.test(reason)?'fetch':/limit/i.test(reason)?'limit':error instanceof TypeError?'type':'runtime';
        console.log(JSON.stringify({code:'qq_dispatch_unconfirmed',kind}));
        message.retry({delaySeconds:15});
      }
    }
  },
  async scheduled(controller, env, ctx) {
    if (maintenanceEnabled(env) || !env.SG_RUNNER || !env.QQ_DISPATCH_KEY) return;
    const data = JSON.stringify({ at: Date.now(), cronTick: 'subject-v20' });
    try {
      const response = await env.SG_RUNNER.fetch(dispatchURL, {
        method: 'POST', redirect: 'manual',
        headers: { 'x-qq-wake': signWake(env.QQ_DISPATCH_KEY, data).toString('hex') },
        body: data
      });
      console.log(JSON.stringify({ code: response.ok?'qq_cron_hop':'qq_cron_hop_failed', placement: placed(response), status: response.status }));
      const summary=await response.json();
      if(summary.status==='deferred_usage'||summary.status==='quota'||summary.status==='maintenance')return;
    } catch (error) {
      console.log(JSON.stringify({ code: 'qq_cron_hop_failed', kind: error instanceof TypeError ? 'type' : 'runtime' }));
    }
    // The regular maintenance pass also updates the spend/activity rollups.
    await storagePass(env,false);
  },
};

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createPrivateKey, createPublicKey, randomBytes, sign, verify } from 'node:crypto';
import gateway from '../src/worker.mjs';
import engine from '../src/engine.mjs';
import page from '../pages/_worker.js';
import { openDb } from './database.mjs';

const secret=randomBytes(16).toString('hex');
const env={QQ_APP_ID:'1000',QQ_APP_SECRET:secret};
const key=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),
  Buffer.from(secret)]),format:'der',type:'pkcs8'});
const req=(path,init)=>new Request('https://bot.example'+path,init);
const proxy={QQ_PROBE:{fetch:r=>gateway.fetch(r,env)}};
function signed(body, overrides={}){
  const ts=String(Math.floor(Date.now()/1000));
  return req('/qq-webhook',{method:'POST',body,headers:{'X-Bot-Appid':env.QQ_APP_ID,'X-Signature-Timestamp':ts,
    'X-Signature-Ed25519':sign(null,Buffer.from(ts+body),key).toString('hex'),...overrides}});
}
test('Pages forwards the same request and only the configured paths are public',async()=>{
  const r=req('/health');
  await page.fetch(r,{QQ_PROBE:{fetch:x=>{assert.equal(x,r);return new Response();}}});
  assert.equal((await gateway.fetch(r,{})).status,503);
  const health=await (await page.fetch(r,proxy)).json();
  assert.deepEqual(health,{status:'ready',check:'configuration_only',database:'not_checked'});
  for(const p of ['/run','/model-status','/dispatch','/completion','/subject-llm'])
    assert.equal((await page.fetch(req(p),proxy)).status,404);
  assert.equal((await page.fetch(req('/qq-webhook'),proxy)).status,405);
  assert.equal((await page.fetch(req('/openai-webhook',{method:'POST'}),proxy)).status,401);
});
test('signed QQ verification through Pages, mismatches denied', async()=>{
  const data={plain_token:'fixture',event_ts:String(Math.floor(Date.now()/1000))};
  const body=JSON.stringify({op:13,d:data});
  const res=await page.fetch(signed(body),proxy);
  assert.equal(res.status,200);
  const {plain_token,signature}=await res.json();
  assert.equal(plain_token,data.plain_token);
  assert(verify(null,Buffer.from(data.event_ts+plain_token),createPublicKey(key),Buffer.from(signature,'hex')));
  for(const bad of [{'X-Bot-Appid':'unknown'},{'X-Signature-Ed25519':'0'.repeat(128)}])
    assert.equal((await page.fetch(signed(body,bad),proxy)).status,401);
  assert.equal((await page.fetch(signed(JSON.stringify({op:13,d:{...data,extra:1}})),proxy)).status,400);
});
test('signed non-owner is acknowledged silently and cannot create tasks', async()=>{
  const {DB,sql}=openDb();
  sql.exec("UPDATE sessions SET owner_openid='alice',target_id='alice' WHERE id=1");
  const r=signed(JSON.stringify({op:0,t:'C2C_MESSAGE_CREATE',d:{author:{user_openid:'bob'},
    content:'hello',id:'offline',timestamp:new Date().toISOString()}}));
  const result=await gateway.fetch(r,{...env,DB,ADMIN_ONLY:'1'});
  assert.deepEqual(await result.json(),{op:12,d:0});
  for(const table of ['events','tasks','outbox','chat_events'])
    assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
});
test('engine rejects missing authentication, accepts only signed test callback in maintenance',async()=>{
  const bytes=randomBytes(32);
  const config={OPENAI_WEBHOOK_SECRET:'whsec_'+bytes.toString('base64'),MAINTENANCE_MODE:'1'};
  const data=JSON.stringify({object:'event',type:'response.completed'});
  const send=(ts,body)=>{
    const digest=createHmac('sha256',bytes).update('test.'+ts+'.'+data).digest('base64');
    return engine.fetch(req('/completion',{method:'POST',headers:{'webhook-id':'test','webhook-timestamp':String(ts),
      'webhook-signature':'v1,'+digest},body}),config);
  };
  const ts=Math.floor(Date.now()/1000);
  assert.equal((await send(ts,data+' ')).status,401);
  assert.equal((await send(ts-600,data)).status,401);
  assert.equal((await send(ts,data)).status,200);
  assert.equal((await engine.fetch(req('/run',{method:'POST',body:'{}'}),config)).status,400);
});
test('queue self-binding verifies signed dispatch, malformed wakes are denied',async()=>{
  const {DB}=openDb();
  let ack=0,retry=0,hops=0;
  const local={DB,QQ_DISPATCH_KEY:randomBytes(32).toString('hex'),AI_ENGINE:{
    async fetch(url){assert.equal(new URL(url).pathname,'/model-status');return Response.json({contextCache:false});}
  }};
  local.SG_RUNNER={fetch:(url,init)=>{hops++;return gateway.fetch(new Request(url,init),local);}};
  const message={body:{placementProbe:'sg-v1'},attempts:1,timestamp:new Date(),ack(){ack++;},retry(){retry++;}};
  await gateway.queue({messages:[message]},local,{});
  assert.deepEqual([ack,retry,hops],[1,0,1]);
  const wake=new Request('https://qq-queue.internal/dispatch',{method:'POST',body:'{}'});
  assert.equal((await gateway.fetch(wake,local)).status,404);
});

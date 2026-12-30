import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { configs } from '../scripts/configure.mjs';

const template=JSON.parse(readFileSync(new URL('../deploy/settings.example.json',import.meta.url)));
const example={...template,prefix:'demo-lab',databaseId:randomUUID(),appId:'1000',openaiProject:'proj_example'};
test('generated bindings are connected and the public path terminates at Pages',()=>{
  const {engine,gateway,pages}=configs(example);
  assert.equal(pages.services[0].service,gateway.name);
  assert.equal(gateway.services.find(s=>s.binding==='AI_ENGINE').service,engine.name);
  assert.equal(gateway.services.find(s=>s.binding==='SG_RUNNER').service,gateway.name);
  assert.equal(gateway.queues.consumers[0].queue,engine.queues.producers[0].queue);
  assert.equal(gateway.queues.consumers[0].max_batch_size,1);
  assert.deepEqual(gateway.d1_databases,engine.d1_databases);
  assert.deepEqual(gateway.triggers.crons,['*/20 * * * *']);
  for(const w of [gateway,engine]){
    assert.equal(w.workers_dev,false);
    assert.equal(w.preview_urls,false);
    assert.equal(w.vars.ADMIN_ONLY,'1');
    assert.equal(w.vars.MAINTENANCE_MODE,'1');
    assert.equal(w.vars.QQ_PERSONA_LOG,'0');
    assert.equal(w.vars.BUDGET_ENFORCEMENT,'on');
    assert.equal(w.ai.binding,'AI');
    assert.equal(w.observability.enabled,false);
  }
});
test('settings reject placeholders, credentials, public overrides and invalid binding windows',()=>{
  assert.throws(()=>configs(template));
  const bindUntil=new Date(Date.now()+600_000).toISOString();
  for(const patch of [{appId:1000},{prefix:'demo-../lab'},{model:'unknown'},{bindUntil},
    {ADMIN_ONLY:'0'},{QQ_APP_SECRET:'example'},{maintenance:false,bindUntil:new Date(0).toISOString()},
    {maintenance:false,bindUntil:new Date(Date.now()+86_400_000).toISOString()},
    {workspace:{fontFile:'',skills:[{}]}}])
    assert.throws(()=>configs({...example,...patch}));
  const {gateway}=configs({...example,bindUntil,maintenance:false});
  assert.equal(gateway.vars.OWNER_BIND_EXPIRES,bindUntil);
});

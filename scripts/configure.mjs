import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { workspaceSkillReferences } from '../src/workspace-skill-registry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export function configs(s) {
  const ok = (value, field) => { if (!value) throw new Error('Invalid or missing setting: '+field); };
  const template = JSON.parse(readFileSync(resolve(root, 'deploy/settings.example.json')));
  ok(Object.keys(s).every(k => Object.hasOwn(template,k)), 'unknown key (store secrets separately)');
  ok(/^[a-z][a-z0-9-]{2,37}[a-z0-9]$/.test(s.prefix) && !s.prefix.includes('--') && s.prefix !== template.prefix, 'prefix');
  ok(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s.databaseId), 'databaseId');
  ok(typeof s.appId==='string' && /^[1-9]\d{3,19}$/.test(s.appId), 'appId');
  ok(/^proj_[\w-]+$/.test(s.openaiProject), 'openaiProject');
  ok(s.openaiOrg==='' || /^org[-_][\w-]+$/.test(s.openaiOrg), 'openaiOrg');
  ok(/^(?:aws|gcp|azure):[a-z0-9-]+$/.test(s.region), 'region');
  ok(['mixed','astra','deepseek'].includes(s.model), 'model');
  ok(['on','off'].includes(s.budgetEnforcement),'budgetEnforcement');
  for (const key of ['maintenance','personaLog']) ok(typeof s[key]==='boolean',key);
  if (s.bindUntil!=='') {
    const ttl = Date.parse(s.bindUntil) - Date.now();
    ok(typeof s.bindUntil==='string' && s.bindUntil.endsWith('Z') && ttl>0 && ttl<=1800000 && !s.maintenance, 'bindUntil (1–30 minutes UTC, maintenance off)');
  }
  const ws=s.workspace;
  ok(ws && Object.keys(ws).every(k=>['fontFile','skills'].includes(k)), 'workspace');
  ok(ws.fontFile==='' || /^file-[\w-]+$/.test(ws.fontFile), 'workspace.fontFile');
  ok(Array.isArray(ws.skills),'workspace.skills');
  if(ws.skills.length)workspaceSkillReferences({WORKSPACE_SKILL_REFERENCES:JSON.stringify(ws.skills)});
  const p=s.prefix, engine=p+'-engine', gateway=p+'-gateway', queue=p+'-tasks';
  const date='2026-10-29';
  const base={
    compatibility_date:date, compatibility_flags:['nodejs_compat'], workers_dev:false, preview_urls:false,
    placement:{mode:'targeted',region:s.region}, ai:{binding:'AI'},
    d1_databases:[{binding:'DB',database_name:p+'-db',database_id:s.databaseId}],
    observability:{enabled:false}
  };
  const vars={ ADMIN_ONLY:'1', CONTEXT_RUNTIME_VERSION:'2', QQ_LIFE:'1', QQ_MODEL_ROUTING:'1',
    QQ_MODEL_DEFAULT:s.model, QQ_PERSONA_LOG:s.personaLog?'1':'0',
    BUDGET_ENFORCEMENT:s.budgetEnforcement, MAINTENANCE_MODE:s.maintenance?'1':'0', OPENAI_PROJECT_ID:s.openaiProject };
  const producers=[{binding:'AI_TASKS',queue}];
  return {
    engine:{...base,name:engine,main:'../src/engine.mjs',queues:{producers},
      vars:{...vars,QQ_DECISIONS:'1',QQ_DIALOGUE:'1',QQ_STANCE_MODE:'0',WORKSPACE_BACKEND:'agents',
        ...(s.openaiOrg?{OPENAI_ORG_ID:s.openaiOrg}:{}),
        ...(ws.fontFile?{WORKSPACE_CJK_FONT_ASSET:'droid-fallback-v1',WORKSPACE_CJK_FONT_FILE_ID:ws.fontFile}:{}),
        ...(ws.skills.length?{WORKSPACE_SKILL_REFERENCES:JSON.stringify(ws.skills)}:{})}},
    gateway:{...base,name:gateway,main:'../src/worker.mjs',
      vars:{...vars,QQ_APP_ID:s.appId,OWNER_BIND_EXPIRES:s.bindUntil},
      queues:{producers,consumers:[{queue,max_batch_size:1,max_batch_timeout:1,max_retries:5,retry_delay:60}]},
      services:[{binding:'AI_ENGINE',service:engine},{binding:'SG_RUNNER',service:gateway}],
      triggers:{crons:['*/20 * * * *']}},
    pages:{name:p+'-pages',pages_build_output_dir:'../../pages',compatibility_date:date,
      services:[{binding:'QQ_PROBE',service:gateway}]}
  };
}

export function generate(demo) {
  const dir=resolve(root,demo?'.demo':'.local');
  const settings=demo ? {...JSON.parse(readFileSync(resolve(root,'deploy/settings.example.json'))),
    prefix:'nihilux-dry-run',databaseId:crypto.randomUUID(),appId:'1000',openaiProject:'proj_example'}
    : JSON.parse(readFileSync(resolve(root,'deploy/settings.local.json')));
  const out=configs(settings);
  mkdirSync(resolve(dir,'pages'),{recursive:true});
  for(const [name,config] of Object.entries(out))
    writeFileSync(resolve(dir,name==='pages'?'pages/wrangler.jsonc':name+'.jsonc'), JSON.stringify(config,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({target:demo?'demo':'local',maintenance:settings.maintenance,enrollment:Boolean(settings.bindUntil)}));
  return dir;
}
if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  assert(process.argv.length===2 || process.argv.length===3 && process.argv[2]==='--demo', 'Expected no arguments or --demo');
  generate(process.argv[2]==='--demo');
}

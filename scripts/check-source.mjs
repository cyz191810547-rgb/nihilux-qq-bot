import { readFileSync, readdirSync, lstatSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const allow=/^(?:(?:src|scripts|test)\/[a-z0-9.-]+\.mjs|cloud-skills\/qqbot-(?:documents|design|data)\/SKILL\.md|pages\/_worker\.js|deploy\/settings\.example\.json|db\/schema\.sql|docs\/[A-Za-z0-9_-]+\.md|[A-Z_-]+\.md|LICENSE|package(?:-lock)?\.json|\.gitattributes|\.gitignore)$/;
function walk(dir=''){
  return readdirSync(dir||'.',{withFileTypes:true}).flatMap(e=>{
    const path=dir+e.name;
    if(!dir && ['node_modules','.git','.local','.demo','.wrangler','dist','coverage','.vscode','.idea'].includes(e.name))return [];
    if(path==='deploy/settings.local.json'||/^\.(?:dev\.vars|env)(?:\.|$)/.test(path))return [];
    return e.isDirectory()?walk(path+'/'):[path];
  });
}
const files=new Set(walk());
if(existsSync('.git')){
  for(const f of execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean))files.add(f);
}
const forbidden=[
  /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[\w]{20,}|github_pat_[\w]{20,}|sk-(?:proj-)?[\w-]{20,}|whsec_[\w+/]{15,}|AKIA[A-Z0-9]{16})\b/,
  // The workspace driver also uses a long, lowercase error code beginning with skill_.
  /\b(?:proj_|org-|file-|skill_(?!setup_request_invalid\b))[A-Za-z0-9_-]{16,}\b/,
  /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i,
  /(?:[a-z]:[\\/]Users[\\/]|\/(?:Users|home)\/[^/\s]+\/)/,
  /https?:\/\/[\w.-]+\.(?:pages\.dev|workers\.dev)\b/i,
  /(?:QQ_APP_SECRET|QQ_DISPATCH_KEY|OPENAI_API_KEY|DEEPSEEK_API_KEY|OWNER_BIND_TOKEN|QQ_PROSPECT_KEY)\s*["']?\s*[:=]\s*["'][^"'\s]{8,}["']/,
  /(?:^|[^0-9a-zA-Z])1[3-9]\d{9}(?![\da-zA-Z])/,
];
for(const f of files){
  assert(allow.test(f),'Unexpected release path: '+f);
  assert(lstatSync(f).isFile(),'Release requires regular files only');
  const source=new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(f));
  assert(!source.includes('\0'),f+' has binary content');
  for(const [i,rule] of forbidden.entries()) if(rule.test(source))throw Error(f+' failed private material check '+(i+1));
}
assert.deepEqual(readdirSync('pages'),['_worker.js']);
console.log('Release file check passed ('+files.size+' paths). Review semantic content before publication.');

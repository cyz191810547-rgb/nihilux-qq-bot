import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { generate } from './configure.mjs';

// The build always uses synthetic values. Never print a real Wrangler binding summary here.
const dir=generate(true);
const cli=resolve(dir,'../node_modules/wrangler/bin/wrangler.js');
const included=new Set();
for(const name of ['engine','gateway']){
  const out=resolve(dir,'dist',name);
  mkdirSync(out,{recursive:true});
  const run=spawnSync(process.execPath,[cli,'deploy','--dry-run','--config',resolve(dir,name+'.jsonc'),'--outdir',out,'--metafile',resolve(out,'bundle.json')],{
    cwd:dir, stdio:'inherit', env:{...process.env, WRANGLER_SEND_METRICS:'false', WRANGLER_LOG_PATH:resolve(dir,'wrangler.log')}
  });
  if(run.error)throw run.error;
  if(run.status!==0)process.exit(run.status||1);
  const meta=JSON.parse(readFileSync(resolve(out,'bundle.json')));
  const inputs=Object.keys(meta.inputs).filter(f=>f.endsWith('.mjs'));
  for (const f of inputs) included.add(basename(f));
  console.log(name+' module inputs: '+inputs.length);
}
for(const file of readdirSync(resolve(dir,'../src'))) {
  if(file.endsWith('.mjs') && !included.has(file)) throw Error('Unreachable source: '+file);
}
const page=await import('../pages/_worker.js');
if(typeof page.default.fetch!=='function')throw Error('Missing Pages fetch handler');

import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './database.mjs';
import { prepare, buildIndex } from '../scripts/archive.mjs';
import { publicPage } from '../src/nihilux-vectors.mjs';
import { publicPassages } from '../src/lore-archive.mjs';

const item={source_id:'11',medium:'阅读物',label:"Reader's Notebook",body:"A lighthouse on an island."};
test('reject duplicate, malformed and unexpected archive values',()=>{
  assert.throws(()=>prepare([item,item]),/duplicate/);
  assert.throws(()=>prepare([{...item,source_id:11}]),/ID/);
  assert.throws(()=>prepare([{...item,owner:'private'}]),/fields/);
  assert.throws(()=>prepare([{...item,medium:'chat'}]),/source/);
});
test('synthetic public passages survive SQL import, packing and real reader',async()=>{
  const {DB,sql}=openDb();
  const {sql:insert,inputs}=prepare([item]);
  assert.throws(()=>buildIndex(inputs,[]),/incomplete/);
  const vector=Array.from({length:1024},(_,i)=>i===0?1:0);
  const statements=buildIndex(inputs,inputs.map(({key})=>({key,vector})));
  sql.exec([...insert,...statements].join('\n'));
  const c={db:DB,env:{AI:{run:async()=>({data:[vector]})}}};
  const result=await publicPage(c,'light');
  assert.equal(result.sources[0].id,'11');
  assert.equal(result.episodes.length,26);
  const matches=await publicPassages(c,result.sources,{genre:'阅读物'});
  assert.equal(matches[0].record.定位,item.label);
  assert.equal(matches[0].record.摘录,item.body);
});

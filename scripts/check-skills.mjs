import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { INLINE_SKILLS } from '../src/workspace-skills.mjs';

// The hosted workspace expects one stored (uncompressed) UTF-8 file per ZIP.
assert.equal(INLINE_SKILLS.length,3);
for(const {name,source} of INLINE_SKILLS){
  assert.match(name,/^qqbot-(data|design|documents)$/);
  const src=readFileSync(new URL('../cloud-skills/'+name+'/SKILL.md',import.meta.url));
  const b=Buffer.from(source.data,'base64');
  assert.equal(b.readUInt32LE(0),0x04034b50);
  assert.equal(b.readUInt16LE(8),0);
  const n=b.readUInt16LE(26);
  assert.equal(b.toString('utf8',30,30+n),name+'/SKILL.md');
  assert.equal(b.readUInt16LE(28),0);
  assert.equal(b.readUInt32LE(18),src.length);
  assert.deepEqual(b.subarray(30+n,30+n+src.length),src);
  const central=30+n+src.length;
  assert.equal(b.readUInt32LE(central),0x02014b50);
  assert.equal(b.toString('utf8',central+46,central+46+n),name+'/SKILL.md');
  assert.equal(b.length,central+46+n+22);
  assert.equal(b.readUInt32LE(b.length-22),0x06054b50);
  assert.equal(b.readUInt16LE(b.length-12),1);
}
console.log('All embedded skills match their source files.');

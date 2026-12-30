import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { acceptMessage } from '../src/runtime.mjs';
import { openDb, schema } from './database.mjs';

const now = Date.now();
const options = { now: () => now, fetch: () => { throw Error('offline test'); } };
const stamp = offset => new Date(now + offset).toISOString();
function fixture() {
  const { sql, DB } = openDb();
  const token = randomBytes(24).toString('hex');
  const env = { DB, ADMIN_ONLY: '1', CONTEXT_RUNTIME_VERSION: '2', QQ_MODEL_ROUTING: '1',
    QQ_MODEL_DEFAULT: 'mixed', QQ_LIFE: '1', OWNER_BIND_TOKEN: token, OWNER_BIND_EXPIRES: stamp(300_000) };
  const send = (actor, content, id = 'message', extra = {}, t = 'C2C_MESSAGE_CREATE') =>
    acceptMessage({ op: 0, t, d: { author: { user_openid: actor }, content, timestamp: stamp(0), id, ...extra } }, env, options);
  const owner = () => sql.prepare('SELECT owner_openid FROM sessions WHERE id=1').get().owner_openid;
  return { sql, env, send, owner, token };
}
test('reapplication preserves state and all non-seed tables start empty', () => {
  const { sql } = fixture();
  const tables = sql.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  assert.equal(tables.length, 79);
  for (const { name } of tables) {
    assert.equal(sql.prepare('SELECT count(*) n FROM "' + name + '"').get().n,
      ['sessions','reasoning_options','chat_options'].includes(name) ? 1 : 0, name);
  }
  sql.exec("UPDATE sessions SET owner_openid='example' WHERE id=1");
  sql.exec(schema);
  assert.equal(sql.prepare('SELECT owner_openid FROM sessions WHERE id=1').get().owner_openid, 'example');
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(), []);
});
test('no implicit owner, no invalid or expired enrollment', async () => {
  const { sql, send, env, owner, token } = fixture();
  const bind = '/bind ' + token;
  assert.equal(await send('alpha', 'hello'), false);
  assert.equal(await send('alpha', '/bind invalid'), false);
  assert.equal(await send('alpha', bind, 'photo', { attachments: [{ content_type: 'image/png' }] }), false);
  assert.equal(await send('alpha', bind, 'quote', { message_reference: {} }), false);
  assert.equal(await send('alpha', bind, 'stale', { timestamp: stamp(-7_200_000) }), false);
  assert.equal(await send('alpha', bind, 'group', { author: { member_openid: 'alpha' }, group_openid: 'group' }, 'GROUP_AT_MESSAGE_CREATE'), false);
  env.OWNER_BIND_EXPIRES = stamp(-1);
  assert.equal(await send('alpha', bind), false);
  assert.equal(owner(), null);
  assert.equal(sql.prepare('SELECT count(*) n FROM events').get().n, 0);
});
test('first private bind with ADMIN_ONLY stays exclusive and never stores the token', async () => {
  const { sql, send, owner, token } = fixture();
  const bind = '/bind ' + token;
  assert.equal(await send('alpha', bind), true);
  assert.equal(owner(), 'alpha');
  assert.equal(await send('beta', bind, 'other'), false);
  assert.equal(await send('beta', '/help', 'no'), false);
  assert.equal(await send('alpha', '/help', 'help'), true);
  assert.equal(await send('alpha', '/help', 'help'), true);
  assert.equal(sql.prepare("SELECT count(*) n FROM events WHERE msg_id='help'").get().n, 1);
  assert.equal(sql.prepare("SELECT count(*) n FROM outbox WHERE msg_id='help'").get().n, 1);
  for (const { name } of sql.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all())
    assert.equal(JSON.stringify(sql.prepare('SELECT * FROM "'+name+'"').all()).includes(token), false, name);
  assert.equal(owner(), 'alpha');
});
test('simultaneous first messages cannot both claim ownership', async () => {
  const { send, owner, token } = fixture();
  const results = await Promise.all(['alpha', 'beta'].map(actor => send(actor, '/bind '+token, actor)));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(owner(), results[0] ? 'alpha' : 'beta');
});

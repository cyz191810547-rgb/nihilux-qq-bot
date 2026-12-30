import { createHash } from 'node:crypto';
import { first, stmt, RemoteError } from './state.mjs';
import { artifactBytes, FILE_CHUNK_BYTES, FILE_RETENTION_MS, MAX_OUTPUT_FILE_BYTES } from './files.mjs';
import { loadMemoryContext, memoryExport } from './memory.mjs';
import { exportNihiluxMemoryRows } from './nihilux-memory.mjs';

const STORAGE_BYTES = 128 * 1024 * 1024;
const CONFIRMATION = '当前会话的记忆快照已导出，见附件。';

async function eligible(c, event, session) {
  if (event.owner !== session.owner_openid || event.deadline <= c.now()) return false;
  return !!await first(c, `SELECT e.event_key FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
    WHERE e.event_key=? AND e.owner_openid=? AND e.msg_id=? AND e.processed=0 AND e.reply_deadline>?
      AND s.owner_openid=e.owner_openid AND s.epoch=?`, [event.key, event.owner, event.msg, c.now(), session.epoch]);
}

async function existingExport(c, id, eventKey, session) {
  const task = await first(c, 'SELECT * FROM tasks WHERE id=?', [id]);
  if (!task) return undefined;
  if (task.owner_openid !== session.owner_openid || task.epoch !== session.epoch || task.event_key !== eventKey) return null;
  // The transaction below writes the metadata and all chunks together. Do not claim a broken saved copy is ready.
  await artifactBytes(c, `${id}:memory`);
  return task;
}

// An optional trusted provider supplies only the snapshot and its atomic version guard.
// The default legacy memory path and shared command/file admission remain unchanged.
export async function storeMemoryExport(c, event, session, provider = null) {
  if (!await eligible(c, event, session)) return null;
  const id = `memory-export-${createHash('sha256').update(event.key).digest('hex')}`;
  const eventKey = `memory-export:${event.key}`;
  const existing = await existingExport(c, id, eventKey, session);
  if (existing !== undefined) return existing && await eligible(c, event, session) ? existing : null;
  const now = c.now();
  let snapshot;
  if (provider !== null) {
    if (typeof provider?.snapshot !== 'function') throw new RemoteError('memory_export_provider_invalid');
    snapshot = await provider.snapshot(c, event, session, now);
    if (!snapshot) return null;
  } else {
    let context;
    try { context = await loadMemoryContext(c, session); }
    catch (error) { if (error.code === 'memory_session_changed') return null; throw error; }
    const exported = memoryExport(context, now);
    const nihiluxRows = await exportNihiluxMemoryRows(c, session.owner_openid, session.epoch);
    if (nihiluxRows.length && exported?.bytes instanceof Uint8Array) {
      const layerName = { user_dyad: '关于眼前这个人', stance_evolution: '虚照当时的看法', tacit_rules: '两人相处默契' };
      const extra = '\n\n## 虚照三层成长记忆 (nihilux_memory_v2)\n' + nihiluxRows.map(r => `- [${layerName[r.layer] || r.layer} / ${r.topic_key}] ${r.content}`).join('\n') + '\n';
      const combined = new TextEncoder().encode(new TextDecoder().decode(exported.bytes) + extra);
      exported.bytes = combined;
    }
    snapshot = { file: exported, confirmation: CONFIRMATION, guard: {
      sql: `COALESCE((SELECT version FROM conversation_memories m WHERE m.owner_openid=s.owner_openid AND m.epoch=s.epoch),0)=?
        AND (SELECT COUNT(*) FROM tasks source WHERE source.owner_openid=s.owner_openid AND source.epoch=s.epoch
          AND source.state='completed' AND source.cancel_requested=0 AND source.output_text IS NOT NULL
          AND (source.event_key LIKE 'c2c:%' OR source.event_key LIKE 'group:%')
          AND NOT EXISTS(SELECT 1 FROM memory_coverage m WHERE m.owner_openid=source.owner_openid AND m.epoch=source.epoch AND m.task_id=source.id))=?`,
      params: [context.memory?.version || 0, context.uncoveredCount],
    } };
  }
  const { file, guard } = snapshot;
  if (!file || !(file.bytes instanceof Uint8Array) || typeof guard?.sql !== 'string' || !Array.isArray(guard.params)
    || typeof snapshot.confirmation !== 'string') throw new RemoteError('memory_export_provider_invalid');
  if (file.bytes.length > MAX_OUTPUT_FILE_BYTES) throw new RemoteError('memory_export_limit');
  const nonce = c.uuid();
  const fileId = `${id}:memory`;
  const winner = `t.id=? AND t.lease_token=? AND t.owner_openid=? AND t.epoch=?`;
  const winnerArgs = [id, nonce, session.owner_openid, session.epoch];
  const statements = [
    stmt(c, `INSERT OR IGNORE INTO tasks
      (id,event_key,owner_openid,epoch,mode,input_text,output_text,state,active,settled,
        created_at,updated_at,next_run_at,lease_token,lease_until)
      SELECT ?,?,s.owner_openid,s.epoch,'chat','/memory export',?,'completed',0,1,?,?,?,?,0
      FROM sessions s JOIN events e ON e.event_key=? AND e.owner_openid=s.owner_openid
      WHERE s.owner_openid=? AND s.epoch=? AND e.msg_id=?
        AND e.processed=0 AND e.reply_deadline>?
        AND (${guard.sql})
        AND (SELECT COALESCE(SUM(size),0) FROM generated_files WHERE state IN ('ready','workspace_internal') AND expires_at>?) + ? <= ?`,
    [id, eventKey, snapshot.confirmation, now, now, now, nonce, event.key, session.owner_openid, session.epoch, event.msg,
      now, ...guard.params, now, file.bytes.length, STORAGE_BYTES]),
    stmt(c, `INSERT INTO generated_files(id,task_id,filename,mime,size,state,expires_at,created_at)
      SELECT ?,t.id,?,?,?,'ready',?,? FROM tasks t WHERE ${winner}`,
    [fileId, file.filename, file.mime, file.bytes.length, now + FILE_RETENTION_MS, now, ...winnerArgs]),
  ];
  for (let offset = 0, index = 0; offset < file.bytes.length; offset += FILE_CHUNK_BYTES, index++) {
    statements.push(stmt(c, `INSERT INTO file_chunks(file_id,chunk_index,data)
      SELECT ?,?,? FROM tasks t WHERE ${winner}`,
    [fileId, index, file.bytes.subarray(offset, offset + FILE_CHUNK_BYTES), ...winnerArgs]));
  }
  try { await c.db.batch(statements); }
  catch { throw new RemoteError('memory_export_storage_failed'); }
  if (!await eligible(c, event, session)) return null;
  const stored = await existingExport(c, id, eventKey, session);
  if (stored !== undefined) return stored && await eligible(c, event, session) ? stored : null;
  const capacity = await first(c, "SELECT COALESCE(SUM(size),0) bytes FROM generated_files WHERE state IN ('ready','workspace_internal') AND expires_at>?", [c.now()]);
  if (capacity.bytes + file.bytes.length > STORAGE_BYTES) throw new RemoteError('memory_export_storage_limit');
  throw new RemoteError('memory_export_changed');
}

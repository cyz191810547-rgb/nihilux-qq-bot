import { first, rows, run, RemoteError, fetchJson } from './state.mjs';
import { FILE_RETENTION_MS, MAX_FILE_BYTES, MAX_MESSAGE_FILE_BYTES, trustedQQFileUrl } from './files.mjs';
import { OBSERVED_FILE_EVENT_SQL, OBSERVED_FILE_NO_MAIN_SQL, observedFileFingerprint } from './chat-context.mjs';

const API = 'https://api.openai.com/v1/files';
const FILE_ID = /^file[-_][A-Za-z0-9_-]{1,240}$/;
const fail = code => { throw new RemoteError(code); };
const RETRYABLE = ['pump_deadline_exhausted', 'file_upload_not_started', 'upload_http_429'];
const CALLER = `EXISTS(SELECT 1 FROM tasks caller JOIN sessions s ON s.owner_openid=caller.owner_openid
  JOIN events ce ON ce.event_key=caller.event_key AND ce.owner_openid=caller.owner_openid
  JOIN task_chat_context h ON h.task_id=caller.id AND h.owner_openid=caller.owner_openid AND h.epoch=caller.epoch
  WHERE caller.id=? AND caller.owner_openid=? AND caller.epoch=? AND caller.lease_token=? AND caller.lease_until>?
    AND caller.active=1 AND caller.cancel_requested=0 AND caller.state IN ('queued','running')
    AND caller.id NOT LIKE 'acceptance-%' AND s.epoch=caller.epoch AND s.kind='group' AND s.halted=0
    AND ce.conversation_kind='group' AND ce.processed=1 AND ce.target_id=s.target_id
    AND caller.owner_openid='group:'||ce.target_id AND ce.event_key='group:'||ce.target_id||':'||ce.msg_id
    AND (ce.proactive=0 OR (s.proactive_enabled=1 AND EXISTS(SELECT 1 FROM proactive_runs p
      WHERE p.task_id=caller.id AND p.owner_openid=caller.owner_openid AND p.epoch=caller.epoch AND p.should_reply=1 AND p.state='decided')))
    AND h.snapshot_json=?)`;
const SILENT = `${OBSERVED_FILE_EVENT_SQL} AND ${OBSERVED_FILE_NO_MAIN_SQL}
  AND t.state='completed' AND t.active=0 AND t.cancel_requested=0 AND EXISTS(SELECT 1 FROM proactive_runs p
    WHERE p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch AND p.state='silent' AND p.should_reply=0 AND p.error_code IS NULL)`;

const callerArgs = (c, task, frozen) => [task.id, task.owner_openid, task.epoch, task.lease_token, c.now(), frozen];
const fileArgs = (file, task) => [file.task_id, file.file_index, task.owner_openid, task.epoch,
  file.filename, file.mime, file.source_url, file.declared_size ?? null];
const ORIGINAL = `f.task_id=? AND f.file_index=? AND t.owner_openid=? AND t.epoch=?
  AND f.filename=? AND f.mime=? AND f.source_url=? AND f.declared_size IS ?`;

function privateHeaders(c, headers) {
  const value = new Headers(headers);
  if (!c.env.OPENAI_API_KEY || !c.env.OPENAI_PROJECT_ID || value.get('authorization') !== `Bearer ${c.env.OPENAI_API_KEY}`
    || value.get('openai-project') !== c.env.OPENAI_PROJECT_ID || c.env.OPENAI_API_KEY === c.env.OPENAI_PUBLIC_API_KEY
    || c.env.OPENAI_PROJECT_ID === c.env.OPENAI_PUBLIC_PROJECT_ID) fail('file_upload_unconfirmed');
  value.delete('Content-Type');
  return value;
}

function checkRecord(record, task, file, project) {
  if (record && (record.owner_openid !== task.owner_openid || record.epoch !== task.epoch || record.project_id !== project
    || record.source_fingerprint !== observedFileFingerprint(file))) fail('file_upload_unconfirmed');
}

async function restoreKnownFile(c, task, file, record) {
  if (!FILE_ID.test(record.openai_file_id || '') || !Number.isSafeInteger(record.actual_size) || record.actual_size < 1
    || record.actual_size > MAX_FILE_BYTES || !Number.isSafeInteger(record.expires_at)) fail('file_upload_unconfirmed');
  if (!(record.expires_at > c.now())) fail('file_expired');
  await run(c, `UPDATE input_files SET openai_file_id=?,actual_size=?,expires_at=?
    WHERE task_id=? AND file_index=? AND openai_file_id IS NULL AND filename=? AND mime=? AND source_url=? AND declared_size IS ?
      AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=input_files.task_id AND t.owner_openid=? AND t.epoch=?)`,
  [record.openai_file_id, record.actual_size, record.expires_at, file.task_id, file.file_index, file.filename, file.mime,
    file.source_url, file.declared_size ?? null, task.owner_openid, task.epoch]);
  const saved = await first(c, 'SELECT * FROM input_files WHERE task_id=? AND file_index=?', [file.task_id, file.file_index]);
  if (!saved || observedFileFingerprint(saved) !== record.source_fingerprint || saved.openai_file_id !== record.openai_file_id
    || saved.actual_size !== record.actual_size || saved.expires_at !== record.expires_at) fail('file_upload_unconfirmed');
  return saved;
}

async function existingUpload(c, record) {
  if (record.state === 'unknown') fail('file_upload_unconfirmed');
  if (record.state === 'failed' && !RETRYABLE.includes(record.error_code)) fail('file_upload_unconfirmed');
  if (record.state !== 'uploading') return;
  if (await first(c, `SELECT id FROM tasks WHERE id=? AND owner_openid=? AND epoch=? AND lease_token=?
    AND lease_until>? AND active=1 AND cancel_requested=0`,
  [record.requested_by_task_id, record.owner_openid, record.epoch, record.claim_token, c.now()])) fail('file_upload_pending');
  await run(c, `UPDATE observed_file_uploads SET state='unknown',error_code='file_upload_unconfirmed',updated_at=?
    WHERE source_task_id=? AND file_index=? AND state='uploading' AND claim_token=?`,
  [c.now(), record.source_task_id, record.file_index, record.claim_token]);
  fail('file_upload_unconfirmed');
}

/** Materialize only a service-frozen observed reference, with one durable upload outcome per original file. */
export async function prepareObservedInputFiles(c, task, snapshot, headers, download, { incomingCount = 0, incomingBytes = 0 } = {}) {
  const marker = snapshot?.observedFileSource;
  if (!marker) return null;
  const uploadHeaders = privateHeaders(c, headers);
  if (marker.taskId !== snapshot.recentFileTaskId || typeof marker.taskId !== 'string' || !Array.isArray(marker.files)
    || !marker.files.length || marker.files.length > 4 || new Set(marker.files.map(file => file?.index)).size !== marker.files.length
    || marker.files.some(file => !Number.isSafeInteger(file?.index) || file.index < 0 || file.index > 3
      || typeof file.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(file.fingerprint))) fail('file_cache_incomplete');
  if (incomingCount + marker.files.length > 4) fail('file_count_limit');
  const frozen = await first(c, 'SELECT snapshot_json FROM task_chat_context WHERE task_id=? AND owner_openid=? AND epoch=?',
    [task.id, task.owner_openid, task.epoch]);
  let saved;
  try { saved = JSON.parse(frozen?.snapshot_json); } catch { fail('file_cache_incomplete'); }
  if (saved?.recentFileTaskId !== marker.taskId || JSON.stringify(saved.observedFileSource) !== JSON.stringify(marker)) fail('file_cache_incomplete');
  if (!await first(c, `SELECT 1 WHERE ${CALLER}`, callerArgs(c, task, frozen.snapshot_json))) fail('file_source_not_ready');
  const source = await first(c, `SELECT t.*,${OBSERVED_FILE_NO_MAIN_SQL} AS no_main,p.state AS gate_state,p.should_reply,p.error_code AS gate_error
    FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    LEFT JOIN proactive_runs p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
    WHERE t.id=? AND t.owner_openid=? AND t.epoch=? AND t.cancel_requested=0 AND t.id NOT LIKE 'acceptance-%'
      AND ${OBSERVED_FILE_EVENT_SQL} AND t.created_at<=?
      AND e.rowid<(SELECT rowid FROM events WHERE event_key=? AND owner_openid=?)`,
  [marker.taskId, task.owner_openid, task.epoch, task.created_at, task.event_key, task.owner_openid]);
  if (!source) fail('file_cache_incomplete');
  const selected = await rows(c, `SELECT * FROM input_files WHERE task_id=? AND file_index IN (${marker.files.map(() => '?').join(',')}) ORDER BY file_index`,
    [marker.taskId, ...marker.files.map(file => file.index)]);
  if (selected.length !== marker.files.length || selected.some(file => marker.files.find(item => item.index === file.file_index)?.fingerprint
    !== observedFileFingerprint(file))) fail('file_cache_incomplete');
  let total = incomingBytes;
  const prepared = [];
  for (let file of selected) {
    let record = await first(c, 'SELECT * FROM observed_file_uploads WHERE source_task_id=? AND file_index=?', [file.task_id, file.file_index]);
    checkRecord(record, task, file, c.env.OPENAI_PROJECT_ID);
    if (!file.openai_file_id && record?.state === 'ready') file = await restoreKnownFile(c, task, file, record);
    if (file.openai_file_id) {
      if (!FILE_ID.test(file.openai_file_id) || !Number.isSafeInteger(file.actual_size) || file.actual_size < 1 || file.actual_size > MAX_FILE_BYTES) fail('file_cache_incomplete');
      if (!(file.expires_at > c.now())) fail('file_expired');
      if (source.no_main && (!record || record.state !== 'ready' || record.openai_file_id !== file.openai_file_id
        || record.actual_size !== file.actual_size || record.expires_at !== file.expires_at)) fail('file_upload_unconfirmed');
      total += file.actual_size; if (total > MAX_MESSAGE_FILE_BYTES) fail('file_total_limit');
      prepared.push(file); continue;
    }
    if (record) await existingUpload(c, record);
    if (source.state === 'deciding' && source.no_main && (!source.gate_state || ['prepared','submitting','running'].includes(source.gate_state))) fail('file_source_pending');
    if (!source.no_main || source.state !== 'completed' || source.active || source.gate_state !== 'silent'
      || source.should_reply !== 0 || source.gate_error) fail('file_source_not_ready');
    if (file.actual_size !== null || file.expires_at !== null) fail('file_upload_unconfirmed');
    if (file.declared_size != null && (file.declared_size > MAX_FILE_BYTES || total + file.declared_size > MAX_MESSAGE_FILE_BYTES)) fail('file_total_limit');
    const bytes = await download(c, trustedQQFileUrl(file.source_url), Math.min(MAX_FILE_BYTES, MAX_MESSAGE_FILE_BYTES - total), {}, true);
    total += bytes.length; if (total > MAX_MESSAGE_FILE_BYTES) fail('file_total_limit');
    if (c.deadline - c.now() < 1000) fail('pump_deadline_exhausted');
    const claim = await first(c, `INSERT INTO observed_file_uploads
      (source_task_id,file_index,owner_openid,epoch,project_id,requested_by_task_id,source_fingerprint,claim_token,state,created_at,updated_at)
      SELECT f.task_id,f.file_index,t.owner_openid,t.epoch,?,?,?,?,'uploading',?,?
      FROM input_files f JOIN tasks t ON t.id=f.task_id JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      WHERE ${ORIGINAL} AND f.openai_file_id IS NULL AND f.actual_size IS NULL AND f.expires_at IS NULL
        AND ${SILENT} AND ${CALLER}
      ON CONFLICT(source_task_id,file_index) DO UPDATE SET state='uploading',claim_token=excluded.claim_token,
        requested_by_task_id=excluded.requested_by_task_id,error_code=NULL,updated_at=excluded.updated_at
      WHERE observed_file_uploads.state='failed' AND observed_file_uploads.error_code IN ('pump_deadline_exhausted','file_upload_not_started','upload_http_429')
        AND observed_file_uploads.owner_openid=excluded.owner_openid AND observed_file_uploads.epoch=excluded.epoch
        AND observed_file_uploads.project_id=excluded.project_id AND observed_file_uploads.source_fingerprint=excluded.source_fingerprint RETURNING *`,
    [c.env.OPENAI_PROJECT_ID, task.id, observedFileFingerprint(file), task.lease_token, c.now(), c.now(), ...fileArgs(file, task), ...callerArgs(c, task, frozen.snapshot_json)]);
    if (!claim) {
      record = await first(c, 'SELECT * FROM observed_file_uploads WHERE source_task_id=? AND file_index=?', [file.task_id, file.file_index]);
      if (record) { checkRecord(record, task, file, c.env.OPENAI_PROJECT_ID); await existingUpload(c, record); }
      fail('file_source_not_ready');
    }
    const mark = async (state, error) => run(c, `UPDATE observed_file_uploads SET state=?,error_code=?,updated_at=?
      WHERE source_task_id=? AND file_index=? AND claim_token=? AND state='uploading'`,
    [state, error, c.now(), file.task_id, file.file_index, claim.claim_token]);
    if (!await first(c, `SELECT f.task_id FROM input_files f JOIN tasks t ON t.id=f.task_id
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      WHERE ${ORIGINAL} AND ${SILENT} AND ${CALLER}`, [...fileArgs(file, task), ...callerArgs(c, task, frozen.snapshot_json)])) {
      await mark('failed', 'file_upload_not_started'); fail('file_source_not_ready');
    }
    const form = new FormData();
    form.set('purpose', 'user_data'); form.set('expires_after[anchor]', 'created_at');
    form.set('expires_after[seconds]', String(FILE_RETENTION_MS / 1000));
    form.set('file', new Blob([bytes], { type: file.mime }), file.filename);
    let uploaded;
    try { uploaded = await fetchJson(c, API, { method: 'POST', headers: uploadHeaders, body: form }); }
    catch (error) {
      const rejected = error.code === 'pump_deadline_exhausted' || error.status >= 400 && error.status < 500 && error.status !== 408;
      await mark(rejected ? 'failed' : 'unknown', error.code === 'pump_deadline_exhausted' ? error.code
        : error.status === 429 ? 'upload_http_429' : 'file_upload_unconfirmed');
      if (error.code === 'pump_deadline_exhausted' || error.status === 429) throw error;
      fail('file_upload_unconfirmed');
    }
    if (!FILE_ID.test(uploaded?.id || '')) { await mark('unknown', 'file_upload_unconfirmed'); fail('file_upload_unconfirmed'); }
    const known = await first(c, `UPDATE observed_file_uploads SET state='ready',openai_file_id=?,actual_size=?,expires_at=?,error_code=NULL,updated_at=?
      WHERE source_task_id=? AND file_index=? AND owner_openid=? AND epoch=? AND project_id=? AND source_fingerprint=?
        AND claim_token=? AND state IN ('uploading','unknown') RETURNING *`,
    [uploaded.id, bytes.length, Number.isSafeInteger(uploaded.expires_at) ? uploaded.expires_at * 1000 : c.now() + FILE_RETENTION_MS,
      c.now(), file.task_id, file.file_index, claim.owner_openid, claim.epoch, claim.project_id, claim.source_fingerprint, claim.claim_token]);
    if (!known) fail('file_upload_unconfirmed');
    file = await restoreKnownFile(c, task, file, known);
    prepared.push(file);
  }
  if (!await first(c, `SELECT 1 WHERE ${CALLER}`, callerArgs(c, task, frozen.snapshot_json))) fail('file_source_not_ready');
  return prepared;
}

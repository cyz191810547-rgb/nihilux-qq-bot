import { first, run, RemoteError, fetchJson } from './state.mjs';
import { resolveContextArtifact, resolveContextArtifacts } from './context-memory.mjs';
import { downloadFileBytes } from './model-files.mjs';
import { FILE_RETENTION_MS, MAX_FILE_BYTES, MAX_MESSAGE_FILE_BYTES, trustedQQFileUrl } from './files.mjs';
import { observedFileFingerprint, OBSERVED_FILE_NO_MAIN_SQL, OBSERVED_FILE_EVENT_SQL } from './chat-context.mjs';

const FILE_ID = /^file[-_][A-Za-z0-9_-]{1,240}$/;
const API = 'https://api.openai.com/v1/files';
const fail = code => { throw new RemoteError(code); };
const SAFE_RETRY = ['pump_deadline_exhausted', 'file_upload_not_started', 'upload_http_429'];
const CALLER = `EXISTS(SELECT 1 FROM tasks caller JOIN sessions s ON s.owner_openid=caller.owner_openid
  WHERE (caller.id=? AND caller.owner_openid=? AND caller.epoch=? AND caller.lease_token=? AND caller.lease_until>?)
    AND (caller.active=1 AND caller.cancel_requested=0 AND caller.state IN ('queued','running')
      AND s.epoch=caller.epoch AND s.halted=0))`;
const callerArgs = (c, task) => [task.id, task.owner_openid, task.epoch, task.lease_token, c.now()];
const ORIGINAL = `(f.task_id=? AND f.file_index=? AND t.owner_openid=? AND t.epoch=?)
  AND (f.filename=? AND f.mime=? AND f.source_url=? AND f.declared_size IS ?)`;
const originalArgs = (file, task) => [file.task_id, file.file_index, task.owner_openid, file.source_epoch,
  file.filename, file.mime, file.source_url, file.declared_size ?? null];

// New v2 inputs can only be uploaded through this journal. Legacy unsubmitted sources
// require the pre-existing, explicit silent/no-main proof; a failed legacy task is not proof.
const NEVER_SUBMITTED = `((t.context_version=2 AND EXISTS(SELECT 1 FROM context_inputs ci
    JOIN context_input_files cf ON cf.input_id=ci.id WHERE
      (ci.intake_task_id=t.id AND ci.owner_openid=t.owner_openid AND ci.epoch=t.epoch AND ci.source_kind='qq')
      AND (cf.legacy_task_id=f.task_id AND cf.legacy_file_index=f.file_index)
      AND (cf.filename=f.filename AND cf.mime=f.mime AND cf.source_url=f.source_url AND cf.declared_size IS f.declared_size)))
  OR (t.context_version=1 AND t.state='completed' AND t.active=0 AND t.cancel_requested=0
    AND ${OBSERVED_FILE_NO_MAIN_SQL}
    AND EXISTS(SELECT 1 FROM events e WHERE e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND (${OBSERVED_FILE_EVENT_SQL}))
    AND EXISTS(SELECT 1 FROM proactive_runs p WHERE
      (p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch)
      AND (p.state='silent' AND p.should_reply=0 AND p.error_code IS NULL))))`;

function privateHeaders(c, headers) {
  const value = new Headers(headers);
  if (!c.env.OPENAI_API_KEY || !c.env.OPENAI_PROJECT_ID
    || value.get('authorization') !== `Bearer ${c.env.OPENAI_API_KEY}`
    || value.get('openai-project') !== c.env.OPENAI_PROJECT_ID
    || c.env.OPENAI_API_KEY === c.env.OPENAI_PUBLIC_API_KEY
    || c.env.OPENAI_PROJECT_ID === c.env.OPENAI_PUBLIC_PROJECT_ID) fail('context_file_private_scope');
  value.delete('Content-Type');
  return value;
}

function validateJournal(c, task, file, record) {
  if (record && (record.owner_openid !== task.owner_openid || record.epoch !== file.source_epoch
    || record.project_id !== c.env.OPENAI_PROJECT_ID || record.source_fingerprint !== observedFileFingerprint(file))) {
    fail('file_upload_unconfirmed');
  }
}

async function sourceFile(c, task, material) {
  const file = await first(c, `SELECT f.*,t.epoch AS source_epoch,t.context_version,${NEVER_SUBMITTED} AS new_upload_allowed,${CALLER} AS caller_valid,
      CASE WHEN u.source_task_id IS NULL THEN NULL ELSE json_object(
        'source_task_id',u.source_task_id,'file_index',u.file_index,'owner_openid',u.owner_openid,'epoch',u.epoch,
        'project_id',u.project_id,'requested_by_task_id',u.requested_by_task_id,'source_fingerprint',u.source_fingerprint,
        'claim_token',u.claim_token,'state',u.state,'openai_file_id',u.openai_file_id,'actual_size',u.actual_size,
        'expires_at',u.expires_at,'error_code',u.error_code,'created_at',u.created_at,'updated_at',u.updated_at) END AS upload_record
    FROM input_files f JOIN tasks t ON t.id=f.task_id JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    LEFT JOIN observed_file_uploads u ON u.source_task_id=f.task_id AND u.file_index=f.file_index
    WHERE f.task_id=? AND f.file_index=? AND t.owner_openid=? AND t.epoch=? AND e.rowid=?`,
  [...callerArgs(c, task), material.sourceTaskId, material.fileIndex, task.owner_openid, material.epoch, material.eventOrder]);
  if (!file || file.filename !== material.filename || file.mime !== material.mime) fail('context_file_source_changed');
  if (!file.caller_valid) fail('context_scope_changed');
  return file;
}

async function pendingUpload(c, record) {
  if (record.state === 'ready') return;
  if (record.state === 'unknown' || record.state === 'failed' && !SAFE_RETRY.includes(record.error_code)) fail('file_upload_unconfirmed');
  if (record.state !== 'uploading') return;
  // The source epoch may be old; the task holding this upload has its own live epoch.
  if (await first(c, `SELECT caller.id FROM tasks caller JOIN sessions s ON s.owner_openid=caller.owner_openid
    WHERE (caller.id=? AND caller.owner_openid=? AND caller.lease_token=? AND caller.lease_until>?)
      AND (caller.active=1 AND caller.cancel_requested=0 AND s.epoch=caller.epoch AND s.halted=0)`,
  [record.requested_by_task_id, record.owner_openid, record.claim_token, c.now()])) fail('file_upload_pending');
  await run(c, `UPDATE observed_file_uploads SET state='unknown',error_code='file_upload_unconfirmed',updated_at=?
    WHERE source_task_id=? AND file_index=? AND state='uploading' AND claim_token=?`,
  [c.now(), record.source_task_id, record.file_index, record.claim_token]);
  fail('file_upload_unconfirmed');
}

async function restoreCache(c, task, file, record) {
  if (!FILE_ID.test(record.openai_file_id || '') || !Number.isSafeInteger(record.actual_size)
    || record.actual_size < 1 || record.actual_size > MAX_FILE_BYTES || !Number.isSafeInteger(record.expires_at)) fail('file_upload_unconfirmed');
  await run(c, `UPDATE input_files SET openai_file_id=?,actual_size=?,expires_at=?
    WHERE task_id=? AND file_index=? AND openai_file_id IS NULL AND filename=? AND mime=? AND source_url=? AND declared_size IS ?
      AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=input_files.task_id AND t.owner_openid=? AND t.epoch=?)`,
  [record.openai_file_id, record.actual_size, record.expires_at, file.task_id, file.file_index, file.filename, file.mime,
    file.source_url, file.declared_size ?? null, task.owner_openid, file.source_epoch]);
  const saved = await first(c, 'SELECT * FROM input_files WHERE task_id=? AND file_index=?', [file.task_id, file.file_index]);
  if (!saved || observedFileFingerprint(saved) !== record.source_fingerprint || saved.openai_file_id !== record.openai_file_id
    || saved.actual_size !== record.actual_size || saved.expires_at !== record.expires_at) fail('file_upload_unconfirmed');
  return { ...saved, source_epoch: file.source_epoch, context_version: file.context_version, new_upload_allowed: file.new_upload_allowed };
}

function requireStep(c, d1, http = 0) {
  const allowed = typeof c.canSpend === 'function' ? c.canSpend({ d1, http, reserve: 6 })
    : (c.remainingD1Calls?.() ?? Infinity) >= d1 + 6 && (c.remainingHttpCalls?.() ?? Infinity) >= http + 6
      && (c.remainingSubrequests?.() ?? Infinity) >= d1 + http + 6;
  if (!allowed) fail('context_file_step_pending');
}

// FileObject fields are verified, not invented. expires_at is optional in the API,
// so a missing value remains unconfirmed for this expiring private copy.
// https://developers.openai.com/api/reference/typescript/resources/files/methods/create
// https://developers.openai.com/api/reference/typescript/resources/files/methods/retrieve
function verifiedExpiry(value, file, record) {
  if (value?.id !== record.openai_file_id || value.object !== 'file' || value.purpose !== 'user_data'
    || value.filename !== file.filename || !Number.isSafeInteger(value.bytes) || value.bytes !== record.actual_size
    || !Number.isSafeInteger(value.created_at) || value.created_at < 0
    || (value.status !== undefined && !['uploaded', 'processed'].includes(value.status))
    || !Number.isSafeInteger(value.expires_at) || value.expires_at <= value.created_at
    || !Number.isSafeInteger(value.expires_at * 1000)) return null;
  return value.expires_at * 1000;
}

async function confirmKnownMetadata(c, file, record, headers, receipt = null) {
  if (!FILE_ID.test(record.openai_file_id || '') || !Number.isSafeInteger(record.actual_size)
    || record.actual_size < 1 || record.actual_size > MAX_FILE_BYTES) fail('file_upload_unconfirmed');
  let expiresAt = verifiedExpiry(receipt, file, record);
  if (expiresAt === null) {
    let metadata;
    try { metadata = await fetchJson(c, API + '/' + encodeURIComponent(record.openai_file_id), { headers }); }
    catch {
      await run(c, "UPDATE observed_file_uploads SET error_code='file_metadata_unconfirmed',updated_at=?"
        + " WHERE source_task_id=? AND file_index=? AND openai_file_id=? AND state='unknown'",
      [c.now(), file.task_id, file.file_index, record.openai_file_id]);
      fail('file_upload_unconfirmed');
    }
    expiresAt = verifiedExpiry(metadata, file, record);
  }
  if (expiresAt === null) fail('file_upload_unconfirmed');
  const ready = await first(c, "UPDATE observed_file_uploads SET state='ready',expires_at=?,error_code=NULL,updated_at=?"
    + ' WHERE (source_task_id=? AND file_index=? AND owner_openid=? AND epoch=? AND project_id=?)'
    + " AND (source_fingerprint=? AND claim_token=? AND openai_file_id=? AND actual_size=? AND state IN ('uploading','unknown','ready')) RETURNING *",
  [expiresAt, c.now(), file.task_id, file.file_index, record.owner_openid, record.epoch, record.project_id,
    record.source_fingerprint, record.claim_token, record.openai_file_id, record.actual_size]);
  if (!ready) fail('file_upload_unconfirmed');
  return ready;
}

async function currentMaterial(c, task, material, expected, record, maxBytes) {
  const file = await sourceFile(c, task, material);
  if (observedFileFingerprint(file) !== observedFileFingerprint(expected)
    || file.openai_file_id !== expected.openai_file_id || file.actual_size !== expected.actual_size
    || file.expires_at !== expected.expires_at) fail('context_file_source_changed');
  const currentRecord = file.upload_record ? JSON.parse(file.upload_record) : null;
  validateJournal(c, task, file, currentRecord);
  if (record && (!currentRecord || currentRecord.state !== 'ready' || currentRecord.openai_file_id !== record.openai_file_id
    || currentRecord.actual_size !== record.actual_size || currentRecord.expires_at !== record.expires_at)) fail('file_upload_unconfirmed');
  if (file.actual_size > maxBytes) fail(maxBytes < MAX_FILE_BYTES ? 'file_total_limit' : 'file_size_limit');
  return { ...material, assetId: material.id, fileId: file.openai_file_id, sizeBytes: file.actual_size,
    actualSize: file.actual_size, expiresAt: file.expires_at, sourceEpoch: file.source_epoch,
    availability: file.expires_at > c.now() ? 'available' : 'expired' };
}

/** The material came from one server-scoped lookup; every side effect still rechecks its original and caller. */
async function prepareResolved(c, task, material, headers, maxBytes) {
  if (!material || material.kind !== 'input') return material;
  if (material.availability === 'unavailable') fail('context_file_source_changed');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_FILE_BYTES) fail('file_total_limit');
  requireStep(c, 5);
  const uploadHeaders = privateHeaders(c, headers);
  let file = await sourceFile(c, task, material);
  let record = file.upload_record ? JSON.parse(file.upload_record) : null;
  validateJournal(c, task, file, record);
  if (!file.openai_file_id && record?.state === 'unknown' && record.openai_file_id) {
    requireStep(c, 5, 1);
    record = await confirmKnownMetadata(c, file, record, uploadHeaders);
  }
  if (!file.openai_file_id && record?.state === 'ready') file = await restoreCache(c, task, file, record);
  if (file.openai_file_id) {
    if (!FILE_ID.test(file.openai_file_id) || !Number.isSafeInteger(file.actual_size) || file.actual_size < 1
      || file.actual_size > MAX_FILE_BYTES || !Number.isSafeInteger(file.expires_at)) fail('file_cache_incomplete');
    if ((file.context_version === 2 || record) && (!record || record.state !== 'ready'
      || record.openai_file_id !== file.openai_file_id || record.actual_size !== file.actual_size || record.expires_at !== file.expires_at)) fail('file_upload_unconfirmed');
    return currentMaterial(c, task, material, file, record, maxBytes);
  }
  if (record) await pendingUpload(c, record);
  if (!file.new_upload_allowed || file.actual_size !== null || file.expires_at !== null) fail('file_source_not_ready');
  if (file.declared_size != null && file.declared_size > maxBytes) fail(maxBytes < MAX_FILE_BYTES ? 'file_total_limit' : 'file_size_limit');
  // The remaining invocation quota covers the unique POST, its known-ID journal/cache
  // writes, optional metadata GET, final scope check and caller checkpoint.
  requireStep(c, 10, 5);
  let bytes;
  try { bytes = await downloadFileBytes(c, trustedQQFileUrl(file.source_url), maxBytes, {}, true); }
  catch (error) { if (error.code === 'file_size_limit' && maxBytes < MAX_FILE_BYTES) fail('file_total_limit'); throw error; }
  if (bytes.length > maxBytes) fail(maxBytes < MAX_FILE_BYTES ? 'file_total_limit' : 'file_size_limit');
  if (c.deadline - c.now() < 1000) fail('pump_deadline_exhausted');
  const claim = await first(c, 'INSERT INTO observed_file_uploads'
    + ' (source_task_id,file_index,owner_openid,epoch,project_id,requested_by_task_id,source_fingerprint,claim_token,state,created_at,updated_at)'
    + " SELECT f.task_id,f.file_index,t.owner_openid,t.epoch,?,?,?,?,'uploading',?,?"
    + ' FROM input_files f JOIN tasks t ON t.id=f.task_id WHERE ' + ORIGINAL
    + ' AND (f.openai_file_id IS NULL AND f.actual_size IS NULL AND f.expires_at IS NULL)'
    + ' AND ' + NEVER_SUBMITTED + ' AND ' + CALLER
    + " ON CONFLICT(source_task_id,file_index) DO UPDATE SET state='uploading',claim_token=excluded.claim_token,"
    + 'requested_by_task_id=excluded.requested_by_task_id,error_code=NULL,updated_at=excluded.updated_at'
    + " WHERE (observed_file_uploads.state='failed' AND observed_file_uploads.error_code IN ('pump_deadline_exhausted','file_upload_not_started','upload_http_429'))"
    + ' AND (observed_file_uploads.owner_openid=excluded.owner_openid AND observed_file_uploads.epoch=excluded.epoch'
    + ' AND observed_file_uploads.project_id=excluded.project_id AND observed_file_uploads.source_fingerprint=excluded.source_fingerprint) RETURNING *',
  [c.env.OPENAI_PROJECT_ID, task.id, observedFileFingerprint(file), task.lease_token, c.now(), c.now(),
    ...originalArgs(file, task), ...callerArgs(c, task)]);
  if (!claim) {
    record = await first(c, 'SELECT * FROM observed_file_uploads WHERE source_task_id=? AND file_index=?', [file.task_id, file.file_index]);
    if (record) { validateJournal(c, task, file, record); await pendingUpload(c, record); }
    fail('file_upload_unconfirmed');
  }
  const mark = (state, code) => run(c, 'UPDATE observed_file_uploads SET state=?,error_code=?,updated_at=?'
    + " WHERE source_task_id=? AND file_index=? AND state='uploading' AND claim_token=?",
  [state, code, c.now(), file.task_id, file.file_index, claim.claim_token]);
  try {
    privateHeaders(c, headers);
    const fresh = await sourceFile(c, task, material);
    if (observedFileFingerprint(fresh) !== claim.source_fingerprint || fresh.openai_file_id
      || fresh.actual_size !== null || fresh.expires_at !== null || !fresh.new_upload_allowed) fail('context_file_source_changed');
  } catch (error) { await mark('failed', 'file_upload_not_started'); throw error; }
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
  // Record the exact unique POST identity before checking optional/invalid metadata.
  // A cancelled or reset caller may still preserve this receipt, but cannot regain access.
  const known = await first(c, "UPDATE observed_file_uploads SET state='unknown',openai_file_id=?,actual_size=?,expires_at=NULL,"
    + "error_code='file_metadata_unconfirmed',updated_at=? WHERE"
    + ' (source_task_id=? AND file_index=? AND owner_openid=? AND epoch=? AND project_id=?)'
    + " AND (source_fingerprint=? AND claim_token=? AND state IN ('uploading','unknown')"
    + ' AND (openai_file_id IS NULL OR openai_file_id=?)) RETURNING *',
  [uploaded.id, bytes.length, c.now(), file.task_id, file.file_index, claim.owner_openid, claim.epoch,
    claim.project_id, claim.source_fingerprint, claim.claim_token, uploaded.id]);
  if (!known) fail('file_upload_unconfirmed');
  record = await confirmKnownMetadata(c, file, known, uploadHeaders, uploaded);
  file = await restoreCache(c, task, file, record);
  return currentMaterial(c, task, material, file, record, maxBytes);
}

/** Host-only material resolution and one original-file upload. Never expose private fields to the model. */
export async function prepareContextArtifact(c, task, id, headers) {
  requireStep(c, 6);
  const material = await resolveContextArtifact(c, task, id);
  return prepareResolved(c, task, material, headers, MAX_FILE_BYTES);
}

/** Each original has one cache/journal; a low invocation quota defers before the next new POST. */
export async function prepareContextFiles(c, task, assetIds, headers) {
  if (!Array.isArray(assetIds) || assetIds.length > 48 || new Set(assetIds).size !== assetIds.length) fail('workspace_files_invalid');
  requireStep(c, 7);
  const materials = await resolveContextArtifacts(c, task, assetIds);
  let declared = 0;
  for (const material of materials) {
    if (!material) fail('file_cache_incomplete');
    if (material.availability === 'expired') fail('file_expired');
    if (material.kind !== 'input') continue;
    if (Number.isSafeInteger(material.sizeBytes)) {
      if (material.sizeBytes > MAX_FILE_BYTES) fail('file_size_limit');
      declared += material.sizeBytes;
    }
    if (declared > MAX_MESSAGE_FILE_BYTES) fail('file_total_limit');
  }
  const files = []; let total = 0;
  for (const material of materials) {
    if (material.kind !== 'input') continue; // Generated copies are installed from the original local cache by Native.
    const file = await prepareResolved(c, task, material, headers, Math.min(MAX_FILE_BYTES, MAX_MESSAGE_FILE_BYTES - total));
    if (!file || file.availability !== 'available') fail(file?.availability === 'expired' ? 'file_expired' : 'file_cache_incomplete');
    total += file.sizeBytes;
    if (total > MAX_MESSAGE_FILE_BYTES) fail('file_total_limit');
    files.push({ assetId: file.id, fileId: file.fileId, filename: file.filename, mime: file.mime,
      sizeBytes: file.sizeBytes, sourceTaskId: file.sourceTaskId });
  }
  return files;
}

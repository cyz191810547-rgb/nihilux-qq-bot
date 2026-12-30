import { Buffer } from 'node:buffer';
import { answerMessages, executionTrace } from './model-tools.mjs';
import { RemoteError, fetchJson, first, rows, run, stmt, readBody } from './state.mjs';
import { loadTaskChatContext } from './chat-context.mjs';
import { prepareObservedInputFiles } from './observed-files.mjs';
import { MAX_FILE_BYTES, MAX_MESSAGE_FILE_BYTES, MAX_OUTPUT_FILE_BYTES, FILE_RETENTION_MS, FILE_CHUNK_BYTES,
  trustedQQFileUrl, safeFilename, fileMime, artifactBytes } from './files.mjs';

const OPENAI = 'https://api.openai.com/v1';

async function binaryFetch(c, url, maxBytes, headers = {}, qq = false) {
  for (let redirects = 0; redirects <= 2; redirects++) {
    const remaining = c.deadline - c.now() - 500;
    if (remaining < 1000) throw new RemoteError('pump_deadline_exhausted');
    let response;
    try {
      response = await c.fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(Math.floor(Math.min(10_000, remaining))) });
    } catch { throw new RemoteError('file_network_unavailable'); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      if (!qq || redirects === 2) throw new RemoteError('file_redirect_rejected');
      url = trustedQQFileUrl(new URL(response.headers.get('location') || '', url).toString(), { voice: qq === 'voice' });
      continue;
    }
    if (!response.ok) {
      const error = new RemoteError([404, 410].includes(response.status) ? 'file_expired' : 'file_download_failed', response.status);
      if (!qq) {
        const requestId = response.headers.get('x-request-id');
        if (requestId && /^[A-Za-z0-9_-]{1,256}$/.test(requestId)) error.requestId = requestId;
        try {
          const raw = await readBody(response, 4096, Math.max(1, Math.min(1000, c.deadline - c.now() - 500)));
          const details = raw && JSON.parse(raw.toString('utf8'));
          if (typeof details?.error?.code === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(details.error.code)) error.providerCode = details.error.code;
          if (typeof details?.error?.message === 'string') error.providerMessage = details.error.message.slice(0, 1200)
            .replace(/(?:sk-[A-Za-z0-9_-]+|Bearer\s+\S+)/g, '[redacted]');
        } catch { /* Keep the original HTTP rejection, even when its body is not JSON. */ }
      } else await response.body?.cancel();
      throw error;
    }
    const declared = response.headers.get('content-length');
    if (declared && Number(declared) > maxBytes) {
      await response.body?.cancel();
      throw new RemoteError('file_size_limit');
    }
    const reader = response.body?.getReader();
    if (!reader) throw new RemoteError('file_empty');
    const chunks = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > maxBytes) { await reader.cancel(); throw new RemoteError('file_size_limit'); }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof RemoteError) throw error;
      throw new RemoteError('file_network_unavailable');
    } finally { reader.releaseLock(); }
    if (!length) throw new RemoteError('file_empty');
    return Buffer.concat(chunks, length);
  }
  throw new RemoteError('file_redirect_rejected');
}

export async function prepareInputFiles(c, task, headers, chatContext) {
  if (task.context_version === 2) throw new RemoteError('context_file_pipeline_required');
  const incoming = await rows(c, 'SELECT * FROM input_files WHERE task_id=? ORDER BY file_index', [task.id]);
  let total = 0;
  for (const file of incoming) {
    if (file.openai_file_id && file.expires_at > c.now()) {
      total += file.actual_size || 0;
      if (total > MAX_MESSAGE_FILE_BYTES) throw new RemoteError('file_total_limit');
      continue;
    }
    const bytes = await binaryFetch(c, trustedQQFileUrl(file.source_url), Math.min(MAX_FILE_BYTES, MAX_MESSAGE_FILE_BYTES - total), {}, true);
    total += bytes.length;
    if (total > MAX_MESSAGE_FILE_BYTES) throw new RemoteError('file_total_limit');
    const form = new FormData();
    form.set('purpose', 'user_data');
    form.set('expires_after[anchor]', 'created_at');
    form.set('expires_after[seconds]', String(FILE_RETENTION_MS / 1000));
    form.set('file', new Blob([bytes], { type: file.mime }), file.filename);
    const uploadHeaders = { ...headers };
    delete uploadHeaders['Content-Type'];
    const result = await fetchJson(c, `${OPENAI}/files`, { method: 'POST', headers: uploadHeaders, body: form });
    if (typeof result.id !== 'string' || !/^file[-_][A-Za-z0-9_-]{1,240}$/.test(result.id)) throw new RemoteError('file_upload_unconfirmed');
    await run(c, `UPDATE input_files SET openai_file_id=?,actual_size=?,expires_at=? WHERE task_id=? AND file_index=?`,
      [result.id, bytes.length, Number.isSafeInteger(result.expires_at) ? result.expires_at * 1000 : c.now() + FILE_RETENTION_MS, task.id, file.file_index]);
  }
  // Current attachments are explicit input; older files need a reference established for this task.
  const snapshot = chatContext || await loadTaskChatContext(c, task);
  const retryTaskId = snapshot.unfinishedRequest?.taskId || null;
  const observed = await prepareObservedInputFiles(c, task, snapshot, headers, binaryFetch,
    { incomingCount: incoming.length, incomingBytes: total });
  if (snapshot.recentFileTaskId && !observed) {
    const originals = await rows(c, `SELECT f.openai_file_id,f.expires_at FROM input_files f JOIN tasks t ON t.id=f.task_id
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      WHERE t.id=? AND t.owner_openid=? AND t.epoch=? AND t.id<>? AND t.cancel_requested=0 AND t.active=0
        AND (t.state='completed' OR (t.id=? AND t.state IN ('failed','incomplete')))
        AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%') AND t.created_at<=?
        AND e.rowid<(SELECT rowid FROM events WHERE event_key=? AND owner_openid=?)`,
    [snapshot.recentFileTaskId, task.owner_openid, task.epoch, task.id, retryTaskId, task.created_at, task.event_key, task.owner_openid]);
    if (!originals.length) throw new RemoteError('file_cache_incomplete');
    if (originals.some(file => !(file.expires_at > c.now()))) throw new RemoteError('file_expired');
    if (originals.some(file => !file.openai_file_id)) throw new RemoteError('file_cache_incomplete');
  }
  const files = await rows(c, `SELECT f.* FROM input_files f JOIN tasks t ON t.id=f.task_id
    WHERE t.owner_openid=? AND t.epoch=? AND f.openai_file_id IS NOT NULL AND f.expires_at>?
      AND (t.id=? OR (t.id=? AND (t.state='completed' OR (t.id=? AND t.state IN ('failed','incomplete') AND t.active=0))
        AND t.cancel_requested=0 AND (t.event_key LIKE 'c2c:%' OR t.event_key LIKE 'group:%')
        AND EXISTS(SELECT 1 FROM events e WHERE e.event_key=t.event_key AND e.owner_openid=t.owner_openid)))
    ORDER BY CASE WHEN t.id=? THEN 0 ELSE 1 END,t.created_at DESC,t.rowid DESC,f.file_index LIMIT 4`,
  [task.owner_openid, task.epoch, c.now(), task.id, observed ? null : snapshot.recentFileTaskId, retryTaskId, task.id]);
  if (observed) files.push(...observed);
  const generatedIds = snapshot.generatedFileIds || [];
  if (!Array.isArray(generatedIds) || generatedIds.some(id => typeof id !== 'string')
    || new Set(generatedIds).size !== generatedIds.length) throw new RemoteError('file_cache_incomplete');
  if (files.length + generatedIds.length > 4) throw new RemoteError('file_count_limit');
  total = files.reduce((sum, file) => sum + (file.actual_size || 0), 0);
  const generated = [];
  // Validate every selected original before uploading any of these cached copies. Selection
  // never substitutes a different file when the exact source has expired or disappeared.
  for (const id of generatedIds) {
    const source = await first(c, `SELECT f.id FROM generated_files f JOIN tasks t ON t.id=f.task_id
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      WHERE f.id=? AND t.owner_openid=? AND t.epoch=? AND t.cancel_requested=0 AND t.active=0
        AND t.state IN ('completed','incomplete') AND t.id<>? AND t.created_at<=?
        AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
        AND e.rowid<(SELECT rowid FROM events WHERE event_key=? AND owner_openid=?)`,
    [id, task.owner_openid, task.epoch, task.id, task.created_at, task.event_key, task.owner_openid]);
    if (!source) throw new RemoteError('file_cache_incomplete');
    const file = await artifactBytes(c, id);
    if (file.bytes.length > MAX_OUTPUT_FILE_BYTES) throw new RemoteError('file_size_limit');
    total += file.bytes.length;
    generated.push(file);
  }
  if (total > MAX_MESSAGE_FILE_BYTES) throw new RemoteError('file_total_limit');
  for (const file of generated) {
    const form = new FormData();
    form.set('purpose', 'user_data');
    form.set('expires_after[anchor]', 'created_at');
    form.set('expires_after[seconds]', String(FILE_RETENTION_MS / 1000));
    form.set('file', new Blob([file.bytes], { type: file.mime }), file.filename);
    const uploadHeaders = new Headers(headers);
    uploadHeaders.delete('Content-Type');
    let uploaded;
    try { uploaded = await fetchJson(c, `${OPENAI}/files`, { method: 'POST', headers: uploadHeaders, body: form }); }
    catch (error) {
      if (error.code === 'pump_deadline_exhausted' || (error.status >= 400 && error.status < 500 && error.status !== 408)) throw error;
      // A new input copy may already exist. Do not turn an unknown upload into an automatic POST retry.
      throw new RemoteError('file_upload_unconfirmed');
    }
    if (typeof uploaded.id !== 'string' || !/^file[-_][A-Za-z0-9_-]{1,240}$/.test(uploaded.id)) throw new RemoteError('file_upload_unconfirmed');
    files.push({ ...file, openai_file_id: uploaded.id, generated: true });
  }
  return {
    fileIds: files.map(file => file.openai_file_id),
    files: files.map(file => ({ fileId: file.openai_file_id, filename: file.filename, mime: file.mime,
      sourceTaskId: file.task_id, ...(file.generated ? { sourceGeneratedFileId: file.id } : {}) })),
    content: files.flatMap(file => [
      { type: 'input_text', text: `附件：${file.filename}${file.task_id === task.id ? ''
        : file.generated ? '（本轮明确引用的先前生成文件，原始字节已保留）'
          : file.task_id === retryTaskId ? '（上次未完成任务的原始附件，本次重新处理）' : '（本轮提及的先前附件）'}` },
      file.mime.startsWith('image/') ? { type: 'input_image', file_id: file.openai_file_id, detail: 'auto' }
        : { type: 'input_file', file_id: file.openai_file_id },
    ]),
  };
}

// Engine-only reuse: callers must supply a validated source and keep QQ redirects constrained.
export { binaryFetch as downloadFileBytes };

export async function collectOutputFiles(c, task, body, headers, options = {}) {
  const containers = executionTrace(body).containerIds;
  const annotations = answerMessages(body)
    .flatMap(item => item.content || []).flatMap(item => item.annotations || [])
    .filter(item => item.type === 'container_file_citation');
  const unique = [...new Map(annotations.filter(item => /^cntr_[A-Za-z0-9_-]{1,240}$/.test(item.container_id || '')
    && /^(?:cfile_|file-)[A-Za-z0-9_-]{1,240}$/.test(item.file_id || ''))
    .map(item => [`${item.container_id}:${item.file_id}`, item])).values()];
  const files = [];
  const notes = [];
  const bound = unique.filter(item => containers.has(item.container_id));
  let incomplete = bound.length !== unique.length || bound.length > 2;
  if (bound.length !== unique.length) notes.push('有一个附件未能确认属于本次结果，已阻止读取；文字结果仍可查看。');
  if (bound.length) {
    // Only this feature's expired generated copies are removed; original uploads and task text stay intact.
    await run(c, `DELETE FROM file_chunks WHERE file_id IN
      (SELECT id FROM generated_files f WHERE expires_at<=?
        AND EXISTS(SELECT 1 FROM file_chunks b WHERE b.file_id=f.id) ORDER BY expires_at LIMIT 20)`, [c.now()]);
    await run(c, "UPDATE generated_files SET state='expired' WHERE state='ready' AND expires_at<=?", [c.now()]);
  }
  if (bound.length > 2) notes.push('这次生成了多个文件，先发送前两个；其余文件可以让我分别生成。');
  for (const citation of bound.slice(0, 2)) {
    const id = `${task.id}:${citation.file_id}`;
    const existing = await first(c, 'SELECT * FROM generated_files WHERE id=?', [id]);
    if (existing) {
      if (existing.state === 'ready' && existing.expires_at > c.now()) files.push(existing);
      else {
        incomplete = true;
        notes.push(existing.state === 'file_size_limit'
          ? `${existing.filename} 超过了本次附件发送上限（4 MiB），需要拆分或压缩后再发。`
          : `${existing.filename} 仍未能作为附件取回，文字结果已保留。`);
      }
      continue;
    }
    const filename = safeFilename(citation.filename, 'result.txt');
    const mime = fileMime(filename) || 'application/octet-stream';
    let bytes;
    try {
      const url = `${OPENAI}/containers/${encodeURIComponent(citation.container_id)}/files/${encodeURIComponent(citation.file_id)}/content`;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          bytes = await binaryFetch(c, url, MAX_OUTPUT_FILE_BYTES, headers);
          if (attempt > 1) console.log(JSON.stringify({ code: 'artifact_download_recovered', attempts: attempt }));
          break;
        } catch (error) {
          // Only this exact private artifact GET is repeatable here. Exhaustion retains
          // the existing terminal classification; it is not a new queue retry signal.
          // An explicit regional capability refusal is definitive, not a transient
          // file-read failure. Repeating it cannot enable the unsupported API.
          const unsupportedApi = error.providerCode === 'unsupported_feature'
            && /Containers API is not supported/i.test(error.providerMessage || '');
          if (attempt === 3 || error.code !== 'file_download_failed' || error.status !== 400
            || error.providerCode !== 'unsupported_feature' || unsupportedApi || c.deadline - c.now() < 1500) throw error;
          console.log(JSON.stringify({ code: 'artifact_download_retry', attempt: attempt + 1,
            status: 400, provider_code: 'unsupported_feature' }));
        }
      }
    } catch (error) {
      console.log(JSON.stringify({ code: 'artifact_download_rejected', status: error.status || 0,
        error_code: error.code || 'unknown', ...(error.providerCode ? { provider_code: error.providerCode } : {}),
        ...(error.requestId ? { request_id: error.requestId } : {}),
        ...(task.event_key.startsWith('acceptance-upgrade:') && error.providerMessage ? { diagnostic: error.providerMessage } : {}) }));
      if (options.unsupportedTransportError === true && error.code === 'file_download_failed'
        && error.status === 400 && error.providerCode === 'unsupported_feature') {
        const unsupported = new RemoteError('file_transport_unsupported', 400);
        unsupported.providerCode = error.providerCode;
        throw unsupported;
      }
      const permanentDownloadError = error.code === 'file_download_failed'
        && error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status);
      if (!permanentDownloadError && !['file_size_limit', 'file_expired', 'file_empty'].includes(error.code)) throw error;
      incomplete = true;
      await run(c, `INSERT OR IGNORE INTO generated_files (id,task_id,filename,mime,size,state,expires_at,created_at)
        VALUES (?,?,?,?,0,?,?,?)`, [id, task.id, filename, mime, error.code, c.now() + FILE_RETENTION_MS, c.now()]);
      notes.push(error.code === 'file_size_limit' ? `${filename} 超过了本次附件发送上限（4 MiB），可以让我拆分或压缩后再发。`
        : permanentDownloadError ? `${filename} 暂时无法读取为附件，文字结果已保留。`
          : `${filename} 的临时文件已不可读取，可以让我重新生成。`);
      continue;
    }
    const file = { id, filename, mime, size: bytes.length };
    const stored = await first(c, "SELECT COALESCE(SUM(size),0) bytes FROM generated_files WHERE state IN ('ready','workspace_internal') AND expires_at>?", [c.now()]);
    if (stored.bytes + bytes.length > 128 * 1024 * 1024) {
      incomplete = true;
      notes.push(`${filename} 暂时无法保存为附件：文件暂存空间已满。可以让我直接展示关键内容。`);
      continue;
    }
    const statements = [stmt(c, `INSERT OR IGNORE INTO generated_files (id,task_id,filename,mime,size,state,expires_at,created_at)
      VALUES (?,?,?,?,?,'ready',?,?)`, [id, task.id, filename, mime, bytes.length, c.now() + FILE_RETENTION_MS, c.now()])];
    for (let offset = 0, index = 0; offset < bytes.length; offset += FILE_CHUNK_BYTES, index++) {
      statements.push(stmt(c, 'INSERT OR IGNORE INTO file_chunks (file_id,chunk_index,data) VALUES (?,?,?)',
        [id, index, bytes.subarray(offset, offset + FILE_CHUNK_BYTES)]));
    }
    await c.db.batch(statements);
    files.push(file);
  }
  return { files, notes, ...(incomplete ? { incomplete: true } : {}) };
}

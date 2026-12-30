import { first, rows, stmt, RemoteError } from './state.mjs';
import { PAGE_SIZE, taskPages } from './chat-format.mjs';
import { FILE_RETENTION_MS } from './files.mjs';
import { groupIntakeErrorSql } from './group-intake.mjs';
import { publicationReadySql } from './context-inputs.mjs';

const CONTINUE = '回复较长，发送“继续”查看后续内容。';

// The original allocation is authoritative even when a receipt is missing.
// Recover only offsets into the canonical answer. Never display an outbox
// fragment here, or infer a new boundary from an ordinary blank line.
function originalBubbles(task, parts) {
  if (parts.length < 2 || parts.length > 4
    || parts.some((p, i) => p.page !== i + 1 || p.msg_seq !== parts[0].msg_seq + i || p.msg_seq > 4
      || typeof p.content !== 'string' || !p.content.trim())
    || parts.map(p => p.content).join('\n\n') !== task.output_text) return task;
  const qqBubbleCuts = [];
  let start = 0;
  for (const p of parts.slice(0, -1)) {
    qqBubbleCuts.push(start + p.content.length);
    start += p.content.length + 2;
  }
  return { ...task, qqBubbleCuts };
}

/** A delivery view only. Canonical history keeps the original complete model answer. */
export async function displayTaskResult(c, task, { recoverPages = true } = {}) {
  if (!task) return task;
  if (Object.hasOwn(task, 'qqBubbleCuts')) {
    task = { ...task };
    delete task.qqBubbleCuts;
  }
  const recover = recoverPages && task.context_version === 2 && !task.active && !task.cancel_requested
    && task.event_key?.startsWith('c2c:') && task.output_text?.includes('\n\n');
  // Use the same read as the math view. The unique owner/message/sequence
  // index bounds the original event to five rows, regardless of replay count.
  const view = await rows(c, `SELECT m.task_id,m.owner_openid,m.epoch,m.state,m.display_text,m.render_file_ids_json,
      m.parent_finalized_at,m.error_code${recover ? ',o.msg_seq,o.content,p.page' : ''}
    FROM (SELECT ? AS id) requested LEFT JOIN math_render_runs m ON m.task_id=requested.id
    ${recover ? `LEFT JOIN tasks t ON m.task_id IS NULL AND t.id=requested.id AND t.owner_openid=? AND t.epoch=?
        AND t.event_key=? AND t.context_version=2 AND t.active=0 AND t.cancel_requested=0
        AND t.context_finalize_token IS ? AND NOT EXISTS(SELECT 1 FROM generated_files f WHERE f.task_id=t.id AND f.state='ready')
      LEFT JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.conversation_kind='private'
      LEFT JOIN outbox o ON o.owner_openid=e.owner_openid AND o.msg_id=e.msg_id AND o.event_key=e.event_key
        AND o.task_id=t.id AND substr(o.id,1,length(t.id)+6)='task:'||t.id||':'
      LEFT JOIN outbox_pages p ON p.outbox_id=o.id AND p.task_id=t.id AND o.id='task:'||t.id||':'||p.page
        AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=o.id)
        AND NOT EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=o.id AND (d.mode<>'passive' OR d.purpose<>'result'))
      ORDER BY o.msg_seq` : ''}`,
    [task.id, ...(recover ? [task.owner_openid, task.epoch, task.event_key, task.context_finalize_token ?? null] : [])]);
  const [render] = view;
  if (!render?.task_id) return recover ? originalBubbles(task, view) : task;
  if (render.owner_openid !== task.owner_openid || render.epoch !== task.epoch) throw new RemoteError('math_render_scope_mismatch');
  const finishing = task.display_finalizing === true && Object.hasOwn(task, 'display_output_text') && Object.hasOwn(task, 'display_file_ids');
  if (!finishing && (task.state === 'rendering' || render.parent_finalized_at === null)) {
    return { ...task, display_pending: true, display_output_text: '讲解已整理好，正在把公式排版成图片。', display_file_ids: [] };
  }
  let ids;
  try { ids = finishing ? task.display_file_ids : JSON.parse(render.render_file_ids_json); }
  catch { throw new RemoteError('math_render_files_invalid'); }
  if (!Array.isArray(ids) || ids.length > 2 || new Set(ids).size !== ids.length
    || ids.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_:-]{1,1024}$/.test(id))) throw new RemoteError('math_render_files_invalid');
  const display = finishing ? task.display_output_text : render.display_text;
  if (typeof display !== 'string' || !display.trim()) throw new RemoteError('math_render_display_invalid');
  if (ids.length) {
    const available = await rows(c, `SELECT id,mime FROM generated_files WHERE task_id=? AND state='ready'
      AND expires_at>? AND size>0 AND id IN (${ids.map(() => '?').join(',')})`, [task.id, c.now(), ...ids]);
    if (available.length !== ids.length || !available.some(file => ['image/png','image/jpeg'].includes(file.mime))
      || available.some(file => !['image/png','image/jpeg','application/pdf'].includes(file.mime))) {
      return { ...task, display_output_text: '公式图片当前已失效，原推导仍然保留，需要重新排版图片。', display_file_ids: [], display_pending: false, display_error: 'math_render_files_unavailable' };
    }
  } else if (render.state === 'completed' && !finishing) {
    return { ...task, display_output_text: '公式图片当前不可用，原推导仍然保留。', display_file_ids: [], display_pending: false, display_error: 'math_render_files_unavailable' };
  }
  return { ...task, display_output_text: display, display_file_ids: ids, display_pending: false,
    display_error: finishing ? task.error_code || null : render.error_code };
}

export async function nextResultPage(c, taskId) {
  const delivered = await rows(c, `SELECT DISTINCT p.page FROM outbox_pages p JOIN outbox o ON o.id=p.outbox_id
    WHERE p.task_id=? AND o.state='sent' ORDER BY p.page`, [taskId]);
  let next = 1;
  for (const item of delivered) {
    if (item.page === next) next++;
    else if (item.page > next) break;
  }
  return next;
}

export async function answerStatements(c, task, options = {}) {
  if (!/^(?:c2c:|group:|memory-export:(?:c2c:|group:))/.test(task.event_key || '')) return [];
  const eventKey = options.eventKey || task.event_key;
  const automatic = options.automatic === true;
  const prefix = `${automatic ? `task:${task.id}` : `reply:${eventKey}`}:`;
  // Load ordinary private delivery facts in one snapshot. The conditional
  // writes below still enforce the live lease, publication fence and expiry.
  const direct = c.modelMode && automatic && task.context_version===2 && eventKey===task.event_key
    && eventKey.startsWith('c2c:') && !task.display_finalizing;
  const summary = direct && await first(c, `SELECT e.*,s.kind AS session_kind,s.target_id AS session_target,
    s.epoch AS session_epoch,s.proactive_enabled,s.halted,
    EXISTS(SELECT 1 FROM math_render_runs WHERE task_id=?) AS has_render,
    EXISTS(SELECT 1 FROM generated_files WHERE task_id=? AND state='ready') AS has_files,
    (SELECT MIN(msg_seq) FROM outbox WHERE event_key=e.event_key AND substr(id,1,?)=?) AS first_seq,
    (SELECT COALESCE(MAX(o.msg_seq),0) FROM outbox o LEFT JOIN outbox_delivery d ON d.outbox_id=o.id
      WHERE o.event_key=e.event_key AND COALESCE(d.mode,'passive')='passive') AS last_seq
    FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
    WHERE e.event_key=? AND e.owner_openid=? AND s.id=1 AND s.kind='private' AND e.conversation_kind='private'`,
    [task.id,task.id,prefix.length,prefix,eventKey,task.owner_openid]);
  const simple = summary && !summary.has_render && !summary.has_files ? summary : null;
  if (simple?.first_seq) return [];
  if (!simple) task = await displayTaskResult(c, task, { recoverPages: !automatic });
  if (automatic && task.display_pending) return [];
  const event = simple || await first(c, `SELECT e.*,s.kind AS session_kind,s.target_id AS session_target,s.epoch AS session_epoch,
    s.proactive_enabled,s.halted FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
    WHERE e.event_key=? AND e.owner_openid=?`, [eventKey, task.owner_openid]);
  // Command replies may be prepared before the incoming event INSERT is committed.
  const group = event?.conversation_kind === 'group' || task.owner_openid.startsWith('group:');
  if (options.finalizeToken != null && (typeof options.finalizeToken !== 'string' || !/^[A-Za-z0-9:_-]{1,200}$/.test(options.finalizeToken))) throw new RemoteError('context_finalize_token_invalid');
  const publication = publicationReadySql('t', null, { outcome: 'stored' });
  const sourceGuard = `EXISTS(SELECT 1 FROM tasks t WHERE (t.id=? AND t.owner_openid=? AND t.epoch=?)
    AND ${publication}${options.finalizeToken ? ' AND (t.context_version<>2 OR t.context_finalize_token=?)' : ''})`;
  const sourceArgs = () => [task.id, task.owner_openid, task.epoch, ...(options.finalizeToken ? [options.finalizeToken] : [])];
  const boundTask = automatic || options.bindTask === true;
  const startPage = options.startPage || 1;
  let files = simple || options.includeFiles === false || task.display_pending ? [] : await rows(c,
    "SELECT id,filename FROM generated_files WHERE task_id=? AND state='ready' AND expires_at>? ORDER BY created_at,id LIMIT 2",
    [task.id, c.now()]);
  if (options.includeFiles !== false && Array.isArray(task.display_file_ids)) {
    const ordered = task.display_file_ids.length ? await rows(c, `SELECT id,filename FROM generated_files
      WHERE task_id=? AND state='ready' AND expires_at>? AND id IN (${task.display_file_ids.map(() => '?').join(',')})`,
    [task.id, c.now(), ...task.display_file_ids]) : [];
    files = task.display_file_ids.map(id => ordered.find(file => file.id === id)).filter(Boolean);
  }
  let pages = taskPages(task);
  if (!Number.isSafeInteger(startPage) || startPage < 1 || (pages.length && startPage > pages.length)) return [];
  const prior = simple || await first(c, 'SELECT MIN(msg_seq) first_seq FROM outbox WHERE event_key=? AND substr(id,1,?)=?',
    [eventKey, prefix.length, prefix]);
  // A previously allocated result has immutable transport semantics, even after expiry.
  if (automatic && group && prior.first_seq) return [];
  const occupied = simple || await first(c, `SELECT COALESCE(MAX(o.msg_seq),0) last_seq FROM outbox o
    LEFT JOIN outbox_delivery d ON d.outbox_id=o.id WHERE o.event_key=? AND COALESCE(d.mode,'passive')='passive'`, [eventKey]);
  const tracked = automatic && event?.conversation_kind === 'group' && await first(c,
    'SELECT task_id FROM task_notifications WHERE task_id=? AND owner_openid=? AND epoch=?', [task.id, task.owner_openid, task.epoch]);
  const gateAllowed = event?.proactive !== 1 || !!await first(c, `SELECT task_id FROM proactive_runs
    WHERE task_id=? AND owner_openid=? AND epoch=? AND state='decided' AND should_reply=1`, [task.id, task.owner_openid, task.epoch]);
  const activeAllowed = tracked && event.session_kind === 'group' && event.target_id === event.session_target
    && /^[A-Za-z0-9_-]{1,128}$/.test(event.target_id || '') && task.owner_openid === `group:${event.target_id}`
    && event.event_key.startsWith('group:') && event.session_epoch === task.epoch && event.proactive_enabled === 1
    && !event.halted && !task.cancel_requested && gateAllowed;
  const remainingPassive = Math.max(0, 5 - occupied.last_seq);
  const active = !!activeAllowed && (event.reply_deadline <= c.now()
    || remainingPassive < Math.min(5, pages.length + files.length));
  const messageKey = active ? `active:result:${task.id}` : event?.msg_id;
  const firstSeq = active ? 1 : prior.first_seq || occupied.last_seq + 1;
  const slots = Math.max(0, (group ? 6 : 5) - firstSeq);
  // Merge adjacent requested messages from the end when an acknowledgement
  // took a slot. Never change an existing allocation or split a long text here.
  if (simple && slots > 0 && slots < pages.length && task.qqBubbleCuts?.length === pages.length - 1
    && pages.map(p => p.text).join('\n\n') === task.output_text) {
    const cuts = task.qqBubbleCuts.slice();
    let end = pages.at(-1).end;
    for (let i = cuts.length - 1; i >= 0 && cuts.length >= slots; i--) {
      if (end - pages[i].start <= PAGE_SIZE) cuts.splice(i, 1);
      else end = pages[i].end;
    }
    pages = taskPages({ ...task, qqBubbleCuts: cuts.length < slots ? cuts : undefined });
  }
  const omittedFiles = files.length > Math.max(0, slots - (pages.length ? 1 : 0));
  files = files.slice(0, Math.max(0, slots - (pages.length ? 1 : 0)));
  const selected = pages.slice(startPage - 1, startPage - 1 + Math.max(0, slots - files.length));
  const more = startPage - 1 + selected.length < pages.length;
  const items = selected.map((page, index) => ({ content: page.text
    + (omittedFiles && index === selected.length - 1 ? '\n\n其余附件已保存，发送 /result 可获取。' : '')
    + (more && index === selected.length - 1 ? `\n\n${CONTINUE}` : ''), page: task.display_pending ? undefined : startPage + index }));
  for (const file of files) items.push({ content: '', fileId: file.id });
  if (!items.length) return [];
  const statements = [];
  const firstId = `${prefix}1`;
  for (const [index, item] of items.entries()) {
    const id = `${prefix}${index + 1}`;
    // Two different "continue" messages may have read the same last sent
    // page. Reserve this page window once in the allocation transaction.
    // An explicit request can restart at an unconfirmed page. The original
    // unknown POST and its blocked successors are never replayed automatically.
    const continuation = options.continuation && item.page;
    // A requested /result page may already cover a later bubble. Stop at
    // that page instead of sending it twice or stepping over it.
    const bubble = continuation && task.qqBubbleCuts?.length;
    const guardPage = continuation && (!index || bubble);
    const pageGuard = (continuation && index
      ? `AND EXISTS(SELECT 1 FROM outbox_pages p WHERE p.outbox_id=? AND p.task_id=? AND p.page=?)` : '')
      + (guardPage ? ` AND NOT EXISTS(SELECT 1 FROM outbox_pages p JOIN outbox sent ON sent.id=p.outbox_id
          WHERE p.task_id=? AND p.page=? AND sent.state IN ('pending','sending','sent'))` : '');
    statements.push(stmt(c, `INSERT OR IGNORE INTO outbox
      (id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,?,e.owner_openid,${active ? '?' : 'e.msg_id'},?,?,?,${active ? '?' : 'e.reply_deadline'}
      FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
      WHERE e.event_key=? ${active ? '' : 'AND e.reply_deadline>?'} AND e.owner_openid=? AND (e.proactive=0 OR s.proactive_enabled=1)
        AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
        ${active ? `AND e.conversation_kind='group' AND e.event_key LIKE 'group:%' AND s.kind='group'
          AND e.target_id=s.target_id AND e.owner_openid='group:'||e.target_id AND s.proactive_enabled=1 AND s.halted=0
          AND EXISTS(SELECT 1 FROM task_notifications n WHERE n.task_id=? AND n.owner_openid=e.owner_openid AND n.epoch=s.epoch)
          AND (e.proactive=0 OR EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=? AND p.owner_openid=e.owner_openid
            AND p.epoch=s.epoch AND p.state='decided' AND p.should_reply=1))` : ''}
        ${automatic ? `AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=? AND t.owner_openid=e.owner_openid
          ${options.completedRecovery ? "AND t.active=0 AND t.state IN ('completed','incomplete','failed','response_unknown','budget_mismatch') AND t.output_text IS NOT NULL" : 'AND t.lease_token=?'}
          AND t.cancel_requested=0 AND t.epoch=s.epoch)` : 'AND e.processed=0'}
        ${!automatic && boundTask ? 'AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=? AND t.owner_openid=e.owner_openid AND t.epoch=s.epoch AND t.cancel_requested=0)' : ''}
        AND ${sourceGuard}
        ${pageGuard}
        ${automatic && group && index === 0 && !active ? `AND (SELECT COALESCE(MAX(o.msg_seq),0) FROM outbox o
          LEFT JOIN outbox_delivery d ON d.outbox_id=o.id WHERE o.event_key=e.event_key AND COALESCE(d.mode,'passive')='passive')=?` : ''}
        ${automatic && group && index > 0 ? `AND EXISTS(SELECT 1 FROM outbox allocated WHERE allocated.id=?
          AND allocated.event_key=e.event_key AND allocated.owner_openid=e.owner_openid AND allocated.task_id=?
          AND allocated.msg_id=? AND allocated.msg_seq=?)` : ''}`,
    [id, boundTask ? task.id : null, ...(active ? [messageKey] : []), firstSeq + index, item.content, c.now(),
      ...(active ? [c.now() + FILE_RETENTION_MS] : []), eventKey, ...(active ? [] : [c.now()]), task.owner_openid,
      ...(active ? [task.id, task.id] : []), ...(automatic ? [task.id, ...(options.completedRecovery ? [] : [task.lease_token])] : []),
      ...(!automatic && boundTask ? [task.id] : []),
      ...sourceArgs(),
      ...(continuation && index ? [bubble ? prefix + index : firstId, task.id, bubble ? item.page - 1 : startPage] : []),
      ...(guardPage ? [task.id, item.page] : []),
      ...(automatic && group && index === 0 && !active ? [occupied.last_seq] : []),
      ...(automatic && group && index > 0 ? [firstId, task.id, messageKey || '', firstSeq] : [])]));
    const allocation = `o.id=? AND o.event_key=? AND o.owner_openid=? AND o.task_id IS ?
      AND o.msg_seq=? AND o.content=? AND o.msg_id=${active ? '?' : '(SELECT e.msg_id FROM events e WHERE e.event_key=o.event_key AND e.owner_openid=o.owner_openid)'}
      AND ${sourceGuard}`;
    const allocationArgs = [id, eventKey, task.owner_openid, boundTask ? task.id : null, firstSeq + index, item.content,
      ...(active ? [messageKey] : []), ...sourceArgs()];
    if (automatic && group) statements.push(stmt(c, `INSERT OR IGNORE INTO outbox_delivery(outbox_id,mode,purpose,created_at)
      SELECT o.id,?,'result',? FROM outbox o WHERE ${allocation}`,
    [active ? 'active' : 'passive', c.now(), ...allocationArgs]));
    if (item.fileId) statements.push(stmt(c, `INSERT OR IGNORE INTO outbox_files (outbox_id,file_id)
      SELECT o.id,? FROM outbox o WHERE ${allocation}
        AND NOT EXISTS(SELECT 1 FROM outbox_pages p WHERE p.outbox_id=o.id)`, [item.fileId, ...allocationArgs]));
    if (item.page) statements.push(stmt(c, `INSERT OR IGNORE INTO outbox_pages (outbox_id,task_id,page)
      SELECT o.id,?,? FROM outbox o WHERE ${allocation}
        AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=o.id)`, [task.id, item.page, ...allocationArgs]));
  }
  // Receipt cleanup follows successful result allocation, never a stale planner alone.
  if (automatic && group) statements.push(stmt(c, `UPDATE outbox SET state='cancelled',lease_until=0
    WHERE task_id=? AND owner_openid=? AND state='pending' AND EXISTS(
      SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=outbox.id AND d.purpose IN ('ack','queued_ack','progress'))
      AND EXISTS(SELECT 1 FROM outbox allocated WHERE allocated.id=? AND allocated.task_id=?
        AND allocated.owner_openid=outbox.owner_openid AND allocated.event_key=outbox.event_key) AND ${sourceGuard}`,
  [task.id, task.owner_openid, firstId, task.id, ...sourceArgs()]));
  return statements;
}

/** Reconcile one tracked completed group task; this never submits or repeats model work. */
export async function ensureCompletedGroupDelivery(c, taskId) {
  const task = await first(c, `SELECT t.* FROM tasks t JOIN task_notifications n ON n.task_id=t.id
    AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.id=? AND t.active=0 AND t.cancel_requested=0 AND t.epoch=s.epoch AND s.kind='group' AND s.halted=0
      AND e.conversation_kind='group' AND e.event_key LIKE 'group:%' AND e.target_id=s.target_id
      AND t.owner_openid='group:'||e.target_id AND t.output_text IS NOT NULL
      AND t.state IN ('completed','incomplete','failed','response_unknown','budget_mismatch')
      AND NOT ${groupIntakeErrorSql('t')} AND ${publicationReadySql('t', null, { outcome: 'stored' })}
      AND NOT EXISTS(SELECT 1 FROM outbox original WHERE original.task_id=t.id AND original.id='reply:context-error:'||t.event_key)`, [taskId]);
  if (!task) return false;
  const statements = await answerStatements(c, task, { automatic: true, completedRecovery: true });
  if (!statements.length) return false;
  await c.db.batch(statements);
  return !!await first(c, 'SELECT id FROM outbox WHERE task_id=? AND id=?', [taskId, `task:${taskId}:1`]);
}

export async function latestAnswer(c, owner, epoch, targetId = null) {
  const preferDelivered = !targetId && c.env.ADMIN_ONLY === '1' && c.env.CONTEXT_RUNTIME_VERSION === '2';
  const recent = preferDelivered ? `t.id=(SELECT p.task_id FROM chat_deliveries d
    JOIN outbox o ON o.id=d.outbox_id AND o.event_key=d.event_key AND o.owner_openid=d.owner_openid AND o.state='sent'
    JOIN outbox_pages p ON p.outbox_id=o.id AND p.task_id=d.source_task_id
    WHERE d.owner_openid=? AND d.epoch=? AND d.message_id<>''
    ORDER BY d.delivered_at DESC,d.rowid DESC LIMIT 1) DESC,` : '';
  const task = await first(c, `SELECT t.* FROM tasks t WHERE t.owner_openid=? AND t.epoch=? AND (t.event_key LIKE 'c2c:%' OR t.event_key LIKE 'group:%') AND t.output_text IS NOT NULL
    ${targetId ? 'AND t.id=?' : ''}
    AND t.state IN ('completed','incomplete','budget_mismatch','rendering') AND ${publicationReadySql('t', null, { outcome: 'stored' })}
    ORDER BY ${recent}t.created_at DESC,t.rowid DESC LIMIT 1`,
  [owner, epoch, ...(targetId ? [targetId] : []), ...(preferDelivered ? [owner,epoch] : [])]);
  return displayTaskResult(c, task);
}

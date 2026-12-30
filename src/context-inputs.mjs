import { choiceSql, enabled as modelRouting, textPlan, dialogueInputs } from './qq-models.mjs';
// Main-safe context state. Provider credentials and network operations stay in Engine adapters.
import { createHash } from 'node:crypto';
import { isFaceMarker } from './qq-voice.mjs';
import { isPrivateOpener, privateOpenerDelay } from './qq-pacing.mjs';
import { CHAT_ACTIONS, isDecisionReceipt, dialogueText, dialogueOperation, repairText } from './qq-decisions.mjs';
import { receiptFor as classificationReceipt, threadRows, actorRows, filesAndHistory } from './qq-persona-store.mjs';
import { lifeEnabled, lifeMode, eligibleLine, cleanUtterance, beforeMessage, encounterLife, conversationView } from './qq-life.mjs';
import { selectThread } from './qq-threads.mjs';
import { privateMoment, readingLevel, threadStillOpen } from './qq-character.mjs';

const prepared = (c, sql, params = []) => c.db.prepare(sql).bind(...params);
const rows = async (c, sql, params = []) => (await prepared(c, sql, params).all()).results || [];
const first = async (c, sql, params = []) => (await rows(c, sql, params))[0] || null;
const fail = code => { const error = new Error(code); error.code = code; throw error; };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const inputMaterialId = (eventOrder, index) => `input:${eventOrder}:${index}`;

export const CONTEXT_INPUT_VERSION = 2;
export { CHAT_ACTIONS };
export const CONTEXT_RELATIONS = Object.freeze(['new_task','add_to_task','clarify_task','status_task','no_task']);
export const contextInputsEnabled = env => env?.CONTEXT_RUNTIME_VERSION === '2';

export function researchFileRequest(text, searchEnabled) {
  if (!searchEnabled || /(?:不要|不用|无需|不必|别|不需要)\s*(?:联网|调研|研究|检索|查证|生成|制作|导出|编写|撰写|整理|pdf|word|文件|报告)|禁止联网|离线|\b(?:without (?:web|internet)|do not (?:research|browse|search|create|generate|export))\b/i.test(text)) return false;
  if (!/帮我|给我|替我|for me/i.test(text)
    && /^(?:你|你们)?(?:能|可以|会|能不能|是否支持).*?(?:吗|么|[?？])\s*$/.test(text.trim())) return false;
  return /调研|研究|检索|查证|查资料|调查|\b(?:research|investigate|search|verify)\b/i.test(text)
    && /(?:生成|制作|整理|编写|撰写|导出|输出|形成|给我|发我|提供|写(?:一份|成|出)?|\b(?:create|generate|compile|write|produce|export)\b)[^。！？?!\n]{0,80}(?:\b(?:pdf|word|docx?|xlsx?|pptx?)\b|文件|完整[^，。！？\n]{0,12}报告|\bcomplete\s+(?:research\s+)?report\b)/i.test(text);
}

/** The original event is stored once, even when no task is admitted. */
export function contextCaptureStatements(c, event, { taskId = null, rawText = '', userText = '', reference = null,
  referenceTaskId = null, referenceWorkIds = [], attachments = [], rawAttachments = [], inputError = null, epoch, control = false } = {}) {
  const id = `ctx:${event.key}`;
  const redact = value => /^\s*\/bind(?:\s|$)/i.test(value) ? '/bind（口令不保留）' : value;
  return [prepared(c, `INSERT OR IGNORE INTO context_inputs
    (id,event_key,intake_task_id,owner_openid,epoch,actor_openid,raw_text,user_text,reference_json,reference_task_id,
      reference_work_ids_json,raw_attachments_json,input_error,state,captured_at,created_at)
    SELECT ?,e.event_key,CASE WHEN EXISTS(SELECT 1 FROM tasks intake WHERE intake.id=?) THEN ? ELSE NULL END,e.owner_openid,?,e.actor_openid,?,?,?,?,?,?,?,
      CASE WHEN ?='captured' AND NOT EXISTS(SELECT 1 FROM tasks intake WHERE intake.id=?) THEN 'rejected' ELSE ? END,e.received_at,?
    FROM events e WHERE (e.event_key=? AND e.owner_openid=? AND e.processed=0)
      AND EXISTS(SELECT 1 FROM sessions s WHERE s.owner_openid=e.owner_openid)`,
  [id, taskId, taskId, epoch, redact(rawText), redact(userText), reference ? JSON.stringify(reference) : null, referenceTaskId,
    JSON.stringify(referenceWorkIds), JSON.stringify(rawAttachments), inputError, control ? 'control' : 'captured', taskId, control ? 'control' : 'captured', c.now(), event.key, event.owner]),
  ...attachments.map(file => prepared(c, `INSERT OR IGNORE INTO context_input_files
    (input_id,file_index,filename,mime,source_url,declared_size,legacy_task_id,legacy_file_index,created_at)
    SELECT id,?,?,?,?,?,intake_task_id,CASE WHEN intake_task_id IS NOT NULL THEN ? ELSE NULL END,?
    FROM context_inputs WHERE (id=? AND owner_openid=? AND epoch=?)`,
  [file.index, file.filename, file.mime, file.url, file.size, file.index, c.now(), id, event.owner, epoch]))];
}

/** Materialize only the explicitly authenticated legacy reference, with original file pointers. */
export function legacyContextReferenceStatements(c, taskId, owner, epoch, at) {
  const id = `legacy:${taskId}`, workId = `work:${id}`;
  return [prepared(c, `INSERT OR IGNORE INTO context_inputs
    (id,event_key,legacy_task_id,source_kind,owner_openid,epoch,actor_openid,raw_text,user_text,state,captured_at,created_at)
    SELECT ?,t.event_key,t.id,'legacy',t.owner_openid,t.epoch,e.actor_openid,h.user_text,COALESCE(h.user_text,t.input_text),'classified',e.received_at,?
    FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    LEFT JOIN chat_events h ON h.event_key=t.event_key AND h.owner_openid=t.owner_openid AND h.epoch=t.epoch
    WHERE (t.id=? AND t.owner_openid=? AND t.epoch=? AND t.context_version=1 AND t.cancel_requested=0)
      AND (e.received_at<=? AND t.state NOT IN ('cancelled','cancelling','cancelled_unknown'))`, [id, c.now(), taskId, owner, epoch, at]),
  prepared(c, `INSERT OR IGNORE INTO context_input_files
    (input_id,file_index,filename,mime,source_url,declared_size,legacy_task_id,legacy_file_index,created_at)
    SELECT i.id,f.file_index,f.filename,f.mime,NULL,f.declared_size,f.task_id,f.file_index,?
    FROM context_inputs i JOIN input_files f ON f.task_id=i.legacy_task_id WHERE i.id=? AND i.owner_openid=? AND i.epoch=?`, [c.now(), id, owner, epoch]),
  prepared(c, `INSERT OR IGNORE INTO context_worksets(id,owner_openid,epoch,creator_actor_openid,created_input_id,current_task_id,created_at,updated_at)
    SELECT ?,i.owner_openid,i.epoch,i.actor_openid,i.id,i.legacy_task_id,?,? FROM context_inputs i
    WHERE i.id=? AND i.owner_openid=? AND i.epoch=?`, [workId, c.now(), c.now(), id, owner, epoch]),
  prepared(c, `INSERT OR IGNORE INTO context_workset_inputs(workset_id,input_id,cursor,relation,accepted_by_input_id,accepted_at)
    SELECT w.id,i.id,1,'material',i.id,? FROM context_worksets w JOIN context_inputs i ON i.id=w.created_input_id
    WHERE w.id=? AND w.owner_openid=? AND w.epoch=? AND w.accepted_cursor=0`, [c.now(), workId, owner, epoch]),
  prepared(c, `UPDATE context_worksets SET accepted_cursor=1 WHERE id=? AND accepted_cursor=0
    AND EXISTS(SELECT 1 FROM context_workset_inputs WHERE workset_id=context_worksets.id AND cursor=1)`, [workId])];
}

// Only the bound administrator's unquoted private input can carry tone advice.
const privateSource = `(i.source_kind='qq' AND i.input_error IS NULL
  AND i.reference_json IS NULL AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]'
  AND e.conversation_kind='private' AND e.proactive=0 AND e.processed=1
  AND e.actor_openid=i.owner_openid AND i.actor_openid=i.owner_openid AND e.target_id=i.owner_openid
  AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
  AND EXISTS(SELECT 1 FROM sessions s WHERE s.id=1 AND s.kind='private' AND s.owner_openid=i.owner_openid
    AND s.target_id=e.target_id AND s.epoch=i.epoch AND s.halted=0))`;
// Never admit a pending voice, a client-provided caption on an ordinary file,
// or signed download metadata as a completed conversational turn.
export const completedVoice = alias => `(${alias}.intake_task_id GLOB 'qqasr-*' AND ${alias}.raw_attachments_json IN
    ('[{"content_type":"voice","transcription":"deepseek"}]','[{"content_type":"voice","transcription":"openai"}]','[{"content_type":"voice","transcription":"qq"}]')
    AND instr(${alias}.user_text,'（语音转写）')>0)`;
const usableText = alias => `(${alias}.raw_attachments_json='[]' OR ${completedVoice(alias)})`;
const privateTextSource = `(${privateSource} AND ${usableText('i')})`;
// A Decisions request receipt is an authenticated HTTP header, never a Responses
// object. Only a completed independent private decision may carry this proof.
const burstSource = `(${privateSource} AND
  ((i.raw_attachments_json='[]' AND NOT EXISTS(SELECT 1 FROM context_input_files z WHERE z.input_id=i.id))
  OR (i.user_text GLOB '<faceType=*,faceId="*",ext="*">' AND json_valid(i.raw_attachments_json)
    AND json_array_length(i.raw_attachments_json)=1
    AND (SELECT COUNT(*) FROM context_input_files z WHERE z.input_id=i.id)=1
    AND EXISTS(SELECT 1 FROM context_input_files z WHERE z.input_id=i.id AND z.file_index=0
      AND z.mime IN ('image/jpeg','image/png','image/webp','image/gif')))))`;

// A paired recording may fail independently. A missing transcript can
// contribute its surviving text/pictures, never a fabricated voice quote.
const missingVoice = `(i.intake_task_id GLOB 'qqasr-*' AND i.raw_attachments_json='[{"content_type":"voice","transcription":"unavailable"}]')`;
const voiceReady = `(${completedVoice('i')} OR ${missingVoice})`;
// Use only the normalized rows written in the webhook transaction. Both the
// file identity and its position must match the original task. Do not trust
// MIME strings or filenames copied from a transcript or classification.
const imageSource = `(i.raw_attachments_json<>'[]' AND
  (SELECT count(*) BETWEEN 1 AND 4 AND count(*)=max(z.file_index)+1
      AND count(*)=CASE WHEN ${voiceReady} THEN min(count(*),3)
        WHEN i.intake_task_id NOT GLOB 'qqasr-*' AND json_valid(i.raw_attachments_json)
        THEN json_array_length(i.raw_attachments_json) END
      AND min(z.mime IN ('image/jpeg','image/png','image/gif','image/webp')
        AND z.legacy_task_id IS i.intake_task_id AND z.legacy_file_index IS z.file_index
        AND EXISTS(SELECT 1 FROM input_files orig WHERE orig.task_id=i.intake_task_id AND orig.file_index=z.file_index
          AND orig.source_url=z.source_url AND orig.filename=z.filename AND orig.mime=z.mime AND orig.declared_size IS z.declared_size))
    FROM context_input_files z WHERE z.input_id=i.id))`;
const conversationSource = `(${privateSource} AND i.id='ctx:'||i.event_key AND
    ((((i.raw_attachments_json='[]' AND i.intake_task_id NOT GLOB 'qqasr-*') OR ${voiceReady})
      AND NOT EXISTS(SELECT 1 FROM context_input_files z WHERE z.input_id=i.id)) OR ${imageSource}))`;
const mergeSource = c => modelRouting(c.env) ? conversationSource : burstSource;
const mergeHead = c => modelRouting(c.env) ? conversationSource : privateTextSource;
const sizeEligible = `(length(i.user_text) BETWEEN 1 AND 3000 OR (length(i.user_text)=0
    AND EXISTS(SELECT 1 FROM context_input_files img WHERE img.input_id=i.id))
    OR (length(i.user_text) BETWEEN 3001 AND 6010 AND ${completedVoice('i')}))`;

// events.reference_id is QQ's delivery index (msg_idx); only the authenticated
// context_inputs reference fields above represent a quoted message.
// Per-message evidence remains in events/context_inputs. Do not step past a quoted
// message, non-image file, control, lease or a classification which already reached the provider.
const plainFollowup = c => `(${mergeSource(c)} AND ${sizeEligible}
  AND substr(trim(i.user_text),1,1)<>'/'
  AND f.event_key=i.event_key AND f.owner_openid=i.owner_openid AND f.epoch=i.epoch AND f.created_at=e.received_at
  AND f.created_at<e.reply_deadline AND e.reply_deadline>? AND f.context_version=2 AND f.active=0 AND f.cancel_requested=0
  AND f.response_id IS NULL AND f.lease_until<=?
  AND ((i.state='captured' AND f.state='deciding' AND f.context_workset_id IS NULL
      AND NOT EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=f.id))
    OR (i.state='classified' AND f.state='waiting' AND f.output_text IS NULL
      AND NOT EXISTS(SELECT 1 FROM workspace_task_runs wr WHERE wr.task_id=f.id)
      AND NOT EXISTS(SELECT 1 FROM outbox ob WHERE ob.task_id=f.id)
      AND EXISTS(SELECT 1 FROM context_worksets old JOIN proactive_runs p ON p.task_id=old.current_task_id
        WHERE old.id=f.context_workset_id AND old.owner_openid=f.owner_openid AND old.epoch=f.epoch
          AND old.created_input_id=i.id AND old.current_task_id=f.id AND old.next_task_id IS NULL AND old.closed_at IS NULL
          AND old.accepted_cursor=1 AND old.submitted_cursor=0 AND old.consumed_cursor=0
          AND p.owner_openid=f.owner_openid AND p.epoch=f.epoch AND p.schema_version=2
          AND p.state='decided' AND p.should_reply=1 AND p.accepted_at=i.classified_at AND ${classificationReceipt('p')}
          AND json_valid(p.decision_json) AND json_extract(p.decision_json,'$.reply_mode')='dialogue'
          AND json_extract(p.decision_json,'$.relation')='new_task' AND json_array_length(p.decision_json,'$.related_input_ids')=0)))
  )`;

async function privateFollowups(c, owner, epoch, after, limit, previous, drafting = false, wait = null) {
  // Seek directly to the suffix in delivery order. The owner/message index
  // otherwise visits old history before sorting the same short tail.
  const next = await rows(c, `SELECT i.id,i.user_text,i.state,e.received_at,i.raw_attachments_json<>'[]' AS media,
    (SELECT count(*) FROM context_input_files z WHERE z.input_id=i.id) AS images,
    (SELECT coalesce(sum(z.declared_size),0) FROM context_input_files z WHERE z.input_id=i.id) AS bytes,
    ${wait ? `CASE WHEN f.id GLOB 'qqasr-*' AND f.state='deciding' AND f.cancel_requested=0 AND f.active=0
      AND f.epoch=i.epoch AND f.event_key=i.event_key AND f.owner_openid=i.owner_openid AND i.state='captured'
      AND ${privateSource} AND json_extract(CASE WHEN json_valid(i.raw_attachments_json)
        THEN i.raw_attachments_json END,'$[0].transcription') IN ('pending','submitted') THEN f.id END AS waiting_voice,
    f.lease_until,f.next_run_at,e.reply_deadline,` : ''}${plainFollowup(c)} AS plain FROM events e NOT INDEXED
    LEFT JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=e.owner_openid AND i.epoch=?
    LEFT JOIN tasks f ON f.id=i.intake_task_id
    WHERE e.owner_openid=? AND e.rowid>? ORDER BY e.rowid LIMIT ?`, [c.now(), c.now(), epoch, owner, after, limit]);
  const result = [];
  let images = previous.images || 0, bytes = previous.bytes || 0;
  for (const entry of next) {
    images += entry.images;
    bytes += entry.bytes;
    if (images > 4 || bytes > 20 * 1024 * 1024) break;
    if (wait && entry.waiting_voice && entry.reply_deadline > c.now()) wait.voice = entry;
    if (!entry.plain || (!modelRouting(c.env) && entry.media && !isFaceMarker(entry.user_text))) break;
    result.push(entry);
  }
  // Leave an unfinished last bubble available for its own delayed wake. The
  // following text releases it early so the actor sees the correction together.
  const tail = result.at(-1);
  const heardMedia = modelRouting(c.env) && (previous.images || previous.recording || result.some(i=>i.media));
  if (!drafting && !heardMedia && tail?.state === 'captured' && !tail.media && isPrivateOpener(tail.user_text)) {
    let start = result.length - 1;
    while (start && !result[start - 1].media && isPrivateOpener(result[start - 1].user_text)) start--;
    // Several unfinished bubbles share one deadline, measured from the first.
    const since = start === 0 && isPrivateOpener(previous.user_text) ? previous.captured_at : result[start].received_at;
    if (privateOpenerDelay(tail.user_text, since, c.now())) result.splice(start);
  }
  return result;
}

// Leave later text unclaimed while an earlier, pinned private draft can
// absorb it. An independently waiting child must not take the next child.
// Finishing is deliberately excluded: publication waits for classification.
export const pendingPrivateDraft = `(
  SELECT json_array(live.id,max(live.lease_until,live.next_run_at)) FROM tasks live INDEXED BY one_active_task
    JOIN events anchor ON anchor.event_key=live.event_key AND anchor.owner_openid=live.owner_openid
    JOIN events later ON later.event_key=t.event_key AND later.owner_openid=t.owner_openid AND later.rowid>anchor.rowid
    JOIN context_worksets active ON active.id=live.context_workset_id AND active.current_task_id=live.id
    JOIN workspace_task_runs r ON r.task_id=live.id AND r.owner_openid=live.owner_openid AND r.epoch=live.epoch
    JOIN qq_task_models_v1 pin ON pin.task_id=live.id AND pin.owner_openid=live.owner_openid AND pin.epoch=live.epoch
    JOIN qq_task_models_v1 child ON child.task_id=t.id AND child.owner_openid=t.owner_openid AND child.epoch=t.epoch
  WHERE live.owner_openid=t.owner_openid AND live.epoch=t.epoch AND live.active=1 AND live.cancel_requested=0
    AND live.context_version=2 AND live.response_id IS NULL AND pin.mode=child.mode AND child.provider IS NULL
    AND active.closed_at IS NULL AND active.next_task_id IS NULL AND active.accepted_cursor BETWEEN 1 AND 31
    AND active.submitted_cursor=0 AND active.consumed_cursor=0 AND r.workspace_id IS NULL AND (
      (live.state='submitting' AND r.state='submitting' AND r.admitted=1 AND json_extract(
        CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.transport','$.settings.webSearch')='["qq-dialogue-v1",false]')
      OR (live.state='running' AND r.state='preparing' AND r.admitted=0 AND
        (pin.provider IS NOT NULL OR json_type(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.earlierDialogueAttempts')='array'))))`;

// Only an already admitted, still open private conversation can take new, unclaimed
// text. This gives the user one turn to finish a thought even as the model starts.
// The legacy transport has no route pin.
const legacyBurst = `(t.state IN ('queued','running','waiting') OR (t.state='submitting'
  AND w.submitted_cursor=0 AND w.consumed_cursor=0 AND EXISTS(
    SELECT 1 FROM workspace_task_runs submit WHERE submit.task_id=t.id AND submit.state='submitting'
      AND submit.owner_openid=t.owner_openid AND submit.epoch=t.epoch AND submit.workspace_id IS NULL
      AND submit.admitted=1
      AND COALESCE(json_extract(CASE WHEN json_valid(submit.snapshot_json) THEN submit.snapshot_json END,'$.route.provider'),'')<>'astra'
      AND json_extract(CASE WHEN json_valid(submit.snapshot_json) THEN submit.snapshot_json END,
        '$.transport','$.refreshed')='["qq-dialogue-v1",false]')))`;

export async function joinPrivateMessages(c, owner, refresh = true, draft = null, wait = null) {
  if (c.env.ADMIN_ONLY !== '1' || !contextInputsEnabled(c.env)) return;
  // The engine holding this lease can replace an unsubmitted request or a
  // confirmed successful draft. A webhook cannot withdraw a pinned attempt.
  const provider=draft?.provider??(draft?.beforeSpeech?'astra':'deepseek');
  if(draft&&(!modelRouting(c.env)||!['astra','deepseek'].includes(provider)
      ||c.modelMode!=='mixed'&&c.modelMode!==provider))return;
  const spent=draft&&provider==='astra'&&c.modelMode==='mixed'&&draft.beforeSpeech!==true;
  const acceptsBurst=draft?`(t.state='submitting' AND t.id=? AND t.active=1 AND t.lease_token=? AND t.lease_until>?
    AND w.accepted_cursor=? AND w.submitted_cursor=0 AND w.consumed_cursor=0
    AND EXISTS(SELECT 1 FROM workspace_task_runs r JOIN qq_task_models_v1 m ON m.task_id=r.task_id
      WHERE r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.workspace_id IS NULL
        AND r.state='submitting' AND r.admitted=1 AND r.submission_key=? AND r.snapshot_json=?
        AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch AND m.provider=? AND m.mode=? AND m.chosen_day IS NOT NULL
        AND r.project_id=? AND json_extract(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,
          '$.transport','$.settings.webSearch','$.throughCursor','$.route.provider','$.route.mode','$.route.reason')
          =json_array('qq-dialogue-v1',json('false'),w.accepted_cursor,m.provider,m.mode,m.reason)
        AND EXISTS(SELECT 1 FROM agent_context_runs a WHERE a.task_id=t.id AND a.workset_id=w.id
          AND a.submitted_cursor=0 AND a.consumed_cursor=0)))`:
    modelRouting(c.env)?`(t.state IN ('queued','running','waiting') AND EXISTS(
      SELECT 1 FROM qq_task_models_v1 q WHERE q.task_id=t.id AND q.owner_openid=t.owner_openid
        AND q.epoch=t.epoch AND q.provider IS NULL)
      AND (t.state<>'waiting' OR ${pendingPrivateDraft} IS NULL)
      AND NOT EXISTS(SELECT 1 FROM workspace_task_runs r WHERE r.task_id=t.id AND
        (r.admitted=1 OR json_type(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.earlierDialogueAttempts') IS NOT NULL)))`:
    legacyBurst;
  const scope=()=>draft?[draft.taskId,draft.lease,c.now(),draft.words.length,draft.key,draft.snapshot,provider,c.modelMode,c.env.OPENAI_PROJECT_ID]:[];
  // The private source already requires session 1 and its live epoch. Pin
  // this equality at the head of the join so the state index can skip all
  // completed tasks even when the inbox has years of private messages.
  const lead = await first(c, `SELECT i.id,i.actor_openid,i.epoch,t.id AS task_id,t.context_workset_id AS work_id,
      w.accepted_cursor,t.state AS task_state,p.request_json,p.decision_json,last.rowid AS last_order,previous.user_text,previous.captured_at,e.reply_deadline,previous.intake_task_id GLOB 'qqasr-*' AS recording,
      (SELECT count(*) FROM context_workset_inputs wi JOIN context_input_files z ON z.input_id=wi.input_id
        WHERE wi.workset_id=w.id) AS images,
      (SELECT coalesce(sum(z.declared_size),0) FROM context_workset_inputs wi JOIN context_input_files z ON z.input_id=wi.input_id
        WHERE wi.workset_id=w.id) AS bytes
    FROM tasks t ${draft ? '' : 'INDEXED BY tasks_history'}
    CROSS JOIN context_inputs i ON i.intake_task_id=t.id AND i.event_key=t.event_key AND i.epoch=t.epoch
    JOIN events e ON e.event_key=i.event_key AND e.owner_openid=t.owner_openid
    JOIN context_worksets w ON w.id=t.context_workset_id AND w.created_input_id=i.id AND w.current_task_id=t.id
    JOIN context_workset_inputs tail ON tail.workset_id=w.id AND tail.cursor=w.accepted_cursor
    JOIN context_inputs previous ON previous.id=tail.input_id
    JOIN events last ON last.event_key=previous.event_key AND last.owner_openid=t.owner_openid
    JOIN proactive_runs p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
    WHERE t.owner_openid=? AND t.epoch=(SELECT epoch FROM sessions WHERE id=1)
      AND e.reply_deadline>? AND i.owner_openid=t.owner_openid AND ${mergeHead(c)}
      AND substr(trim(i.user_text),1,1)<>'/' AND ${sizeEligible}
      ${modelRouting(c.env)?'':'AND NOT EXISTS(SELECT 1 FROM context_input_files files WHERE files.input_id=i.id)'}
      AND ${acceptsBurst} AND t.context_version=2 AND t.cancel_requested=0
      AND i.state='classified' AND p.accepted_at=i.classified_at AND p.state='decided' AND p.should_reply=1 AND p.schema_version=2
      AND ${classificationReceipt('p')}
      AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch AND w.next_task_id IS NULL AND w.closed_at IS NULL
      AND w.accepted_cursor BETWEEN 1 AND 31 AND tail.accepted_by_input_id=i.id
      AND EXISTS(SELECT 1 FROM events future WHERE future.owner_openid=t.owner_openid AND future.rowid>last.rowid)
    ORDER BY t.active DESC,last.rowid LIMIT 1`, [owner, c.now(),...scope()]);
  const advice = privateAdvice(lead);
  if (!advice || draft&&advice.mode!=='dialogue') return;
  let more = await privateFollowups(c, owner, lead.epoch, lead.last_order, 32 - lead.accepted_cursor, lead, !!draft,
    wait?.taskId===lead.task_id && advice.mode==='dialogue' && lead.reply_deadline>c.now()+30000 ? wait : null);
  if (!draft && advice.mode === 'dialogue' && lead.task_state === 'submitting') {
    const limit = more.findIndex((entry,i) => entry.media || !dialogueText(entry.user_text)
      || dialogueOperation.test(entry.user_text) || lead.accepted_cursor+i >= 8);
    if (limit !== -1) more = more.slice(0,limit);
  }
  if(draft&&more.length){
    // Preserve the whole contiguous text prefix, regardless of topic.
    // A separate lookup must neither absorb the draft nor join it.
    const lookup=plan=>plan.web||plan.webRestricted;
    const stop=more.findIndex(i=>(!i.media&&!repairText(i.user_text))||lookup(textPlan(i.user_text)));
    if(stop!==-1)more=more.slice(0,stop);
    const bubbles=[...draft.words,...more.map(i=>i.user_text)];
    if(!more.length||lookup(textPlan(bubbles.join('\n'),{bubbles})))return;
  }
  if (advice.mode === 'work') {
    // For work, only the exact consecutive texts present together in the classifier
    // snapshot may join. Never absorb a later job based on elapsed time alone.
    const seen = advice.followups;
    if (lead.accepted_cursor !== 1 || !Array.isArray(seen) || !seen.length) return;
    more = more.slice(0, seen.length);
    if (more.length !== seen.length || !more.every((x,i) => x.state === 'captured' && !x.media && x.user_text === seen[i])) return;
  }
  if (!more.length) return;
  const ids = JSON.stringify(more.map(x=>x.id)), now = c.now();
  // The winning cursor and the exact set of still-unclaimed inputs are checked
  // again in the write transaction, including when multiple webhooks race.
  const linked = `SELECT input_id FROM context_workset_inputs WHERE workset_id=? AND accepted_by_input_id=?
    AND cursor>? AND input_id IN (SELECT value FROM json_each(?))`;
  const link = [lead.work_id, lead.id, lead.accepted_cursor, ids];
  const releasable = `m.task_id=? AND m.owner_openid=? AND m.epoch=? AND m.mode=? AND m.provider=?
    AND EXISTS(SELECT 1 FROM tasks t JOIN workspace_task_runs r ON r.task_id=t.id
      WHERE t.id=m.task_id AND t.state='running' AND t.active=1 AND t.cancel_requested=0
        AND t.lease_token=? AND t.lease_until>? AND r.state='preparing' AND r.admitted=0
        AND r.submission_key IS NULL AND r.snapshot_json=?)`;
  const release = draft && [lead.task_id,owner,lead.epoch,c.modelMode,provider,draft.lease,now,draft.replacement];
  const [added] = await c.db.batch([
    // Drive the transaction from the exact, unique suffix (at most 31 IDs).
    // Materialize it once for both the row count and the ordered insertion.
    prepared(c, `WITH eligible AS MATERIALIZED (
      SELECT i.id,e.rowid AS seq FROM json_each(?) selected
      CROSS JOIN context_inputs i ON i.id=selected.value
      CROSS JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
      CROSS JOIN tasks f ON f.id=i.intake_task_id
      JOIN tasks lead ON lead.id=?
      WHERE i.owner_openid=? AND i.epoch=? AND ${plainFollowup(c)}
        AND ${choiceSql(c.env,'f')} IS ${choiceSql(c.env,'lead')}
        ${draft?`AND EXISTS(SELECT 1 FROM qq_task_models_v1 child WHERE child.task_id=f.id
          AND child.owner_openid=f.owner_openid AND child.epoch=f.epoch AND child.provider IS NULL
          AND child.reason IS NULL AND child.chosen_day IS NULL AND child.recovery=0)`:''})
      INSERT INTO context_workset_inputs(workset_id,input_id,cursor,relation,accepted_by_input_id,accepted_at)
      SELECT w.id,x.id,w.accepted_cursor+ROW_NUMBER() OVER (ORDER BY x.seq),'add_to_task',w.created_input_id,?
      FROM eligible x JOIN context_worksets w ON w.id=? JOIN tasks t ON t.id=w.current_task_id
      WHERE (SELECT count(*) FROM eligible)=? AND w.accepted_cursor=? AND w.created_input_id=?
        AND w.owner_openid=? AND w.epoch=? AND w.closed_at IS NULL AND w.next_task_id IS NULL
        AND t.id=? AND t.owner_openid=w.owner_openid AND t.epoch=w.epoch AND t.context_workset_id=w.id
        AND t.cancel_requested=0 AND ${acceptsBurst} AND ${acceptedContextIntakeSql('t')}
        AND EXISTS(SELECT 1 FROM context_inputs i JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
          JOIN proactive_runs p ON p.task_id=i.intake_task_id AND p.owner_openid=i.owner_openid AND p.epoch=i.epoch
          WHERE i.id=w.created_input_id AND e.event_key=t.event_key AND e.reply_deadline>? AND i.intake_task_id=t.id AND i.state='classified'
            AND p.decision_json=? AND p.request_json=? AND p.accepted_at=i.classified_at AND ${mergeHead(c)})
      RETURNING input_id`,
    [ids, lead.task_id, owner, lead.epoch, now, now, now, lead.work_id, more.length, lead.accepted_cursor, lead.id, owner, lead.epoch, lead.task_id,...scope(),now,
      lead.decision_json, lead.request_json]),
    prepared(c, `UPDATE context_inputs SET state='classified',classified_at=?
      WHERE state='captured' AND id IN (${linked})`, [now, ...link]),
    // Keep the older decision and its usage for accounting. Only retire untouched worksets.
    prepared(c, `UPDATE context_worksets SET closed_at=?,updated_at=? WHERE created_input_id IN (${linked})
      AND id<>? AND accepted_cursor=1 AND submitted_cursor=0 AND closed_at IS NULL`, [now, now, ...link, lead.work_id]),
    prepared(c, `UPDATE tasks SET state='merged',context_workset_id=?,active=0,settled=1,lease_until=0,error_code=NULL,updated_at=?
      WHERE state IN ('deciding','waiting') AND id IN (SELECT intake_task_id FROM context_inputs WHERE id IN (${linked}))`, [lead.work_id, now, ...link]),
    prepared(c, `UPDATE context_worksets SET accepted_cursor=accepted_cursor+?,updated_at=?
      WHERE id=? AND accepted_cursor=? AND (SELECT COUNT(*) FROM (${linked}))=?`,
    [more.length, now, lead.work_id, lead.accepted_cursor, ...link, more.length]),
    prepared(c, `UPDATE tasks SET next_run_at=? WHERE id=? AND active=1 AND cancel_requested=0
      AND EXISTS(${linked})`, [now, lead.task_id, ...link]),
    // Merge all inputs, preserve the receipts and release the pin together.
    ...(draft?[
      prepared(c,`UPDATE workspace_task_runs SET state='preparing',admitted=0,snapshot_json=?,input_json=NULL,
          submission_key=NULL,baseline_json=?,updated_at=? WHERE task_id=? AND state='submitting' AND submission_key=? AND snapshot_json=?
          AND EXISTS(${linked}) AND EXISTS(SELECT 1 FROM context_worksets w WHERE w.id=? AND w.current_task_id=?
            AND w.accepted_cursor=? AND w.closed_at IS NULL AND w.submitted_cursor=0 AND w.consumed_cursor=0)`,
        [draft.replacement,draft.proof,now,lead.task_id,draft.key,draft.snapshot,...link,lead.work_id,lead.task_id,lead.accepted_cursor+more.length]),
      prepared(c,`UPDATE tasks SET state='running',request_json=NULL,updated_at=? WHERE id=? AND lease_token=?
          AND lease_until>? AND state='submitting' AND EXISTS(SELECT 1 FROM workspace_task_runs r
            WHERE r.task_id=tasks.id AND r.state='preparing' AND r.admitted=0 AND r.snapshot_json=?)`,
        [now,lead.task_id,draft.lease,now,draft.replacement]),
      // A paid mixed Astra grant stays charged to its original day. Move it
      // to the first newly retired child before clearing the live task pin.
      // An unused reservation (beforeSpeech) never consumes a second slot.
      ...(spent?[prepared(c,`UPDATE qq_task_models_v1 AS child SET provider='astra',reason='superseded',
          chosen_day=(SELECT chosen_day FROM qq_task_models_v1 WHERE task_id=?)
        WHERE child.task_id=(SELECT i.intake_task_id FROM context_inputs i
          JOIN context_workset_inputs x ON x.input_id=i.id JOIN tasks f ON f.id=i.intake_task_id
          WHERE i.id=? AND x.workset_id=? AND x.cursor=? AND x.accepted_by_input_id=?
            AND f.state='merged' AND f.context_workset_id=x.workset_id)
          AND child.mode='mixed' AND child.provider IS NULL AND child.chosen_day IS NULL
          AND EXISTS(SELECT 1 FROM qq_task_models_v1 m WHERE ${releasable}
            AND m.owner_openid=child.owner_openid AND m.epoch=child.epoch)`,
        [lead.task_id,more[0].id,lead.work_id,lead.accepted_cursor+1,lead.id,...release])]:[]),
      prepared(c,`UPDATE qq_task_models_v1 AS m SET provider=NULL,reason=NULL,chosen_day=NULL
        WHERE ${releasable}`,release)
    ]:[]),
  ]);
  // A competing webhook may have committed only the prefix of the same batch.
  // Re-read the remaining tail at most once. Never repeat a provider call.
  if (!draft && refresh && !added.results?.length && c.canSpend?.({ d1: 8, reserve: 14 }))
    return joinPrivateMessages(c, owner, false,null,wait);
  return added.results?.map(row => row.input_id);
}

// A reaction to a completed answer has no new operation, target or material.
// Do not treat assent to a question as a reaction. It may need the full context.
const acknowledgement = /^(?:好吧|好叭|好嘞|嗯{1,3}|哦{1,3}|噢{1,3}|(?:知道|明白|懂)[了啦]|谢了|谢谢[你啦哦]?)[。！!.~～…]*$/u;

/** Only this server snapshot supplies classifier-selectable identifiers. */
export async function contextClassificationSnapshot(c, task) {
  // One reply can span up to five QQ pages. Read the newest eligible pages in
  // delivery order, keeping legacy receipts even when no outbox row remains.
  const current = await first(c, `SELECT i.*,e.rowid AS event_order,e.proactive,e.conversation_kind,${mergeHead(c)} AS private_text,
      CASE WHEN e.conversation_kind='private' THEN (
        SELECT json_group_array(json_array(source_task_id,asked)) FROM (
          SELECT d.source_task_id,substr(rtrim(d.content, char(10)||char(13)||' '),-1) IN ('?','？') AS asked
          FROM chat_deliveries d
          LEFT JOIN outbox o ON o.id=d.outbox_id
          LEFT JOIN events prior ON prior.event_key=d.event_key
          LEFT JOIN tasks t ON t.id=d.source_task_id
          WHERE d.owner_openid=i.owner_openid AND d.epoch=i.epoch AND d.observed_event_order<e.rowid
            AND d.delivered_at BETWEEN e.received_at-1800000 AND e.received_at
            AND d.message_id<>'' AND d.source_task_id<>'' AND d.content<>''
            AND substr(d.event_key,1,length(d.owner_openid)+5)='c2c:'||d.owner_openid||':'
            AND (d.outbox_id='task:'||d.source_task_id OR (substr(d.outbox_id,1,length(d.source_task_id)+6)='task:'||d.source_task_id||':'
              AND substr(d.outbox_id,length(d.source_task_id)+7) GLOB '[1-5]'))
            AND (o.id IS NULL OR (o.state='sent' AND o.owner_openid=d.owner_openid AND o.event_key=d.event_key
              AND o.task_id=d.source_task_id AND o.event_key='c2c:'||o.owner_openid||':'||o.msg_id))
            AND (t.id IS NULL OR (t.owner_openid=d.owner_openid AND t.epoch=d.epoch AND t.event_key=d.event_key))
            AND (prior.event_key IS NULL OR (prior.owner_openid=d.owner_openid AND prior.actor_openid=d.owner_openid
              AND prior.target_id=d.owner_openid AND prior.conversation_kind='private' AND prior.proactive=0 AND prior.processed=1
              AND prior.rowid<=d.observed_event_order AND prior.received_at<=d.delivered_at))
            AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=d.outbox_id)
            AND NOT EXISTS(SELECT 1 FROM outbox_delivery n WHERE n.outbox_id=d.outbox_id AND (n.mode<>'passive' OR n.purpose<>'result'))
          ORDER BY d.delivered_at DESC,d.rowid DESC LIMIT 10
        )
      ) END AS last_questions,
      (SELECT json_group_array(json_object('filename',filename,'mime',mime))
        FROM (SELECT filename,mime FROM context_input_files f WHERE f.input_id=i.id ORDER BY f.file_index)) AS input_files
    FROM context_inputs i
    JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
    WHERE (i.intake_task_id=? AND i.owner_openid=? AND i.epoch=?) AND i.state='captured'`, [task.id, task.owner_openid, task.epoch]);
  if (!current) fail('context_input_missing');
  const safe = (value, max) => String(value || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);
  // Conversation-only admission can never choose a workspace or retrieve old
  // artifacts. Skip the two historic fan-outs (and their correlated subqueries).
  const works = c.modelMode ? [] : await rows(c, `SELECT w.id,w.creator_actor_openid,w.accepted_cursor,w.consumed_cursor,t.state,t.active,t.id AS task_id,t.input_text,
      CASE WHEN w.id IN (SELECT value FROM json_each(?)) THEN 1 ELSE 0 END AS explicitly_referenced
    FROM context_worksets w JOIN context_inputs origin ON origin.id=w.created_input_id
    JOIN events source ON source.event_key=origin.event_key AND source.owner_openid=origin.owner_openid
    LEFT JOIN tasks t ON t.id=COALESCE(w.next_task_id,w.current_task_id)
    WHERE (w.owner_openid=? AND w.epoch=? AND w.closed_at IS NULL)
      AND (source.rowid<=? AND source.received_at<=?)
      AND (t.id IS NULL OR (t.cancel_requested=0 AND t.state NOT IN ('cancelled','cancelling','cancelled_unknown')))
      AND (w.creator_actor_openid=? OR w.id IN (SELECT value FROM json_each(?)))
    ORDER BY explicitly_referenced DESC,w.updated_at DESC,w.id LIMIT 8`,
  [current.reference_work_ids_json, task.owner_openid, task.epoch, current.event_order, current.captured_at, current.actor_openid, current.reference_work_ids_json]);
  const materials = c.modelMode ? [] : await rows(c, `SELECT i.id,i.actor_openid,i.user_text,i.state AS history_state,e.rowid AS event_order,
      (SELECT w.id FROM tasks original JOIN context_worksets w ON w.id=original.context_workset_id
        JOIN tasks finished ON finished.id=w.current_task_id AND finished.context_workset_id=w.id
        JOIN proactive_runs p ON p.task_id=finished.id AND p.owner_openid=w.owner_openid AND p.epoch=w.epoch
        WHERE original.id=i.intake_task_id AND original.owner_openid=i.owner_openid AND original.epoch=i.epoch
          AND w.owner_openid=i.owner_openid AND w.epoch=i.epoch AND w.closed_at IS NULL AND w.next_task_id IS NULL
          AND finished.state='completed' AND finished.active=0 AND finished.cancel_requested=0 AND w.accepted_cursor=w.consumed_cursor
          AND p.state='decided' AND p.schema_version=2 AND p.should_reply=1 AND json_valid(p.decision_json)
          AND json_extract(p.decision_json,'$.reply_mode')='dialogue'
          AND EXISTS(SELECT 1 FROM chat_deliveries d WHERE d.source_task_id=finished.id AND d.owner_openid=w.owner_openid
            AND d.epoch=w.epoch AND d.outbox_id LIKE 'task:%' AND d.delivered_at<=?)
          AND NOT EXISTS(SELECT 1 FROM agent_context_function_calls a WHERE a.task_id=finished.id)
          AND NOT EXISTS(SELECT 1 FROM generated_files g WHERE g.task_id=finished.id)
          AND NOT EXISTS(SELECT 1 FROM context_workset_inputs attached JOIN context_input_files f ON f.input_id=attached.input_id
            WHERE attached.workset_id=w.id)) AS finished_chat,
      CASE WHEN COALESCE(i.intake_task_id,i.legacy_task_id)=? THEN 1 ELSE 0 END AS explicitly_referenced,
      (SELECT json_group_array(json_object('filename',f.filename,'mime',f.mime)) FROM context_input_files f WHERE f.input_id=i.id) AS files
    FROM context_inputs i JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
    WHERE (i.owner_openid=? AND i.epoch=? AND e.rowid<? AND e.received_at<=? AND i.state NOT IN ('control','cancelled','rejected','interrupted'))
      AND (i.actor_openid=? OR COALESCE(i.intake_task_id,i.legacy_task_id)=? OR EXISTS(SELECT 1 FROM context_workset_inputs wi
        WHERE wi.input_id=i.id AND wi.workset_id IN (SELECT value FROM json_each(?))))
    ORDER BY explicitly_referenced DESC,e.rowid DESC LIMIT 16`,
  [current.captured_at, current.reference_task_id, task.owner_openid, task.epoch, current.event_order, current.captured_at, current.actor_openid, current.reference_task_id,
    JSON.stringify(works.map(work => work.id))]);
  const files = JSON.parse(current.input_files);
  const recorded = c.modelMode && current.intake_task_id.startsWith('qqasr-');
  const snapshot = { version: 2, current: { id: current.id, actor: current.actor_openid, text: safe(current.user_text, recorded ? 6010 : 3000),
    direct: current.proactive !== 1, attachments: files, referenceStatus: current.reference_task_id ? 'resolved' : current.reference_json ? 'unavailable' : 'none' },
  candidates: works.map(work => ({ id: work.id, actor: work.creator_actor_openid, state: work.state || 'collecting',
    goal: safe(work.input_text, 350), explicitlyReferenced: !!work.explicitly_referenced })),
  materials: materials.map(input => ({ id: input.id, actor: input.actor_openid, text: safe(input.user_text, 250),
    attachments: JSON.parse(input.files), explicitlyReferenced: !!input.explicitly_referenced })),
  ...(c.env?.ADMIN_ONLY === '1' && current.private_text && (!files.length || c.modelMode) ? { allowReplyMode: true, ...(files.length ? { privateImages:true } : {}) } : {}),
  ...(current.input_error ? { input_error: { code: current.input_error, source: 'service_validation' } } : {}) };
  if (snapshot.allowReplyMode) {
    const pages = JSON.parse(current.last_questions || '[]');
    const [lastId, asked] = pages[0] || [];
    const [, askedBefore] = pages.find(([id]) => id !== lastId) || [];
    snapshot.turnSignals = { questions: asked ? askedBefore ? 2 : 1 : 0 };
    // Finished small talk may explain a fragment, but it is not a pending
    // assignment. Explicit quotes, files and tool-backed work keep their IDs.
    const past = materials.filter(row => row.finished_chat && !row.explicitly_referenced);
    if (past.length) {
      const workIds = new Set(past.map(row => row.finished_chat));
      const inputIds = new Set(past.map(row => row.id));
      snapshot.candidates = snapshot.candidates.filter(w => w.explicitlyReferenced || !workIds.has(w.id));
      snapshot.materials = snapshot.materials.filter(m => !inputIds.has(m.id));
      snapshot.turnSignals.recent = past.slice(0, 3).reverse().map(row => safe(row.user_text, 160));
    }
    // A private unquoted input already identifies the speaker. Omit just the
    // repeated defaults, retaining every selectable ID, goal, file and speaker change.
    for (const item of [...snapshot.candidates, ...snapshot.materials]) {
      if (item.actor === snapshot.current.actor) delete item.actor;
      if (item.explicitlyReferenced === false) delete item.explicitlyReferenced;
      if (item.attachments?.length === 0) delete item.attachments;
    }
    const more = await privateFollowups(c, task.owner_openid, task.epoch, current.event_order, 31,
      {...current,images:files.length,recording:recorded});
    if (c.env.QQ_DECISIONS==='1' && !more.length && !asked && lastId
      && current.raw_attachments_json==='[]' && current.user_text===snapshot.current.text && acknowledgement.test(current.user_text.trim())
      && works.some(w=>w.task_id===lastId) && works.every(w=>w.state==='completed' && w.active===0
        && w.accepted_cursor===w.consumed_cursor && !w.explicitly_referenced)
      && materials.every(m=>m.history_state==='classified' && !m.explicitly_referenced)) {
      // Route only this message through the normal independent classifier.
      // Stored work, attachments, user text and all permission checks are unchanged.
      snapshot.candidates=[];
      snapshot.materials=[];
    }
    if (more.length) snapshot.current.followups = more.map(x => isFaceMarker(x.user_text) ? '（QQ 表情）' : safe(x.user_text, 650));
    while (snapshot.current.followups?.length && new TextEncoder().encode(JSON.stringify(snapshot.current)).byteLength > 18000)
      snapshot.current.followups.pop();
  }
  while (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > 24 * 1024 && snapshot.materials.length) snapshot.materials.pop();
  while (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > 24 * 1024 && snapshot.candidates.length) snapshot.candidates.pop();
  return snapshot;
}

export function validateContextDecision(value, snapshot) {
  // Frozen four- and five-field decisions are valid without a newer chat action.
  if (!value || Array.isArray(value) || Object.keys(value).filter(key => key !== 'reply_mode' && key !== 'chat_action').sort().join(',') !== 'related_input_ids,relation,should_reply,target_work_id'
    || (Object.hasOwn(value, 'reply_mode') && (snapshot.allowReplyMode !== true || !['dialogue','work'].includes(value.reply_mode)))
    || (Object.hasOwn(value, 'chat_action') && (!value.reply_mode || ![0,1,2].includes(snapshot.turnSignals?.questions) || !CHAT_ACTIONS.includes(value.chat_action)))
    || typeof value.should_reply !== 'boolean' || !CONTEXT_RELATIONS.includes(value.relation)
    || !Array.isArray(value.related_input_ids) || value.related_input_ids.length > 16
    || value.related_input_ids.some(id => typeof id !== 'string' || !snapshot.materials.some(input => input.id === id))
    || new Set(value.related_input_ids).size !== value.related_input_ids.length) fail('context_decision_invalid');
  const targetRequired = ['add_to_task','clarify_task','status_task'].includes(value.relation);
  if (targetRequired ? !snapshot.candidates.some(work => work.id === value.target_work_id) : value.target_work_id !== null) fail('context_decision_invalid');
  if (value.relation === 'no_task' && (value.should_reply || value.related_input_ids.length)
    || snapshot.current.direct && (!value.should_reply || value.relation === 'no_task')) fail('context_decision_invalid');
  if (value.relation === 'status_task' && (!value.should_reply || value.related_input_ids.length
    || snapshot.current.attachments.length || snapshot.input_error)) fail('context_decision_invalid');
  if (value.reply_mode === 'dialogue' && (value.relation !== 'new_task' || value.related_input_ids.length
    || snapshot.current.direct !== true || (snapshot.current.attachments.length && !(snapshot.privateImages===true
      && snapshot.current.attachments.length<=4 && snapshot.current.attachments.every(a=>['image/jpeg','image/png','image/gif','image/webp'].includes(a?.mime))))
    || snapshot.current.referenceStatus !== 'none'
    || snapshot.input_error)) return { ...value, reply_mode: 'work' };
  return value;
}

export function contextIntakeAllowedSql(task = 't') {
  sqlAlias(task);
  // Probe by intake task before joining the event. Starting at the session
  // can scan the entire owner/epoch input range for one Queue wake.
  return `(${task}.context_version=2 AND ${task}.state='deciding' AND ${task}.active=0
    AND EXISTS(SELECT 1 FROM context_inputs ci CROSS JOIN events ce ON ce.event_key=ci.event_key AND ce.owner_openid=ci.owner_openid
      JOIN sessions cs ON cs.owner_openid=ci.owner_openid
      WHERE (ci.intake_task_id=${task}.id AND ci.owner_openid=${task}.owner_openid AND ci.epoch=${task}.epoch AND ci.state='captured')
        AND (cs.epoch=ci.epoch AND cs.halted=0 AND ${task}.cancel_requested=0)
        AND (ce.processed=1 AND ${task}.created_at=ce.received_at AND ${task}.created_at<ce.reply_deadline)
        AND (ce.proactive=0 OR (cs.kind='group' AND cs.proactive_enabled=1))
        AND ((cs.kind='private' AND ce.conversation_kind='private' AND ce.actor_openid=cs.owner_openid AND ce.target_id=cs.target_id
            AND ce.event_key='c2c:'||ce.target_id||':'||ce.msg_id)
          OR (cs.kind='group' AND ce.conversation_kind='group' AND ce.target_id=cs.target_id
            AND ci.owner_openid='group:'||ce.target_id AND ce.event_key='group:'||ce.target_id||':'||ce.msg_id))))`;
}

/** A real, validated classifier acceptance, never a reservation or a request snapshot. */
export function acceptedContextIntakeSql(task = 't') {
  sqlAlias(task);
  return `(${task}.context_version=2 AND EXISTS(SELECT 1 FROM context_worksets aw
    JOIN context_workset_inputs ai ON ai.workset_id=aw.id JOIN context_inputs source ON source.id=ai.input_id
    JOIN proactive_runs ap ON ap.task_id=source.intake_task_id JOIN events ae ON ae.event_key=source.event_key AND ae.owner_openid=source.owner_openid
    WHERE (aw.id=${task}.context_workset_id AND aw.owner_openid=${task}.owner_openid AND aw.epoch=${task}.epoch AND aw.closed_at IS NULL)
      AND (aw.current_task_id=${task}.id OR aw.next_task_id=${task}.id)
      AND (source.intake_task_id=${task}.id AND source.state='classified' AND source.owner_openid=${task}.owner_openid AND source.epoch=${task}.epoch)
      AND (ap.schema_version=2 AND ap.state='decided' AND ap.should_reply=1 AND ap.accepted_at IS NOT NULL)
      AND (ap.owner_openid=${task}.owner_openid AND ap.epoch=${task}.epoch AND ${classificationReceipt('ap')})
      AND (ap.response_id NOT GLOB 'decisions:*' OR (
        ae.event_key=${task}.event_key AND ae.conversation_kind='private' AND ae.proactive=0 AND ae.processed=1
        AND ae.target_id=ae.owner_openid AND ae.actor_openid=ae.owner_openid AND source.actor_openid=ae.owner_openid
        AND ae.event_key='c2c:'||ae.target_id||':'||ae.msg_id AND source.reference_json IS NULL AND ${usableText('source')}
        AND ai.input_id=ai.accepted_by_input_id AND ai.relation='new_task' AND ai.cursor=1
        AND EXISTS(SELECT 1 FROM sessions s WHERE s.id=1 AND s.kind='private' AND s.owner_openid=ae.owner_openid
          AND s.target_id=ae.owner_openid AND s.epoch=source.epoch AND s.halted=0)))
      AND (${task}.created_at=ae.received_at AND ${task}.created_at<ae.reply_deadline AND ap.accepted_at>=ap.created_at)))`;
}

// Look only at still-captured inputs in this epoch. Received timestamps can
// tie or run backwards, so causal order must remain the events rowid.
export async function contextClassificationBlocker(c, task) {
  return first(c, `SELECT older.intake_task_id AS id FROM context_inputs current JOIN events ce ON ce.event_key=current.event_key
    JOIN context_inputs older ON older.owner_openid=current.owner_openid AND older.epoch=current.epoch
    CROSS JOIN events oe ON oe.event_key=older.event_key AND oe.owner_openid=older.owner_openid
    JOIN tasks t ON t.id=older.intake_task_id
    WHERE (current.intake_task_id=? AND current.owner_openid=? AND current.epoch=? AND current.state='captured')
      AND (older.state='captured' AND oe.rowid<ce.rowid AND t.state='deciding' AND t.cancel_requested=0)
      AND (older.actor_openid=current.actor_openid OR older.intake_task_id=current.reference_task_id)
    ORDER BY oe.rowid LIMIT 1`, [task.id, task.owner_openid, task.epoch]);
}

export async function wakeContextClassificationParents(c, inputId) {
  return wakeParents(c,await classificationAffectedTasks(c,inputId));
}

async function wakeParents(c,affected){
  if (affected.length) await prepared(c, `UPDATE tasks SET next_run_at=? WHERE id IN (SELECT value FROM json_each(?))
    AND active=1 AND cancel_requested=0`, [c.now(), JSON.stringify(affected)]).run();
  return affected;
}

async function applyContextStatus(c, task, record, decision, charge, input) {
  const now = c.now(), encoded = JSON.stringify(decision);
  const scopedTarget = await first(c, `SELECT w.id FROM context_worksets w LEFT JOIN tasks target
    ON target.id=COALESCE(w.next_task_id,w.current_task_id) AND target.owner_openid=w.owner_openid AND target.epoch=w.epoch
    WHERE (w.id=? AND w.owner_openid=? AND w.epoch=? AND w.closed_at IS NULL)
      AND (COALESCE(w.next_task_id,w.current_task_id) IS NULL OR (target.id IS NOT NULL AND target.cancel_requested=0
        AND target.state NOT IN ('cancelled','cancelling','cancelled_unknown')))`, [decision.target_work_id, task.owner_openid, task.epoch]);
  if (!scopedTarget) fail('context_decision_target_changed');
  const join = `FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    JOIN context_worksets w ON w.id=? AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch AND w.closed_at IS NULL
    LEFT JOIN tasks target ON target.id=COALESCE(w.next_task_id,w.current_task_id)
      AND target.owner_openid=t.owner_openid AND target.epoch=t.epoch`;
  const guard = `(t.id=? AND t.owner_openid=? AND t.epoch=? AND t.lease_token=? AND t.lease_until>?)
    AND ${contextIntakeAllowedSql('t')}
    AND (COALESCE(w.next_task_id,w.current_task_id) IS NULL OR (target.id IS NOT NULL AND target.cancel_requested=0
      AND target.state NOT IN ('cancelled','cancelling','cancelled_unknown')))`;
  const params = () => [decision.target_work_id, task.id, task.owner_openid, task.epoch, task.lease_token, now];
  const committed = `EXISTS(SELECT 1 FROM proactive_runs p WHERE (p.task_id=t.id AND p.schema_version=2 AND p.state='decided')
    AND (p.response_id=? AND p.decision_json=? AND p.updated_at=?))`;
  const receipt = `CASE
    WHEN target.id IS NULL THEN '材料我先收进抽屉了，想怎么弄直接跟我说。'
    WHEN target.error_code='private_agent_approval_required' THEN '手头有步私有操作等着你点头，发 /agents 瞧一眼。'
    WHEN target.error_code IN ('workspace_submission_unknown','workspace_creation_unknown') THEN '那趟提交的回音还没落稳，底稿我留着呢，先别急。'
    WHEN target.state='waiting' THEN '这件排在后头呢，轮到我就接着办。'
    WHEN target.state='rendering' THEN '正文写好了，正把公式排成清楚的图。'
    WHEN target.state='delegating' THEN '这桩事还在分头忙着，弄完直接递给你。'
    WHEN target.state IN ('queued','submitting','running') THEN '手头正弄着呢，写完立刻回你。'
    WHEN target.error_code='output_files_unavailable' OR (target.state='completed' AND EXISTS(
      SELECT 1 FROM generated_files file WHERE file.task_id=target.id AND file.size=0 AND file.state<>'ready'))
      THEN '字我都留好了，就是附件还没取回来，这会儿还递不出文件。'
    WHEN target.state='completed' AND target.output_text IS NOT NULL THEN '这件早弄完了，发 /result 就能把存好的看一遍。'
    WHEN target.state='completed' THEN '这件已经收尾了，手头没留别的回信。'
    WHEN target.state IN ('failed','incomplete','budget_mismatch','intake_interrupted') THEN '这回半道断了线，原话和底稿都还留着呢。'
    ELSE '这件的落点还没核准，原记录我替你收着呢。' END`;
  await c.db.batch([
    prepared(c, `UPDATE proactive_runs SET state='decided',should_reply=1,decision_json=?,accepted_at=NULL,
      input_tokens=?,output_tokens=?,budget_micros=?,settled=?,updated_at=?
      WHERE (task_id=? AND owner_openid=? AND epoch=? AND response_id=? AND schema_version=2 AND state='running')
        AND EXISTS(SELECT 1 ${join} WHERE ${guard})`,
    [encoded, charge?.input ?? null, charge?.output ?? null, charge?.micros ?? 0, charge ? 1 : 0, now,
      task.id, task.owner_openid, task.epoch, record.response_id, ...params()]),
    prepared(c, `INSERT OR IGNORE INTO outbox(id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,t.id,t.owner_openid,e.msg_id,1,${receipt},?,e.reply_deadline ${join}
      WHERE ${guard} AND ${committed} AND e.reply_deadline>?`,
    [`reply:context-status:${task.event_key}`, now, ...params(), record.response_id, encoded, now, now]),
    prepared(c, `UPDATE model_events SET processed_at=COALESCE(processed_at,?) WHERE task_id=? AND response_id=?
      AND EXISTS(SELECT 1 ${join} WHERE ${guard} AND ${committed})`,
    [now, task.id, record.response_id, ...params(), record.response_id, encoded, now]),
    prepared(c, `UPDATE tasks SET state='merged',active=0,settled=1,error_code=NULL,lease_until=0,updated_at=?
      WHERE id IN (SELECT t.id ${join} WHERE ${guard} AND ${committed})`,
    [now, ...params(), record.response_id, encoded, now]),
    prepared(c, `UPDATE context_inputs SET state='classified',classified_at=? WHERE (id=? AND owner_openid=? AND epoch=? AND state='captured')
      AND EXISTS(SELECT 1 FROM tasks t JOIN proactive_runs p ON p.task_id=t.id WHERE t.id=context_inputs.intake_task_id
        AND t.state='merged' AND t.updated_at=? AND p.state='decided' AND p.decision_json=?)`,
    [now, input.id, task.owner_openid, task.epoch, now, encoded]),
  ]);
  const saved = await first(c, 'SELECT state FROM context_inputs WHERE id=?', [input.id]);
  const affected = await wakeContextClassificationParents(c, input.id);
  return { applied: saved?.state === 'classified', targetTaskId: null, affected };
}

/** All acceptance, references, cursors and scheduling changes commit together. */
export async function applyContextDecision(c, task, record, decision, charge) {
  const snapshot = JSON.parse(JSON.parse(record.request_json).input[0].content);
  decision = validateContextDecision(decision, snapshot);
  // A local conversation selects only its own input. Check the event and
  // queue in the same read. The transactional capacity guard below still
  // arbitrates any concurrent acceptance.
  // Only the existence of a third waiting task matters. This check is
  // intentionally owner-wide, including earlier epochs, in both snapshots.
  const thirdWaiting = owner => `SELECT 1 FROM tasks queued WHERE queued.owner_openid=${owner} AND queued.state='waiting' LIMIT 1 OFFSET 2`;
  const input = await first(c, `SELECT i.*,e.rowid AS event_order,e.conversation_kind,${mergeHead(c)} AS private_text,
      (e.owner_openid=i.owner_openid AND e.received_at<=i.captured_at) AS current_source,
      EXISTS(SELECT 1 FROM sessions s WHERE s.owner_openid=i.owner_openid AND s.kind='private'
        AND EXISTS(${thirdWaiting('s.owner_openid')})) AS queue_full
    FROM context_inputs i JOIN events e ON e.event_key=i.event_key
    WHERE i.intake_task_id=? AND i.owner_openid=? AND i.epoch=?`, [task.id, task.owner_openid, task.epoch]);
  if (!input || input.state !== 'captured') return { applied: false };
  if (record.response_id?.startsWith('local:') && (record.response_id!=='local:'+task.id
    || c.env.ADMIN_ONLY!=='1' || input.conversation_kind!=='private' || input.actor_openid!==task.owner_openid
    || input.id!==snapshot.current.id || input.actor_openid!==snapshot.current.actor || !snapshot.current.direct
    || decision.relation!=='new_task' || decision.related_input_ids.length || decision.target_work_id!==null))
    fail('context_decision_invalid');
  if (isDecisionReceipt(record.response_id) && (c.env?.ADMIN_ONLY !== '1' || !input.private_text || !snapshot.allowReplyMode
    || input.id !== snapshot.current.id || input.actor_openid !== snapshot.current.actor || input.user_text !== snapshot.current.text
    || snapshot.candidates.length || snapshot.materials.length || decision.relation !== 'new_task' || decision.related_input_ids.length))
    fail('context_decision_invalid');
  if (decision.reply_mode === 'dialogue' && (c.env?.ADMIN_ONLY !== '1' || !input.private_text || input.id !== snapshot.current.id
      || (snapshot.current.attachments.length && (!c.modelMode || !record.response_id?.startsWith('local:'))))) {
    decision = { ...decision, reply_mode: 'work' };
  }
  if (decision.relation === 'status_task') return applyContextStatus(c, task, record, decision, charge, input);
  const selectedIds = [...decision.related_input_ids, input.id];
  const selected = selectedIds.length===1 ? (input.current_source ? [input] : []) : await rows(c, `SELECT i.id FROM (SELECT DISTINCT value FROM json_each(?)) selected
    CROSS JOIN context_inputs i ON i.id=selected.value
    CROSS JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
    WHERE (i.owner_openid=? AND i.epoch=? AND e.rowid<=? AND e.received_at<=?)
      AND i.state NOT IN ('control','cancelled','rejected','interrupted')`, [JSON.stringify(selectedIds), task.owner_openid, task.epoch, input.event_order, input.captured_at]);
  if (selected.length !== selectedIds.length) fail('context_decision_source_changed');
  const target = decision.target_work_id ? await first(c, `SELECT w.*,t.state AS task_state,t.active AS task_active,t.cancel_requested,
      t.context_version AS task_version,t.request_json,t.response_id FROM context_worksets w
    LEFT JOIN tasks t ON t.id=COALESCE(w.next_task_id,w.current_task_id)
    WHERE w.id=? AND w.owner_openid=? AND w.epoch=? AND w.closed_at IS NULL`, [decision.target_work_id, task.owner_openid, task.epoch]) : null;
  if (decision.target_work_id && (!target || target.cancel_requested || ['cancelled','cancelling','cancelled_unknown'].includes(target.task_state))) fail('context_decision_target_changed');
  const createsWork = decision.relation === 'new_task';
  const workId = createsWork ? `work:${input.id}` : target?.id || null;
  const canContinue = target && (target.next_task_id || target.current_task_id) && target.task_version === 2
    && ['waiting','queued','running','delegating'].includes(target.task_state);
  const needsMain = decision.should_reply && !canContinue;
  if (needsMain && input.queue_full) fail('context_queue_full');
  if (input.input_error && decision.should_reply) fail(input.input_error);
  const now = c.now(), decisionJson = JSON.stringify(decision), targetTask = target?.next_task_id || target?.current_task_id || null;
  // Ordinary private text and fast private images reserve msg_seq=1 for the main in-character reply.
  const research = researchFileRequest(input.user_text, task.mode === 'search');
  const privateFastImage = input.conversation_kind === 'private' && c.env.ADMIN_ONLY === '1'
    && snapshot.current.attachments.length > 0
    && snapshot.current.attachments.every(a => typeof a?.mime === 'string' && a.mime.startsWith('image/'));
  const privateText = input.conversation_kind === 'private' && (!snapshot.current.attachments.length || privateFastImage) && !research;
  const pickReceipt = (pool) => {
    const key = String(input.event_key || task.id || '');
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return pool[h % pool.length];
  };
  const receipt = !decision.should_reply || privateText ? null
    : !needsMain ? pickReceipt(['这句补充我接住了，合在一起看。', '听见了，算进同一件里一起理。'])
    : snapshot.current.attachments.length ? pickReceipt(['文件收到了，我翻开瞧瞧。', '材料递进来了，我拆开看看。'])
    : research ? pickReceipt(['行，我去翻资料核对完再整理成文件。', '收到，先去对一遍资料再给你出成稿。'])
    : pickReceipt(['听到了，马上看。', '接住了，这会儿就理。']);
  const guard = `(t.id=? AND t.owner_openid=? AND t.epoch=? AND t.lease_token=? AND t.lease_until>?)
    AND ${contextIntakeAllowedSql('t')}
    AND EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=t.id AND p.schema_version=2 AND p.state='decided'
      AND p.response_id=? AND p.decision_json=? AND p.updated_at=?)`;
  const guardArgs = () => [task.id, task.owner_openid, task.epoch, task.lease_token, now, record.response_id, decisionJson, now];
  const targetGuard = target ? `AND EXISTS(SELECT 1 FROM context_worksets tw LEFT JOIN tasks tt ON tt.id=COALESCE(tw.next_task_id,tw.current_task_id)
    WHERE tw.id=? AND tw.owner_openid=t.owner_openid AND tw.epoch=t.epoch AND tw.closed_at IS NULL
      AND COALESCE(tw.next_task_id,tw.current_task_id,'')=? AND COALESCE(tt.state,'')=? AND COALESCE(tt.active,0)=?
      AND COALESCE(tt.cancel_requested,0)=0)` : '';
  const targetArgs = () => target ? [target.id, targetTask || '', target.task_state || '', target.task_active || 0] : [];
  const capacityGuard = needsMain ? `AND EXISTS(SELECT 1 FROM sessions capacity WHERE capacity.owner_openid=t.owner_openid
    AND (capacity.kind='group' OR NOT EXISTS(${thirdWaiting('t.owner_openid')})))` : '';
  const gate = `EXISTS(SELECT 1 FROM tasks t WHERE ${guard} ${targetGuard})`;
  const gateArgs = () => [...guardArgs(), ...targetArgs()];
  const statements = [prepared(c, `UPDATE proactive_runs SET state='decided',should_reply=?,decision_json=?,accepted_at=?,
      input_tokens=?,output_tokens=?,budget_micros=?,settled=?,updated_at=?
    WHERE (task_id=? AND owner_openid=? AND epoch=? AND response_id=? AND state='running' AND schema_version=2)
      AND EXISTS(SELECT 1 FROM tasks t WHERE (t.id=proactive_runs.task_id AND t.lease_token=? AND t.lease_until>?)
        AND ${contextIntakeAllowedSql('t')} ${targetGuard} ${capacityGuard})`,
  [decision.should_reply ? 1 : 0, decisionJson, decision.should_reply ? now : null, charge?.input ?? null, charge?.output ?? null,
    charge?.micros ?? 0, charge ? 1 : 0, now, task.id, task.owner_openid, task.epoch, record.response_id, task.lease_token, now, ...targetArgs()])];
  if (createsWork) statements.push(prepared(c, `INSERT OR IGNORE INTO context_worksets
    (id,owner_openid,epoch,creator_actor_openid,created_input_id,current_task_id,created_at,updated_at)
    SELECT ?,t.owner_openid,t.epoch,?,?,NULL,?,? FROM tasks t WHERE ${guard}`, [workId, input.actor_openid, input.id, now, now, ...guardArgs()]));
  if (workId) {
    statements.push(prepared(c, `INSERT OR IGNORE INTO context_workset_inputs(workset_id,input_id,cursor,relation,accepted_by_input_id,accepted_at)
      SELECT w.id,i.id,w.accepted_cursor+ROW_NUMBER() OVER (ORDER BY e.rowid,i.id),CASE WHEN i.id=? THEN ? ELSE 'material' END,?,?
      FROM context_worksets w CROSS JOIN json_each(?) selected
      CROSS JOIN context_inputs i ON i.id=selected.value AND i.owner_openid=w.owner_openid AND i.epoch=w.epoch
      CROSS JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
      WHERE w.id=? AND NOT EXISTS(
        SELECT 1 FROM context_workset_inputs prior WHERE prior.workset_id=w.id AND prior.input_id=i.id) AND ${gate}`,
    [input.id, decision.relation, input.id, now, JSON.stringify(selectedIds), workId, ...gateArgs()]));
    statements.push(prepared(c, `UPDATE context_worksets SET accepted_cursor=(SELECT MAX(cursor) FROM context_workset_inputs WHERE workset_id=context_worksets.id),
      updated_at=? WHERE id=? AND ${gate}`, [now, workId, ...gateArgs()]));
  }
  if (receipt) {
    const queued = needsMain && input.conversation_kind === 'group';
    const receiptId = `${queued ? 'ack:queued' : 'reply:context'}:${task.event_key}`;
    statements.push(prepared(c, `INSERT OR IGNORE INTO outbox(id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,t.id,t.owner_openid,CASE WHEN e.reply_deadline>? THEN e.msg_id ELSE ? END,1,?,?,
        CASE WHEN e.reply_deadline>? THEN e.reply_deadline ELSE ? END FROM tasks t JOIN events e ON e.event_key=t.event_key
      JOIN sessions s ON s.owner_openid=t.owner_openid WHERE ${guard} ${targetGuard}
        AND (e.reply_deadline>? ${queued ? "OR (s.kind='group' AND s.proactive_enabled=1)" : ''})`,
    [receiptId, now, `active:queued_ack:${task.id}:accepted`, receipt, now, now, now + 7 * 86400000, ...gateArgs(), now]));
    if (queued) statements.push(prepared(c, `INSERT OR IGNORE INTO outbox_delivery(outbox_id,mode,purpose,created_at)
      SELECT o.id,CASE WHEN e.reply_deadline>? THEN 'passive' ELSE 'active' END,'queued_ack',? FROM outbox o
      JOIN events e ON e.event_key=o.event_key WHERE o.id=? AND ${gate}`, [now, now, receiptId, ...gateArgs()]));
    if (queued) statements.push(prepared(c, `INSERT OR IGNORE INTO task_notifications(task_id,owner_openid,epoch,created_at)
      SELECT t.id,t.owner_openid,t.epoch,? FROM tasks t JOIN outbox o ON o.task_id=t.id AND o.id=? WHERE ${guard} ${targetGuard}`,
    [now, receiptId, ...gateArgs()]));
  }
  if (needsMain && workId) {
    // A rendering/legacy execution retires canonically before this successor can become active.
    statements.push(prepared(c, `UPDATE context_worksets SET next_task_id=CASE WHEN EXISTS(SELECT 1 FROM tasks old
        WHERE old.id=context_worksets.current_task_id AND old.active=1) THEN ? ELSE NULL END,
      current_task_id=CASE WHEN EXISTS(SELECT 1 FROM tasks old WHERE old.id=context_worksets.current_task_id AND old.active=1)
        THEN current_task_id ELSE ? END,updated_at=? WHERE id=? AND ${gate}`,
    [task.id, task.id, now, workId, ...gateArgs()]));
    if (target?.current_task_id && target.task_version === 1) statements.push(prepared(c, `UPDATE tasks SET context_workset_id=?
      WHERE (id=? AND owner_openid=? AND epoch=? AND context_version=1 AND context_workset_id IS NULL)
        AND EXISTS(SELECT 1 FROM context_worksets w WHERE w.id=? AND w.current_task_id=tasks.id AND w.next_task_id=?)`,
    [workId, target.current_task_id, task.owner_openid, task.epoch, workId, task.id]));
  }
  // Once the target pointer changes above, later writes use the accepted association as their durable proof.
  const associated = workId ? `AND EXISTS(SELECT 1 FROM context_workset_inputs wi WHERE wi.workset_id=? AND wi.input_id=? AND wi.accepted_by_input_id=?)` : '';
  const associatedArgs = () => workId ? [workId, input.id, input.id] : [];
  statements.push(prepared(c, `UPDATE model_events SET processed_at=COALESCE(processed_at,?) WHERE task_id=? AND response_id=?
    AND EXISTS(SELECT 1 FROM tasks t WHERE ${guard})`, [now, task.id, record.response_id, ...guardArgs()]));
  statements.push(prepared(c, `UPDATE tasks SET state=?,active=0,context_workset_id=?,settled=?,budget_micros=0,reserved_micros=0,
    error_code=NULL,next_run_at=?,updated_at=?,lease_until=0 WHERE id IN (SELECT t.id FROM tasks t WHERE ${guard} ${associated})`,
  [needsMain ? 'waiting' : decision.should_reply ? 'merged' : 'completed', workId, needsMain ? 0 : 1, now, now, ...guardArgs(), ...associatedArgs()]));
  statements.push(prepared(c, `UPDATE context_inputs SET state=?,classified_at=? WHERE (id=? AND owner_openid=? AND epoch=? AND state='captured')
    AND EXISTS(SELECT 1 FROM tasks t JOIN proactive_runs p ON p.task_id=t.id WHERE t.id=context_inputs.intake_task_id
      AND t.context_version=2 AND t.updated_at=? AND p.state='decided' AND p.decision_json=?)`,
  [decision.relation === 'no_task' ? 'silent' : 'classified', now, input.id, task.owner_openid, task.epoch, now, decisionJson]));
  if (canContinue) statements.push(prepared(c, `UPDATE tasks SET next_run_at=? WHERE id=? AND owner_openid=? AND epoch=? AND cancel_requested=0
    AND EXISTS(SELECT 1 FROM context_inputs WHERE id=? AND state='classified' AND classified_at=?)`, [now, targetTask, task.owner_openid, task.epoch, input.id, now]));
  // Read both receipts with the transition, while its view is consistent.
  // A parent which starts later reads the already classified input itself.
  const committed=await c.db.batch([...statements,
    prepared(c,'SELECT state FROM context_inputs WHERE id=?',[input.id]),
    affectedTasksStatement(c,input.id)]);
  const saved=committed.at(-2).results[0];
  const affected=committed.at(-1).results.map(row=>row.id);
  await wakeParents(c,affected);
  return { applied: !!saved&&saved.state!=='captured', targetTaskId: needsMain ? task.id : targetTask, affected };
}

async function scopedTask(c, task, leased = false) {
  const current = await first(c, `SELECT t.*,s.epoch AS session_epoch,s.halted,e.rowid AS source_event_order,
    e.received_at AS source_received_at,e.actor_openid AS task_actor_openid
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    LEFT JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.id=? AND t.owner_openid=? AND t.epoch=?`, [task.id, task.owner_openid, task.epoch]);
  if (!current || current.cancel_requested || current.halted || current.epoch !== current.session_epoch) return null;
  if (leased && (!current.active || current.lease_token !== task.lease_token || current.lease_until <= c.now())) return null;
  return current;
}

/** A server-derived read boundary; a model-supplied fence is never accepted. */
export async function taskInputFence(c, task) {
  if (task.context_version === 2) return v2TaskInputFence(c, task);
  const current = await scopedTask(c, task);
  if (!current) return null;
  if (current.context_version !== 2) return Number.isSafeInteger(current.source_event_order) ? {
    ownerOpenid: current.owner_openid, epoch: current.epoch, worksetId: null, acceptedCursor: 0, submittedCursor: 0, consumedCursor: 0,
    eventOrder: current.source_event_order, receivedAt: current.source_received_at,
  } : null;
  return v2TaskInputFence(c, current);
}

async function v2TaskInputFence(c, task) {
  return (await scopedV2Input(c,task))?.fence ?? null;
}

// This single snapshot verifies the task, live session, cursor and epoch.
// Read the event key here too. Never trust the caller's cached event key.
async function scopedV2Input(c, task) {
  const row = await first(c, `SELECT t.id,t.event_key,t.owner_openid,t.epoch,t.mode,w.id AS workset_id,w.accepted_cursor,w.submitted_cursor,w.consumed_cursor,
      (SELECT json_object('eventOrder',MAX(e.rowid),'receivedAt',MAX(e.received_at))
        FROM context_workset_inputs wi JOIN context_inputs i ON i.id=wi.input_id
        JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
        WHERE (wi.workset_id=w.id AND wi.cursor<=w.accepted_cursor) AND (i.owner_openid=t.owner_openid AND i.epoch=t.epoch)) AS input_fence
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN context_worksets w ON w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    WHERE (t.id=? AND t.owner_openid=? AND t.epoch=?)
      AND (t.context_version=2 AND t.cancel_requested=0 AND s.epoch=t.epoch AND s.halted=0)`, [task.id, task.owner_openid, task.epoch]);
  if (!row) return null;
  const fence = JSON.parse(row.input_fence);
  if (!Number.isSafeInteger(fence.eventOrder)) return null;
  return {current:row, fence:{
    ownerOpenid: row.owner_openid, epoch: row.epoch, worksetId: row.workset_id,
    acceptedCursor: row.accepted_cursor, submittedCursor: row.submitted_cursor, consumedCursor: row.consumed_cursor,
    eventOrder: fence.eventOrder, receivedAt: fence.receivedAt,
  }};
}

function privateAdvice(row) {
  if (!row?.decision_json) return false;
  try {
    const decision = JSON.parse(row.decision_json);
    if (!['dialogue','work'].includes(decision?.reply_mode) || decision.relation !== 'new_task'
      || !decision.should_reply || decision.related_input_ids?.length !== 0) return false;
    const request = JSON.parse(row.request_json);
    const schema = request?.text?.format?.schema;
    const local = request?.kind === 'private-local-v1' && request.model === 'local';
    const dedicated = request?.kind === 'decisions-v1' && request.model === 'gpt-6-luna'
      && request.questions?.[0]?.name === 'mode' && request.questions?.[1]?.name === 'chat_action';
    if (!local && !dedicated && (!Array.isArray(schema?.required) || !schema.required.includes('reply_mode') || !schema.properties?.reply_mode)) return false;
    const snapshot = JSON.parse(request.input?.[0]?.content || 'null');
    const valid = snapshot?.version === 2 && snapshot.current?.id === row.id && snapshot.current.actor === row.actor_openid
      && Array.isArray(snapshot.current.attachments) && Array.isArray(snapshot.candidates) && Array.isArray(snapshot.materials)
      && validateContextDecision(decision, snapshot).reply_mode === decision.reply_mode;
    if (!valid) return false;
    const choices = local || dedicated ? CHAT_ACTIONS : schema.properties?.chat_action?.enum;
    const action = (local || dedicated || schema.required.includes('chat_action')) && Array.isArray(choices) && choices.includes(decision.chat_action)
      && CHAT_ACTIONS.includes(decision.chat_action) && decision.reply_mode === 'dialogue' ? decision.chat_action : null;
    const plain = snapshot.allowReplyMode === true && snapshot.current.direct === true
      && snapshot.current.referenceStatus === 'none' && !snapshot.current.attachments.length
      && !snapshot.input_error && !snapshot.current.followups && !decision.target_work_id;
    return { mode: decision.reply_mode, plain, followups: snapshot.current.followups, first: snapshot.current.text,
      turn: action && { action, questions: snapshot.turnSignals.questions } };
  } catch (error) {
    // Unreadable optional advice must not block the underlying task.
    if (error instanceof SyntaxError || error.code === 'context_decision_invalid') return false;
    throw error;
  }
}

// Limit the indexed owner/epoch range before checking delivery. A gap stays in
// the window, so a lost receipt or a withdrawn reply cannot expose an older one.
const unsuitable = /[\u0000-\u001f<>"“”「」『』‘’`\\/@=]|口令|验证码|密码|密钥|私钥|授权码|令牌|bearer|authorization|passw(?:or)?d|token|api.?key|secret|\d{6,}|[a-z0-9_-]{12,}/iu;
function recentConversation(row, actorSpeech = false) {
  if (!row?.thread_rows || row.intake_notice===1) return null;
  // A newline can separate two emotions in the same delivered QQ message.
  // Retain the literal text, but keep the previous single-line thread contract.
  return JSON.parse(row.thread_rows).map(([order, receivedAt, observed, deliveredAt, userExcerpt, assistantExcerpt], n, rows) => {
    const [next, at] = rows[n - 1] || [row.event_order, row.received_at];
    if (!userExcerpt?.trim() || !assistantExcerpt?.trim() || unsuitable.test(userExcerpt.replaceAll('\n',''))
      || (unsuitable.test(assistantExcerpt.replaceAll('\n','')) && !(actorSpeech && cleanUtterance(assistantExcerpt)))
      || !Number.isSafeInteger(observed) || observed < order || !Number.isSafeInteger(next) || !Number.isSafeInteger(at)
      || !Number.isSafeInteger(order) || order <= 0 || order >= next || observed >= next
      || deliveredAt < receivedAt || deliveredAt > at) return null;
    return { sourceId: 'event:' + order, receivedAt, deliveredAt, userExcerpt, assistantExcerpt };
  }).reverse();
}
function privateConversation(history, older, row, inputs, turn) {
  if (!history || inputs.some(i => i.reference || i.attachments.length)) return;
  const current = {history, inputs:inputs.map(i => i.userText), action:turn.action, now:row.received_at};
  if (inputs.length === 1 && !unsuitable.test(row.user_text)) {
    const thread = selectThread({...current, history:history.map(h => h &&
      !unsuitable.test(h.userExcerpt) && !unsuitable.test(h.assistantExcerpt) ? h : null)});
    if (thread) {
      turn.thread = thread;
      if (!threadStillOpen(current,thread)) turn.closedThread = true;
    }
  }
  if (older.length) current.history=[...older,...history];
  const scene = privateMoment(current);
  if (scene) turn.scene = scene;
}

// Only the newest confirmed delivery at intake can establish that the user
// saw a routing notice. Never send its body, a failed input or any IDs here.
const intakeNotice = `CASE WHEN p.task_id IS NOT NULL THEN (
  SELECT d.outbox_id='reply:context-error:'||d.event_key AND d.message_id<>''
    AND EXISTS(SELECT 1 FROM outbox o JOIN tasks t ON t.id=o.task_id AND t.event_key=o.event_key
      JOIN events v ON v.event_key=o.event_key AND v.owner_openid=o.owner_openid
      WHERE o.id=d.outbox_id AND o.owner_openid=i.owner_openid AND o.event_key=d.event_key AND o.state='sent'
        AND t.id=d.source_task_id AND t.owner_openid=i.owner_openid AND t.epoch=i.epoch AND t.context_version=2
        AND t.state='failed' AND t.cancel_requested=0 AND t.error_code GLOB 'context_decision_*'
        AND v.actor_openid=i.owner_openid AND v.target_id=i.owner_openid AND v.conversation_kind='private'
        AND v.event_key='c2c:'||v.target_id||':'||v.msg_id AND v.processed=1 AND v.proactive=0
        AND v.rowid<=d.observed_event_order AND v.received_at<=d.delivered_at)
  FROM chat_deliveries d WHERE d.owner_openid=i.owner_openid AND d.epoch=i.epoch
    AND d.observed_event_order<e.rowid AND d.delivered_at BETWEEN e.received_at-1800000 AND e.received_at
  ORDER BY d.delivered_at DESC,d.rowid DESC LIMIT 1) END AS intake_notice,`;

/** Safe context records only; source URLs are available solely through the host lookup below. */
export async function taskInputBundle(c, task, { afterCursor = 0, maxInputs = 32, includeThread = true, deferScene = null } = {}) {
  if (!Number.isSafeInteger(afterCursor) || afterCursor < 0 || !Number.isSafeInteger(maxInputs) || maxInputs < 1 || maxInputs > 64) fail('context_input_range_invalid');
  const scoped = await scopedV2Input(c, task);
  if (!scoped?.fence.worksetId) return null;
  const {current,fence} = scoped;
  const direct = c.env?.ADMIN_ONLY === '1';
  const conversation = includeThread && direct && contextInputsEnabled(c.env) && current.event_key.startsWith('c2c:')
    && !afterCursor && fence.acceptedCursor <= 32 && !fence.submittedCursor;
  const actor = conversation && lifeEnabled(c) && lifeMode(current.mode) && (fence.acceptedCursor===1 || !!c.modelMode);
  const inputRows = await rows(c, `SELECT i.id,i.event_key,i.actor_openid,i.user_text,i.reference_json,w.cursor,
      e.rowid AS event_order,e.received_at,p.request_json,p.decision_json,
      ${direct && includeThread && !afterCursor ? intakeNotice : ''}
      ${actor ? actorRows : conversation ? threadRows : ''}
      (w.relation='add_to_task' AND w.accepted_by_input_id<>i.id AND w.accepted_by_input_id=?
        AND i.state='classified' AND ${mergeSource(c)}) AS continuation,
      ${completedVoice('i')} AS voice,${missingVoice} AS voice_unavailable
    FROM context_workset_inputs w JOIN context_inputs i ON i.id=w.input_id
    JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
    LEFT JOIN proactive_runs p ON p.task_id=? AND p.task_id=i.intake_task_id AND i.event_key=?
      AND p.owner_openid=i.owner_openid AND p.epoch=i.epoch AND p.schema_version=2
      AND p.state='decided' AND p.should_reply=1 AND p.accepted_at=i.classified_at AND p.accepted_at>=p.created_at
      AND ${classificationReceipt('p')}
      AND i.state='classified' AND w.relation='new_task' AND w.accepted_by_input_id=i.id AND ${mergeHead(c)}
    WHERE (w.workset_id=? AND w.cursor>? AND w.cursor<=?) AND (i.owner_openid=? AND i.epoch=?)
    ORDER BY w.cursor LIMIT ?`, ['ctx:' + current.event_key, direct ? current.id : null, current.event_key, fence.worksetId, afterCursor,
    fence.acceptedCursor, current.owner_openid, current.epoch, maxInputs]);
  const advice = direct && !afterCursor ? privateAdvice(inputRows[0]) : null;
  const history = conversation && advice?.turn ? recentConversation(inputRows[0]) : null;
  const useArchive = history && inputRows.at(-1).cursor===fence.acceptedCursor &&
    readingLevel(advice.turn.action,inputRows.at(-1).user_text)>1;
  const files = inputRows.length ? prepared(c, `SELECT input_id,file_index,filename,mime,declared_size FROM context_input_files
    WHERE input_id IN (SELECT value FROM json_each(?)) ORDER BY input_id,file_index`, [JSON.stringify(inputRows.map(row => row.id))]) : null;
  const admit = actor && history && (advice.plain || !!c.modelMode) && advice.first===inputRows[0].user_text
    && (eligibleLine(advice.first)||!!c.modelMode&&(dialogueText(advice.first)||advice.first==='')) && advice.turn.action!=='shift';
  // Quotes are read-only. Batch their optional proof rows with the required
  // file check. The deferred state stays internal until the QQ ID resolves.
  const quoted=actor&&c.modelMode&&deferScene&&fence.acceptedCursor===1&&inputRows[0]?.reference_json
    &&inputRows[0].event_key===current.event_key&&inputRows[0].actor_openid===current.owner_openid;
  const {allFiles,older,lifeEvents,withhold,limits} = await filesAndHistory(c,current,inputRows[0],useArchive ? history : null,files,admit||quoted);
  const inputs = [];
  for (const row of inputRows) {
    const files = allFiles.filter(file => file.input_id === row.id);
    inputs.push({ id: row.id, eventKey: row.event_key, cursor: row.cursor, eventOrder: row.event_order, receivedAt: row.received_at,
      actorOpenid: row.actor_openid, userText: row.user_text,
      ...(c.modelMode && row.voice ? {voice:true} : c.modelMode && row.voice_unavailable ? {voiceUnavailable:true} : {}),
      reference: row.reference_json ? JSON.parse(row.reference_json) : null,
      attachments: files.map(file => ({ id: inputMaterialId(row.event_order, file.file_index), inputId: row.id, fileIndex: file.file_index,
        filename: file.filename, mime: file.mime, declaredSize: file.declared_size })) });
  }
  const throughCursor = inputs.at(-1)?.cursor ?? afterCursor;
  const completePage = throughCursor === fence.acceptedCursor;
  const onlyFaces = inputs.every(item => !item.attachments.length || (item.attachments.length === 1 && isFaceMarker(item.userText)));
  const visual = !!c.modelMode && dialogueInputs(inputs);
  let dialogue = completePage && !afterCursor && inputRows.length > 0 && (visual || (onlyFaces && !inputs[0].attachments.length)) && advice?.mode === 'dialogue'
    && inputRows.slice(1).every(row => row.continuation);
  if (direct && completePage && afterCursor && (visual || onlyFaces) && inputRows.length && inputRows.every(row => row.continuation)) {
    const head = await first(c, `SELECT i.id,i.actor_openid,p.request_json,p.decision_json FROM context_inputs i
      JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
      JOIN proactive_runs p ON p.task_id=i.intake_task_id AND p.owner_openid=i.owner_openid AND p.epoch=i.epoch
      JOIN context_workset_inputs wi ON wi.input_id=i.id AND wi.workset_id=? AND wi.accepted_by_input_id=i.id
      WHERE i.intake_task_id=? AND i.event_key=? AND p.state='decided' AND p.should_reply=1 AND p.schema_version=2
        AND p.accepted_at=i.classified_at AND ${classificationReceipt('p')} AND wi.cursor=1 AND wi.relation='new_task' AND ${mergeHead(c)}`,
    [fence.worksetId, current.id, current.event_key]);
    dialogue = privateAdvice(head)?.mode === 'dialogue';
  }
  // A later message can completely reverse the apparent intent. Do not give the
  // actor a hint calculated from a stale prefix or a truncated classification.
  const seen = advice?.turn && [advice.first, ...(Array.isArray(advice.followups) ? advice.followups : [])];
  const sameTurn = dialogue && seen && seen.length === inputs.length && inputs.every(({userText}, n) =>
    (n > 0 && isFaceMarker(userText) ? '（QQ 表情）' : userText) === seen[n]);
  const readBurst=!!c.modelMode && dialogue && !!advice?.turn && inputs.length>1 && !sameTurn;
  let deferred=false;
  if(quoted&&completePage&&lifeEvents&&!inputs[0].attachments.length){
    const before=beforeMessage(inputs[0].receivedAt,lifeEvents,[],withhold);
    deferScene({before,withhold,limits});
  }
  if ((sameTurn || readBurst) && conversation) {
    if (admit && lifeEvents && !inputs[0].reference && (visual || !inputs[0].attachments.length)) {
      const before=beforeMessage(inputs[0].receivedAt,lifeEvents,recentConversation(inputRows[0],true),withhold);
      // Use the whole burst to recognise the situation. Only frozen, verified
      // messages may later make a change, independently of this read.
      const cue=inputs.findLast(i=>eligibleLine(i.userText))?.userText;
      if(c.modelMode&&deferScene){
        // Only in memory until the most recent delivery evidence is ready.
        // The unfiltered ledger never enters a task snapshot or API request.
        deferScene({before,withhold,limits});
        deferred=true;
      }else advice.turn.life=c.modelMode ? conversationView(before,inputs.map(i=>i.userText).join('\n'))
        : cue ? encounterLife(before,cue) : null;
    }
    if (!advice.turn.life&&!deferred&&!c.modelMode) privateConversation(history,older,inputRows[0],inputs,advice.turn);
  }
  return { version: 2, taskId: current.id, ...fence, inputVersion: fence.acceptedCursor, throughCursor,
    ...((advice || quoted) && inputRows[0]?.intake_notice===1 ? { previousIntakeNotice:true } : {}),
    ...(sameTurn && c.modelMode && inputs.length>1 ? {heardTogether:true} : {}),
    ...(sameTurn ? { turn: advice.turn } : readBurst && (deferred||advice.turn.life) ? {turn:deferred?{}:{life:advice.turn.life}} : {}),
    ...(dialogue ? { replyMode: afterCursor || inputs.length > 1 ? 'burst' : 'dialogue' } : {}),
    hasMore: throughCursor < fence.acceptedCursor, inputs };
}

export async function pendingTaskInputs(c, task, options = {}) {
  const fence = await taskInputFence(c, task);
  if (!fence) return null;
  return taskInputBundle(c, task, { ...options, afterCursor: options.afterCursor ?? fence.submittedCursor });
}

/** Metadata for the history tool. Its task/fence are service-derived and may span old epochs. */
export async function contextInputMaterialMetadata(c, task, materialId) {
  const match = /^input:([1-9][0-9]*):([0-3])$/.exec(materialId || '');
  const fence = await taskInputFence(c, task);
  if (!match || !fence || Number(match[1]) > fence.eventOrder) return null;
  const file = await first(c, `SELECT f.filename,f.mime,f.declared_size,i.id AS input_id,i.intake_task_id,i.legacy_task_id,
      e.rowid AS event_order,e.received_at,i.epoch,f.file_index
    FROM context_input_files f JOIN context_inputs i ON i.id=f.input_id
    JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
    WHERE (e.rowid=? AND f.file_index=? AND i.owner_openid=?) AND e.received_at<=?`,
  [Number(match[1]), Number(match[2]), fence.ownerOpenid, fence.receivedAt]);
  return file ? { id: materialId, inputId: file.input_id, eventOrder: file.event_order, receivedAt: file.received_at,
    epoch: file.epoch, sourceTaskId: file.intake_task_id || file.legacy_task_id || null, fileIndex: file.file_index,
    filename: file.filename, mime: file.mime, declaredSize: file.declared_size } : null;
}

/** Host-only scoped material lookup; never serialize this return value into a model prompt. */
export async function resolveInputMaterial(c, task, materialId) {
  const metadata = await contextInputMaterialMetadata(c, task, materialId);
  if (!metadata || !await scopedTask(c, task, true)) return null;
  const file = await first(c, `SELECT f.source_url,f.legacy_task_id,f.legacy_file_index FROM context_input_files f
    JOIN context_inputs i ON i.id=f.input_id WHERE (f.input_id=? AND f.file_index=?) AND i.owner_openid=?`,
  [metadata.inputId, metadata.fileIndex, task.owner_openid]);
  if (!file) return null;
  if (file.legacy_task_id != null) {
    const legacy = await first(c, `SELECT f.source_url,f.openai_file_id,f.actual_size,f.expires_at FROM input_files f
      JOIN tasks t ON t.id=f.task_id WHERE f.task_id=? AND f.file_index=? AND t.owner_openid=?`,
    [file.legacy_task_id, file.legacy_file_index, task.owner_openid]);
    return legacy ? { ...metadata, sourceUrl: legacy.source_url, uploadedFileId: legacy.openai_file_id,
      actualSize: legacy.actual_size, expiresAt: legacy.expires_at } : null;
  }
  return { ...metadata, sourceUrl: file.source_url };
}

const validIdentity = value => typeof value === 'string' && /^[A-Za-z0-9:_-]{1,200}$/.test(value);
const validCursor = value => Number.isSafeInteger(value) && value >= 0;
const batchValue = row => row ? ({ batchKey: row.id, taskId: row.task_id, worksetId: row.workset_id,
  nativeSessionId: row.native_session_id, nativeTurnId: row.native_turn_id, completionTurnId: row.completion_turn_id,
  fromCursor: row.from_cursor, throughCursor: row.through_cursor, expectedSubmittedCursor: row.expected_submitted_cursor,
  expectedConsumedCursor: row.expected_consumed_cursor, inputIds: JSON.parse(row.input_ids_json), inputDigest: row.input_digest, state: row.state }) : null;
const batchScope = `SELECT b.* FROM context_input_batches b WHERE b.id=? AND b.task_id=? AND b.owner_openid=? AND b.epoch=?`;

/** Idempotent reservation only. Native's separate planned->submitting CAS owns the one POST. */
export async function claimNativeInputBatch(c, task, options) {
  const { batchKey, nativeSessionId, throughCursor, expectedConsumedCursor } = options;
  const fromCursor = options.fromCursor ?? options.expectedSubmittedCursor;
  const expectedSubmittedCursor = options.expectedSubmittedCursor ?? fromCursor;
  if (!validIdentity(batchKey) || !validIdentity(nativeSessionId) || ![fromCursor, throughCursor, expectedSubmittedCursor, expectedConsumedCursor].every(validCursor)
    || fromCursor !== expectedSubmittedCursor || throughCursor <= fromCursor || expectedConsumedCursor > fromCursor) fail('context_input_batch_invalid');
  const current = await scopedTask(c, task, true);
  if (!current || current.context_version !== 2 || !current.context_workset_id) return null;
  const existing = await first(c, 'SELECT * FROM context_input_batches WHERE id=?', [batchKey]);
  if (existing) {
    if (existing.task_id !== task.id || existing.owner_openid !== task.owner_openid || existing.epoch !== task.epoch
      || existing.workset_id !== current.context_workset_id || existing.native_session_id !== nativeSessionId
      || existing.from_cursor !== fromCursor || existing.through_cursor !== throughCursor) fail('context_input_batch_conflict');
    if (existing.state !== 'claimed') return null;
    const held = await first(c, `SELECT id FROM context_worksets WHERE (id=? AND owner_openid=? AND epoch=?)
      AND (current_task_id=? AND closed_at IS NULL AND submitted_cursor=? AND consumed_cursor<=?)`,
    [existing.workset_id, task.owner_openid, task.epoch, task.id, fromCursor, fromCursor]);
    return held ? batchValue(existing) : null;
  }
  const bundle = await taskInputBundle(c, current, { afterCursor: fromCursor, maxInputs: 64, includeThread: false });
  const inputs = bundle?.inputs.filter(input => input.cursor <= throughCursor) || [];
  if (!bundle || bundle.acceptedCursor < throughCursor || inputs.length !== throughCursor - fromCursor
    || inputs.some((input, index) => input.cursor !== fromCursor + index + 1)) fail('context_input_gap');
  const inputIds = inputs.map(input => input.id), inputDigest = digest(inputs), now = c.now();
  const saved = await first(c, `INSERT OR IGNORE INTO context_input_batches
    (id,task_id,workset_id,owner_openid,epoch,native_session_id,from_cursor,through_cursor,
      expected_submitted_cursor,expected_consumed_cursor,input_ids_json,input_digest,state,created_at,updated_at)
    SELECT ?,t.id,w.id,t.owner_openid,t.epoch,?,?,?,?,?,? ,?,'claimed',?,?
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN context_worksets w ON w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    WHERE (t.id=? AND t.owner_openid=? AND t.epoch=?) AND (t.active=1 AND t.cancel_requested=0 AND t.context_version=2)
      AND (t.lease_token=? AND t.lease_until>? AND s.epoch=t.epoch AND s.halted=0)
      AND (w.current_task_id=t.id AND w.closed_at IS NULL AND w.submitted_cursor=? AND w.consumed_cursor=? AND w.accepted_cursor>=?)
      AND NOT EXISTS(SELECT 1 FROM context_input_batches b WHERE b.workset_id=w.id AND b.state IN ('claimed','submission_unknown')) RETURNING *`,
  [batchKey, nativeSessionId, fromCursor, throughCursor, expectedSubmittedCursor, expectedConsumedCursor, JSON.stringify(inputIds), inputDigest, now, now,
    task.id, task.owner_openid, task.epoch, task.lease_token, now, expectedSubmittedCursor, expectedConsumedCursor, throughCursor]);
  return batchValue(saved);
}

/** Called only after a real saved input marker identifies the native turn, or to retain an unknown POST. */
export async function markNativeInputSubmitted(c, task, { batchKey, nativeSessionId, nativeTurnId, submissionUnknown = false }) {
  const batch = await first(c, batchScope, [batchKey, task.id, task.owner_openid, task.epoch]);
  if (!batch || (nativeSessionId && nativeSessionId !== batch.native_session_id)) return false;
  if (submissionUnknown) {
    if (!['claimed', 'submission_unknown'].includes(batch.state)) return false;
    await prepared(c, `UPDATE context_input_batches SET state='submission_unknown',updated_at=?
      WHERE id=? AND task_id=? AND owner_openid=? AND epoch=? AND state='claimed'`,
    [c.now(), batch.id, task.id, task.owner_openid, task.epoch]).run();
    return true;
  }
  if (!validIdentity(nativeTurnId) || batch.native_turn_id && batch.native_turn_id !== nativeTurnId) return false;
  if (['submitted', 'consumed'].includes(batch.state)) return batch.native_turn_id === nativeTurnId;
  if (!['claimed', 'submission_unknown'].includes(batch.state)) return false;
  const current = await scopedTask(c, task, true);
  if (!current || current.context_workset_id !== batch.workset_id) {
    // A late known receipt remains evidence even after cancellation or lease loss.
    await prepared(c, `UPDATE context_input_batches SET native_turn_id=COALESCE(native_turn_id,?),updated_at=?
      WHERE id=? AND task_id=? AND owner_openid=? AND epoch=? AND state IN ('claimed','submission_unknown')`,
    [nativeTurnId, c.now(), batch.id, task.id, task.owner_openid, task.epoch]).run();
    return false;
  }
  const now = c.now();
  await c.db.batch([
    prepared(c, `UPDATE context_input_batches SET state='submitted',native_turn_id=?,updated_at=?
      WHERE (id=? AND task_id=? AND owner_openid=? AND epoch=?) AND state IN ('claimed','submission_unknown')
        AND EXISTS(SELECT 1 FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
          JOIN context_worksets w ON w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
          WHERE (t.id=? AND t.lease_token=? AND t.lease_until>?) AND (t.active=1 AND t.cancel_requested=0 AND s.epoch=t.epoch AND s.halted=0)
            AND (w.id=context_input_batches.workset_id AND w.current_task_id=t.id AND w.closed_at IS NULL AND w.submitted_cursor=context_input_batches.from_cursor))`,
    [nativeTurnId, now, batch.id, task.id, task.owner_openid, task.epoch, task.id, task.lease_token, now]),
    prepared(c, `UPDATE context_worksets SET submitted_cursor=?,updated_at=? WHERE (id=? AND owner_openid=? AND epoch=?)
      AND (current_task_id=? AND closed_at IS NULL AND submitted_cursor=?)
      AND EXISTS(SELECT 1 FROM context_input_batches b WHERE b.id=? AND b.workset_id=context_worksets.id
        AND b.state='submitted' AND b.native_turn_id=? AND b.through_cursor=?)`,
    [batch.through_cursor, now, batch.workset_id, task.owner_openid, task.epoch, task.id, batch.from_cursor, batch.id, nativeTurnId, batch.through_cursor]),
  ]);
  const saved = await first(c, 'SELECT state,native_turn_id FROM context_input_batches WHERE id=?', [batch.id]);
  return saved?.state === 'submitted' && saved.native_turn_id === nativeTurnId;
}

/** Terminal completion plus collected actual items is a trusted Native adapter assertion, never model arguments. */
export async function acknowledgeNativeInput(c, task, options) {
  const { batchKey, throughCursor, terminalStatus, itemsCollected } = options;
  const inputTurnId = options.inputTurnId || options.nativeTurnId;
  const completionTurnId = options.completionTurnId || inputTurnId;
  if (terminalStatus !== 'completed' || itemsCollected !== true || !validIdentity(inputTurnId) || !validIdentity(completionTurnId)) return false;
  const batch = await first(c, batchScope, [batchKey, task.id, task.owner_openid, task.epoch]);
  if (!batch || batch.through_cursor !== throughCursor || batch.native_turn_id !== inputTurnId
    || options.nativeSessionId && options.nativeSessionId !== batch.native_session_id) return false;
  if (batch.state === 'consumed') return batch.completion_turn_id === completionTurnId;
  if (batch.state !== 'submitted' || !await scopedTask(c, task, true)) return false;
  if (completionTurnId !== inputTurnId) {
    if (options.coverage?.sameSession !== true || options.coverage.inputThroughCursor !== batch.through_cursor
      || !validCursor(options.coverage.completionThroughCursor) || options.coverage.completionThroughCursor < batch.through_cursor) return false;
    const cover = await first(c, `SELECT id FROM context_input_batches WHERE (task_id=? AND workset_id=? AND owner_openid=? AND epoch=?)
      AND (native_session_id=? AND native_turn_id=? AND through_cursor>=? AND state IN ('submitted','consumed')) LIMIT 1`,
    [task.id, batch.workset_id, task.owner_openid, task.epoch, batch.native_session_id, completionTurnId, batch.through_cursor]);
    if (!cover) return false;
  }
  const now = c.now();
  await c.db.batch([
    prepared(c, `UPDATE context_worksets SET consumed_cursor=?,updated_at=? WHERE (id=? AND owner_openid=? AND epoch=?)
      AND (current_task_id=? AND closed_at IS NULL AND consumed_cursor=? AND submitted_cursor>=?)
      AND EXISTS(SELECT 1 FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
        WHERE (t.id=? AND t.context_workset_id=context_worksets.id AND t.lease_token=? AND t.lease_until>?)
          AND (t.active=1 AND t.cancel_requested=0 AND s.epoch=t.epoch AND s.halted=0))
      AND EXISTS(SELECT 1 FROM context_input_batches b WHERE b.id=? AND b.workset_id=context_worksets.id
        AND b.state='submitted' AND b.native_turn_id=? AND b.from_cursor=context_worksets.consumed_cursor)`,
    [throughCursor, now, batch.workset_id, task.owner_openid, task.epoch, task.id, batch.from_cursor, throughCursor,
      task.id, task.lease_token, now, batch.id, inputTurnId]),
    prepared(c, `UPDATE context_input_batches SET state='consumed',completion_turn_id=?,consumed_at=?,updated_at=?
      WHERE (id=? AND task_id=? AND owner_openid=? AND epoch=?) AND state='submitted'
        AND EXISTS(SELECT 1 FROM context_worksets w WHERE w.id=context_input_batches.workset_id
          AND w.current_task_id=? AND w.consumed_cursor=context_input_batches.through_cursor AND w.updated_at=?)`,
    [completionTurnId, now, now, batch.id, task.id, task.owner_openid, task.epoch, task.id, now]),
  ]);
  const saved = await first(c, 'SELECT state,completion_turn_id FROM context_input_batches WHERE id=?', [batch.id]);
  return saved?.state === 'consumed' && saved.completion_turn_id === completionTurnId;
}

function sqlAlias(value) {
  if (!['t', 'tasks'].includes(value)) throw new TypeError('invalid task SQL alias');
  return value;
}

function relatedPendingSql(task, inputFilter = '') {
  sqlAlias(task);
  return `EXISTS(SELECT 1 FROM context_inputs ci JOIN events ce ON ce.event_key=ci.event_key AND ce.owner_openid=ci.owner_openid
    JOIN events anchor ON anchor.event_key=${task}.event_key AND anchor.owner_openid=${task}.owner_openid
    WHERE (ci.owner_openid=${task}.owner_openid AND ci.epoch=${task}.epoch AND ci.intake_task_id IS NOT NULL)
      AND (ci.intake_task_id<>${task}.id AND ce.rowid>anchor.rowid) ${inputFilter || "AND ci.state='captured'"}
      AND (ci.actor_openid=anchor.actor_openid OR ci.reference_task_id=${task}.id
        OR (${task}.context_workset_id IS NOT NULL AND EXISTS(
          SELECT 1 FROM json_each(CASE WHEN json_valid(ci.reference_work_ids_json) THEN ci.reference_work_ids_json ELSE '[]' END) quoted
          WHERE quoted.value=${task}.context_workset_id))
        OR (${task}.context_workset_id IS NOT NULL AND EXISTS(
          SELECT 1 FROM context_workset_inputs wi JOIN context_inputs source ON source.id=wi.input_id
          WHERE wi.workset_id=${task}.context_workset_id AND source.intake_task_id=ci.reference_task_id))))`;
}

/** Current coverage alone can retain a result before classification. It cannot authorize sending. */
export function publicationCurrentSql(task = 't', cursorSql = null, { outcome = 'completed' } = {}) {
  sqlAlias(task);
  if (!['completed', 'failed', 'next_execution', 'stored'].includes(outcome)) throw new TypeError('invalid publication outcome');
  const cursor = cursorSql || `COALESCE(${task}.context_output_cursor,0)`;
  if (cursor !== '?' && cursor !== `COALESCE(${task}.context_output_cursor,0)`) throw new TypeError('invalid output cursor expression');
  if (outcome === 'next_execution') return `((${task}.cancel_requested=0 AND EXISTS(SELECT 1 FROM sessions ps
      WHERE ps.owner_openid=${task}.owner_openid AND ps.epoch=${task}.epoch AND ps.halted=0))
    AND EXISTS(SELECT 1 FROM context_worksets pw JOIN tasks successor
      ON successor.id=COALESCE(pw.next_task_id,CASE WHEN pw.current_task_id<>${task}.id THEN pw.current_task_id END)
      WHERE (pw.id=${task}.context_workset_id AND pw.owner_openid=${task}.owner_openid AND pw.epoch=${task}.epoch AND pw.closed_at IS NULL)
        AND (successor.owner_openid=${task}.owner_openid AND successor.epoch=${task}.epoch AND successor.context_workset_id=pw.id)
        AND (successor.id<>${task}.id AND successor.cancel_requested=0 AND successor.state IN ('waiting','queued','running','delegating'))))`;
  return `(((${task}.cancel_requested=0) AND EXISTS(SELECT 1 FROM sessions ps
      WHERE ps.owner_openid=${task}.owner_openid AND ps.epoch=${task}.epoch AND ps.halted=0))
    AND ((${task}.context_version<>2 AND ${task}.context_workset_id IS NULL)
      OR EXISTS(SELECT 1 FROM context_worksets pw WHERE (pw.id=${task}.context_workset_id AND pw.owner_openid=${task}.owner_openid AND pw.epoch=${task}.epoch)
        AND (pw.current_task_id=${task}.id AND pw.next_task_id IS NULL AND pw.closed_at IS NULL)
        AND (pw.accepted_cursor=${cursor}${outcome === 'completed' ? ` AND pw.consumed_cursor>=${cursor}`
          : outcome === 'stored' ? ` AND (${task}.state IN ('failed','incomplete','response_unknown','budget_mismatch') OR pw.consumed_cursor>=${cursor})` : ''}))))`;
}

/** Same-transaction finalization/sender predicate. Cursor SQL is a fixed server expression. */
export function publicationReadySql(task = 't', cursorSql = null, options = {}) {
  const current = publicationCurrentSql(task, cursorSql, options);
  return options.outcome === 'next_execution' ? current : `(${current} AND NOT ${relatedPendingSql(task)})`;
}

export function publicationGuard(task = 't', coveredCursor = 0, options = {}) {
  if (!validCursor(coveredCursor)) fail('context_input_fence_invalid');
  return { sql: publicationReadySql(task, '?', options), params: options.outcome === 'next_execution' ? []
    : options.outcome === 'failed' ? [coveredCursor] : [coveredCursor, coveredCursor] };
}

export async function publicationReady(c, task, consumedCursor = 0, options = {}) {
  const guard = publicationGuard('t', consumedCursor, options);
  return !!await first(c, `SELECT t.id FROM tasks t WHERE (t.id=? AND t.owner_openid=? AND t.epoch=?) AND ${guard.sql}`,
    [task.id, task.owner_openid, task.epoch, ...guard.params]);
}

export async function publicationState(c, task, consumedCursor = 0, options = {}) {
  // The four answers must describe a single point in time. A fresh approval
  // is still required in the write transaction and at the QQ sending boundary.
  const {params}=publicationGuard('t',consumedCursor,options);
  const row=await first(c,`SELECT w.accepted_cursor,w.submitted_cursor,w.consumed_cursor,
      successor.id AS next_id,
      CASE WHEN ${relatedPendingSql('t')} THEN 'pending_classification'
        WHEN ${publicationCurrentSql('t','?',options)} THEN 'ready'
        ELSE 'new_inputs' END AS reason
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch AND s.halted=0
    LEFT JOIN context_worksets w ON w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    LEFT JOIN tasks successor ON successor.id=COALESCE(w.next_task_id,CASE WHEN w.current_task_id<>t.id THEN w.current_task_id END)
      AND successor.owner_openid=t.owner_openid AND successor.epoch=t.epoch AND successor.context_workset_id=w.id
      AND successor.cancel_requested=0 AND successor.state IN ('waiting','queued','running','delegating')
    WHERE t.id=? AND t.owner_openid=? AND t.epoch=? AND t.cancel_requested=0`,
    [...params,task.id,task.owner_openid,task.epoch]);
  if(!row)return {ready:false,reason:'scope_changed',nextTaskId:null};
  const reason=row.next_id?'next_execution':row.reason;
  const state={ready:reason==='ready',reason,nextTaskId:row.next_id??null,acceptedCursor:row.accepted_cursor??0};
  if(reason!=='pending_classification'){
    state.submittedCursor=row.submitted_cursor??0;
    state.consumedCursor=row.consumed_cursor??0;
  }
  return state;
}

/** Call after any classification terminal outcome, not just a merge, to wake held parents. */
export async function classificationAffectedTasks(c, inputId) {
  return (await affectedTasksStatement(c,inputId).all()).results.map(row=>row.id);
}

function affectedTasksStatement(c,inputId){
  return prepared(c, `SELECT t.id FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    WHERE (t.active=1 AND t.cancel_requested=0 AND t.context_version=2 AND s.epoch=t.epoch AND s.halted=0)
      AND ${relatedPendingSql('t', 'AND ci.id=?')}`, [inputId]);
}

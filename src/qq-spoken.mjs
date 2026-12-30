import { first, stmt, RemoteError } from './state.mjs';
import { transcribeQQ } from './qq-transcribe.mjs';
import { spokenMessage } from './files.mjs';

const fail = code => { throw new RemoteError(code); };
const record = transcription => JSON.stringify([{ content_type: 'voice', transcription }]);
const submitted = record('submitted');

// Recheck the original QQ event, session and queue lease before download,
// before the one billable POST and before accepting its text.
const scope = `i.intake_task_id=? AND i.source_kind='qq' AND i.state='captured' AND i.input_error IS NULL
  AND i.actor_openid=i.owner_openid AND i.id='ctx:'||i.event_key
  AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id
    AND (f.file_index>=3 OR f.mime NOT IN ('image/jpeg','image/png','image/gif','image/webp') OR
      NOT EXISTS(SELECT 1 FROM input_files z WHERE z.task_id=i.intake_task_id AND z.file_index=f.file_index
        AND f.legacy_task_id=z.task_id AND f.legacy_file_index=z.file_index
        AND z.mime=f.mime AND z.filename=f.filename AND z.source_url=f.source_url AND z.declared_size IS f.declared_size)))
  AND EXISTS(SELECT 1 FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    JOIN sessions s ON s.id=1 AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch
    WHERE t.id=i.intake_task_id AND t.event_key=i.event_key AND t.owner_openid=i.owner_openid AND t.epoch=i.epoch
      AND t.context_version=2 AND t.state='deciding' AND t.active=0 AND t.cancel_requested=0
      AND t.lease_token=? AND t.lease_until>? AND s.halted=0 AND s.kind='private' AND s.target_id=s.owner_openid
      AND e.conversation_kind='private' AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid
      AND e.processed=1 AND e.proactive=0 AND e.received_at=t.created_at AND e.reply_deadline>?
      AND e.event_key='c2c:'||s.owner_openid||':'||e.msg_id
      AND NOT EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=t.id))`;

export async function acceptSpokenInput(c, task, headers) {
  if (c.env.ADMIN_ONLY !== '1' || c.env.CONTEXT_RUNTIME_VERSION !== '2' || !task.id.startsWith('qqasr-'))
    fail('voice_unavailable');
  const args = () => [task.id, task.lease_token, c.now(), c.now()];
  const input = await first(c, `SELECT i.raw_attachments_json AS audio,i.user_text,
    EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id) AS images FROM context_inputs i WHERE ${scope}`, args());
  if (!input) fail('voice_claim_lost');
  if (input.images && !c.modelMode) fail('voice_unavailable');
  const partial = c.modelMode && (input.images || input.user_text.trim());
  if ([record('openai'),record('qq'),record('deepseek')].includes(input.audio)) return;
  if (partial && input.audio === record('unavailable')) return;
  if (!partial && input.audio === submitted) fail('voice_transcription_unknown');
  const sources = JSON.parse(input.audio);
  const voice = sources?.[0];
  if (!Array.isArray(sources) || sources.length !== 1 || voice?.content_type !== 'voice'
    || (voice.transcription !== 'pending' && input.audio !== submitted)) fail('voice_unavailable');
  const wav = voice.voice_wav_url;
  let claimed = false;
  const claim = async () => claimed = !!await first(c, `UPDATE context_inputs AS i SET raw_attachments_json=?
    WHERE ${scope} AND i.raw_attachments_json=? RETURNING id`, [submitted, ...args(), input.audio]);
  let spoken, done;
  try {
    if (input.audio === submitted) fail('voice_transcription_unknown');
    const text = wav ? await transcribeQQ(c, wav, headers, claim) : voice.asr_refer_text;
    spoken = spokenMessage(input.user_text, text);
    done = record(wav ? ['deepseek','mixed'].includes(c.modelMode) ? 'deepseek' : 'openai' : 'qq');
  } catch (error) {
    // A failed or indeterminate transcription cannot erase other inputs or
    // be submitted twice. A lost lease still stops the entire transaction.
    if (!partial || error.code === 'voice_claim_lost') throw error;
    spoken = input.user_text;
    done = record('unavailable');
  }
  const saved = `EXISTS(SELECT 1 FROM context_inputs i WHERE ${scope} AND i.raw_attachments_json=? AND i.user_text=?)`;
  const [changed] = await c.db.batch([
    stmt(c, `UPDATE context_inputs AS i SET user_text=?,raw_attachments_json=?
      WHERE ${scope} AND i.raw_attachments_json=? AND i.user_text=? RETURNING id`,
    [spoken, done, ...args(), claimed ? submitted : input.audio, input.user_text]),
    stmt(c, `UPDATE tasks SET input_text=? WHERE id=? AND ${saved}`, [spoken, task.id, ...args(), done, spoken]),
    stmt(c, `UPDATE chat_events SET user_text=? WHERE event_key=? AND owner_openid=? AND epoch=? AND kind='user' AND ${saved}`,
    [spoken, task.event_key, task.owner_openid, task.epoch, ...args(), done, spoken]),
  ]);
  if (!changed.results?.length) fail('voice_claim_lost');
}

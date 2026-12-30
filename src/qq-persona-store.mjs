// One scope proof for recent context, archival reads and post-delivery writes.
// A valid index entry cannot widen the original visibility of an exchange.
import {createHash} from 'node:crypto';
import {latestLimits,readTurn,deferring,hiddenByLimit,reportedSpeech,romanticText,contactLimit,declinesMemory} from './qq-boundaries.mjs';
import {asksToReconsider,asksForAnswerAgain,answerReaction} from './qq-speech.mjs';
import {filterProposal,supportedRelationship} from './qq-continuity.mjs';
import {MAX_ARCHIVE,deliveredChange,lastingChange,idOf,ownStop,DAY} from './qq-self.mjs';
import {LIFE_LIMIT, LIFE_DAYS, ARCHIVE_LIMIT, reviewsHistory, lifeEnabled, recordableLine, groundedChange, cleanUtterance, validChange, visibleIds, lasting, shownWorks, revoked} from './qq-life.mjs';
import {markLoreNotified} from './nihilux-memory.mjs';
import {confirmDeliveredStance} from './nihilux-stance.mjs';
import {speakerReceipts,materialReceipts,browseReceipts,isActorHash,hostedReceipt,DIALOGUE_HASH,UNIFIED_SPEAKER_2765,UNIFIED_SPEAKER_2764,UNIFIED_SPEAKER_2763,UNIFIED_SPEAKER_2762,UNIFIED_SPEAKER_2761,BROWSE_2760,TEXT_REPLY_HASH,REPLY_HASH,READING_HASH,PREVIOUS_CHAT_HASH,CHAT_250,REPLY_250,CHAT_254,REPLY_254,
  CHAT_259,CHAT_2511,CHAT_262,CREATE_262,CHAT_2610,CREATE_2610,CHAT_270,CREATE_270,CHAT_271,CREATE_271,REPLY_271,CHAT_273,CREATE_273,
  CHAT_274,CREATE_274,REPLY_274,CHAT_2713,CREATE_2713,REPLY_2713,CHAT_2715,CREATE_2715,CHAT_2716,CREATE_2716,REPLY_2716,CHAT_2717,CREATE_2717,REPLY_2717,
  CHAT_2720,CREATE_2720,CHAT_2738,CREATE_2738,REPLY_2738,CHAT_2754,CREATE_2754,REPLY_2754,retiredProfiles,DIRECT_TRANSPORT,isConversationHash,conversationReceipt,isWritableChat,CONVERSATION_HASH,CREATE_HASH,burstEvidence} from './qq-life-wire.mjs';

const archived54=p=>p===CHAT_2754||p===CREATE_2754;
const creationProfiles=[CREATE_2754,CREATE_HASH,CREATE_262,CREATE_2610,CREATE_270,CREATE_271,CREATE_273,CREATE_274,CREATE_2713,CREATE_2715,CREATE_2716,CREATE_2717,CREATE_2720,CREATE_2738];
const replyProfiles=[...speakerReceipts,UNIFIED_SPEAKER_2765,UNIFIED_SPEAKER_2764,UNIFIED_SPEAKER_2763,UNIFIED_SPEAKER_2762,UNIFIED_SPEAKER_2761,REPLY_2754,REPLY_HASH,REPLY_250,REPLY_254,REPLY_271,REPLY_274,REPLY_2713,REPLY_2716,REPLY_2717,REPLY_2738];
const reflectionProfile=profile=>archived54(profile)||isWritableChat(profile)||profile===CHAT_2738||profile===CREATE_2738;
const voluntaryProfile=profile=>reflectionProfile(profile)||profile===CHAT_2720||profile===CREATE_2720;
const acknowledged=row=>row.before_speech==='formed'||row.before_speech==='selected'&&voluntaryProfile(row.profile);
const practiceProfile=profile=>voluntaryProfile(profile)||profile===CHAT_2716||profile===CREATE_2716||profile===CHAT_2717||profile===CREATE_2717;
const formedProfile=profile=>practiceProfile(profile)||profile===CHAT_2715||profile===CREATE_2715;
const hasViewContract=profile=>formedProfile(profile)||profile===CHAT_274||profile===CREATE_274||profile===CHAT_2713||profile===CREATE_2713;
const deliveredProfiles=[...creationProfiles,...replyProfiles,CHAT_2754,CONVERSATION_HASH,PREVIOUS_CHAT_HASH,CHAT_250,CHAT_254,
  CHAT_259,CHAT_2511,CHAT_262,CHAT_2610,CHAT_270,CHAT_271,CHAT_273,CHAT_274,CHAT_2713,CHAT_2715,CHAT_2716,CHAT_2717,CHAT_2720,CHAT_2738];
// Disabling the actor before a callback must not promote a read-only
// profile or a rejected speaker record into the legacy memory log.
const readOnlyReceipts=new Set([...retiredProfiles,...speakerReceipts,...materialReceipts,...browseReceipts,
  BROWSE_2760,REPLY_HASH,TEXT_REPLY_HASH,READING_HASH]);
const noLegacyWrite=JSON.stringify([...readOnlyReceipts]);

export function receiptFor(alias) {
  if (!['ap','p'].includes(alias)) throw new TypeError('invalid classifier alias');
  const id = alias + '.response_id';
  return `((${id}='local:'||${alias}.task_id AND ${alias}.schema_version=2 AND ${alias}.state='decided'
      AND ${alias}.should_reply=1 AND ${alias}.settled=1 AND ${alias}.budget_micros=0
      AND json_extract(CASE WHEN json_valid(${alias}.request_json) THEN ${alias}.request_json END,'$.kind')='private-local-v1'
      AND json_extract(CASE WHEN json_valid(${alias}.decision_json) THEN ${alias}.decision_json END,
        '$.relation','$.target_work_id','$.related_input_ids')='["new_task",null,[]]')
    OR (${id} GLOB 'resp_*' AND length(${id}) BETWEEN 6 AND 245 AND ${id} NOT GLOB '*[^A-Za-z0-9_-]*')
    OR (${id} GLOB 'decisions:?*' AND length(${id}) BETWEEN 11 AND 170 AND substr(${id},11) NOT GLOB '*[^A-Za-z0-9_-]*'
      AND ${alias}.schema_version=2 AND ${alias}.state='decided' AND ${alias}.should_reply=1
      AND json_extract(CASE WHEN json_valid(${alias}.request_json) THEN ${alias}.request_json END,'$.kind')='decisions-v1'
      AND json_extract(CASE WHEN json_valid(${alias}.decision_json) THEN ${alias}.decision_json END,'$.relation')='new_task'))`;
}
const previousSnapshot = `json_extract(CASE WHEN json_valid(ap.request_json) THEN ap.request_json END,'$.input[0].content')`;
const sourceColumns = `SELECT a.id,a.event_key,a.intake_task_id,a.owner_openid,a.epoch,a.actor_openid,a.captured_at,a.classified_at,a.user_text,
        (a.source_kind='qq' AND a.state='classified' AND a.input_error IS NULL AND a.actor_openid=a.owner_openid
          AND a.raw_attachments_json='[]' AND a.reference_json IS NULL AND a.reference_task_id IS NULL
          AND a.reference_work_ids_json='[]' AND length(a.user_text) BETWEEN 1 AND 240) AS plain`;
// The wider shape is only used by the signed direct-chat proof, never by
// the older single-utterance fact extractor or unverified history snippets.
function verifyExchange(allBubbles=false,quoted=false){
  return `
    LEFT JOIN events v ON v.event_key=h.event_key AND v.owner_openid=h.owner_openid AND v.rowid<e.rowid
      AND v.received_at=h.captured_at AND v.processed=1 AND v.proactive=0 AND v.conversation_kind='private'
      AND v.actor_openid=h.owner_openid AND v.target_id=h.owner_openid AND v.event_key='c2c:'||v.target_id||':'||v.msg_id
    LEFT JOIN tasks t ON h.plain AND t.id=h.intake_task_id AND t.event_key=v.event_key AND t.owner_openid=h.owner_openid
      AND t.epoch=h.epoch AND t.state='completed' AND t.active=0 AND t.cancel_requested=0
      AND t.context_version=2 AND t.context_output_cursor BETWEEN 1 AND ${allBubbles ? 6 : 1}
      AND EXISTS(SELECT 1 FROM context_worksets sw JOIN context_workset_inputs si ON si.workset_id=sw.id
        WHERE sw.id=t.context_workset_id AND sw.owner_openid=h.owner_openid AND sw.epoch=h.epoch
          AND sw.creator_actor_openid=h.owner_openid AND sw.created_input_id=h.id AND sw.current_task_id=t.id
          AND sw.next_task_id IS NULL AND sw.closed_at IS NULL AND sw.consumed_cursor=t.context_output_cursor AND sw.accepted_cursor=t.context_output_cursor
          AND si.cursor=1 AND si.relation='new_task' AND si.input_id=h.id AND si.accepted_by_input_id=h.id)
      AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=h.id)
      AND NOT EXISTS(SELECT 1 FROM generated_files g WHERE g.task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM agent_context_function_calls f WHERE f.task_id=t.id)
    LEFT JOIN proactive_runs ap ON ap.task_id=t.id AND ap.owner_openid=h.owner_openid AND ap.epoch=h.epoch
      AND ap.state='decided' AND ap.should_reply=1 AND ap.schema_version=2 AND ap.accepted_at=h.classified_at
      AND ap.accepted_at>=ap.created_at AND ap.created_at>=h.captured_at AND ${receiptFor('ap')}
      AND json_extract(CASE WHEN json_valid(ap.decision_json) THEN ap.decision_json END,
        '$.reply_mode','$.relation','$.should_reply','$.related_input_ids','$.target_work_id')='[${quoted?'null':'"dialogue"'},"new_task",true,[],null]'
      AND json_extract(CASE WHEN json_valid(${previousSnapshot}) THEN ${previousSnapshot} END,
        '$.version','$.allowReplyMode','$.current.direct','$.current.id','$.current.actor','$.current.text',
        '$.current.referenceStatus','$.current.attachments','$.current.followups','$.input_error')
        =json_array(2,${quoted?'NULL':"json('true')"},json('true'),h.id,h.actor_openid,h.user_text,'${quoted?'resolved':'none'}',json('[]'),
          ${allBubbles ? `CASE WHEN t.context_output_cursor>1 AND ap.response_id='local:'||ap.task_id THEN
             json_extract(CASE WHEN json_valid(${previousSnapshot}) THEN ${previousSnapshot} END,'$.current.followups') END`:'NULL'},NULL)
    LEFT JOIN outbox o ON o.id='task:'||ap.task_id||':1' AND o.task_id=t.id AND o.event_key=v.event_key
      AND o.owner_openid=h.owner_openid AND o.msg_id=v.msg_id AND o.msg_seq=1 AND o.state='sent'
      AND EXISTS(SELECT 1 FROM outbox_pages op WHERE op.outbox_id=o.id AND op.task_id=t.id AND op.page=1)
      AND NOT EXISTS(SELECT 1 FROM outbox x WHERE x.owner_openid=h.owner_openid AND x.msg_id=v.msg_id AND x.msg_seq>1)
      AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM outbox_delivery x WHERE x.outbox_id=o.id AND (x.mode<>'passive' OR x.purpose<>'result'))
    LEFT JOIN chat_deliveries d ON d.outbox_id=o.id AND d.event_key=v.event_key AND d.source_task_id=t.id
      AND d.owner_openid=h.owner_openid AND d.epoch=h.epoch AND trim(d.message_id)<>'' AND length(d.content) BETWEEN 1 AND 240
      AND d.delivered_at BETWEEN ap.accepted_at AND e.received_at AND d.observed_event_order>=v.rowid AND d.observed_event_order<e.rowid`;

}
const verified=verifyExchange();
const verifiedDirect=verifyExchange(true);
const verifiedReply=verifyExchange(false,true);
// This variant can only read a QQ reply as an exchange. It never qualifies
// the message to create a mark, change another speaker's belief or run tools.
const quotedColumns=`SELECT a.id,a.event_key,a.intake_task_id,a.owner_openid,a.epoch,a.actor_openid,a.captured_at,
        a.classified_at,a.user_text,a.reference_task_id,a.reference_json,
        (a.source_kind='qq' AND a.state='classified' AND a.input_error IS NULL AND a.actor_openid=a.owner_openid
          AND a.raw_attachments_json='[]' AND a.reference_json IS NOT NULL AND a.reference_task_id IS NOT NULL
          AND a.id='ctx:'||a.event_key AND trim(a.raw_text)=a.user_text AND length(a.user_text) BETWEEN 1 AND 240) AS plain`;

function conversationRows(life) {
  return `CASE WHEN p.task_id IS NOT NULL AND i.raw_attachments_json='[]' AND i.captured_at=e.received_at
    AND EXISTS(SELECT 1 FROM context_worksets cw WHERE cw.id=w.workset_id AND cw.owner_openid=i.owner_openid
      AND cw.epoch=i.epoch AND cw.creator_actor_openid=i.owner_openid AND cw.created_input_id=i.id
      AND cw.current_task_id=p.task_id AND cw.next_task_id IS NULL AND cw.closed_at IS NULL
      AND cw.accepted_cursor BETWEEN 1 AND 32 AND cw.submitted_cursor=0)
    AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id)
    AND json_extract(CASE WHEN json_valid(p.decision_json) THEN p.decision_json END,'$.reply_mode')='dialogue'
    ${life ? '' : `AND json_extract(CASE WHEN json_valid(p.decision_json) THEN p.decision_json END,'$.chat_action')
      IN ('free','lead','choose','feelings','repair','care','close')
    AND NOT (trim(i.user_text,' 。！!~～…') IN ('早安','晚安','再见','拜拜','回头见','先走了','不聊了','在吗','嗯','哦','睡了') AND w.cursor=1 AND NOT EXISTS(SELECT 1 FROM context_workset_inputs more WHERE more.workset_id=w.workset_id AND more.cursor>1))`}
  THEN (SELECT json_group_array(json_array(v.rowid,h.captured_at,d.observed_event_order,d.delivered_at,
      CASE WHEN d.outbox_id IS NOT NULL ${life ? 'AND o.content=d.content AND t.output_text=d.content AND t.input_text=h.user_text' : ''} THEN h.user_text END,d.content))
    FROM (${sourceColumns}
      FROM context_inputs a WHERE a.owner_openid=i.owner_openid AND a.epoch=i.epoch AND a.event_key<>i.event_key
        AND a.captured_at BETWEEN e.received_at-14*86400000 AND e.received_at
      ORDER BY a.captured_at DESC,a.rowid DESC LIMIT 20) h
    ${verified})
  END AS thread_rows,`;
}
export const threadRows = conversationRows(false);
export const actorRows = conversationRows(true);

const enabled = c=>c.env.ADMIN_ONLY==='1' && c.env.CONTEXT_RUNTIME_VERSION==='2' && c.env.QQ_PERSONA_LOG==='1';
const rows=async(c,sql,args)=>(await c.db.prepare(sql).bind(...args).all()).results || [];
const stamp=row=>createHash('sha256').update(JSON.stringify([row.owner_openid,row.epoch,row.event_order,
  row.captured_at,row.delivered_at,row.observed_event_order,row.outbox_id,row.message_id,row.user_text,row.content])).digest('hex');
const fields=`v.rowid AS event_order,h.captured_at,d.observed_event_order,d.delivered_at,
  d.owner_openid,d.epoch,d.outbox_id,d.message_id,CASE WHEN d.outbox_id IS NOT NULL THEN h.user_text END AS user_text,d.content`;
const session=`s.id=1 AND s.kind='private' AND s.halted=0 AND s.target_id=s.owner_openid`;

const deliveryLookup=life=>`SELECT ${fields}${life ? proofFields+firstProof : ''} FROM
    (${sourceColumns} FROM context_inputs a WHERE a.event_key=? AND a.owner_openid=? AND a.intake_task_id=?) h
    JOIN (SELECT observed_event_order+1 AS rowid,delivered_at AS received_at FROM chat_deliveries
      WHERE outbox_id=? AND message_id=?) e ON 1
    JOIN sessions s ON s.owner_openid=h.owner_openid AND s.epoch=h.epoch AND ${session}
    ${life ? verifiedDirect : verified}
    ${life ? proofJoins : ''}
    WHERE d.outbox_id=? AND d.message_id=? AND o.lease_token=? AND o.content=d.content`;
const deliveryArgs=(item,messageId)=>[item.event_key,item.owner_openid,item.task_id,item.id,messageId,item.id,messageId,item.lease_token];

// This runs after QQ and the receipt transaction have succeeded. A failure
// here must never make the sender retry an already delivered QQ message.
export async function projectDelivery(c,item,messageId) {
  const life=lifeEnabled(c);
  if ((!enabled(c) && !life) || !item?.task_id || item.id!=='task:'+item.task_id+':1' || item.msg_seq!==1 ||
      !item.event_key?.startsWith('c2c:') || !messageId || !item.owner_openid || !item.lease_token) return false;
  const [row]=await rows(c,deliveryLookup(life),deliveryArgs(item,messageId));
  if (!row || !Number.isSafeInteger(row.event_order) || row.event_order<1) return false;
  if(row.profile!=null&&!isActorHash(row.profile)&&!isConversationHash(row.profile)
      ||row.through>1&&!isWritableChat(row.profile))return false;
  if (life && (isActorHash(row.profile) || isConversationHash(row.profile))) return markLife(c,row,item,messageId);
  const change=deliveredChange(row.user_text,row.content);
  if (!enabled(c)) return false;
  if (!lastingChange(change)) return false;
  const json=JSON.stringify(change);
  if (json.length>1024) return false;
  // Compare the receipted payload again at commit. Duplicate callbacks can
  // only observe the first record. No counters, text copies or affinity scores.
  // Check the original run even when life projection or its joins are absent.
  const saved=await rows(c,`INSERT OR IGNORE INTO qq_persona_events_v1
    (owner_openid,epoch,event_order,outbox_id,delivered_at,source_digest,change_json)
    SELECT d.owner_openid,d.epoch,e.rowid,d.outbox_id,d.delivered_at,?,?
      FROM chat_deliveries d JOIN events e ON e.event_key=d.event_key AND e.owner_openid=d.owner_openid
      JOIN sessions s ON s.owner_openid=d.owner_openid AND s.epoch=d.epoch AND ${session}
      JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=d.owner_openid AND i.epoch=d.epoch
      JOIN outbox o ON o.id=d.outbox_id AND o.state='sent' AND o.lease_token=?
      WHERE d.outbox_id=? AND d.message_id=? AND d.delivered_at=? AND d.content=? AND d.source_task_id=?
        AND e.rowid=? AND i.user_text=? AND i.state='classified' AND d.epoch=? AND d.owner_openid=?
        AND NOT EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=d.source_task_id
          AND (json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.settings.instructionsHash')
            IN (SELECT value FROM json_each(?))
            OR (json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.transport')='${DIRECT_TRANSPORT}'
              AND COALESCE(json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,
                '$.settings.instructionsHash'),'') NOT IN (?,?,?))
            OR (json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.settings.instructionsHash') IN (?,?)
              AND json_extract(CASE WHEN json_valid(w.result_json) THEN w.result_json END,
                '$.dialogueAttempts[#-1].beforeSpeech') IS NOT 'formed')))
    RETURNING event_order`,[stamp(row),json,item.lease_token,item.id,messageId,row.delivered_at,row.content,item.task_id,
    row.event_order,row.user_text,row.epoch,row.owner_openid,noLegacyWrite,DIALOGUE_HASH,CREATE_HASH,CONVERSATION_HASH,CREATE_HASH,CONVERSATION_HASH]);
  return saved.length===1;
}

// Optional projection. Do not put telemetry, errors, identities, receipt IDs
// or authored interpretations into a model message.
export async function afterPrivateDelivery(c,item,messageId) {
  try {
    if (typeof c.canSpend==='function' && !c.canSpend({d1:2,reserve:1})) return false;
    let readOnly=false;
    // A receipt for the first message alone is not proof that the rest
    // arrived. Only the original allocation can close a pending report.
    if (item?.task_id && item.id?.startsWith('task:'+item.task_id+':') && item.owner_openid && messageId && c?.db) {
      try {
        const runRow = await c.db.prepare(
          `SELECT w.epoch,
             CASE WHEN w.state='finished' AND w.admitted=1 THEN
               json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.settings.instructionsHash')
             END AS profile,
             CASE WHEN json_array_length(CASE WHEN json_valid(w.baseline_json) THEN w.baseline_json END,'$.notifiedLoreIds')>0
               THEN CASE WHEN NOT EXISTS (
                 SELECT 1 FROM outbox x LEFT JOIN chat_deliveries r ON r.outbox_id=x.id AND r.epoch=t.epoch
                   AND r.owner_openid=t.owner_openid AND r.event_key=t.event_key AND r.source_task_id=t.id
                   AND r.content=x.content AND trim(r.message_id)<>''
                 WHERE x.owner_openid=o.owner_openid AND x.msg_id=o.msg_id AND x.task_id=t.id
                   AND substr(x.id,1,length(t.id)+6)='task:'||t.id||':'
                   AND (x.state<>'sent' OR r.outbox_id IS NULL OR x.msg_seq>o.msg_seq))
                 THEN w.baseline_json END
             END AS baseline_json
           FROM workspace_task_runs w
           JOIN tasks t ON t.id=w.task_id AND t.owner_openid=w.owner_openid AND t.epoch=w.epoch
           JOIN outbox o ON o.id=? AND o.task_id=t.id AND o.event_key=t.event_key AND o.owner_openid=t.owner_openid
           JOIN chat_deliveries d ON d.outbox_id=o.id AND d.epoch=t.epoch AND d.event_key=t.event_key
             AND d.owner_openid=t.owner_openid AND d.source_task_id=t.id AND d.message_id=? AND d.content=o.content
           WHERE w.task_id=? AND w.owner_openid=? AND t.state='completed' AND t.cancel_requested=0 AND o.state='sent'`
        ).bind(item.id,messageId,item.task_id,item.owner_openid).first();
        readOnly=readOnlyReceipts.has(runRow?.profile)&&!isActorHash(runRow.profile)&&!isConversationHash(runRow.profile);
        if (runRow?.baseline_json) {
          const parsed = JSON.parse(runRow.baseline_json);
          if (Array.isArray(parsed?.notifiedLoreIds) && parsed.notifiedLoreIds.length) {
            await markLoreNotified(c.db, c.ctx, item.owner_openid, runRow.epoch, parsed.notifiedLoreIds);
          }
        }
      } catch { /* post-delivery lore notification mark is best-effort */ }
      try {
        const stanceRow = await c.db.prepare(
          `SELECT l.epoch, d.delivered_at FROM nihilux_stance_ledger_v1 l
           JOIN tasks t ON t.id=l.task_id AND t.owner_openid=l.owner_openid AND t.epoch=l.epoch
           JOIN outbox o ON o.id=? AND o.task_id=t.id AND o.event_key=t.event_key AND o.owner_openid=t.owner_openid
           JOIN chat_deliveries d ON d.outbox_id=o.id AND d.epoch=t.epoch AND d.event_key=t.event_key
             AND d.owner_openid=t.owner_openid AND d.source_task_id=t.id AND d.message_id=? AND d.content=o.content
           WHERE l.task_id=? AND l.owner_openid=? AND l.delivered=0 AND t.state='completed' AND t.cancel_requested=0 AND o.state='sent'
             AND NOT EXISTS (
               SELECT 1 FROM outbox x LEFT JOIN chat_deliveries r ON r.outbox_id=x.id AND r.epoch=t.epoch
                 AND r.owner_openid=t.owner_openid AND r.event_key=t.event_key AND r.source_task_id=t.id
                 AND r.content=x.content AND trim(r.message_id)<>''
               WHERE x.owner_openid=o.owner_openid AND x.msg_id=o.msg_id AND x.task_id=t.id
                 AND substr(x.id,1,length(t.id)+6)='task:'||t.id||':'
                 AND (x.state<>'sent' OR r.outbox_id IS NULL))`
        ).bind(item.id,messageId,item.task_id,item.owner_openid).first();
        if (stanceRow && Number.isSafeInteger(stanceRow.epoch)) {
          await confirmDeliveredStance(c.db, {
            taskId: item.task_id,
            ownerOpenid: item.owner_openid,
            epoch: stanceRow.epoch,
            deliveredAt: Number.isSafeInteger(stanceRow.delivered_at) ? stanceRow.delivered_at : c.now()
          });
        }
      } catch { /* post-delivery stance confirmation is best-effort */ }
    }
    // A public speaker receipt cannot authorize writes to either historical
    // personality log. Its delivery and notification still count above.
    // Unknown profiles and missing proofs use the original verification.
    if(readOnly)return false;
    return await projectDelivery(c,item,messageId);
  }
  catch {console.warn(JSON.stringify({code:'qq_persona_index_skipped'}));return false;}
}

// Fetch a bounded set of older changes by primary key. The digest is only
// an integrity check. The live joins, receipt and owner/epoch are mandatory.
function archiveStatement(c,task,current,limitId) {
  return c.db.prepare(`SELECT ${fields},h.saved_order,h.saved_digest,h.saved_change,h.saved_outbox
    FROM (${sourceColumns},q.event_order AS saved_order,q.source_digest AS saved_digest,
      q.change_json AS saved_change,q.outbox_id AS saved_outbox
      FROM qq_persona_events_v1 q
      LEFT JOIN events x ON x.rowid=q.event_order AND x.owner_openid=q.owner_openid
      LEFT JOIN context_inputs a ON a.event_key=x.event_key AND a.owner_openid=q.owner_openid AND a.epoch=q.epoch
      WHERE q.owner_openid=? AND q.epoch=? AND q.event_order<? ORDER BY q.event_order DESC LIMIT ?) h
    JOIN events e ON e.event_key=? AND e.rowid=? AND e.received_at=? AND e.owner_openid=?
      AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
      AND e.actor_openid=e.owner_openid AND e.target_id=e.owner_openid
    JOIN sessions s ON s.owner_openid=e.owner_openid AND s.epoch=? AND ${session}
    ${verified}
    ORDER BY h.saved_order DESC`).bind(
    task.owner_openid,task.epoch,limitId,MAX_ARCHIVE,current.event_key,current.event_order,
      current.received_at,task.owner_openid,task.epoch);
}
function decodeArchive(records,task,limitId) {
  const result=[];
  let next=limitId;
  for(const row of records) {
    if (!row.outbox_id || row.saved_order!==row.event_order || row.owner_openid!==task.owner_openid || row.epoch!==task.epoch ||
        row.saved_outbox!==row.outbox_id || !Number.isSafeInteger(row.event_order) || row.event_order>=next ||
        row.observed_event_order>=next || row.saved_digest!==stamp(row)) break;
    const change=deliveredChange(row.user_text,row.content);
    if (change.barrier || row.saved_change!==JSON.stringify(change)) break;
    result.push({sourceId:'event:'+row.event_order,receivedAt:row.captured_at,deliveredAt:row.delivered_at,
      userExcerpt:row.user_text,assistantExcerpt:row.content,archived:true,change});
    next=row.event_order;
  }
  return result.reverse();
}
// Run the optional lookup in the same D1 round trip as the required file
// check. A missing index has no effect on attachments or normal task delivery.
export async function filesAndHistory(c,task,current,history,files,actor=false) {
  if (actor && lifeEnabled(c) && files && current?.event_key===task.event_key
      && Number.isSafeInteger(current.event_order) && current.event_order>0) {
    try {
      const [material,marks,limit]=await c.db.batch([files,lifeStatement(c,task,current),withdrawal(c,task,current)]);
      const limits=latestLimits(limit.results?.[0],current.received_at,current.event_order);
      const withhold=limits?.withhold;
      if (!Array.isArray(material.results)||!Array.isArray(marks.results)||!Number.isSafeInteger(withhold)) throw new TypeError('missing result');
      return {allFiles:material.results,older:[],withhold,limits,
        lifeEvents:decodeLife(marks.results,task,current,c.env.OPENAI_PROJECT_ID,limits)};
    } catch {console.warn(JSON.stringify({code:'qq_life_index_unavailable'}));}
  }
  const limitId=history?.length ? Number(history[0]?.sourceId?.slice(6)) : current?.event_order;
  if (enabled(c) && history && !history.some(row=>!row) && current.event_key===task.event_key
      && Number.isSafeInteger(limitId) && limitId>1) {
    try {
      const [material,archive]=await c.db.batch([files,archiveStatement(c,task,current,limitId)]);
      if (!Array.isArray(material.results)||!Array.isArray(archive.results)) throw new TypeError('missing result');
      return {allFiles:material.results,older:decodeArchive(archive.results,task,limitId)};
    } catch {console.warn(JSON.stringify({code:'qq_persona_history_unavailable'}));}
  }
  return {allFiles:files?(await files.all()).results||[]:[],older:[]};
}

// The two independent durable sides of a change are the staged turn and
// the result actually released by the publication fence. Read them only
// through a consumed, single-turn private input with the live QQ proof.
const validResult=alias=>`CASE WHEN json_valid(${alias}.result_json) THEN ${alias}.result_json END`;
const final=validResult('l'), staged=validResult('u');
// For a short, uninterrupted burst re-read every actual message at delivery
// AND on retrieval. The signed input and the frozen local intake must match
// the same ordered words. A late supplement can be answered, never recorded.
const bubbleProof=`CASE WHEN t.context_output_cursor BETWEEN 2 AND 6 AND ap.response_id='local:'||ap.task_id
    THEN (SELECT json_group_array(json_array(pos,seq,words)) FROM (
        SELECT wi.cursor AS pos,y.rowid AS seq,u.user_text AS words
        FROM context_workset_inputs wi JOIN context_inputs u ON u.id=wi.input_id
          AND u.source_kind='qq' AND u.state='classified' AND u.input_error IS NULL
          AND u.epoch=h.epoch AND u.owner_openid=h.owner_openid AND u.actor_openid=h.owner_openid
          AND u.id='ctx:'||u.event_key AND u.reference_json IS NULL AND u.reference_task_id IS NULL
          AND u.reference_work_ids_json='[]' AND u.raw_attachments_json='[]'
          AND length(u.user_text) BETWEEN 1 AND 240 AND substr(trim(u.user_text),1,1)<>'/'
          AND NOT EXISTS(SELECT 1 FROM context_input_files ff WHERE ff.input_id=u.id)
        JOIN events y ON y.event_key=u.event_key AND y.owner_openid=h.owner_openid AND y.actor_openid=h.owner_openid
          AND y.target_id=h.owner_openid AND y.processed=1 AND y.proactive=0 AND y.conversation_kind='private'
          AND y.event_key='c2c:'||y.target_id||':'||y.msg_id AND y.received_at=u.captured_at
          AND y.received_at BETWEEN v.received_at AND ap.accepted_at AND y.rowid>v.rowid AND y.rowid<=d.observed_event_order
        JOIN tasks ft ON ft.id=u.intake_task_id AND ft.event_key=y.event_key AND ft.epoch=h.epoch AND ft.owner_openid=h.owner_openid
          AND ft.context_version=2 AND ft.context_workset_id=t.context_workset_id AND ft.active=0 AND ft.state='merged'
          AND ft.cancel_requested=0 AND ft.input_text=u.user_text AND ft.created_at=u.captured_at
        WHERE wi.workset_id=t.context_workset_id AND wi.relation='add_to_task' AND wi.accepted_by_input_id=h.id
          AND wi.cursor BETWEEN 2 AND t.context_output_cursor AND wi.accepted_at>=u.captured_at AND wi.accepted_at<=d.delivered_at
        ORDER BY wi.cursor
    )) END`;
const proofFields=`,t.context_output_cursor AS through,${bubbleProof} AS confirmed_bubbles,
    CASE WHEN t.context_output_cursor>1 THEN json_extract(CASE WHEN json_valid(${previousSnapshot}) THEN ${previousSnapshot} END,'$.current.followups') END AS seen_bubbles,
    json_extract(CASE WHEN json_valid(l.snapshot_json) THEN l.snapshot_json END,
      '$.settings.instructionsHash') AS profile,
    json_array_length(${final},'$.toolItems') AS final_tools,
    json_array_length(${staged},'$.toolItems') AS staged_tools,
    t.mode AS task_mode,json_type(CASE WHEN json_valid(l.snapshot_json) THEN l.snapshot_json END,
      '$.settings.webSearch') AS web_type,
    json_extract(${final},'$.qqLife') AS actor_change,
    json_extract(${staged},'$.qqActor.change') AS proposal,
    r.input_hash,r.input_json,r.marker,r.turn_id,l.workspace_id,l.project_id,t.context_finalize_token AS commit_token,
    l.task_id AS proof_task,
    CASE WHEN b.task_id IS NOT NULL AND b.active_batch_key IS NULL AND l.workspace_id IS NULL
      AND json_extract(CASE WHEN json_valid(l.snapshot_json) THEN l.snapshot_json END,
        '$.transport','$.throughCursor','$.settings.webSearch')=json_array('${DIRECT_TRANSPORT}',t.context_output_cursor,json('false'))
      AND json_extract(${final},'$.backend')='${DIRECT_TRANSPORT}'
      AND json_extract(${final},'$.dialogueAttempts[#-1].id')=l.turn_id
      AND json_type(${final},'$.dialogueAttempts[#-1].error')='null'
      AND json_extract(${final},'$.qqActor.dropped') IS NULL
      THEN l.input_json END AS direct_input,
    CASE WHEN l.workspace_id IS NULL THEN l.baseline_json END AS direct_receipt,
    json_extract(CASE WHEN json_valid(l.snapshot_json) THEN l.snapshot_json END,'$.settings.model') AS model_name,
    json_extract(${final},'$.dialogueAttempts[#-1].provider') AS vendor,
    json_extract(${final},'$.dialogueAttempts[#-1].beforeSpeech') AS before_speech,
    l.submission_key AS direct_hash,l.turn_id AS direct_id`;
const proofJoins=`
    LEFT JOIN workspace_task_runs l ON l.task_id=t.id AND l.owner_openid=t.owner_openid AND l.epoch=t.epoch
      AND t.mode IN ('chat','search') AND t.input_text=h.user_text AND t.output_text=d.content AND o.content=d.content
      AND l.state='finished' AND l.admitted=1 AND l.cancel_sent=0 AND l.items_done=1 AND l.artifacts_done=1
      AND l.error_code IS NULL AND t.error_code IS NULL
      AND json_extract(${final},'$.context.finalizeToken')=t.context_finalize_token
      AND json_extract(${final},'$.context.worksetId')=t.context_workset_id
      AND json_extract(${final},'$.turnId')=l.turn_id AND json_extract(${final},'$.text')=d.content
      AND json_extract(${final},'$.status','$.turnStatus','$.context.version','$.context.consumedCursor',
          '$.context.submittedCursor','$.qqActor.version')=json_array('completed','completed',2,t.context_output_cursor,t.context_output_cursor,1)
    LEFT JOIN agent_context_runs b ON b.task_id=l.task_id AND b.workset_id=t.context_workset_id
      AND b.policy_version=2 AND b.submitted_cursor=t.context_output_cursor AND b.consumed_cursor=t.context_output_cursor
    LEFT JOIN agent_context_input_receipts r ON r.task_id=b.task_id AND r.workspace_id=l.workspace_id
      AND b.active_batch_key IS NULL AND r.batch_key=l.submission_key AND r.turn_id=l.turn_id AND r.state='consumed'
      AND r.from_cursor=0 AND r.through_cursor=1 AND r.error_code IS NULL
      AND EXISTS(SELECT 1 FROM context_input_batches j WHERE j.id=r.batch_key AND j.task_id=t.id
        AND j.owner_openid=h.owner_openid AND j.epoch=h.epoch AND j.workset_id=b.workset_id AND j.state='consumed'
        AND j.from_cursor=0 AND j.through_cursor=1 AND j.input_ids_json=json_array(h.id)
        AND j.native_turn_id=l.turn_id AND j.completion_turn_id=l.turn_id AND j.native_session_id=json_extract(${final},'$.sessionId'))
    LEFT JOIN agent_context_turns u ON u.task_id=r.task_id AND u.turn_id=r.turn_id
      AND u.session_id=json_extract(${final},'$.sessionId') AND u.status='completed' AND u.through_cursor=1
      AND json_extract(${staged},'$.text')=d.content AND json_extract(${staged},'$.turnId')=r.turn_id
      AND json_extract(${staged},'$.turnStatus','$.status','$.qqActor.version')='["completed","completed",1]'`;
const hashOf=s=>createHash('sha256').update(s).digest('hex');

const reansweredBefore=end=>`EXISTS(
  SELECT 1 FROM events ev NOT INDEXED
  CROSS JOIN context_inputs ci ON ci.id='ctx:'||ev.event_key AND ci.event_key=ev.event_key
    AND ci.owner_openid=ev.owner_openid AND ci.epoch=t.epoch
  CROSS JOIN workspace_task_runs wr ON wr.task_id=ci.intake_task_id AND wr.owner_openid=ev.owner_openid
    AND wr.epoch=ci.epoch AND wr.state='finished'
  WHERE ev.rowid BETWEEN v.rowid+1 AND v.rowid+5 AND ev.rowid<${end}
    AND ev.owner_openid=t.owner_openid AND ev.actor_openid=t.owner_openid
    AND ev.processed=1 AND ev.proactive=0 AND ev.conversation_kind='private'
    AND json_extract(CASE WHEN json_valid(wr.snapshot_json) THEN wr.snapshot_json END,'$.respondsTo')='event:'||v.rowid
)`;
// Only an explicit citation pays for another row. Pin its event by rowid
// inside the existing query. The feedback input can restrict the choice,
// never supply the words or the receipt of the prior answer.
const directFields=['event_order','observed_event_order','captured_at','delivered_at','owner_openid','epoch',
  'outbox_id','message_id','user_text','content','profile','web_type','workspace_id','project_id','proof_task',
  'commit_token','through','model_name','vendor','direct_input','direct_receipt','direct_hash','direct_id',
  'final_tools','before_speech'];
const firstFields=[...directFields,'saved_digest','saved_patch','challenged'];
const commitFields=[...directFields,'actor_change','first_reply','confirmed_bubbles','seen_bubbles'];
const firstProof=`,CASE WHEN json_type(${final},'$.qqLife.change.keep[0].said')='text' THEN (
  WITH citation(seq,owner,scope,until_order) AS (SELECT v.rowid,h.owner_openid,h.epoch,e.rowid)
  SELECT json_object(${firstFields.map(k=>"'"+k+"',"+k).join(',')},'actor_change',actor_change||'') FROM (
    SELECT ${fields}${proofFields},m.source_digest AS saved_digest,m.patch_digest AS saved_patch,
    (${reansweredBefore('h.until_order')} OR EXISTS(
      SELECT 1 FROM context_inputs ri INDEXED BY qq_reply_links_v1
      WHERE ri.owner_openid=t.owner_openid AND ri.epoch=t.epoch AND ri.reference_task_id=t.id
    )) AS challenged
    FROM (${sourceColumns},c.seq,c.until_order FROM citation c
      CROSS JOIN events x ON x.rowid=c.seq-1 AND x.owner_openid=c.owner
      CROSS JOIN context_inputs a ON a.event_key=x.event_key AND a.owner_openid=c.owner AND a.epoch=c.scope
      WHERE a.id='ctx:'||a.event_key AND a.user_text=trim(a.raw_text)) h
    JOIN events e ON e.rowid=h.seq
    ${verified}
    ${proofJoins}
    LEFT JOIN qq_life_marks_v1 m ON m.owner_openid=d.owner_openid AND m.epoch=d.epoch AND m.event_order=v.rowid
    WHERE d.observed_event_order=v.rowid AND v.received_at>=e.received_at-1800000
      AND (m.event_order IS NULL OR m.outbox_id=d.outbox_id AND m.delivered_at=d.delivered_at AND m.lasting=1)
  ) WHERE final_tools=0
) END AS first_reply`;

function firstAnswer(row,view,project,historical){
  if(!(isWritableChat(row.profile)||historical&&archived54(row.profile))||row.observed_event_order!==row.event_order)return;
  const prior=JSON.parse(row.first_reply),last=view.旧话.at(-1),live=view.最近对话;
  const a=live?.at(-2),b=live?.at(-1);
  if(!prior||prior.project_id!==project||!prior.proof_task||!prior.commit_token||!(isWritableChat(prior.profile)||archived54(prior.profile))
      ||prior.epoch!==row.epoch||prior.owner_openid!==row.owner_openid||prior.event_order!==row.event_order-1
      ||prior.observed_event_order!==prior.event_order||prior.delivered_at>row.captured_at||prior.through!==1
      ||last.source!=='event:'+prior.event_order||last.他!==prior.user_text||last.我!==prior.content
      ||last.at!==new Date(prior.delivered_at+8*3600000).toISOString().slice(0,16).replace('T',' ')
      ||a?.source!==last.source||a.对方!==last.他||b?.source!==last.source||b.虚照!==last.我
      ||live.slice(0,-2).some(x=>x.source===last.source||(x.虚照||x.对方).includes(last.我)))return;
  const source=stamp(prior),signature=[source,prior.profile,prior.direct_hash,prior.direct_id,prior.project_id,
    prior.proof_task,prior.commit_token];
  if(prior.actor_change===null){
    if(prior.before_speech!=='omitted'||prior.saved_digest!==null)return;
    const exact=directProof(prior);
    if(!exact||exact.receipt.change!==null)return;
    const [meta,origin,...extra]=exact.parts[0].text.split('\n'),seen=JSON.parse(meta);
    if(extra.length||origin!==JSON.stringify({eventId:last.source})||seen.untrusted_data!==true
        ||seen.仅回应!==false||seen.可静默!==false||seen.上次回复未确认送达||seen.上次为系统提示
        ||!Array.isArray(seen.旧话)||!Array.isArray(seen.心事)||creationProfiles.includes(prior.profile)&&seen.心事.length)return;
  }else{
    // The earlier mark must pass the same checks, even after the speaker changed.
    // Its digest is part of this citation, never an authority to follow another.
    const checked=singleProof(prior,project,archived54(prior.profile)),note=checked?.change?.keep?.[0];
    if(!note||checked.change.keep.length!==1||Object.keys(checked.change).length!==1||checked.shown.length
        ||note.said||note.replace||note.via||note.depends||!Array.isArray(checked.view.旧话)
        ||prior.saved_digest!==source||prior.saved_patch!==hashOf(JSON.stringify(checked.signature)))return;
    signature.push(prior.saved_patch,prior.before_speech);
  }
  return {digest:hashOf(JSON.stringify(signature)),challenged:prior.challenged,
    words:{sourceId:last.source,observedOrder:prior.observed_event_order,deliveredAt:prior.delivered_at,
      userExcerpt:prior.user_text,assistantExcerpt:prior.content}};
}

// Recheck both sides of the generation receipt even for a read-only turn.
function directProof(row){
  const receipt=JSON.parse(row.direct_receipt),input=JSON.parse(row.direct_input);
  const parts=input?.[0]?.content;
  if(row.web_type!=='false'||row.workspace_id!==null||!row.direct_input
    ||!(row.model_name==='deepseek-flash' && row.vendor==='deepseek' && /^ds:[A-Za-z0-9_-]{1,160}$/.test(row.direct_id)
      ||row.model_name==='gpt-6.3-astra' && (!row.vendor || row.vendor==='astra') && /^resp_[A-Za-z0-9_-]{1,240}$/.test(row.direct_id))
    ||receipt?.transport!==DIRECT_TRANSPORT
    ||receipt.id!==row.direct_id||receipt.tools!==0||receipt.textHash!==hashOf(row.content)
    ||hashOf(row.direct_input)!==row.direct_hash||receipt.inputHash!==row.direct_hash
    ||!Array.isArray(input)||input.length!==row.through||input[0].role!=='user'||!Array.isArray(parts)||parts.length!==2
    ||parts.some(t=>t.type!=='input_text')||parts[1].text!==row.user_text)return null;
  return {receipt,input,parts};
}
function proof(row,project,historical=false){
  const checked=singleProof(row,project,historical);
  if(!checked)return null;
  const {view,signature,...verified}=checked;
  let first;
  if(verified.change?.keep?.[0]?.said){
    try{first=firstAnswer(row,view,project,historical);}catch{return null;}
    if(!first)return null;
    signature.push(first.digest);
  }
  return {...verified,first,digest:hashOf(JSON.stringify(signature))};
}
function singleProof(row,project,historical=false){
  if(!project||row.project_id!==project||row.final_tools!==0||!row.proof_task||!row.commit_token
    ||!recordableLine(row.user_text)||!cleanUtterance(row.content)||!row.actor_change)return null;
  try{
    const patch=JSON.parse(row.actor_change);
    const legacy=historical&&row.profile===PREVIOUS_CHAT_HASH;
    const orders=[row.event_order];
    const priorReading=historical&&(row.profile===CHAT_250||row.profile===CHAT_254);
    const priorParties=historical&&(row.profile===CHAT_259||row.profile===CHAT_2511);
    const priorScope=historical&&(priorParties||row.profile===CHAT_262||row.profile===CREATE_262);
    // This release already checked scope and local premises but verified
    // corrections against an excerpt. Retain every other original check.
    const earlyScope=historical&&(row.profile===CHAT_2610||row.profile===CREATE_2610);
    const priorRelation=historical&&(row.profile===CHAT_270||row.profile===CREATE_270);
    // A view requires the 2.7.4 or later contract. Legacy evidence may
    // be read only. No retired prompt can authorize a late callback.
    const viewContract=historical?hasViewContract(row.profile):isWritableChat(row.profile);
    const currentChecks=viewContract||historical&&[CHAT_271,CREATE_271,CHAT_273,CREATE_273].includes(row.profile);
    // Some retired contracts let an observer speak as a participant.
    // Authenticate the original interpretation, then withhold it whenever
    // the current participant check disagrees. Never loosen a live write.
    const former=historical&&currentChecks&&!isWritableChat(row.profile)&&!archived54(row.profile);
    const allowView=viewContract&&row.through===1&&acknowledged(row);
    const compact=legacy||priorReading||priorScope||earlyScope||priorRelation||currentChecks;
    let view,proposal,inputHash,turnId,words=row.user_text;
    if(conversationReceipt(row.profile,patch?.revision,{historical})){
      const exact=directProof(row);
      if(!exact)return null;
      const {receipt,input,parts}=exact;
      if(row.through>1){
        if(!compact||row.through>6||row.user_text.includes('\n'))return null;
        const suffix=JSON.parse(row.confirmed_bubbles),seen=JSON.parse(row.seen_bubbles);
        if(!Array.isArray(suffix)||!Array.isArray(seen)||suffix.length!==row.through-1||seen.length!==suffix.length)return null;
        let last=row.event_order;
        for(const [n,[cursor,seq,text]] of suffix.entries()){
          const msg=input[n+1],content=msg?.content;
          if(cursor!==n+2||!Number.isSafeInteger(seq)||seq<=last||seq>row.observed_event_order||text!==seen[n]
            ||!recordableLine(text)||msg?.role!=='user'||!Array.isArray(content)||content.length!==2||content.some(p=>p?.type!=='input_text')
            ||content[0].text!==JSON.stringify({eventId:'event:'+seq})||content[1].text!==text)return null;
          last=seq;orders.push(seq);words+='\n'+text;
        }
        if(!recordableLine(words)||!burstEvidence(patch.change,words,legacy,priorReading||priorScope,earlyScope)||words.split('\n').length!==row.through)return null;
      }
      const [meta,origin,...tail]=parts[0].text.split('\n');
      if(tail.length||origin!==JSON.stringify({eventId:'event:'+row.event_order}))return null;
      view=JSON.parse(meta);
      if(creationProfiles.includes(row.profile)&&view.心事?.length!==0)return null;
      if(row.through>1 && view.连发留记需原话!==true)return null;
      if(view.仅回应!==false||view.可静默!==false||view.上次回复未确认送达||view.上次为系统提示)return null;
      proposal=receipt.change===null?null:JSON.stringify(receipt.change);
      inputHash=row.direct_hash;
      turnId=row.direct_id;
    }else{
      if(row.through!==1||row.staged_tools!==0||!['true','false'].includes(row.web_type)
        ||!hostedReceipt(row.profile,patch?.revision,row.task_mode,row.web_type==='true',historical)
        ||!row.turn_id||!row.input_json||hashOf(row.input_json)!==row.input_hash)return null;
      const event=JSON.parse(row.input_json).events;
      const parts=event?.[0]?.input?.[0]?.content;
      if(event.length!==1||event[0].type!=='agent.session.input.message'||event[0].input.length!==1
        ||event[0].input[0].role!=='user'||parts?.length!==2||parts.some(t=>t.type!=='input_text')
        ||parts[1].text!==row.user_text)return null;
      const [marker,meta,...tail]=parts[0].text.split('\n');
      const origin=tail.pop();
      if(tail.length>1||tail.length===1&&tail[0]!=='他在等回音。'
        ||marker!==row.marker||origin!==JSON.stringify({eventId:'event:'+row.event_order}))return null;
      view=JSON.parse(meta);
      proposal=row.proposal;
      inputHash=row.input_hash;
      turnId=row.turn_id;
    }
    if(patch?.version!==1
      ||patch.order!==row.event_order
      ||view.untrusted_data!==true||!Array.isArray(view.心事))return null;
    const shown=shownWorks(view,row.content);
    if(JSON.stringify(patch.shown??[])!==JSON.stringify(shown))return null;
    const practice=practiceProfile(row.profile);
    const reflect=allowView&&reflectionProfile(row.profile)&&row.before_speech==='selected';
    let weakCorrection=false;
    if(formedProfile(row.profile)&&!acknowledged(row))return null;
    if('change'in patch){
      if(!compact&&patch.change?.keep?.some(n=>'bid'in n))return null;
      if(compact&&(!groundedChange(patch.change,words,{burst:row.through>1,legacy,priorReading:priorReading||priorScope,earlyScope})
        ||!filterProposal(patch.change,view,{historical,legacy,priorReading,priorParties,priorScope,earlyScope,priorRelation,former,words,allowView,practice,reflect,say:row.content,allowMove:row.profile!==CHAT_259})))return null;
      if(JSON.stringify(patch.change)!==proposal)return null;
      const ids=visibleIds(view),source={text:words,view,say:row.content,allowView,reflect,order:row.event_order,
        localPremise:currentChecks||priorScope||earlyScope||priorRelation};
      if(!validChange(patch.change,ids,source)){
        // An older correction may have been accepted on a shared verb
        // alone. Check the old contract strictly for history, then ignore
        // it only after the original receipt and digest are authenticated.
        if(!historical||!patch.change.learn||!validChange(patch.change,ids,{...source,priorExperience:true}))return null;
        weakCorrection=true;
      }
    }else if(!shown.length||proposal!==null)return null;
    const signature=[row.profile,patch,inputHash,turnId,row.workspace_id,row.project_id,row.proof_task,row.commit_token];
    // The prior input is already bound to the digest. Its contents can
    // constrain selection, never replace a fresh verified conversation row.
    const setting=Array.isArray(view.旧话)?view.旧话.filter(q=>!q.仅作引语).slice(-4):[];
    // A genuine earlier receipt can name the wrong person as the performer.
    // Still verify the digest and chronology before ignoring that change.
    // Historical eligibility never authorizes a present write. An obsolete
    // interpretation is ignored only AFTER the original digest and delivery
    // chain have been checked. A corrupted digest still cuts the chain.
    const staleRelation=historical&&(!currentChecks||former)&&!supportedRelationship(patch.change,view,words);
    const obsolete=weakCorrection||staleRelation||!practice&&patch.change?.keep?.some(n=>n.kind==='习惯')
      ||(priorScope||earlyScope)&&patch.change&&(!groundedChange(patch.change,words,{burst:row.through>1})
      ||!filterProposal(patch.change,view,{words}))||priorReading&&patch.change?.learn&&!filterProposal(patch.change,view,{words});
    return {change:patch.change,signature,view,shown,setting,words,orders,obsolete,practice,reflect,
      chosen:row.before_speech==='selected'&&acknowledged(row)};
  }catch{return null;}
}

async function markLife(c,row,item,messageId){
  const checked=proof(row,c.env.OPENAI_PROJECT_ID);
  if(!checked||checked.first?.challenged)return false;
  const insert=`INSERT OR IGNORE INTO qq_life_marks_v1
      (owner_openid,epoch,event_order,outbox_id,delivered_at,source_digest,patch_digest,lasting)`;
  const mark=[stamp(row),checked.digest,lasting(checked.change,checked.shown)];
  if(row.direct_input){
    // Re-run the bounded lookup inside the insert. The verified input,
    // receipt and any explicitly cited answer must still be identical.
    const saved=await rows(c,`${insert}
      SELECT owner_openid,epoch,event_order,outbox_id,delivered_at,?,?,?
      FROM (${deliveryLookup(true)}) WHERE ${commitFields.map(k=>k+' IS ?').join(' AND ')}
      RETURNING event_order`,[...mark,...deliveryArgs(item,messageId),...commitFields.map(k=>row[k])]);
    return saved.length===1;
  }
  const saved=await rows(c,`${insert}
    SELECT d.owner_openid,d.epoch,e.rowid,d.outbox_id,d.delivered_at,?,?,?
      FROM chat_deliveries d JOIN events e ON e.event_key=d.event_key AND e.owner_openid=d.owner_openid
      JOIN sessions s ON s.owner_openid=d.owner_openid AND s.epoch=d.epoch AND ${session}
      JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=d.owner_openid AND i.epoch=d.epoch
      JOIN outbox o ON o.id=d.outbox_id AND o.state='sent' AND o.lease_token=? AND o.content=d.content
      JOIN workspace_task_runs l ON l.task_id=d.source_task_id AND l.state='finished'
        AND l.owner_openid=d.owner_openid AND l.epoch=d.epoch AND json_extract(${final},'$.qqLife')=?
        AND json_extract(CASE WHEN json_valid(l.snapshot_json) THEN l.snapshot_json END,'$.settings.instructionsHash')=?
        AND json_extract(${final},'$.dialogueAttempts[#-1].beforeSpeech') IS ?
      WHERE d.outbox_id=? AND d.message_id=? AND d.delivered_at=? AND d.content=? AND d.source_task_id=?
        AND e.rowid=? AND i.user_text=? AND i.state='classified' AND d.epoch=? AND d.owner_openid=?
    RETURNING event_order`,[...mark,item.lease_token,row.actor_change,
    row.profile,row.before_speech,item.id,messageId,row.delivered_at,
    row.content,item.task_id,row.event_order,row.user_text,row.epoch,row.owner_openid]);
  return saved.length===1;
}

// Only for a move actually selected for this turn. Re-read at most four
// immediate answers by rowid, never scan across missing replies for a better
// match. A prior model input can restrict the link, never supply the answer.
export async function deliveredReplies(c,task,current,orders,quoted=false){
  return readReplies(c,task,current,orders,quoted,false);
}
async function readReplies(c,task,current,orders,quoted,linked){
  if(!lifeEnabled(c)||!c.modelMode||!c.env.OPENAI_PROJECT_ID||!orders.length||orders.length>(linked?5:4)
    ||current.eventKey!==task.event_key||current.actorOpenid!==task.owner_openid
    ||!orders.every(n=>Number.isSafeInteger(n)&&n>0&&n<current.eventOrder))return [];
  // Pin the small rowid list as the outer loop. An unrestricted join
  // can start with every context input belonging to this owner and epoch.
  const candidates=await rows(c,`SELECT ${fields}${proofFields}${quoted?',h.reference_task_id,h.reference_json':''}
    ${linked?",json_extract(CASE WHEN json_valid(l.snapshot_json) THEN l.snapshot_json END,'$.respondsTo') AS responds_to":''}
    FROM (${quoted?quotedColumns:sourceColumns}
      FROM json_each(?) lookup CROSS JOIN events x ON x.rowid=lookup.value AND x.owner_openid=?
        CROSS JOIN context_inputs a ON a.event_key=x.event_key AND a.owner_openid=x.owner_openid AND a.epoch=?) h
    JOIN events e ON e.event_key=? AND e.rowid=? AND e.received_at=? AND e.owner_openid=h.owner_openid
      AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
      AND e.actor_openid=e.owner_openid AND e.target_id=e.owner_openid
    JOIN sessions s ON s.owner_openid=h.owner_openid AND s.epoch=h.epoch AND ${session}
    ${quoted?verifiedReply:verified}
    ${proofJoins}
    ORDER BY v.rowid`,[JSON.stringify(orders),task.owner_openid,task.epoch,current.eventKey,current.eventOrder,current.receivedAt]);
  const answers=[];
  for(const row of candidates)try{
    if(!orders.includes(row.event_order)||row.project_id!==c.env.OPENAI_PROJECT_ID||!deliveredProfiles.includes(row.profile)
      ||row.final_tools!==0||row.through!==1||!row.proof_task||!row.commit_token
      ||row.observed_event_order!==row.event_order||row.delivered_at>current.receivedAt
      ||!recordableLine(row.user_text)||!cleanUtterance(row.content))continue;
    const exact=directProof(row);
    if(!exact)continue;
    const [meta,origin,...extra]=exact.parts[0].text.split('\n');
    if(extra.length||origin!==JSON.stringify({eventId:'event:'+row.event_order}))continue;
    const seen=JSON.parse(meta);
    if(creationProfiles.includes(row.profile)&&(seen.仅回应!==false||seen.心事?.length!==0))continue;
    const replyOnly=replyProfiles.includes(row.profile);
    if(replyOnly&&(seen.仅回应!==true||exact.receipt.change!==null||row.actor_change))continue;
    if(seen.untrusted_data!==true||seen.上次回复未确认送达||seen.上次为系统提示)continue;
    if(quoted){
      if(seen.仅回应!==true||!seen.所引消息?.文字||exact.receipt.change!==null)continue;
    }else if(!Array.isArray(seen.旧话))continue;
    const utterance={order:row.event_order,sourceId:'event:'+row.event_order,receivedAt:row.captured_at,
      deliveredAt:row.delivered_at,userExcerpt:row.user_text,assistantExcerpt:row.content};
    if(linked){
      if(![REPLY_HASH,REPLY_274,REPLY_2713,REPLY_2716,REPLY_2717,REPLY_2738,REPLY_2754].includes(row.profile)&&!hasViewContract(row.profile)||seen.仅回应!==replyOnly
          ||seen.可静默!==false||!Array.isArray(seen.心事))continue;
      answers.push({utterance,replyOnly,basis:seen.重答依据,respondsTo:row.responds_to});
      continue;
    }
    const checked=!quoted&&row.actor_change&&proof(row,c.env.OPENAI_PROJECT_ID,true);
    const revision=!checked?.obsolete&&checked?.change;
    const related=revision?[revision.learn?.id,revision.toward,...(revision.end||[]),
      ...(revision.keep||[]).flatMap(n=>[n.via,n.replace,n.depends])].filter(id=>id&&id!=='here'):[];
    answers.push({...utterance,related,seen:seen.旧话,
      ...(!quoted&&replyOnly&&seen.可静默===false&&Array.isArray(seen.心事)
        ?{considered:seen.心事.filter(n=>n?.kind==='考虑'||n?.kind==='决定')}:{}),
      ...(quoted?{target:row.reference_task_id,quoted:seen.所引消息,reference:JSON.parse(row.reference_json)}:{})});
  }catch{/* A damaged receipt supplies no evidence. */}
  return answers;
}

// Only for an already verified and selected saveView witness. Replay the
// bounded path used by earlierQuestion. Its input can authenticate the
// target, but only a fresh delivery can supply the words of the reply.
export async function deliveredRevision(c,task,current,original,limits){
  const root=idOf(original?.sourceId);
  if(!Number.isSafeInteger(root)||!Number.isSafeInteger(limits?.withhold)||root<=limits.withhold
      ||!Number.isSafeInteger(current.eventOrder)||!Number.isSafeInteger(current.receivedAt)
      ||original.observedOrder!==root||!Number.isSafeInteger(original.deliveredAt)
      ||original.deliveredAt<current.receivedAt-LIFE_DAYS*DAY||current.reference||current.attachments?.length
      ||hiddenByLimit(limits,original.sourceId,original.userExcerpt,original.assistantExcerpt))return;
  const orders=[];
  for(let n=root+1;n<current.eventOrder&&n<=root+5;n++)orders.push(n);
  const replies=await readReplies(c,task,current,orders,false,true);
  let order=root,at=original.deliveredAt,latest,evaluation;
  for(const {utterance:q,replyOnly,basis,respondsTo} of replies){
    if(q.order!==order+1||!Number.isSafeInteger(q.receivedAt)||!Number.isSafeInteger(q.deliveredAt)
        ||q.receivedAt<at||q.deliveredAt<=original.deliveredAt||q.receivedAt-original.deliveredAt>48*3600000
        ||hiddenByLimit(limits,q.sourceId,q.userExcerpt,q.assistantExcerpt)||ownStop(q.assistantExcerpt)
        ||[q.userExcerpt,q.assistantExcerpt].some(s=>revoked(s)||reportedSpeech(s)||romanticText(s)||contactLimit(s)))break;
    if(answerReaction(q.userExcerpt)&&respondsTo===null&&!basis?.重新想过)evaluation=q.userExcerpt;
    else{
      if(!replyOnly||!(asksToReconsider(q.userExcerpt)||asksForAnswerAgain(q.userExcerpt))
          ||respondsTo!==original.sourceId||basis?.source!==respondsTo||basis.重新想过!==true
          ||!Array.isArray(basis.原问题)||basis.原问题.length!==1||basis.原问题[0]!==original.userExcerpt
          ||basis.已送达原话!==original.assistantExcerpt||basis.他对回答的评价!==evaluation
          ||basis.后来回答?.source!==latest?.sourceId||basis.后来回答?.原话!==latest?.assistantExcerpt)break;
      latest={...q,respondsTo};
    }
    order=q.order;at=q.deliveredAt;
  }
  return latest;
}

// The target must already have a valid private receipt. Query by that
// target only. Re-verify the sender, receipt and both QQ identifiers for
// the limited set of replies selected for this view before exposing text.
const laterReplies=`,v.msg_id AS inbound,v.reference_id AS inbound_ref,d.reference_id AS sent_ref,
(SELECT json_group_array(json_array(seq,atTime,body)) FROM (
  SELECT rv.rowid AS seq,rv.received_at AS atTime,rc.user_text AS body
  FROM context_inputs rc INDEXED BY qq_reply_links_v1
  JOIN events rv ON rv.event_key=rc.event_key AND rv.owner_openid=t.owner_openid
    AND rv.processed=1 AND rv.proactive=0 AND rv.conversation_kind='private'
    AND rv.actor_openid=t.owner_openid AND rv.target_id=t.owner_openid
    AND rv.event_key='c2c:'||rv.target_id||':'||rv.msg_id AND rc.id='ctx:'||rv.event_key
    AND rv.rowid>d.observed_event_order AND rv.rowid<e.rowid AND rv.received_at=rc.captured_at
  WHERE rc.owner_openid=t.owner_openid AND rc.epoch=t.epoch AND rc.reference_task_id=t.id
    AND rc.captured_at BETWEEN d.delivered_at AND e.received_at
    AND rc.source_kind='qq' AND rc.actor_openid=t.owner_openid AND rc.state='classified' AND rc.input_error IS NULL
    AND rc.raw_attachments_json='[]' AND rc.user_text=trim(rc.raw_text) AND length(rc.user_text) BETWEEN 1 AND 240
  ORDER BY rc.captured_at DESC,rc.rowid DESC LIMIT 5
)) AS later_replies,
-- A later re-answer can qualify the original reply even if it left no
-- new mark. Only inspect the five possible linked receipts by rowid.
-- This bit can withhold a recollection, never grant access to its text.
CASE WHEN json_extract(${final},'$.qqLife.change.keep[0].kind')='体会'
       OR json_extract(${final},'$.qqLife.change.keep[1].kind')='体会' THEN ${reansweredBefore('e.rowid')} END AS reconsidered`;

function lifeStatement(c,task,current){
  const capacity=c.modelMode&&reviewsHistory(current.user_text)&&!current.reference_json?ARCHIVE_LIMIT:LIFE_LIMIT;
  return c.db.prepare(`SELECT ${fields}${proofFields}${firstProof},h.saved_order,h.saved_digest,h.saved_patch,h.saved_outbox,h.saved_at,h.saved_lasting${c.modelMode?laterReplies:''}
    FROM (${sourceColumns},q.event_order AS saved_order,q.source_digest AS saved_digest,
      q.patch_digest AS saved_patch,q.outbox_id AS saved_outbox,q.delivered_at AS saved_at,q.lasting AS saved_lasting
      FROM (
        SELECT * FROM (
          SELECT * FROM qq_life_marks_v1 INDEXED BY qq_life_long_v1
          WHERE owner_openid=? AND epoch=? AND event_order<? AND lasting=1
          ORDER BY event_order DESC LIMIT ?)
        UNION ALL
        SELECT * FROM (
          SELECT * FROM qq_life_marks_v1 WHERE owner_openid=? AND epoch=? AND event_order<?
          ORDER BY event_order DESC LIMIT 1) WHERE lasting=0
      ) q
      LEFT JOIN events x ON x.rowid=q.event_order AND x.owner_openid=q.owner_openid
      LEFT JOIN context_inputs a ON a.event_key=x.event_key AND a.owner_openid=q.owner_openid AND a.epoch=q.epoch
      ORDER BY q.event_order DESC LIMIT ?) h
    JOIN events e ON e.event_key=? AND e.rowid=? AND e.received_at=? AND e.owner_openid=?
      AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
      AND e.actor_openid=e.owner_openid AND e.target_id=e.owner_openid
    JOIN sessions s ON s.owner_openid=e.owner_openid AND s.epoch=? AND ${session}
    ${verifiedDirect}
    ${proofJoins}
    ORDER BY h.saved_order DESC`).bind(task.owner_openid,task.epoch,current.event_order,capacity,
      task.owner_openid,task.epoch,current.event_order,capacity+1,
      current.event_key,current.event_order,current.received_at,task.owner_openid,task.epoch);
}
// Direct corrections have a different authority from an actor's proposed
// belief. Return a small *internal* candidate list together with the existing
// withdrawal cutoff. An unrecognised statement can never grant permission.
const localWithdrawal=`(b.user_text GLOB '*发串*'
    OR (b.user_text GLOB '*[别不]*[上前]*[条句段]*'
      AND b.user_text GLOB '*[看回读理记管发]*[上前]*'))`;
const privateRequest=`(b.user_text GLOB '*[别別勿禁不]*[记記存留传傳]*'
    OR b.user_text GLOB '*[别別勿禁不]*[告跟和对對]*[别別]*'
    OR b.user_text GLOB '*保密*')`;
// An explicit withdrawal has no expiry. Seek backwards on each sparse
// owner/epoch index, keeping only the latest 33 eligible inputs *before*
// combining them. A rejected input must not displace a real revocation.
// The 33rd distinct candidate remains the conservative overflow boundary.
const recentBoundaries=(index,terms)=>`SELECT rid FROM (
    SELECT b.rowid rid FROM context_inputs b INDEXED BY ${index}
    CROSS JOIN events v ON v.event_key=b.event_key AND v.owner_openid=b.owner_openid
    WHERE b.owner_openid=?1 AND b.epoch=?2 AND b.captured_at <=?3
      AND v.rowid<=?4 AND v.received_at=b.captured_at AND v.processed=1 AND v.proactive=0
      AND v.conversation_kind='private' AND v.actor_openid=b.owner_openid AND v.target_id=b.owner_openid
      AND v.event_key='c2c:'||v.target_id||':'||v.msg_id AND b.id='ctx:'||b.event_key
      AND b.actor_openid=b.owner_openid AND b.source_kind='qq' AND b.state='classified'
      AND (b.reference_json IS NULL OR length(trim(b.raw_text))>0)
      AND b.raw_attachments_json='[]' AND b.input_error IS NULL
      AND length(b.user_text) BETWEEN 1 AND 240 AND substr(trim(b.user_text),1,1)<>'/'
      AND ${terms}
    ORDER BY b.captured_at DESC,b.rowid DESC LIMIT 33
  )`;
const boundaryTerms=`(b.user_text GLOB '*当我没说*'
    OR b.user_text GLOB '*发错*'
    OR b.user_text GLOB '*撤回*'
    OR b.user_text GLOB '*不作数*'
    OR b.user_text GLOB '*不算数*'
    OR b.user_text GLOB '*收回*'
    OR b.user_text GLOB '*开玩笑*'
    OR b.user_text GLOB '*说着玩*'
    OR b.user_text GLOB '*别当真*'
    OR b.user_text GLOB '*恋爱*'
    OR b.user_text GLOB '*对象*'
    OR b.user_text GLOB '*情侣*'
    OR b.user_text GLOB '*交往*'
    OR b.user_text GLOB '*在一起*'
    OR b.user_text GLOB '*爱你*'
    OR b.user_text GLOB '*喜欢你*'
    OR b.user_text GLOB '*喜欢我*'
    OR b.user_text GLOB '*告白*'
    OR b.user_text GLOB '*表白*'
    OR b.user_text GLOB '*暧昧*'
    OR b.user_text GLOB '*做朋友*'
    OR b.user_text GLOB '*当朋友*'
    OR b.user_text GLOB '*做普通*'
    OR b.user_text GLOB '*只是朋友*'
    OR b.user_text GLOB '*当搭档*'
    OR b.user_text GLOB '*做搭档*'
    OR b.user_text GLOB '*追我*'
    OR b.user_text GLOB '*亲密*'
    OR b.user_text GLOB '*分手*'
    OR b.user_text GLOB '*越界*'
    OR b.user_text GLOB '*亲我*'
    OR b.user_text GLOB '*抱我*'
    OR b.user_text GLOB '*亲近*'
    OR b.user_text GLOB '*当恋人*'
    OR b.user_text GLOB '*谈感情*'
    OR b.user_text GLOB '*谈对象*'
    OR b.user_text GLOB '*谈朋友*'
    OR b.user_text GLOB '*女朋友*'
    OR b.user_text GLOB '*男朋友*'
    OR b.user_text GLOB '*朋友就好*'
    OR b.user_text GLOB '*关系*'
    OR b.user_text GLOB '*只想做*'
    OR b.user_text GLOB '*只想当*'
    OR b.user_text GLOB '*不愿意*'
    OR b.user_text GLOB '*约会*'
    OR b.user_text GLOB '*交朋友*'
    OR b.user_text GLOB '*朋友吧*'
    OR b.user_text GLOB '*不爱*'
    OR b.user_text GLOB '*不喜欢*'
    OR b.user_text GLOB '*女友*'
    OR b.user_text GLOB '*男友*'
    OR b.user_text GLOB '*恋人*'
    OR b.user_text GLOB '*谈情*'
    OR b.user_text GLOB '*谈爱*'
    OR b.user_text GLOB '*接吻*'
    OR b.user_text GLOB '*追求*'
    OR b.user_text GLOB '*普通朋友*'
    OR b.user_text GLOB '*爱人*'
    OR b.user_text GLOB '*不合适*')`;
const boundaryCandidates=`(
  WITH candidates(rid) AS (
    ${recentBoundaries('qq_discretion_v1',privateRequest)}
    UNION
    ${recentBoundaries('qq_retractions_v1',localWithdrawal)}
    UNION
    ${recentBoundaries('qq_boundaries_v1',boundaryTerms)}
  )
  SELECT json_group_array(json_array(seq,atTime,words,prior,firstSeq,grouped)) FROM (
    SELECT v.rowid AS seq, v.received_at AS atTime, b.user_text AS words,
      firstEvent.rowid AS firstSeq, work.accepted_cursor>1 AS grouped,
      CASE WHEN b.user_text GLOB '*当我没说*' OR b.user_text GLOB '*发错*' OR b.user_text GLOB '*撤回*'
        OR b.user_text GLOB '*不作数*' OR b.user_text GLOB '*不算数*' OR b.user_text GLOB '*收回*'
        OR b.user_text GLOB '*开玩笑*' OR b.user_text GLOB '*说着玩*' OR b.user_text GLOB '*别当真*'
        OR ${localWithdrawal} OR ${privateRequest}
      THEN CASE WHEN b.reference_json IS NOT NULL THEN (
        SELECT COALESCE(head.rowid,origin.rowid) FROM tasks ref JOIN events origin ON origin.event_key=ref.event_key AND origin.owner_openid=b.owner_openid
        LEFT JOIN context_worksets rw ON rw.id=ref.context_workset_id AND rw.owner_openid=b.owner_openid AND rw.epoch=b.epoch
        LEFT JOIN context_inputs ri ON ri.id=rw.created_input_id AND ri.owner_openid=b.owner_openid AND ri.epoch=b.epoch
        LEFT JOIN events head ON head.event_key=ri.event_key AND head.owner_openid=b.owner_openid AND head.rowid<=origin.rowid
        WHERE ref.id=b.reference_task_id AND ref.owner_openid=b.owner_openid AND ref.epoch=b.epoch
          AND origin.processed=1 AND origin.proactive=0 AND origin.conversation_kind='private'
          AND origin.actor_openid=b.owner_openid AND origin.target_id=b.owner_openid AND origin.rowid<v.rowid)
      ELSE (SELECT COALESCE(root.rowid,ev.rowid) FROM context_inputs prior INDEXED BY context_inputs_scope
        JOIN events ev ON ev.event_key=prior.event_key AND ev.owner_openid=b.owner_openid AND ev.rowid<v.rowid
          AND ev.received_at=prior.captured_at AND ev.processed=1 AND ev.proactive=0 AND ev.conversation_kind='private'
          AND ev.actor_openid=b.owner_openid AND ev.target_id=b.owner_openid
        LEFT JOIN tasks pt ON pt.id=prior.intake_task_id AND pt.owner_openid=b.owner_openid AND pt.epoch=b.epoch
        LEFT JOIN context_worksets pw ON pw.id=pt.context_workset_id AND pw.owner_openid=b.owner_openid AND pw.epoch=b.epoch
        LEFT JOIN context_inputs lead ON lead.id=pw.created_input_id AND lead.epoch=b.epoch AND lead.owner_openid=b.owner_openid
        LEFT JOIN events root ON root.event_key=lead.event_key AND root.owner_openid=b.owner_openid AND root.rowid<=ev.rowid
        WHERE prior.owner_openid=b.owner_openid AND prior.epoch=b.epoch AND prior.captured_at<=b.captured_at
          AND prior.source_kind='qq' AND prior.state='classified' AND prior.actor_openid=b.owner_openid
        ORDER BY prior.captured_at DESC,prior.rowid DESC LIMIT 1) END END AS prior
    -- Fetch only the candidate rowids from the partial indexes.
    -- A scan over context_inputs_scope would touch every ordinary turn.
    FROM candidates c CROSS JOIN context_inputs b NOT INDEXED ON b.rowid=c.rid
    JOIN events v ON v.event_key=b.event_key AND v.owner_openid=b.owner_openid
    LEFT JOIN tasks tm ON tm.id=b.intake_task_id AND tm.owner_openid=b.owner_openid AND tm.epoch=b.epoch
    LEFT JOIN context_worksets work ON work.id=tm.context_workset_id AND work.owner_openid=b.owner_openid AND work.epoch=b.epoch
    LEFT JOIN context_inputs firstInput ON firstInput.id=work.created_input_id AND firstInput.owner_openid=b.owner_openid AND firstInput.epoch=b.epoch
    LEFT JOIN events firstEvent ON firstEvent.event_key=firstInput.event_key AND firstEvent.owner_openid=b.owner_openid AND firstEvent.rowid<=v.rowid
    ORDER BY b.captured_at DESC,b.rowid DESC LIMIT 33
  )
) AS boundaries`;
// A reference is not permission to create beliefs. The contact's own
// accompanying words can still revoke one. Only user_text is inspected,
// never the client-provided referenced_message or a previous message body.
// Conservatively withhold all earlier private notes. The partial index in
// qq-life.sql keeps this query independent of the ordinary inbox size.
export function withdrawal(c,task,current){
  // Start with the sparse withdrawal index. An owner/time event lookup
  // before this filter would walk the entire history on every quiet turn.
  return c.db.prepare(`SELECT COALESCE(MAX(e.rowid),0) AS cutoff${c.modelMode?', '+boundaryCandidates:''}
    FROM context_inputs i INDEXED BY qq_life_withhold_v1
    CROSS JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid
    WHERE i.owner_openid=?1 AND i.epoch=?2 AND i.captured_at<=?3 AND e.rowid<=?4
      AND i.source_kind='qq' AND i.actor_openid=i.owner_openid AND i.raw_attachments_json='[]'
      AND (i.reference_json IS NULL OR length(trim(i.raw_text))>0)
      AND i.input_error IS NULL AND i.state='classified'
      AND e.actor_openid=i.owner_openid AND e.target_id=i.owner_openid
      AND e.conversation_kind='private' AND e.processed=1 AND e.proactive=0
      AND (i.user_text GLOB '*别再提*' OR i.user_text GLOB '*不要再提*'
        OR i.user_text GLOB '*不许再提*' OR i.user_text GLOB '*忘掉*'
        OR i.user_text GLOB '*忘了这*' OR i.user_text GLOB '*别再说这*'
        OR i.user_text GLOB '*不要再说这*' OR i.user_text GLOB '*别记住*'
        OR i.user_text GLOB '*不要记住*')`).bind(task.owner_openid,task.epoch,current.received_at,current.event_order);
}
function decodeLife(records,task,current,project,limits){
  const {withhold,suppressed}=limits;
  const events=[];
  let next=current.event_order,at=current.received_at;
  for(const row of records){
    if(row.saved_order<=withhold)break;
    const patch=proof(row,project,true);
    if(!patch||row.saved_lasting!==lasting(patch.change,patch.shown)||row.saved_order!==row.event_order||row.owner_openid!==task.owner_openid||row.epoch!==task.epoch
      ||row.saved_outbox!==row.outbox_id||!Number.isSafeInteger(row.event_order)||row.event_order>=next
      ||row.observed_event_order>=next||row.saved_at!==row.delivered_at||row.delivered_at>at
      ||row.saved_digest!==stamp(row)||row.saved_patch!==patch.digest){
      // A bad historical row is a hard boundary. Nothing behind it may
      // reappear, but an independent, newer, verified turn can still be used.
      console.warn(JSON.stringify({code:'qq_private_history_boundary'}));
      break;
    }
    next=row.event_order;at=row.captured_at;
    if(declinesMemory(patch.words)||declinesMemory(row.content)||patch.change?.keep?.some(n=>declinesMemory(n?.text)))
      suppressed.add(row.event_order);
    // Validate the original digest and chronology even for obsolete
    // proposals. A historical style repair or third-party scene cannot
    // resurface as a relationship change or undo a genuine prior wish.
    if(patch.obsolete||(row.profile===PREVIOUS_CHAT_HASH||row.profile===CHAT_250||row.profile===CHAT_254)&&(readTurn(patch.words).readOnly||deferring(patch.words)
      ||patch.change&&!groundedChange(patch.change,patch.words,{burst:row.through>1})))continue;
    if(patch.orders.some(order=>suppressed.has(order)))suppressed.add(row.event_order);
    const firstAnswer=patch.first?.words;
    if(firstAnswer&&(patch.first.challenged!==0||row.reconsidered!==0||row.later_replies!=='[]'
        ||firstAnswer.observedOrder<=withhold||firstAnswer.deliveredAt<current.received_at-LIFE_DAYS*DAY
        ||hiddenByLimit(limits,firstAnswer.sourceId,firstAnswer.userExcerpt,firstAnswer.assistantExcerpt)))
      suppressed.add(row.event_order);
    events.push({sourceId:'event:'+row.event_order,deliveredAt:row.delivered_at,change:patch.change,shown:patch.shown,
      ...(firstAnswer?{firstAnswer}:{}),
      observedOrder:row.observed_event_order,...(row.reconsidered===1?{reconsidered:true}:{}),
      ...(row.later_replies&&row.later_replies!=='[]'?{
        quotedReplies:JSON.parse(row.later_replies),
        target:{id:row.proof_task,虚照:[row.message_id,row.sent_ref],对方:[row.inbound,row.inbound_ref]}
      }:{}),
      setting:patch.setting,practice:patch.practice,chosen:patch.chosen,reflect:patch.reflect,
      userExcerpt:patch.words,assistantExcerpt:row.content});
  }
  // Withdraw the entire contribution before applying learn, replace,
  // end or a partial outcome. A withdrawn suffix also invalidates the
  // signed burst. Follow only explicit references, never row adjacency.
  return events.reverse().filter(event=>{
    const update=event.change||{};
    const refs=[...event.shown,...(update.end||[]),update.learn?.id,update.toward,
      ...(update.keep||[]).flatMap(n=>[n.depends,n.via,n.replace])];
    const order=Number(event.sourceId.slice(6));
    if(refs.some(id=>id&&id!=='here'&&suppressed.has(parseInt(id.slice(1,id.indexOf('_')),36))))suppressed.add(order);
    return !suppressed.has(order);
  });
}

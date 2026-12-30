// A history index can nominate an event. It cannot supply dialogue, grant
// access to an epoch, or assert that an attempted reply reached QQ.
import {safeRecallField,safeReceiptField} from './qq-continuity.mjs';
import {hiddenByLimit,facetOf} from './qq-boundaries.mjs';
import {dialogueOperation,dialogueText} from './qq-decisions.mjs';
import {stop,receiptLimit} from './qq-self.mjs';
import {noPrivateReply} from './qq-pacing.mjs';
import {refusesPrivateContact} from './nihilux-outreach.mjs';
import {DIRECT_TRANSPORT} from './qq-life-wire.mjs';

const positive=n=>Number.isSafeInteger(n)&&n>0;
const offset=n=>Number.isSafeInteger(n)&&n>=0;
const compact=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}]/gu,'');
const privateDetails=/[\p{Cf}\p{Cs}]|保密|秘密|隐私|外传|私下|收回|撤回|删掉|电话|微信|邮箱|姓名|地址|住在|门牌|证件|诊断|治疗|住院|病历|抑郁|借款|贷款|工资|借条|私照|裸照|授权|承诺|答应|同意|未成年|小学生|初中生|高中生|幼儿园|学号|班级|(?:^|[^\d])(?:[1-9]|1[0-7]|[一二三四五六七八九十]|十[一二三四五六七])周?岁|(?:\d[.－-]?){6}/u;
function allowed(text,order,limits,keys,extended=false){
  if(typeof text!=='string'||!text.trim()||text.length>(extended?receiptLimit:240))return false;
  const flat=compact(text);
  if(!flat||keys.some(k=>flat.includes(k)))return false;
  // Check original and joined fragments. Neither suppression of a later
  // input nor a secret split over two bubbles may be lost in aggregation.
  const read=extended?safeReceiptField:safeRecallField;
  return [text,flat].every(s=>dialogueText(s)&&read(s)&&!privateDetails.test(s)
    &&!hiddenByLimit(limits,'event:'+order,s)&&facetOf(s)!=='trust'&&!stop.test(s)
    &&!noPrivateReply(s)&&!refusesPrivateContact(s)&&!dialogueOperation.test(s));
}

// A visible fragment used as an optional disambiguator must also
// qualify for the private semantic path. It cannot add a candidate.
export function safeSetting(prior,limits,tomb){
  if(!Array.isArray(prior?.orders)||!prior.orders.length||prior.order<=Math.max(tomb.bound,limits.withhold)
      ||!prior.orders.every((n,i)=>positive(n)&&n===prior.order+i&&!limits.suppressed.has(n))
      ||typeof prior.user!=='string'||typeof prior.bot!=='string')return false;
  const keys=tomb.keys.map(compact);
  return [prior.user,prior.bot].every(s=>allowed(s,prior.order,limits,keys)
    &&s.split('\n').every(part=>allowed(part,prior.order,limits,keys)));
}

// Both entry points drive the same rowid seeks. No OFFSET, cross product
// between receipts and inputs, or scan back to a date. The two aggregates
// are bounded by cursor (8) and QQ sequence (5), respectively.
// This is a boundary cue only. It cannot make an ineligible record visible.
// Keep the derived flag local; never extend the serialized evidence.
const receipts=new WeakMap();
export const continuedReceipt=t=>receipts.get(t)?.follows===1;
// Receipt ids and arrival times have independent order. Never reconstruct
// a sequence from record position alone, including concurrent deliveries.
// Unknown is distinct from evidence of a new topic.
export function receiptLink(first,second){
  const a=receipts.get(first),b=receipts.get(second);
  if(!a||!b||first.orders.at(-1)+1!==second.order||first.delivered>=second.at||a.last>=b.first)return;
  if(b.follows===0||b.follows===1)return b.follows===1;
  // Two independent legacy local turns carry no planner decision. Do
  // not infer a link from proximity or let an unplanned fragment close
  // an explicitly continued group.
  if(a.follows==='local'&&b.follows==='local')return false;
}
const query=limit=>`WITH roots AS MATERIALIZED (
  SELECT e.rowid AS ord,e.owner_openid,e.msg_id,e.event_key,e.received_at AS at,
    t.id AS tid,t.epoch,t.output_text AS sent,t.context_workset_id AS wk,t.context_output_cursor AS n,
    CASE WHEN json_valid(z.snapshot_json) THEN
      CASE WHEN json_extract(z.snapshot_json,'$.route.turnFrame.planner.status')='ok'
      AND json_extract(z.snapshot_json,'$.route.turnFrame.decision.continuity') IN ('new_topic','close','continue','repair','clarify')
      THEN json_extract(z.snapshot_json,'$.route.turnFrame.decision.continuity') IN ('continue','repair','clarify')
      AND json_extract(z.snapshot_json,'$.route.turnFrame.referent')='present_dyad'
      AND json_extract(z.snapshot_json,'$.route.turnFrame.speechAct') NOT IN ('closure','greeting')
      AND json_extract(z.snapshot_json,'$.route.turnFrame.allowLore')=0
      WHEN json_extract(z.snapshot_json,'$.route.turnFrame.source')='local'
        AND json_type(z.snapshot_json,'$.route.turnFrame.decision') IS NULL
        AND json_type(z.snapshot_json,'$.route.turnFrame.planner') IS NULL THEN 'local'
      END
    END AS follows,
    json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,'$.route.turnFrame.rawText') AS related_text
  FROM sessions s CROSS JOIN json_each(?) k
  CROSS JOIN events e NOT INDEXED ON e.rowid=k.value AND e.owner_openid=s.owner_openid
  CROSS JOIN tasks t ON t.event_key=e.event_key AND t.owner_openid=s.owner_openid AND t.epoch=s.epoch
  CROSS JOIN context_worksets w ON w.id=t.context_workset_id AND w.owner_openid=s.owner_openid AND w.epoch=s.epoch
  CROSS JOIN workspace_task_runs z ON z.task_id=t.id AND z.owner_openid=s.owner_openid AND z.epoch=s.epoch
  WHERE s.id=1 AND s.owner_openid=? AND s.epoch=? AND s.kind='private' AND s.halted=0
    AND (s.target_id IS NULL OR s.target_id=s.owner_openid)
    AND COALESCE((SELECT MAX(rowid) FROM nihilux_intent_events WHERE owner_openid=? AND action='forget'),0)=?
    AND t.state='completed' AND t.active=0 AND t.cancel_requested=0 AND t.error_code IS NULL
    AND t.context_version=2 AND t.context_output_cursor BETWEEN 1 AND 8 AND t.context_finalize_token IS NOT NULL
    AND length(t.output_text) BETWEEN 1 AND ${limit} AND COALESCE(t.search_calls,0)=0
    AND e.rowid+t.context_output_cursor-1<?
    AND w.creator_actor_openid=s.owner_openid AND w.created_input_id='ctx:'||e.event_key
    AND w.consumed_cursor>=t.context_output_cursor
    AND z.admitted=1 AND z.state='finished' AND z.cancel_sent=0 AND z.workspace_id IS NULL
    AND z.error_code IS NULL AND z.turn_id IS NOT NULL
    AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
      '$.transport','$.throughCursor','$.settings.webSearch')=json_array('${DIRECT_TRANSPORT}',t.context_output_cursor,json('false'))
    AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
      '$.backend','$.status','$.turnStatus','$.turnId','$.text','$.errorCode','$.toolItems','$.files',
      '$.context.worksetId','$.context.finalizeToken','$.context.consumedCursor','$.context.submittedCursor')
      =json_array('${DIRECT_TRANSPORT}','completed','completed',z.turn_id,t.output_text,NULL,json('[]'),json('[]'),
        w.id,t.context_finalize_token,t.context_output_cursor,t.context_output_cursor)
)
SELECT r.ord,r.at,r.n,r.sent,r.follows,r.related_text,
  (SELECT json_group_array(json_array(cursor,seq,arrived,line)) FROM (
    SELECT a.cursor,e.rowid AS seq,e.received_at AS arrived,i.user_text AS line
    FROM context_workset_inputs a
    CROSS JOIN context_inputs i ON i.id=a.input_id
    CROSS JOIN events e NOT INDEXED ON e.rowid=r.ord+a.cursor-1 AND e.event_key=i.event_key
    CROSS JOIN tasks t ON t.id=i.intake_task_id AND t.event_key=i.event_key
    WHERE a.workset_id=r.wk AND a.cursor BETWEEN 1 AND r.n AND a.accepted_by_input_id='ctx:'||r.event_key
      AND a.relation=CASE WHEN a.cursor=1 THEN 'new_task' ELSE 'add_to_task' END
      AND i.id='ctx:'||e.event_key AND i.owner_openid=r.owner_openid AND i.actor_openid=i.owner_openid AND i.epoch=r.epoch
      AND i.state='classified' AND i.source_kind='qq' AND i.input_error IS NULL
      AND i.reference_json IS NULL AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]'
      AND i.raw_attachments_json='[]' AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id)
      AND length(i.user_text) BETWEEN 1 AND ${limit} AND (i.raw_text IS NULL OR trim(i.raw_text)=i.user_text)
      AND e.owner_openid=r.owner_openid AND e.actor_openid=r.owner_openid AND e.target_id=r.owner_openid
      AND e.event_key='c2c:'||e.target_id||':'||e.msg_id AND e.processed=1 AND e.proactive=0
      AND e.conversation_kind='private' AND e.received_at=i.captured_at
      AND t.owner_openid=r.owner_openid AND t.epoch=r.epoch AND t.created_at=i.captured_at AND t.input_text=i.user_text
      AND t.context_version=2 AND t.context_workset_id=r.wk AND t.active=0 AND t.cancel_requested=0 AND t.error_code IS NULL
      AND t.state=CASE WHEN a.cursor=1 THEN 'completed' ELSE 'merged' END
    ORDER BY a.cursor
  )) AS inputs,
  (SELECT json_group_array(json_array(slot,receipt,at,line)) FROM (
    SELECT o.msg_seq AS slot,d.rowid AS receipt,d.delivered_at AS at,
      CASE WHEN o.event_key=r.event_key AND o.task_id=r.tid AND o.id='task:'||r.tid||':'||o.msg_seq
        AND o.state='sent' AND o.error_code IS NULL AND o.content=d.content AND length(d.content) BETWEEN 1 AND ${limit}
        AND d.observed_event_order=r.ord+r.n-1 AND trim(d.message_id)<>''
        AND d.source_task_id=r.tid AND d.event_key=r.event_key AND d.owner_openid=r.owner_openid AND d.epoch=r.epoch
        AND (p.outbox_id IS NULL OR (p.task_id=r.tid AND p.page=o.msg_seq))
        AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=o.id)
        AND NOT EXISTS(SELECT 1 FROM outbox_delivery m WHERE m.outbox_id=o.id AND (m.mode<>'passive' OR m.purpose<>'result'))
        THEN d.content END AS line
    FROM outbox o LEFT JOIN chat_deliveries d ON d.outbox_id=o.id LEFT JOIN outbox_pages p ON p.outbox_id=o.id
    WHERE o.owner_openid=r.owner_openid AND o.msg_id=r.msg_id AND o.msg_seq BETWEEN 1 AND 5
    ORDER BY o.msg_seq
  )) AS pages,
  (SELECT count(*) FROM (SELECT 1 FROM chat_deliveries d WHERE d.event_key=r.event_key AND d.source_task_id=r.tid
    AND d.owner_openid=r.owner_openid AND d.epoch=r.epoch LIMIT 6)) AS receipts
FROM roots r ORDER BY r.ord`;

function witnessed(row,limits,keys,extended){
  const {ord:order,at,n,sent}=row,inputs=JSON.parse(row.inputs),pages=JSON.parse(row.pages);
  if(!positive(at)||!positive(n)||inputs.length!==n||!pages.length||pages.length!==row.receipts)return;
  const orders=[],incoming=[],outgoing=[];
  let delivered=at,last=0;
  for(const [cursor,seq,time,line] of inputs){
    if(cursor!==orders.length+1||seq!==order+orders.length||!positive(time)||time<delivered
        ||!allowed(line,seq,limits,keys,extended))return;
    delivered=time;
    orders.push(seq);
    incoming.push(line);
  }
  for(const [slot,receipt,time,line] of pages){
    if(slot!==outgoing.length+1||!positive(receipt)||receipt<=last||!positive(time)||time<delivered
        ||!allowed(line,order,limits,keys,extended))return;
    last=receipt;
    delivered=time;
    outgoing.push(line);
  }
  const user=incoming.join('\n'),bot=outgoing.join('\n');
  if(bot!==sent&&outgoing.join('\n\n')!==sent)return;
  if(n>1&&!allowed(user,order,limits,keys,extended)||pages.length>1&&!allowed(bot,order,limits,keys,extended))return;
  const turn={order,orders,at,delivered,user,bot};
  receipts.set(turn,{first:pages[0][1],last,follows:row.related_text===user?row.follows:undefined});
  return turn;
}

export async function witnessedTurns(db,{owner,epoch,limits,tomb,before,orders,after,through,extended=false}={}){
  if(typeof owner!=='string'||!owner.trim()||!positive(epoch)||!positive(before)
    ||!offset(limits?.withhold)||!(limits.suppressed instanceof Set)
    ||!offset(tomb?.v)||!offset(tomb.bound)||!Array.isArray(tomb.keys)||!tomb.keys.every(k=>typeof k==='string'))return [];
  if(orders===undefined){
    if(!offset(after)||!positive(through)||through<=after||through-after>64)return [];
    orders=Array.from({length:through-after},(_,i)=>after+i+1);
  }
  if(!Array.isArray(orders)||orders.length>64||!orders.every(positive))return [];
  const floor=Math.max(limits.withhold,tomb.bound),keys=tomb.keys.map(compact);
  const ids=[...new Set(orders.filter(n=>n>floor&&n<before&&!limits.suppressed.has(n)))];
  if(!ids.length)return [];
  const result=await db.prepare(query(extended===true?receiptLimit:240)).bind(JSON.stringify(ids),owner,epoch,owner,tomb.v,before).all();
  if(!Array.isArray(result?.results)||result.success===false)throw Error('witness_read_failed');
  return result.results.map(r=>witnessed(r,limits,keys,extended===true)).filter(Boolean);
}

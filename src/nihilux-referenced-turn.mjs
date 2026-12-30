// A reply to a QQ quote is a turn in its own right. Keep its receipt apart
// from ordinary transcript permissions. In particular it cannot authorize
// a memory write, a tool, provider state reuse or a further quote lookup.
import {chatHistoryHashes,DIRECT_TRANSPORT} from './qq-life-wire.mjs';
import {hiddenByLimit,withdrawnText,contactLimit,romanticText} from './qq-boundaries.mjs';
import {repairText} from './qq-decisions.mjs';
import {ownStop} from './qq-self.mjs';

// Added to the existing bounded recent-event query. Task, session, epoch,
// actor and delivery constraints are inherited from that query. Check the
// run separately, leaving the old transcript scope entirely untouched.
export const referencedRunSql=`CASE WHEN i.reference_json IS NOT NULL AND i.reference_task_id IS NOT NULL
    AND t.state='completed' AND t.error_code IS NULL AND t.context_version=2 AND t.context_output_cursor=1
    AND e.rowid>=cur.rowid-6 AND e.received_at>=cur.received_at-86400000
    AND t.context_finalize_token IS NOT NULL AND t.id NOT GLOB 'qqasr-*'
    AND z.error_code IS NULL AND z.turn_id IS NOT NULL
    AND t.created_at=i.captured_at AND i.captured_at=e.received_at AND i.id='ctx:'||e.event_key
    AND t.input_text=i.user_text AND length(i.user_text) BETWEEN 1 AND 3000 AND length(t.output_text) BETWEEN 1 AND 4000
    AND i.raw_attachments_json='[]' AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id)
    AND EXISTS(SELECT 1 FROM chat_events h WHERE h.event_key=i.event_key AND h.owner_openid=t.owner_openid
      AND h.epoch=t.epoch AND h.kind='user' AND h.received_at=e.received_at
      AND h.reference_json=i.reference_json AND h.user_text=i.user_text)
    AND EXISTS(SELECT 1 FROM context_worksets w JOIN context_workset_inputs a ON a.workset_id=w.id
      WHERE w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
        AND w.creator_actor_openid=w.owner_openid AND w.created_input_id=i.id AND w.current_task_id=t.id
        AND w.closed_at IS NULL AND w.next_task_id IS NULL AND w.accepted_cursor=1 AND w.consumed_cursor=1
        AND a.cursor=1 AND a.input_id=i.id AND a.accepted_by_input_id=i.id AND a.relation='new_task')
    AND json_valid(z.snapshot_json) AND json_valid(z.input_json) AND json_valid(z.result_json)
    AND json_valid(i.reference_json) AND json_valid(i.reference_work_ids_json)
  THEN CASE WHEN json_extract(z.snapshot_json,'$.transport','$.throughCursor','$.settings.webSearch')
        =json_array('${DIRECT_TRANSPORT}',1,json('false'))
      AND json_extract(z.snapshot_json,'$.route.provider') IN ('astra','deepseek')
      AND json_extract(z.input_json,'$[0].content[1].text')=i.user_text
      AND json_extract(z.result_json,'$.backend','$.status','$.turnId','$.text',
        '$.context.worksetId','$.context.finalizeToken','$.context.consumedCursor',
        '$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider','$.dialogueAttempts[#-1].error')
        =json_array('${DIRECT_TRANSPORT}','completed',z.turn_id,t.output_text,t.context_workset_id,
          t.context_finalize_token,1,z.turn_id,json_extract(z.snapshot_json,'$.route.provider'),NULL)
      THEN json_array(z.project_id,json_extract(z.snapshot_json,'$.settings.instructionsHash'),t.output_text,
        i.reference_task_id,i.reference_work_ids_json,
        CASE WHEN i.reference_json=json_object('native_reference_id',json_extract(i.reference_json,'$.native_reference_id'))
          THEN json_extract(i.reference_json,'$.native_reference_id') END,
        CASE WHEN i.reference_json=json_object('message_reference',
            json_object('message_id',json_extract(i.reference_json,'$.message_reference.message_id')))
          THEN json_extract(i.reference_json,'$.message_reference.message_id') END,
        (SELECT CASE WHEN length(meta)<=12000 AND json_valid(meta)
            THEN json_extract(meta,'$.所引消息.说话者','$.所引消息.文字') END
          FROM (SELECT substr(body,1,instr(body,char(10))-1) AS meta
            FROM (SELECT json_extract(z.input_json,'$[0].content[0].text') AS body)))) END END`;

const grants=new WeakMap();
function complete(row) {
  if(!row||row.through!==1||row.bubbles?.length!==0||row.media||row.missed||row.failed||row.late||row.unconfirmed
      ||!Number.isSafeInteger(row.event_order)||row.event_order<1||!Number.isSafeInteger(row.arrived)
      ||row.observed!==row.event_order||!Array.isArray(row.pages)||!row.pages.length||row.pages.length>4
      ||row.delivered!==row.pages.at(-1).at||row.pages.some((p,i)=>!p||p.order!==row.event_order
        ||!Number.isSafeInteger(p.at)||p.at<(row.pages[i-1]?.at??row.arrived)||!Number.isSafeInteger(p.receipt)
        ||p.receipt<=(row.pages[i-1]?.receipt??0)||typeof p.text!=='string'||!p.text.trim()))return false;
  return row.output_text===row.pages.map(p=>p.text).join('\n');
}
function stamp(row){
  return JSON.stringify([row.event_order,row.nextOrder,row.arrived,row.input_text,row.output_text,row.pages]);
}

// The previous prompt identifies which words were seen, never grants them.
// A user message has one incoming ID repeated across its answer's pages.
// Each outgoing QQ bubble has its own ID and must match a single receipt.
// Only that page can be quoted. Neither its prompt nor sibling pages travel.
function origin(rows,parts,row,task,works,native,message,quote) {
  const id=native??message;
  if(typeof id!=='string'||!id||/[\s\u0000-\u001f\u007f]/u.test(id)||id.length>512)return;
  const prior=parts.filter(p=>p.event_order<row.event_order);
  const incoming=prior.filter(p=>(native?p.incoming_ref:p.incoming_id)===id);
  const outgoing=prior.filter(p=>(native?p.sent_ref:p.sent_id)===id);
  if(incoming.length&&outgoing.length||outgoing.length>1)return;
  const source=incoming[0]??outgoing[0];
  if(!source||incoming.some(p=>p.event_order!==source.event_order)
      ||source.proof_id!==task||!source.proof_work||works!==JSON.stringify([source.proof_work]))return;
  const old=rows.find(r=>r.event_order===source.event_order);
  if(!old?.scoped||old.reference||!complete(old)||old.delivered>row.arrived||row.arrived-old.arrived>86400000)return;
  const speaker=outgoing.length?'虚照':'对方';
  let text=old.input_text;
  if(outgoing.length){
    const page=old.pages[source.msg_seq-1];
    if(!source.exact_page||!page||page.receipt!==source.receipt||page.at!==source.delivered_at
        ||page.order!==source.observed_event_order||page.text!==source.content)return;
    text=page.text;
  }
  const cited=typeof quote==='string'?JSON.parse(quote):quote;
  if(!Array.isArray(cited)||cited[0]!==speaker||cited[1]!==text)return;
  return {order:old.event_order,at:old.arrived,words:old.input_text,answer:old.output_text,
    joined:old.pages.map(p=>p.text).join(''),speaker,text};
}

export function registerReferencedTurn(rows,parts,projectId){
  const row=rows.find(r=>r.reference);
  if(!row||!complete(row)||row.scoped||!projectId)return;
  const proof=parts.find(p=>p.event_order===row.event_order)?.referenced_run;
  if(!proof)return;
  const [project,hash,answer,...ref]=JSON.parse(proof);
  if(project!==projectId||!chatHistoryHashes.includes(hash)
      ||answer!==row.output_text&&answer!==row.pages.map(p=>p.text).join('\n\n'))return;
  let original;
  try{original=origin(rows,parts,row,...ref);}catch{/* No source can be granted by a malformed quote. */}
  grants.set(row.pages,{stamp:stamp(row),original});
}

// A topic change in her own hypothetical is not the user's instruction.
// Withdrawal, privacy and release checks still apply to both speakers.
function visible(limits,order,words,...answers){
  const texts=[words,...answers];
  return order>limits.withhold&&!ownStop(words)&&!hiddenByLimit(limits,'event:'+order,...texts)
    &&texts.every(t=>repairText(t)&&!withdrawnText(t)&&!contactLimit(t)&&!romanticText(t)
      &&!/(?:保密|隐私|私密|真实姓名|住在|联系方式|病历|账户|账号|证件|不要外传)/u.test(t));
}

// The next event is the chronological successor, not necessarily the lead.
// A shallow copy in the immediate dialogue path retains the same pages.
// JSON, a cached summary, or merely a flag cannot recreate a grant.
export function referencedTurn(row,next,limits){
  const grant=grants.get(row?.pages);
  if(!grant||!row.reference||row.scoped||!complete(row)||grant.stamp!==stamp(row)
      ||!Number.isSafeInteger(limits?.withhold)||!(limits.suppressed instanceof Set)
      ||row.nextOrder!==row.event_order+1||row.nextOrder!==next?.eventOrder
      ||!Number.isSafeInteger(next.receivedAt)||row.delivered>next.receivedAt||next.receivedAt-row.arrived>86400000
      ||!visible(limits,row.event_order,row.input_text,row.output_text,row.pages.map(p=>p.text).join('')))return;
  const pair={source:'event:'+row.event_order,at:new Date(row.arrived+28800000).toISOString().slice(0,16).replace('T',' '),
    对方:[row.input_text],虚照:row.output_text,来源:'对方当时引用了另一条消息。这里只保留这轮新说的话和已送达的回答。'};
  const old=grant.original;
  if(old&&next.receivedAt-old.at<=86400000&&visible(limits,old.order,old.words,old.answer,old.joined,old.text)){
    pair.当时引用={source:'event:'+old.order,说话者:old.speaker,文字:old.text};
    pair.来源='对方当时引用了'+(old.speaker==='虚照'?'虚照已发出的那条':'自己的旧')+'消息。新说的话和所引原文分列。';
  }
  return pair;
}

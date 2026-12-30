// Reconstruct one read-only conversation turn from the actual accepted inputs,
// the request that consumed them and QQ's delivery receipts. No new durable
// state. Image pointers never appear in the proof, metadata or log output.
import {createHash} from 'node:crypto';
import {MODEL,rows} from './state.mjs';
import {DEEPSEEK_MODEL} from './qq-model-policy.mjs';
import {chatHistoryHashes,DIRECT_TRANSPORT,deliveredMediaProfiles,speakerReceipts} from './qq-life-wire.mjs';
import {completedVoice} from './context-inputs.mjs';
import {formatMathText,wantsMathSource} from './math-format.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
const live=new WeakMap();
const maxAge=30*60*1000;
const imageTypes=['image/jpeg','image/gif','image/png','image/webp'];

// One bounded statement for all likely media turns. Drive each lookup from
// event rowid, not the owner, workset history or delivery logs. A burst has
// at most 32 members, an upload at most 4 parts and a reply at most 5 slots.
function selectMedia(submitting){
  return `SELECT e.rowid AS seq,t.id,t.event_key,t.context_output_cursor AS n,t.output_text,
    z.input_json,z.submission_key,m.provider,
    json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
      '$.settings.model','$.settings.instructionsHash') AS profile,
    json_extract(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,'$.textHash') AS text_hash,
    (SELECT json_group_array(json_array(a.cursor,x.rowid,x.received_at,i.user_text,i.raw_text,
      ${completedVoice('i')},i.intake_task_id GLOB 'qqasr-*',i.raw_attachments_json,
      (SELECT json_group_array(json_array(f.file_index,f.mime,f.source_url,f.filename,f.declared_size,
          u.task_id IS NOT NULL))
        FROM context_input_files f LEFT JOIN input_files u
          ON u.task_id=i.intake_task_id AND u.file_index=f.file_index AND u.task_id=f.legacy_task_id
          AND u.file_index=f.legacy_file_index AND u.mime=f.mime AND u.filename=f.filename
          AND u.declared_size IS f.declared_size AND u.source_url=f.source_url
        WHERE f.input_id=i.id)))
      FROM context_workset_inputs a
      CROSS JOIN context_inputs i ON i.id=a.input_id
      CROSS JOIN tasks src ON src.id=i.intake_task_id
      CROSS JOIN events x ON x.event_key=i.event_key
      WHERE a.workset_id=w.id AND a.cursor BETWEEN 1 AND w.accepted_cursor
        AND a.accepted_by_input_id=w.created_input_id
        AND ((a.cursor=1 AND a.input_id=w.created_input_id AND a.relation='new_task' AND src.id=t.id)
          OR (a.cursor>1 AND a.relation='add_to_task' AND src.state='merged'))
        AND src.event_key=i.event_key AND src.context_workset_id=w.id AND src.owner_openid=t.owner_openid
        AND src.epoch=t.epoch AND src.context_version=2 AND src.cancel_requested=0 AND src.active=0
        AND src.input_text=i.user_text AND src.created_at=i.captured_at AND i.captured_at=x.received_at
        AND i.id='ctx:'||i.event_key AND i.owner_openid=t.owner_openid AND i.actor_openid=t.owner_openid
        AND i.epoch=t.epoch AND i.source_kind='qq' AND i.state='classified' AND i.input_error IS NULL
        AND i.reference_json IS NULL AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]'
        AND length(i.user_text)<=3000 AND substr(trim(i.user_text),1,1)<>'/'
        AND x.rowid=e.rowid+a.cursor-1 AND x.owner_openid=t.owner_openid AND x.target_id=t.owner_openid
        AND x.actor_openid=t.owner_openid AND x.conversation_kind='private' AND x.processed=1 AND x.proactive=0
        AND x.event_key='c2c:'||x.target_id||':'||x.msg_id) AS members,
    (SELECT json_group_array(json_array(o.msg_seq,o.state,o.content,p.page,d.rowid,d.delivered_at,
        d.observed_event_order, o.id='reply:context:'||e.event_key,
        o.task_id=t.id AND o.event_key=e.event_key AND f.outbox_id IS NULL
        AND ((o.id='task:'||t.id||':'||p.page AND p.task_id=t.id
            AND (od.outbox_id IS NULL OR (od.mode='passive' AND od.purpose='result')))
          OR (o.id='reply:context:'||e.event_key AND o.msg_seq=1 AND p.outbox_id IS NULL))
        AND ((o.state='sent' AND d.event_key=e.event_key AND d.source_task_id=t.id
            AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch AND d.content=o.content AND trim(d.message_id)<>'')
          OR (o.state IN ('pending','sending') AND d.outbox_id IS NULL))))
      FROM outbox o LEFT JOIN outbox_pages p ON p.outbox_id=o.id
      LEFT JOIN outbox_delivery od ON od.outbox_id=o.id
      LEFT JOIN outbox_files f ON f.outbox_id=o.id
      LEFT JOIN chat_deliveries d ON d.outbox_id=o.id
      WHERE o.owner_openid=t.owner_openid AND o.msg_id=e.msg_id) AS delivery
    FROM json_each(?) hit
    CROSS JOIN events e ON e.rowid=hit.value
    CROSS JOIN tasks t ON t.event_key=e.event_key AND t.owner_openid=e.owner_openid
    CROSS JOIN sessions s ON s.id=1 AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch
    CROSS JOIN context_worksets w ON w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    CROSS JOIN workspace_task_runs z ON z.task_id=t.id AND z.owner_openid=t.owner_openid AND z.epoch=t.epoch
    CROSS JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch
    WHERE s.halted=0 AND s.kind='private' AND s.target_id=s.owner_openid AND s.owner_openid=? AND s.epoch=?
      AND t.context_version=2 AND t.state='completed' AND t.active=0 AND t.cancel_requested=0 AND t.error_code IS NULL
      AND t.context_finalize_token IS NOT NULL AND t.context_output_cursor BETWEEN 1 AND 32
      AND length(t.output_text) BETWEEN 1 AND 12000
      AND w.creator_actor_openid=t.owner_openid AND w.current_task_id=t.id AND w.next_task_id IS NULL
      AND w.closed_at IS NULL AND w.accepted_cursor=t.context_output_cursor
      AND w.consumed_cursor=w.accepted_cursor AND w.submitted_cursor=w.accepted_cursor
      AND z.project_id=? AND z.admitted=1 AND z.state='finished' AND z.workspace_id IS NULL AND z.cancel_sent=0
      AND z.items_done=1 AND z.artifacts_done=1 AND z.error_code IS NULL AND trim(z.turn_id)<>''
      AND length(z.input_json) BETWEEN 1 AND 131072 AND m.recovery=0 AND m.provider IN ('astra','deepseek')
      AND m.reason NOT IN ('reading','material')
      AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
        '$.contextVersion','$.transport','$.throughCursor','$.route.mode','$.route.provider','$.settings.webSearch')
        =json_array(2,?,w.accepted_cursor,m.mode,m.provider,json('false'))
      AND json_extract(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,
        '$.transport','$.inputHash','$.id','$.tools')=json_array(?,z.submission_key,z.turn_id,0)
      AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
        '$.backend','$.status','$.errorCode','$.text','$.toolItems','$.files','$.context.worksetId',
        '$.context.finalizeToken','$.context.attemptedCursor','$.context.consumedCursor','$.context.submittedCursor',
        '$.turnStatus','$.turnId','$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider','$.dialogueAttempts[#-1].error')
        =json_array(?,'completed',NULL,t.output_text,json('[]'),json('[]'),w.id,t.context_finalize_token,
          w.accepted_cursor,w.consumed_cursor,w.submitted_cursor,'completed',z.turn_id,z.turn_id,m.provider,NULL)
      ${submitting?`AND EXISTS(SELECT 1 FROM tasks current
        CROSS JOIN events cur ON cur.event_key=current.event_key
        CROSS JOIN workspace_task_runs run ON run.task_id=current.id
        WHERE current.id=? AND current.lease_token=? AND current.lease_until>? AND current.active=1
          AND current.cancel_requested=0 AND current.state='submitting' AND current.context_version=2
          AND current.owner_openid=s.owner_openid AND current.epoch=s.epoch
          AND cur.rowid=? AND cur.received_at=? AND cur.target_id=s.owner_openid AND cur.actor_openid=s.owner_openid
          AND cur.owner_openid=s.owner_openid AND cur.conversation_kind='private' AND cur.proactive=0
          AND cur.processed=1 AND cur.reply_deadline>? AND run.owner_openid=s.owner_openid AND run.epoch=s.epoch
          AND run.project_id=z.project_id AND run.admitted=1 AND run.state='submitting' AND run.cancel_sent=0
          AND json_extract(CASE WHEN json_valid(run.snapshot_json) THEN run.snapshot_json END,
            '$.transport','$.settings.webSearch')=json_array(?,json('false')))`:''}`;
}

function verifyInputs(record,lead){
  const [model,profile]=JSON.parse(record.profile);
  if(!chatHistoryHashes.includes(profile)||model!==(record.provider==='astra'?MODEL:DEEPSEEK_MODEL)
      ||record.submission_key!==digest(record.input_json)||record.text_hash!==digest(record.output_text))return;
  const wire=JSON.parse(record.input_json),members=JSON.parse(record.members).sort((a,b)=>a[0]-b[0]);
  if(!Array.isArray(wire)||wire.length!==record.n||members.length!==record.n)return;
  const inputs=[],files=[];
  for(const [j,[cursor,order,at,text,raw,spoken,asr,attachments,metadata]] of members.entries()){
    if(cursor!==j+1||order!==record.seq+j||order>=lead.eventOrder||!Number.isSafeInteger(at)
        ||at>lead.receivedAt||j&&at<inputs[j-1].at)return;
    const item=wire[j],content=item?.content;
    if(item?.role!=='user'||!Array.isArray(content)||content[0]?.type!=='input_text')return;
    const marker=JSON.parse(content[0].text.split('\n').at(-1));
    if(marker.eventId!=='event:'+order)return;
    // Pre-38 clients inserted a default request for a blank caption. It
    // authenticates that envelope but is never projected as the user's words.
    if(content.length!==1||text){
      if(content.length!==2||content[1]?.type!=='input_text'||content[1].text!==(text||'看看这张图。'))return;
    }
    const voice=spoken===1,voiceUnavailable=asr===1&&attachments==='[{"content_type":"voice","transcription":"unavailable"}]';
    const caption=(raw??'').trim(),prefix=(caption?caption+'\n':'')+'（语音转写）';
    if(asr&&!voice&&!voiceUnavailable)return;
    if(voice?(!text.startsWith(prefix)||text.length<=prefix.length):caption!==text)return;
    const rawFiles=JSON.parse(attachments),uploaded=typeof metadata==='string'?JSON.parse(metadata):metadata;
    if(!Array.isArray(uploaded)||!Array.isArray(rawFiles)||!asr&&rawFiles.length!==uploaded.length
        ||!uploaded.length&&!text||files.length+uploaded.length>4)return;
    if(deliveredMediaProfiles.includes(profile)||marker.本轮第几条!==undefined){
      if(marker.本轮第几条!==cursor||(marker.本条图片数??0)!==uploaded.length
          ||marker.语音!==(voice?'已转写':voiceUnavailable?'未能转写，内容未知':undefined)
          ||!text&&content.length!==1)return;
    }
    for(const [j,[fileIndex,mime,source_url,filename,size,matched]] of uploaded.sort((a,b)=>a[0]-b[0]).entries()){
      if(fileIndex!==j||!imageTypes.includes(mime)||!source_url||matched!==1)return;
      if(!asr&&(rawFiles[j]?.content_type!==mime||![source_url,source_url.slice(6)].includes(rawFiles[j]?.url)))return;
      files.push({order,fileIndex,mime,source_url,filename,size});
    }
    inputs.push({order,at,text,images:uploaded.length,voice,...(voiceUnavailable?{voiceUnavailable}:{})});
  }
  return {inputs,files,profile};
}

function verifyPages(record,inputs,lead){
  const slots=JSON.parse(record.delivery).sort((a,b)=>a[0]-b[0]),pages=[],parts=[];
  let pending=false,late=false,order=record.seq-1,at=inputs[0].at,receipt=0;
  for(const [j,[seq,state,text,page,id,time,seen,ack,ok]] of slots.entries()){
    if(ok!==1||seq!==j+1||!text?.trim()||ack&&state!=='sent')return;
    if(!ack){
      if(page!==parts.length+1)return;
      parts.push(text);
      order=Math.max(order,inputs.at(-1).order);
      at=Math.max(at,inputs.at(-1).at);
    }
    if(state!=='sent'){pending=true;continue;}
    if(pending||!Number.isSafeInteger(id)||id<=receipt||!Number.isSafeInteger(time)||time<at
        ||!Number.isSafeInteger(seen)||seen<Math.max(order,record.seq))return;
    if(seen<lead.eventOrder?time>lead.receivedAt:time<lead.receivedAt)return;
    order=seen;at=time;receipt=id;
    if(!ack){
      if(seen>=lead.eventOrder)late=true;
      pages.push({order,at,receipt,text});
    }
  }
  if(!parts.length)return;
  const matches=text=>text===parts.join('\n')||text===parts.join('\n\n');
  if(!matches(record.output_text)){
    if(wantsMathSource(inputs.map(i=>i.text).join('\n')))return;
    const rendered=formatMathText(record.output_text);
    if(rendered.issues.length||!matches(rendered.text))return;
  }
  return {pages:pending?[]:pages,delivery:pending?'pending':late?'late':'confirmed',late:pending||late,
    ...(!pending?{receipt:JSON.stringify([record.text_hash,record.output_text])}:{})};
}

async function readMedia(c,task,lead,ids,fence){
  const result=await rows(c,selectMedia(!!fence),[JSON.stringify(ids),task.owner_openid,task.epoch,
    c.env.OPENAI_PROJECT_ID,DIRECT_TRANSPORT,DIRECT_TRANSPORT,DIRECT_TRANSPORT,...(fence||[])]);
  const out=new Map();
  for(const record of result){
    try{
      const verified=verifyInputs(record,lead);
      if(!verified)continue;
      const {inputs,files,profile}=verified;
      const delivery=verifyPages(record,inputs,lead);
      if(!delivery)continue;
      // A text answer crossing a new photo/voice also belongs to the
      // timeline. Only the immediate, fully delivered speaker can supply it.
      if(!files.length&&!inputs.some(x=>x.voice||x.voiceUnavailable)
          &&(delivery.delivery!=='late'||!speakerReceipts.includes(profile)
            ||inputs.at(-1).order+1!==lead.eventOrder||lead.receivedAt-inputs[0].at>180000))continue;
      const proof={inputs,hash:record.submission_key,...delivery};
      out.set(record.seq,{proof,files,key:digest(JSON.stringify([record.id,record.event_key,proof,files]))});
    }catch{ /* A malformed member invalidates the whole exchange. */ }
  }
  return out;
}

// Only the short-lived reader gets these clones. The original rows retain
// their old, narrower permissions for routing, memory, tools and continuations.
export async function mediaHistory(c,task,ctx,recent){
  const lead=ctx.inputs[0];
  if(!c.modelMode||c.env.ADMIN_ONLY!=='1'||!c.env.OPENAI_PROJECT_ID||ctx.previousIntakeNotice
      ||ctx.inputs.some(i=>i.reference)||c.canSpend&&!c.canSpend({d1:1,reserve:6}))return recent;
  const incoming=ctx.inputs.some(i=>i.voice||i.voiceUnavailable||i.attachments?.length);
  const ids=recent.slice(0,3).filter(r=>!r.reference&&!r.failed&&!r.webReply&&r.through>=1&&r.through<=32
    &&r.arrived>=lead.receivedAt-7200000&&r.event_order+r.through<=lead.eventOrder
    &&(r.media||r.through!==r.bubbles.length+1||r.bubbles.some(b=>b[4])
      ||incoming&&r.late&&r.event_order+r.through===lead.eventOrder)).map(r=>r.event_order);
  if(!ids.length)return recent;
  try{
    const records=await readMedia(c,task,lead,ids);
    return recent.map(r=>{
      const entry=records.get(r.event_order);
      if(!entry||entry.proof.inputs.length!==r.through||entry.proof.inputs[0].at!==r.arrived
          ||entry.proof.inputs[0].text!==r.input_text)return r;
      const {proof,key}=entry;
      if(entry.files.length&&lead.receivedAt-r.arrived<=maxAge){
        live.set(proof,{key,id:task.id,order:r.event_order,at:r.arrived,
          lead:{eventOrder:lead.eventOrder,receivedAt:lead.receivedAt}});
      }
      return {...r,multimodal:proof};
    });
  }catch{console.warn(JSON.stringify({code:'qq_media_history_unavailable'}));return recent;}
}

// Recheck the original workset, every receipt, paired upload and the active
// submission lease at download time. A deserialized or cross-task proof
// cannot grant access. An expired or changed source costs no model retry.
export async function historicalImages(c,task,proof){
  const held=live.get(proof);
  if(!held||held.id!==task.id||c.env.ADMIN_ONLY!=='1'||!task.lease_token)return [];
  try{
    const now=c.now();
    if(now<held.lead.receivedAt||now-held.at>maxAge||c.canSpend&&!c.canSpend({d1:1,http:1,reserve:6}))return [];
    const actual=(await readMedia(c,task,held.lead,[held.order],
      [task.id,task.lease_token,now,held.lead.eventOrder,held.lead.receivedAt,now,DIRECT_TRANSPORT])).get(held.order);
    if(!actual||actual.key!==held.key||JSON.stringify(proof)!==JSON.stringify(actual.proof))return [];
    return actual.files.map(({order,fileIndex,mime,source_url})=>({order,fileIndex,mime,source_url}));
  }catch{console.warn(JSON.stringify({code:'qq_media_recheck_unavailable'}));return [];}
}

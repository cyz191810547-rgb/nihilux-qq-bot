// No access to a general-purpose tool runner. Only QQ input images admitted
// under this lease and DeepSeek's own read-only web tools are supported.
import { first, fetchJson, RemoteError } from './state.mjs';
import { DEEPSEEK_MODEL, DEEPSEEK_EFFORT, hasDeepSeek, continuationAllowed, publicUrl } from './qq-models.mjs';
import { mediaConversation, speakerConversation, speakerReceipts, dialogueProfile, DIRECT_TRANSPORT, stageActor, stageTextReply, TEXT_REPLY_HASH, publicLine, blankSpeech, controlInSpeech, languageReading } from './qq-life-wire.mjs';
import { trustedQQFileUrl, MAX_FILE_BYTES } from './files.mjs';
import { downloadFileBytes } from './model-files.mjs';
import { attachEarlier } from './qq-media-thread.mjs';

const fail=code=>{throw new RemoteError(code);};
const identifier=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,160}$/.test(id) ? 'ds:'+id : null;
const known=model=>typeof model==='string' && /^(deepseek-flash|deepseek-v4\.1-flash)(?:-\d{4,8})?$/i.test(model);
const valid=n=>Number.isSafeInteger(n) && n>=0 && n<=4_000_000;
export function deepUsage(u){
  if(!valid(u?.prompt_tokens)||!valid(u?.completion_tokens))return null;
  const cache=u.prompt_cache_hit_tokens??u.prompt_tokens_details?.cached_tokens;
  if(!valid(cache)||cache>u.prompt_tokens ||
      (u.prompt_tokens_details?.cached_tokens!=null&&u.prompt_tokens_details.cached_tokens!==cache) ||
      (u.prompt_cache_miss_tokens!=null &&
      u.prompt_cache_miss_tokens!==u.prompt_tokens-cache) || (u.total_tokens!=null &&
      u.total_tokens!==u.prompt_tokens+u.completion_tokens))return null;
  return {input_tokens:u.prompt_tokens, output_tokens:u.completion_tokens,input_tokens_details:{cached_tokens:cache}};
}

function imageType(b) {
  if (b.length<12)return null;
  if (b.toString('hex',0,8)==='89504e470d0a1a0a')return 'image/png';
  if (b.toString('hex',0,3)==='ffd8ff')return 'image/jpeg';
  if (['GIF87a','GIF89a'].includes(b.toString('latin1',0,6)))return 'image/gif';
  if (b.toString('latin1',0,4)==='RIFF' && b.toString('latin1',8,12)==='WEBP')return 'image/webp';
  return null;
}

// Rejoin both independent upload pointers. A name or a quoted URL cannot
// authorize a download. Never write inline image bytes or signed URLs to a
// conversation snapshot, usage record, event log or provider-visible text.
export async function withImages(c,task,prepared) {
  const input=prepared.input.map(m=>({...m,content:[...m.content]}));
  let room=12*1024*1024,count=0,unavailable=0;
  for (const [n,item] of prepared.context.inputs.entries())for (const f of item.attachments) {
    if(++count>4 || prepared.web || !f.mime?.startsWith('image/'))fail('dialogue_image_invalid');
    const row=await first(c,`SELECT z.source_url FROM context_input_files z
      JOIN context_inputs i ON i.id=z.input_id AND i.intake_task_id=z.legacy_task_id AND i.event_key=?
      JOIN input_files f ON f.task_id=i.intake_task_id AND f.file_index=z.file_index AND f.mime=z.mime
        AND f.filename=z.filename AND f.source_url=z.source_url AND f.declared_size IS z.declared_size
      JOIN context_workset_inputs x ON x.input_id=i.id AND x.cursor=? AND x.accepted_by_input_id=?
      JOIN context_worksets w ON w.id=x.workset_id AND w.owner_openid=i.owner_openid AND w.epoch=i.epoch
      JOIN tasks t ON t.id=w.current_task_id AND t.context_workset_id=w.id AND t.owner_openid=w.owner_openid AND t.epoch=w.epoch
      JOIN tasks src ON src.id=i.intake_task_id AND src.epoch=t.epoch AND src.owner_openid=t.owner_openid
        AND src.context_workset_id=w.id AND src.event_key=i.event_key AND src.cancel_requested=0 AND (src.id=t.id OR src.state='merged')
      JOIN events e ON e.event_key=i.event_key AND e.owner_openid=i.owner_openid AND e.rowid=? AND e.processed=1
        AND e.actor_openid=t.owner_openid AND e.target_id=t.owner_openid AND e.proactive=0 AND e.conversation_kind='private'
      JOIN sessions s ON s.id=1 AND s.owner_openid=t.owner_openid AND s.target_id=t.owner_openid AND s.epoch=t.epoch
      WHERE i.id=? AND i.state='classified' AND i.input_error IS NULL AND i.actor_openid=s.owner_openid AND i.source_kind='qq'
        AND z.file_index=? AND z.legacy_file_index=z.file_index AND z.mime=? AND z.filename=? AND z.declared_size IS ?
        AND w.closed_at IS NULL AND w.next_task_id IS NULL AND s.kind='private' AND s.halted=0
        AND t.id=? AND t.owner_openid=? AND t.epoch=? AND t.lease_token=? AND t.lease_until>?
        AND t.state='submitting' AND t.cancel_requested=0 AND t.active=1`,
      [item.eventKey,item.cursor,prepared.context.inputs[0].id,item.eventOrder,item.id,f.fileIndex,f.mime,f.filename,
        f.declaredSize,task.id,task.owner_openid,task.epoch,task.lease_token,c.now()]);
    if(!row)fail('dialogue_image_invalid');
    // A broken claim fails the entire handoff. A verified but expired QQ
    // download has a known position: keep the rest of the exchange usable.
    const url=trustedQQFileUrl(row.source_url);
    let bytes;
    try{
      if(!room)fail('file_size_limit');
      bytes=await downloadFileBytes(c,url,Math.min(MAX_FILE_BYTES,room),{},true);
    }catch(e){
      if(!['file_expired','file_empty','file_download_failed','file_network_unavailable','file_size_limit'].includes(e?.code))throw e;
      unavailable++;
      input[n].content.push({type:'input_text',text:JSON.stringify({本轮第几张图:count,图片:'未能读取，内容未知'})});
      continue;
    }
    if(imageType(bytes)!==f.mime)fail('dialogue_image_invalid');
    room-=bytes.length;
    input[n].content.push({type:'input_image',image_url:'data:'+f.mime+';base64,'+bytes.toString('base64')});
  }
  if(unavailable&&unavailable===count&&!prepared.context.inputs.some(i=>i.userText.trim()))
    fail('dialogue_image_invalid');
  count+=await attachEarlier(c,task,prepared,input,{room,count,imageType});
  // A stop can commit while D1 returns the claim or a file is loading.
  // Check the latest session and delivery window before a paid POST. When plain text
  // was atomically transitioned to submitting moments ago in advanceDialogue (which
  // already verified lease, session, event reply_deadline, and workset), skip the
  // redundant immediate D1 round-trip.
  const justAdmittedPlain = count === 0 && !prepared.previous?.length
    && Number.isSafeInteger(prepared.freshSubmittingAt) && c.now() - prepared.freshSubmittingAt < 250;
  if ((count||prepared.route) && !justAdmittedPlain){
    const now=c.now();
    if(!await first(c,`SELECT t.id FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      JOIN workspace_task_runs r ON r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch
      WHERE t.id=? AND t.lease_token=? AND t.lease_until>? AND t.active=1 AND t.state='submitting' AND t.cancel_requested=0
        AND s.id=1 AND s.halted=0 AND s.kind='private' AND s.target_id=s.owner_openid
        AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private' AND e.actor_openid=s.owner_openid
        AND e.target_id=s.owner_openid AND e.reply_deadline>? AND r.admitted=1 AND r.state='submitting'`,
      [task.id,task.lease_token,now,now]))fail('dialogue_interrupted');
  }
  return input;
}

function links(annotations,calls){
  const urls=[];
  const sources=v=>Array.isArray(v)?v.slice(0,32):[];
  for(const a of [...sources(annotations),...calls.slice(0,20).flatMap(c=>[c?.page,...sources(c?.sources),...sources(c?.action?.sources)])]){
    const href=a?.url_citation?.url??a?.url;
    if(publicUrl(href,true)&&!urls.includes(href))urls.push(href);
    if(urls.length>=24)break;
  }
  return urls;
}
export const noWebEvidence='这次没有拿到可核实的网页结果。';
export function webReply(text,calls,annotations) {
  if(!calls.length)return noWebEvidence;
  const urls=links(annotations,calls);
  if(!urls.length)return noWebEvidence;
  if(!publicLine(text))fail(text?.trim()?'dialogue_protocol':'dialogue_empty');
  const written=text.match(/https?:\/\/[^\s<>"“”）\]，。！？、；]+/giu)||[];
  if(written.some(s=>!urls.includes(s.replace(/[).,;!]+$/u,''))&&!urls.includes(s)))return noWebEvidence;
  const result=[text.trim(),...urls.slice(0,2).filter(u=>!text.includes(u))].join('\n');
  return publicLine(result)?result:noWebEvidence;
}
export function imageFailure(e){
  return e?.code==='dialogue_image_invalid'||e?.code?.startsWith('file_')
    ? '图片没能读到。请重发清晰的 JPG、PNG、WebP 或 GIF，单张不超过 10 MB，总计不超过 12 MB。' : null;
}
const errors={
  deepseek_key:'DeepSeek 的密钥未就绪，请检查引擎中的加密配置。',
  deepseek_balance:'DeepSeek 余额不足。这条没有改用其他模型。',
  deepseek_busy:'DeepSeek 暂时繁忙，这次没有重复请求。稍后再发一次吧。',
  deepseek_limit:'这轮推理没能在长度限制内完成。可以把问题拆短一点。',
  deepseek_filter:'这条消息没有获得可显示的回复。',
  deepseek_envelope:'DeepSeek 没返回完整的对话结果，没有重复请求。',
  deepseek_provider_json:'DeepSeek 的响应格式不完整，没有重复请求。',
  deepseek_json:'这次没收到完整的对话正文，没有重复请求。',
  deepseek_empty:'这次没收到可以显示的完整正文。',
  deepseek_protocol:'这次没能安全地显示完整回复，没有重复请求。',
  deepseek_preflight:'这次没能确认当前会话，未发起模型请求。',
  deepseek_timeout:'这次没等到 DeepSeek 的完整回复，没有重复提交。',
};
function errorCode(e){
  if([401,403].includes(e?.status))return 'deepseek_key';
  if(e?.status===402)return e.creditDenied?'deepseek_balance':'deepseek_envelope';
  if(e?.status===429||e?.status>=500)return 'deepseek_busy';
  if(imageFailure(e))return 'dialogue_image_invalid';
  if(Object.hasOwn(errors,e?.code))return e.code;
  if(['network_unknown','response_read_unknown','pump_deadline_exhausted'].includes(e?.code))return 'deepseek_timeout';
  if(e?.code==='invalid_response_json')return 'deepseek_provider_json';
  if(e?.code==='dialogue_protocol')return 'deepseek_protocol';
  if(e?.code==='dialogue_empty')return 'deepseek_empty';
  return 'deepseek_envelope';
}

export function deepRequest(web=false, readLink=false, effort=DEEPSEEK_EFFORT) {
  // Native JSON mode can replace output with spaces on a normal stop.
  // The speaker still owes one complete object, checked by stageActor.
  const reasoningEffort = ['low','medium','high','max'].includes(effort) ? effort : DEEPSEEK_EFFORT;
  return {model:DEEPSEEK_MODEL,thinking:{type:'enabled'},reasoning_effort:reasoningEffort,stream:false,
    ...(web ? {tools:[{type:'deepseek_web_search'},...(readLink?[{type:'deepseek_read_url'}]:[])]} : {})};
}

// This branch is never available to a conversation, an image, a tool
// response or the reader. Structured-looking replies still go through
// the strict decoder. No private update is ever returned to the caller.
function stageMaterial(result){
  const text=result.text.trim();
  if(/^(?:\{|\[\s*\{|```)/u.test(text)){
    const staged=stageActor(result,{material:true});
    if(staged.qqActor.failed||staged.qqActor.quiet)return staged;
    const dropped=staged.qqActor.change||staged.qqActor.dropped;
    return {...staged,qqActor:{version:1,...(dropped?{dropped:true}:{})}};
  }
  if(!publicLine(text)||/^(?:本句|接着|编号|类别|act|cue|echo|focus)\s*[：:=＝]/imu.test(text))fail('dialogue_protocol');
  return {...result,text,qqActor:{version:1}};
}

export async function generateDeepSeek(c,task,prepared){
  const attempts=[...(prepared.previous||[])],start=c.now();
  const retryableCodes=new Set(['deepseek_busy','deepseek_timeout','deepseek_empty','deepseek_json','deepseek_protocol','deepseek_envelope','deepseek_provider_json']);
  let body, result, code=null, searches=0, creditDenied=false, detail;
  let timing={...c.dialogueTiming};
  const reject=(reason,error='deepseek_envelope')=>{detail=reason;fail(error);};
  let full, profile, messages, firstMessages, stancePresented=false;
  try{
    if(!hasDeepSeek(c.env)||c.provider!=='deepseek')fail('deepseek_key');
    full=await withImages(c,task,prepared);
    if(attempts.length&&!await continuationAllowed(c,task,prepared.route))fail('deepseek_preflight');
    profile=dialogueProfile(prepared);
    const render=input=>[{role:'system',content:profile.rules},...(speakerConversation(prepared,input)?.input??mediaConversation(prepared,input).map(m=>({
      role:'user',content:m.content.some(p=>p.type==='input_image') ?
        m.content.map(p=>p.type==='input_text'?{type:'text',text:p.text}:{type:'image_url',image_url:{url:p.image_url}})
        :m.content.map(p=>p.text).join('\n')})))];
    messages=render(full);
    if(prepared.privateProjection&&!prepared.web&&!prepared.material&&!prepared.reader&&!prepared.request.tools?.length)
      firstMessages=render(prepared.privateProjection(full));
  }catch(e){
    creditDenied=e?.creditDenied===true;
    code=!imageFailure(e)&&!['deepseek_key','deepseek_timeout'].includes(e?.code)?'deepseek_preflight':errorCode(e);
    result={status:'failed',text:imageFailure(e)||errors[code],toolItems:[]};
    return {...result,backend:DIRECT_TRANSPORT,files:[],notes:[],provider:'deepseek',errorCode:code,
      dialogueAttempts:attempts,usage:null,usageComplete:false,knownNoCharge:true};
  }
  // One recovery slot for a metered result or explicit temporary refusal.
  // A timeout, partial body or missing usage cannot authorize a repeat POST.
  for(let pass=0;pass<2;pass++){
    const passStart=c.now();
    let refused=false;
    timing=pass===0?{...c.dialogueTiming}:{preparingAt:passStart};
    body=null;result=null;code=null;searches=0;creditDenied=false;detail=undefined;
    try{
      const window=c.deadline-c.now()-6000;
      if(window<2500||!c.canSpend({d1:7,http:1,reserve:2}))fail('deepseek_timeout');
      // The optional proposal is data. Use the same verified projection as
      // the ordinary pass, and discard it entirely on a clean retry.
      const proposed=pass===0&&prepared.stanceInput&&!full.some(m=>m.content.some(p=>p.type==='input_image'))
        &&speakerConversation(prepared,prepared.stanceInput);
      stancePresented=!!proposed;
      const passMessages=proposed?[messages[0],...proposed.input]:pass===0&&firstMessages||messages;
      prepared.observeSpeech?.(passMessages,pass===0);
      body=await fetchJson(c,'https://api.deepseek.com/chat/completions',{method:'POST',
        headers:{Authorization:'Bearer '+c.env.DEEPSEEK_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({...prepared.request,messages:passMessages})},'deepseek',{kind:'dialogue'},window,timing);
      const turnId=identifier(body?.id), choice=body?.choices?.[0], message=choice?.message;
      if(!turnId)reject('id');
      if(!known(body?.model))reject('model');
      if(!Array.isArray(body.choices)||body.choices.length!==1||!choice)reject('choices');
      if(Object.hasOwn(body,'object')&&body.object!=='chat.completion')reject('object');
      if(Object.hasOwn(choice,'index')&&choice.index!==0)reject('index');
      if([body,choice,message].some(x=>x&&Object.hasOwn(x,'status')&&x.status!=='completed'))reject('status');
      if(body.error!=null||choice.error!=null||message?.error!=null)reject('error');
      if(message?.refusal!=null&&message.refusal!=='')fail('deepseek_filter');
      if(choice.finish_reason==='length')fail('deepseek_limit');
      if(choice.finish_reason==='content_filter')fail('deepseek_filter');
      if(choice.finish_reason!=='stop')reject('finish');
      if(message?.role!=='assistant')reject('role');
      const billed=body.usage?.server_tool_use;
      if(!prepared.web&&billed!=null&&(typeof billed!=='object'||Array.isArray(billed)||Object.values(billed).some(n=>n!==0))
        ||message.function_call!=null||message.tool_calls!=null&&(!Array.isArray(message.tool_calls)||message.tool_calls.length)
        ||message.server_tool_calls!=null&&(!Array.isArray(message.server_tool_calls)||!prepared.web&&message.server_tool_calls.length))
        reject('tool_call');
      if(message.content==null)reject(Object.hasOwn(message,'content')?'null_content':'missing_content','deepseek_empty');
      if(message.content==='')reject('no_content','deepseek_empty');
      if(controlInSpeech(message.content))reject('unsafe_line','deepseek_protocol');
      if(blankSpeech(message.content))reject(message.content.trim()?'invisible':/^ +$/.test(message.content)?'spaces':'whitespace','deepseek_empty');
      if(typeof message.content!=='string')reject('content_type');
      const calls=(Array.isArray(message.server_tool_calls)?message.server_tool_calls:[])
        .flatMap(step=>Array.isArray(step?.calls)?step.calls:[]).filter(call=>call?.status==='completed' &&
          prepared.request.tools?.some(t=>t.type===call.type));
      searches=calls.length;
      result={status:'completed',turnStatus:'completed',turnId,toolItems:[],
        text:prepared.web?webReply(message.content,calls,message.annotations):message.content};
      if(prepared.reader){
        const reading=languageReading(message.content,prepared.input,prepared.books);
        const observation=reading?.observation;
        detail=reading?.detail;
        if(observation&&!detail){
          if(observation.bookmark){
            const record=prepared.books?.get(observation.bookmark);
            detail=record?.options?'reading_options':record?.reflection?'reading_reflection':'reading_bookmark';
          }else if(observation.pages)detail='reading_lookup';
          else if(observation.cue||observation.echo)detail='reading_observed';
          else if(observation.focus===undefined)detail='reading_uncertain';
          else detail='reading_label';
        }
        if(!observation){
          const fault=stageActor(result).qqActor;
          if(fault?.failed)reject(fault.detail,'deepseek_'+(fault.error||'protocol'));
          if(fault?.quiet)reject('quiet','deepseek_empty');
          reject('reading_format','deepseek_protocol');
        }
        result={status:'completed',text:'',observation,toolItems:[]};
      }else if(!prepared.web){
        if(speakerReceipts.includes(profile.hash)||profile.hash===TEXT_REPLY_HASH){
          result=stageTextReply(result);
          detail=result.text===message.content.trim()?'reply_text':'reply_object';
        }else result=prepared.material?stageMaterial(result):stageActor(result,{speaker:!!prepared.route});
        if(result.qqActor?.quiet)reject('quiet','deepseek_empty');
        if(result.qqActor?.failed)reject(result.qqActor.detail,'deepseek_'+(result.qqActor.error||'protocol'));
      }
    }catch(e){
      creditDenied=e?.creditDenied===true;
      refused=e?.transientRefusal===true;
      if(e?.status===200&&e.code==='ambiguous_completion')detail='duplicate_member';
      if(e?.status>200&&e.status<300&&e.code==='incomplete_completion')detail='http_incomplete';
      code=timing.sentAt==null&&!imageFailure(e)&&!['deepseek_key','deepseek_timeout'].includes(e?.code)?'deepseek_preflight':errorCode(e);
      result={status:'failed',text:imageFailure(e)||errors[code],toolItems:[]};
    }
    if(timing.responseAt!=null)timing.parsedAt=c.now();
    const metering=known(body?.model)?deepUsage(body.usage):null;
    const reasoning=body?.usage?.completion_tokens_details?.reasoning_tokens;
    const canRetry=pass===0&&code&&(metering||refused)&&retryableCodes.has(code)&&!creditDenied&&!prepared.reader
      &&c.deadline-c.now()>15_000&&c.canSpend({d1:7,http:1,reserve:2});
    if(timing.sentAt!=null&&(metering||!canRetry)){
      attempts.push({provider:'deepseek',id:identifier(body?.id),elapsedMs:c.now()-passStart,error:code,timing,...(detail?{detail}:{}),
        through:prepared.context.throughCursor,
        ...(creditDenied?{creditDenied:true}:{}),
        ...(result?.qqActor?.beforeSpeech?{beforeSpeech:result.qqActor.beforeSpeech}:{}),
        ...(prepared.reader?{stage:'reading'}:prepared.material?{stage:'material'}:{}),usage:metering,...(metering&&valid(reasoning)&&reasoning<=metering.output_tokens?{reasoningTokens:reasoning}:{}),searches});
    }
    if(!code||!canRetry)break;
    await new Promise(r=>setTimeout(r,400));
  }
  const paid=attempts.filter(a=>a.provider==='deepseek'&&!a.creditDenied);
  const charge=attempts.find(a=>a.provider==='astra'&&!a.creditDenied)?.charge;
  const complete=paid.length>0 && paid.every(a=>a.usage);
  const sum=key=>paid.reduce((s,a)=>s+(key==='cached'?a.usage.input_tokens_details.cached_tokens:a.usage[key]),0);
  const usage=complete ? {input_tokens:sum('input_tokens'),output_tokens:sum('output_tokens'),
    input_tokens_details:{cached_tokens:sum('cached')}} : null;
  console.log(JSON.stringify({code:'qq_dialogue_finished',provider:'deepseek',elapsedMs:c.now()-start,
    attempts:attempts.length,ok:!code,reason:code,inputs:prepared.context.throughCursor,searches}));
  return {...result,backend:DIRECT_TRANSPORT,files:[],notes:[],provider:'deepseek',errorCode:code,
    ...(!code&&stancePresented?{stancePresented:true}:{}),
    ...(prepared.web?{webVerified:!code&&result.text!==noWebEvidence}:{}),
    dialogueAttempts:attempts,usage,...(charge?{charge}:{}),usageComplete:complete,knownNoCharge:timing.sentAt==null||!paid.length&&!charge};
}

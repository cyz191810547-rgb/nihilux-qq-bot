import { first } from './state.mjs';

const knownTier = value => ['fast', 'default', 'priority', 'flex', 'auto', 'scale'].includes(value);

function turnBreakdown(row, turns, now) {
  if (!row.turn_timing || !Number.isSafeInteger(row.main_start) || !Number.isSafeInteger(row.updated_at)
    || row.main_start < row.received_at || row.updated_at < row.main_start || row.updated_at > now) return [];
  const { createdAt, startedAt, completedAt, observedAt } = JSON.parse(row.turn_timing);
  // Provider timestamps have whole-second precision. Only the local observation
  // uses our own clock, so the last interval also includes any clock difference.
  let previous = Math.floor(row.main_start / 1000) * 1000;
  for (const time of [createdAt, startedAt, completedAt]) {
    if (time === undefined) continue;
    if (!Number.isSafeInteger(time) || time % 1000 || time < previous || time > row.updated_at) return [];
    previous = time;
  }
  const approx = ms => ms < 1000 ? '同一秒内' : `约 ${Math.round(ms / 1000)} 秒`;
  const lines = [];
  if (createdAt && startedAt) lines.push('服务端等待 ' + approx(startedAt - createdAt));
  if (startedAt && completedAt) lines.push('服务端执行（含工具） ' + approx(completedAt - startedAt));
  if (completedAt && Number.isSafeInteger(observedAt) && observedAt >= row.main_start
    && observedAt >= completedAt && observedAt <= row.updated_at)
    lines.push('结束至本机记录 ' + approx(observedAt - completedAt) + '（跨时钟估算）');
  return turns > 1 ? lines.map(line => '末轮' + line) : lines;
}

function interruptions(row,span,transfers){
  const result=[];
  for(const [i,t] of transfers.entries()){
    const {sentAt,headersAt,failedAt,waitMs,localAbort,provider}=t;
    if(!['astra','deepseek'].includes(provider)||!Number.isSafeInteger(sentAt)||sentAt<row.received_at
       ||sentAt>row.updated_at)continue;
    const label='第 '+(i+1)+' 次请求（'+(provider==='astra'?'6.3':'DeepSeek')+'）';
    if(failedAt==null){
      // Earlier recordings have an attempt duration but no clock evidence.
      if(t.legacy&&Number.isSafeInteger(t.elapsedMs)&&t.elapsedMs>=0&&t.elapsedMs<=row.updated_at-row.received_at)
        result.push(label+'历时 '+t.elapsedMs/1000+' 秒，传输中断，未记录是否本地超时');
      continue;
    }
    if(!Number.isSafeInteger(failedAt)||failedAt<sentAt||failedAt>row.updated_at
       ||![0,1].includes(localAbort)||!Number.isSafeInteger(waitMs)||waitMs<=0||waitMs>240000)continue;
    if(headersAt!=null&&(!Number.isSafeInteger(headersAt)||headersAt<sentAt||headersAt>failedAt))continue;
    const stage=headersAt==null?'未收到响应头':'已收到响应头，正文未收完';
    const cause=localAbort?'触发本地超时':'传输中断，未触发本地超时';
    result.push(label+'等待 '+span(sentAt,failedAt)+'，'+stage+'，'+cause+'（时限 '+waitMs/1000+' 秒）');
  }
  return result;
}

function directBreakdown(row,span,transfers){
  if(!row.last_timing)return [];
  const attempts=transfers.length;
  const t=JSON.parse(row.last_timing);
  const {preparingAt,sentAt,headersAt,responseAt,parsedAt,leaseMs,d1Calls,d1Ms}=t;
  const points=[row.received_at,preparingAt,sentAt,headersAt,responseAt,parsedAt,row.updated_at];
  if(!points.every((v,i)=>Number.isSafeInteger(v)&&(!i||v>=points[i-1])))return [];
  const prefix=attempts>1?'末次':'';
  const details=[];
  if(Number.isSafeInteger(leaseMs)&&leaseMs>=0&&leaseMs<=sentAt-preparingAt)details.push('取得租约 '+leaseMs+' 毫秒');
  if(Number.isSafeInteger(d1Calls)&&d1Calls>0&&d1Calls<=50&&Number.isSafeInteger(d1Ms)&&d1Ms>=0)
    details.push('D1 '+d1Calls+' 次共 '+d1Ms+' 毫秒');
  const firstEnd=transfers[0]?.failedAt??row.first_parsed;
  const gap=attempts===2&&transfers[0].provider&&transfers[1].provider
    &&transfers[0].provider!==transfers[1].provider&&Number.isSafeInteger(firstEnd)
    &&firstEnd>=row.received_at&&firstEnd<=preparingAt;
  return [
    ...(gap?['模型交接间隔 '+span(firstEnd,preparingAt)]:[]),
    prefix+'生成前准备 '+span(preparingAt,sentAt)+(details.length?'（含'+details.join('，')+'）':''),
    prefix+'请求至响应 '+span(sentAt,responseAt)+'（首个响应头 '+span(sentAt,headersAt)+'）',
    prefix+'解析 '+span(responseAt,parsedAt)+'，解析后至结果落库 '+span(parsedAt,row.updated_at)
  ];
}

// Never show provider strings or reasoning. Usage fields are independent
// counters, not an estimate of how much speech made it into QQ.
function emptyReason(row){
  const descriptions={spaces:'只返回空格',whitespace:'只返回空白',invisible:'只有不可见字符',
    blank_say:'正文为空',no_content:'空字符串',null_content:'正文为 null',missing_content:'缺少正文',
    quiet:'未作答',no_say:'缺少说话字段',say_type:'正文字段类型不符'};
  if(!Object.hasOwn(descriptions,row.empty_detail))return [];
  const {deep_out:n,deep_thought:m}=row;
  const counters=Number.isSafeInteger(n)&&n>=0&&n<=4e6&&Number.isSafeInteger(m)&&m>=0&&m<=n
    ?`，输出 ${n} 个 token，其中推理 ${m} 个`:'';
  return ['DeepSeek 回执 · '+descriptions[row.empty_detail]+counters];
}

// Never present the first stage as an answer or imply the speaker used a
// suggestion. The request can discard it when a new correction joins.
function readerReport(row,timings){
  if(!row.joint||timings.length!==2||!timings.every(t=>Number.isSafeInteger(t)&&t>=0))return [];
  const labels={reading_ignored:'标注未采用，按原话回答',reading_normalized:'标注格式已校正',
    reading_uncertain:'未补充线索',reading_observed:'已传递原话线索',reading_lookup:'已核对剧情出处',reading_bookmark:'已选取本人旧答',reading_label:'已传递语境标注',
    reading_reflection:'已回看体会和原话',reading_options:'已回看上轮想法',revised:'已按新消息更新，旧标注未采用'};
  const ms=n=>n<1000?n+' 毫秒':n/1000+' 秒';
  const label=Object.hasOwn(labels,row.read_detail)?' · '+labels[row.read_detail]:'';
  return ['DeepSeek '+ms(timings[0])+'，6.3 '+ms(timings[1])+label];
}
// Select only timing, count and tier evidence. A receipt, an approval, or a later
// manual retrieval cannot complete the original automatic reply.
export async function latencyReport(c, owner, epoch) {
  const now = c.now();
  const row = await first(c, `WITH recent AS (
    SELECT t.id,t.owner_openid,t.epoch,t.event_key,t.state,t.active,t.cancel_requested,t.updated_at,
      t.context_workset_id,t.context_output_cursor,e.msg_id,e.received_at,p.created_at AS class_start,
      CASE WHEN p.state='decided' AND p.should_reply=1 AND p.accepted_at>=p.created_at THEN p.accepted_at END AS class_end,
      CASE WHEN json_valid(p.request_json) THEN CASE
        WHEN json_extract(p.request_json,'$.kind')='private-local-v1' THEN '本地分流'
        WHEN json_extract(p.request_json,'$.kind')='decisions-v1' THEN 'Decisions'
        WHEN json_extract(p.request_json,'$.service_tier')='fast' THEN 'Responses（请求 fast）'
        WHEN json_extract(p.request_json,'$.model') IS NOT NULL THEN 'Responses'
      END END AS classifier,
      w.created_at AS main_start,w.snapshot_json,w.result_json
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    LEFT JOIN proactive_runs p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch AND p.schema_version=2
    LEFT JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    WHERE t.owner_openid=? AND t.epoch=? AND t.context_version=2 AND t.state<>'merged'
      AND s.id=1 AND s.kind='private' AND (s.target_id=s.owner_openid OR s.target_id IS NULL)
      AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private' AND e.actor_openid=s.owner_openid
      AND e.target_id=s.owner_openid AND e.event_key='c2c:'||e.target_id||':'||e.msg_id AND t.created_at=e.received_at
      AND (w.task_id IS NOT NULL OR t.context_workset_id IS NOT NULL OR t.state='deciding')
    ORDER BY w.task_id IS NULL,t.state='deciding',t.created_at DESC,t.rowid DESC LIMIT 1
  ), inputs AS (
    -- Burst messages point to the lead input. Independently classified additions
    -- point to themselves, so a successor on the same workset starts a new range.
    SELECT wi.input_id,wi.accepted_by_input_id,wi.relation,added.state,lead.id AS lead_id,
      MAX(CASE WHEN added.id=t.id THEN wi.cursor END) OVER () AS lead_cursor,
      MAX(CASE WHEN added.state<>'merged' THEN wi.cursor END) OVER (ORDER BY wi.cursor) AS run_cursor
    FROM recent t JOIN context_inputs lead ON lead.intake_task_id=t.id AND lead.event_key=t.event_key
      AND lead.owner_openid=t.owner_openid AND lead.epoch=t.epoch AND lead.actor_openid=t.owner_openid
    JOIN context_workset_inputs wi ON wi.workset_id=t.context_workset_id AND wi.relation<>'material'
    -- Keep SQLite on the selected workset before looking up inputs by ID.
    CROSS JOIN context_inputs i ON i.id=wi.input_id AND i.owner_openid=t.owner_openid AND i.epoch=t.epoch
    JOIN tasks added ON added.id=i.intake_task_id AND added.event_key=i.event_key
      AND added.owner_openid=t.owner_openid AND added.epoch=t.epoch
    WHERE i.actor_openid=t.owner_openid AND i.state='classified' AND added.context_workset_id=wi.workset_id
      AND (t.context_output_cursor IS NULL OR wi.cursor<=t.context_output_cursor)
  )
  SELECT t.state,t.active,t.cancel_requested,t.received_at,t.class_start,t.class_end,t.classifier,t.main_start,t.updated_at,
    CASE WHEN json_valid(t.snapshot_json) THEN json_extract(t.snapshot_json,'$.route') END AS route,
    CASE WHEN json_valid(t.snapshot_json) THEN json_extract(t.snapshot_json,'$.settings.effort') END AS snapshot_effort,
    CASE WHEN json_valid(t.snapshot_json) THEN json_extract(t.snapshot_json,'$.settings.serviceTier') END AS requested,
    CASE WHEN json_valid(t.result_json) THEN CASE WHEN json_extract(t.result_json,'$.backend')='qq-dialogue-v1' THEN
      (SELECT json_group_array(json_object(
        'elapsedMs',json_extract(j.value,'$.elapsedMs'),
        'provider',CASE json_extract(j.value,'$.provider') WHEN 'astra' THEN 'astra' WHEN 'deepseek' THEN 'deepseek' END,
        'sentAt',json_extract(j.value,'$.timing.sentAt'),'headersAt',json_extract(j.value,'$.timing.headersAt'),
        'failedAt',json_extract(j.value,'$.timing.failedAt'),'localAbort',json_extract(j.value,'$.timing.localAbort'),
        'waitMs',json_extract(j.value,'$.timing.waitMs'),
        'legacy',json_extract(j.value,'$.error') IN ('network_unknown','response_read_unknown')))
       FROM json_each(t.result_json,'$.dialogueAttempts') j
        WHERE j.type='object' AND json_type(j.value,'$.elapsedMs')='integer') END END AS direct_transfers,
    CASE WHEN json_valid(t.result_json) THEN
      json_array_length(t.result_json,'$.dialogueAttempts')=2 AND json_extract(t.result_json,'$.dialogueAttempts[0].provider','$.dialogueAttempts[0].stage',
        '$.dialogueAttempts[0].error','$.dialogueAttempts[1].provider')='["deepseek","reading",null,"astra"]'
      END AS joint,
    CASE WHEN json_valid(t.result_json) AND json_valid(t.snapshot_json) THEN
      CASE WHEN json_type(t.snapshot_json,'$.revisedThrough')='integer' THEN 'revised'
        ELSE json_extract(t.result_json,'$.dialogueAttempts[0].detail') END END AS read_detail,
    CASE WHEN json_valid(t.result_json) THEN
      CASE WHEN json_extract(t.result_json,'$.dialogueAttempts[0].provider')='deepseek'
          AND json_extract(t.result_json,'$.dialogueAttempts[0].error')='deepseek_empty'
        THEN CASE WHEN json_extract(t.result_json,'$.dialogueAttempts[1].provider')='astra' THEN 'sent'
          WHEN json_type(t.result_json,'$.knownNoCharge')='true' THEN 'skipped' END END
    END AS handoff,
    CASE WHEN json_valid(t.result_json) THEN CASE WHEN json_extract(t.result_json,'$.dialogueAttempts[0].provider')='deepseek'
      AND json_extract(t.result_json,'$.dialogueAttempts[0].error')='deepseek_empty'
      THEN json_extract(t.result_json,'$.dialogueAttempts[0].detail') END END AS empty_detail,
    CASE WHEN json_valid(t.result_json) THEN json_extract(t.result_json,'$.dialogueAttempts[0].usage.output_tokens') END AS deep_out,
    CASE WHEN json_valid(t.result_json) THEN json_extract(t.result_json,'$.dialogueAttempts[0].reasoningTokens') END AS deep_thought,
    CASE WHEN json_valid(t.result_json) THEN json_extract(t.result_json,'$.dialogueAttempts[0].timing.parsedAt') END AS first_parsed,
    CASE WHEN json_valid(t.result_json) THEN CASE WHEN json_extract(t.result_json,'$.backend')='qq-dialogue-v1'
      AND json_type(t.result_json,'$.dialogueAttempts[#-1].timing')='object' THEN
      (SELECT json_group_object(j.key,j.value) FROM json_each(t.result_json,'$.dialogueAttempts[#-1].timing') j
        WHERE j.type='integer' AND j.key IN ('preparingAt','sentAt','headersAt','responseAt','parsedAt','leaseMs','d1Calls','d1Ms')) END END AS last_timing,
    CASE WHEN json_valid(t.result_json) THEN json_extract(t.result_json,'$.serviceTier') END AS reported,
    CASE WHEN json_valid(t.result_json) THEN CASE WHEN json_type(t.result_json,'$.nativeTurns')='array' THEN
      (SELECT json_group_array(CASE WHEN j.type='object' THEN json_extract(j.value,'$.serviceTier') END)
        FROM json_each(t.result_json,'$.nativeTurns') j) END END AS turn_tiers,
    CASE WHEN json_valid(t.result_json) THEN
      (SELECT json_group_object(j.key,j.value) FROM json_each(t.result_json,
        CASE WHEN json_type(t.result_json,'$.nativeTurns') IS NULL THEN '$.timing' ELSE '$.nativeTurns[#-1].timing' END) j
        WHERE j.type='integer' AND j.key IN ('createdAt','startedAt','completedAt','observedAt')) END AS turn_timing,
    (SELECT COUNT(*) FROM inputs WHERE state='merged' AND (
      (relation='add_to_task' AND accepted_by_input_id=lead_id)
      OR (relation IN ('add_to_task','clarify_task') AND accepted_by_input_id=input_id AND run_cursor=lead_cursor))) AS merged,
    COUNT(o.id) AS parts,COUNT(d.outbox_id) AS confirmed,MAX(d.delivered_at) AS delivered
  FROM recent t LEFT JOIN outbox o ON o.task_id=t.id AND o.event_key=t.event_key AND o.owner_openid=t.owner_openid
    AND o.msg_id=t.msg_id AND substr(o.id,1,length(t.id)+6)='task:'||t.id||':'
  LEFT JOIN chat_deliveries d ON d.outbox_id=o.id AND d.source_task_id=t.id AND d.event_key=t.event_key
    AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch AND o.state='sent' AND d.message_id<>''
    AND d.delivered_at BETWEEN t.updated_at AND ?
  GROUP BY t.id`, [owner, epoch, now]);
  if (!row) return '当前话题还没有可查看的主任务。';
  if (row.cancel_requested || ['cancelled','cancelled_unknown'].includes(row.state)) return '最近的任务已请求停止，没有完整的回复耗时。';

  const span = (from, to) => {
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < row.received_at || to < from || to > now) return '未记录';
    const ms = to - from;
    return ms < 1000 ? `${ms} 毫秒` : `${ms / 1000} 秒`;
  };
  const finished = !row.active && ['completed','failed','incomplete','response_unknown','budget_mismatch'].includes(row.state);
  const confirmed = finished && row.parts > 0 && row.parts === row.confirmed;
  const status = row.state === 'deciding' ? '正在分类' : ['waiting','queued'].includes(row.state) ? '等待调度'
    : row.active ? '正在处理' : row.state !== 'completed' ? '未正常完成' : confirmed ? '已完成' : 'QQ 回执不完整';
  const turns = row.turn_tiers ? JSON.parse(row.turn_tiers) : [];
  const transfers = row.direct_transfers ? JSON.parse(row.direct_transfers) : [];
  const timings = transfers.map(t=>t.elapsedMs);
  const route=row.route&&JSON.parse(row.route);
  const allocation={explicit:'指定模型',unavailable:'预算暂不可读，保守分配',cost:'费用保护',quota:'轮数保护或已绑定续答',pinned:'沿用本任务模型',specialist:'专项任务',dialogue:'对话选择'};
  const planner=route?.turnFrame?.planner;
  const states={ok:'已采用',timeout:'超时，使用本地判断',invalid:'结果无效，使用本地判断',http_error:'请求失败，使用本地判断',error:'异常，使用本地判断',unavailable:'不可用，使用本地判断'};
  const reason={credit_astra:'6.3 额度不足，已由 DeepSeek 同条接手',credit_deepseek:'DeepSeek 余额不足，已由 6.3 同条接手',astra_fallback:'6.3 未完成，已由 DeepSeek 同条接手',astra_outage:'6.3 额度不足，等待恢复',recovery:'DeepSeek 余额不足，等待恢复',empty_handoff:'DeepSeek 未完成，已由 6.3 同条接手',character:'人物与深度剧情',repair:'纠正与重答',subtext:'潜台词',relationship:'关系与立场',continuity:'承接上轮',reasoning:'深度思辨',conversation:'人物对话',reading:'中文理解',material:'资料与客观问答',image:'读图',quote:'引用',research:'联网'};
  const tiers = [...new Set([...turns, row.reported].filter(knownTier))];
  const actual = tiers.length ? tiers.join('、') + (turns.every(knownTier) ? '' : '（部分轮次未回报）') : '未回报';
  return [
    '最近的主任务 · ' + status + (row.merged ? `，已合并 ${row.merged} 条后续消息` : ''),
    ...(route?.reason==='joined'?['6.3 → DeepSeek · 已合并生成中的补话']:
      row.joint?['DeepSeek → 6.3 · 中文理解与人物回应'+(route&&Object.hasOwn(reason,route.reason)?' · '+reason[route.reason]:'')]:
      row.handoff==='sent'?['DeepSeek → 6.3 · 空正文同条补答']:row.handoff==='skipped'?['DeepSeek · 6.3 未发起']:
      route ? [(route.tier ? `[${route.tier}] ` : '') + (route.provider==='astra'?'6.3':'DeepSeek') + ' · '+(Object.hasOwn(reason,route.reason)?reason[route.reason]:'对话')+
      (Object.hasOwn(allocation,route.allocation)?' · '+allocation[route.allocation]:route.limited?' · 已触发 6.3 每日预算保护':'')] : []),
    ...(planner&&Object.hasOwn(states,planner.status)&&Number.isSafeInteger(planner.ms)&&planner.ms>=0
      ?['DeepSeek 语境判断 '+states[planner.status]+'，'+planner.ms+' 毫秒（含在主处理中）']:[]),
    ...(route?.contextUse?.autoSearch?['游戏资料 · 自动联网核对']:
      route?.contextUse?.archiveCards||route?.contextUse?.sourceRows||route?.contextUse?.learned
      ?['游戏资料 · 专题 '+route.contextUse.archiveCards+' 条，文本 '+route.contextUse.sourceRows+' 段，已核实补充 '+route.contextUse.learned+' 条']:[]),
    ...readerReport(row,timings),
    ...emptyReason(row),
    '收件到分类 ' + span(row.received_at, row.class_start),
    '分类耗时 ' + span(row.class_start, row.class_end) + (row.classifier ? ' · ' + row.classifier : ''),
    '等待调度 ' + span(row.class_end, row.main_start),
    '主处理 ' + (finished ? span(row.main_start, row.updated_at) : row.active && row.main_start ? '进行中' : '未完成'),
    ...(timings.length && timings.every(t=>Number.isSafeInteger(t) && t>=0) ?
      ['短聊生成请求 ' + timings.length + ' 次，合计 ' + (timings.reduce((a,b)=>a+b,0)/1000).toFixed(2) + ' 秒'] : []),
    ...(finished ? interruptions(row,span,transfers) : []),
    ...(finished ? directBreakdown(row,span,transfers) : []),
    ...(finished ? turnBreakdown(row, turns.length, now) : []),
    '交付到 QQ 确认 ' + (confirmed ? span(row.updated_at, row.delivered) : row.parts ? `已确认 ${row.confirmed}/${row.parts} 段` : '未确认'),
    '总耗时 ' + (confirmed ? span(row.received_at, row.delivered) : '未确认'),
    ...(route?.provider==='deepseek'||row.handoff==='skipped'?['DeepSeek 思考力度 ' + (['low','medium','high','xhigh','max'].includes(row.snapshot_effort) ? row.snapshot_effort : '未记录')]:[
      ...(row.snapshot_effort?['6.3 思考力度 ' + row.snapshot_effort]:[]),
      '请求服务层 ' + (knownTier(row.requested) ? row.requested : '未记录'),
      '实际服务层 ' + actual]),
  ].join('\n');
}

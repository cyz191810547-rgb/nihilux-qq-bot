import { enabled as modelRouting, TIER1_CAP_MICROS, SOFT_CAP_MICROS, HARD_CAP_MICROS } from './qq-models.mjs';
import { adminOnly } from './admin-scope.mjs';
import { contextInputsEnabled } from './context-inputs.mjs';
import { astraTokenMicros, rows, tierMultiplier } from './state.mjs';

const DAY = 86400000;
const denied = '仅限已绑定的管理员私聊查看。';
const valid = n => Number.isSafeInteger(n) && n >= 0;
const usd = micros => '$' + (micros / 1e6).toFixed(6);

// Project only counters, provider flags and known tiers at the database boundary. Invalid
// present counters must not turn into default zeroes or leak arbitrary strings.
const tier = (doc, path) => `CASE WHEN json_extract(${doc},'${path}') IN ('fast','priority','default')
  THEN json_extract(${doc},'${path}') WHEN json_extract(${doc},'${path}') IS NOT NULL THEN 'unsupported' END`;
function usage(doc, path) {
  const counter = key => `CASE json_type(${doc},'${path}.${key}')
    WHEN 'integer' THEN json_extract(${doc},'${path}.${key}')
    ELSE CASE WHEN json_type(${doc},'${path}.${key}') IS NOT NULL THEN -1 END END`;
  const details = key => counter('input_tokens_details.' + key);
  return `CASE WHEN COALESCE(json_type(${doc},'${path}.input_tokens_details'),'object')='object'
    THEN json_object('input_tokens',${counter('input_tokens')},'output_tokens',${counter('output_tokens')},
    'input_tokens_details',json_object('cached_tokens',COALESCE(${details('cached_tokens')},0),
      'cache_write_tokens',COALESCE(${details('cache_write_tokens')},0),
      'cache_write_tokens_details',CASE WHEN json_type(${doc},'${path}.input_tokens_details.cache_write_tokens_details') IS NOT NULL
        THEN json_object('ttl_30m_tokens',${details('cache_write_tokens_details.ttl_30m_tokens')},
          'ttl_12h_tokens',${details('cache_write_tokens_details.ttl_12h_tokens')}) END)) END`;
}

const reportSql = `WITH admin AS (
  SELECT owner_openid,epoch FROM sessions WHERE id=1 AND kind='private' AND owner_openid=? AND target_id=owner_openid
), history AS (
  SELECT t.id,t.epoch,t.owner_openid,t.created_at,t.context_workset_id FROM admin a JOIN tasks t ON t.owner_openid=a.owner_openid
  JOIN events e ON e.event_key=t.event_key AND e.owner_openid=a.owner_openid
  WHERE t.epoch BETWEEN 1 AND a.epoch AND t.context_version=2 AND t.id NOT LIKE 'acceptance-%'
    AND e.conversation_kind='private' AND e.proactive=0 AND e.processed=1 AND e.actor_openid=a.owner_openid
    AND e.target_id=a.owner_openid AND e.event_key='c2c:'||a.owner_openid||':'||e.msg_id
    AND length(e.msg_id) BETWEEN 1 AND 256 AND e.msg_id NOT GLOB ('*['||char(1)||'-'||char(32)||char(127)||']*')
    AND t.created_at=e.received_at AND t.created_at<e.reply_deadline
), runs AS (
  SELECT w.created_at,w.admitted,m.mode,
    m.mode='mixed' AND ((m.provider='deepseek' AND m.reason IN ('credit_astra','astra_fallback'))
      OR (m.provider='astra' AND m.reason='credit_deepseek')) AS transfer,
    m.mode='mixed' AND m.provider='astra'
      AND (m.reason='empty_handoff' OR (m.reason='recovery' AND m.recovery=1)) AS handoff,
    m.mode='mixed' AND m.provider='astra' AND json_extract(CASE WHEN json_valid(w.snapshot_json)
      THEN w.snapshot_json END,'$.earlierDialogueAttempts[0].stage')='reading' AS joint,
    m.mode IN ('mixed','deepseek','astra') AND json_type(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,
      '$.revisedThrough')='integer' AND EXISTS(
      SELECT 1 FROM context_worksets cw WHERE cw.id=t.context_workset_id AND cw.owner_openid=t.owner_openid AND cw.epoch=t.epoch
        AND json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.revisedThrough') BETWEEN 1 AND min(31,cw.accepted_cursor-1)
      ) AS revision,
    CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END AS snapshot,
    CASE WHEN json_valid(w.result_json) THEN w.result_json END AS result
  FROM history t JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
  LEFT JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch
    AND w.workspace_id IS NULL
  WHERE w.created_at BETWEEN ? AND ? AND w.created_at>=t.created_at
    AND (w.admitted=1 OR (w.admitted=0 AND m.task_id IS NOT NULL AND w.turn_id IS NULL
      AND w.input_json IS NULL AND w.submission_key IS NULL))
), prior AS (
  -- New continuations tag the actual input prefix on every attempt.
  -- A switch between currencies never changes the earlier model's price.
  SELECT *,CASE WHEN (revision OR transfer) AND json_extract(snapshot,'$.contextVersion')=2
    AND json_type(snapshot,'$.earlierDialogueAttempts[0].through')='integer'
    AND json_array_length(snapshot,'$.earlierDialogueAttempts') BETWEEN 1 AND 34
    AND ((admitted=0 AND json_type(snapshot,'$.settings') IS NULL)
      OR (admitted=1 AND json_extract(snapshot,'$.settings.model') IN ('gpt-6.3-astra','deepseek-flash')))
    THEN json_object('n',json_array_length(snapshot,'$.earlierDialogueAttempts'),'mode',mode,
      'admitted',admitted,'unsent',json_type(result,'$.knownNoCharge')='true',
      'limit',CASE WHEN revision THEN json_extract(snapshot,'$.revisedThrough') ELSE 32 END,
      'cursor',CASE WHEN json_type(snapshot,'$.throughCursor')='integer' THEN json_extract(snapshot,'$.throughCursor') END)
    END AS chain
  FROM runs
), work AS (
  -- A verified withdrawn draft or empty stop still counts before the next
  -- admission. Prefer final receipts to avoid double counting.
  SELECT *,CASE WHEN admitted=1 AND json_type(result,'$.dialogueAttempts')='array'
      AND (chain IS NULL OR json_array_length(result,'$.dialogueAttempts')>=json_extract(chain,'$.n'))
      THEN json_extract(result,'$.dialogueAttempts')
    WHEN chain IS NOT NULL THEN json_extract(snapshot,'$.earlierDialogueAttempts')
    WHEN (handoff OR revision OR joint) AND json_extract(snapshot,'$.contextVersion')=2
      AND ((admitted=0 AND json_type(snapshot,'$.settings') IS NULL)
        OR (admitted=1 AND (json_extract(snapshot,'$.settings.model')='gpt-6.3-astra'
          OR (revision AND json_extract(snapshot,'$.settings.model')='deepseek-flash'))))
      AND mode<>'astra' AND json_array_length(snapshot,'$.earlierDialogueAttempts')=1
      AND json_extract(snapshot,'$.earlierDialogueAttempts[0].provider')='deepseek'
      AND ((handoff AND json_extract(snapshot,'$.earlierDialogueAttempts[0].error') IN ('deepseek_empty','deepseek_busy','deepseek_timeout','deepseek_envelope','deepseek_provider_json','deepseek_protocol','deepseek_json'))
        OR ((revision OR joint) AND json_type(snapshot,'$.earlierDialogueAttempts[0].error')='null'))
      AND length(json_extract(snapshot,'$.earlierDialogueAttempts[0].id')) BETWEEN 4 AND 163
      AND json_extract(snapshot,'$.earlierDialogueAttempts[0].id') GLOB 'ds:*'
      AND substr(json_extract(snapshot,'$.earlierDialogueAttempts[0].id'),4) NOT GLOB '*[^A-Za-z0-9_-]*'
      THEN json_extract(snapshot,'$.earlierDialogueAttempts') END AS attempts
  FROM prior
), costs AS (
  SELECT CASE WHEN admitted=0 OR json_extract(snapshot,'$.settings.model')='deepseek-flash' THEN 'deepseek'
    WHEN json_extract(snapshot,'$.settings.model')='gpt-6.3-astra' AND json_type(result,'$.knownNoCharge')='true'
      AND json_array_length(result,'$.dialogueAttempts')=1
      AND json_extract(result,'$.dialogueAttempts[0].provider')='deepseek'
      AND (json_extract(result,'$.dialogueAttempts[0].error')='deepseek_empty'
        OR ((revision OR joint AND json_extract(result,'$.dialogueAttempts[0].stage')='reading')
          AND json_type(result,'$.dialogueAttempts[0].error')='null'))
      AND json_extract(result,'$.usage') IS NULL AND json_extract(result,'$.charge') IS NULL
      AND COALESCE(json_extract(result,'$.native_accounting.baseAmountMicros'),0)=0
      AND json_extract(result,'$.native_accounting.baseUsage') IS NULL
      THEN 'deepseek' ELSE 'main' END AS kind,created_at,
    json_extract(snapshot,'$.settings.model')='gpt-6.3-astra' AS astra,
    ${tier('snapshot', '$.settings.serviceTier')} AS requested,${tier('result', '$.serviceTier')} AS reported,
    CASE WHEN json_extract(result,'$.usageComplete') IS NOT 0
      AND COALESCE(json_extract(result,'$.native_accounting.version'),1)=1
      THEN ${usage('result', '$.native_accounting.baseUsage')} END AS base,
    CASE WHEN attempts IS NOT NULL THEN
      (SELECT json_group_array(CASE WHEN j.type='object' THEN json_object(
        'deep',json_extract(j.value,'$.provider')='deepseek',
        'astra',json_extract(j.value,'$.provider')='astra',
        'through',CASE WHEN json_type(j.value,'$.through')='integer' THEN json_extract(j.value,'$.through') END,
        'read',json_extract(j.value,'$.stage')='reading',
        'receipt',CASE WHEN json_extract(j.value,'$.provider')='astra' THEN
          length(json_extract(j.value,'$.id')) BETWEEN 6 AND 245 AND json_extract(j.value,'$.id') GLOB 'resp_*'
          AND json_extract(j.value,'$.id') NOT GLOB '*[^A-Za-z0-9_-]*'
          ELSE length(json_extract(j.value,'$.id')) BETWEEN 4 AND 163 AND json_extract(j.value,'$.id') GLOB 'ds:*'
            AND substr(json_extract(j.value,'$.id'),4) NOT GLOB '*[^A-Za-z0-9_-]*' END,
        'requested',${tier('j.value', '$.requestedTier')},
        'micros',CASE WHEN json_type(j.value,'$.charge.micros')='integer' THEN json_extract(j.value,'$.charge.micros') END,
        'declined',json_type(j.value,'$.creditDenied')='true' AND json_type(j.value,'$.usage')='null'
          AND json_type(j.value,'$.id')='null' AND json_extract(j.value,'$.charge') IS NULL
          AND CASE json_extract(j.value,'$.provider')
            WHEN 'astra' THEN json_extract(j.value,'$.error') IN ('insufficient_quota','credit_balance_exhausted')
            WHEN 'deepseek' THEN json_extract(j.value,'$.error')='deepseek_balance' END,
        'tier',${tier('j.value', '$.serviceTier')},
        'usage',CASE WHEN json_type(j.value,'$.provider') IS NULL OR json_extract(j.value,'$.provider')='astra'
          OR (json_extract(j.value,'$.provider')='deepseek' AND json_type(j.value,'$.usage.input_tokens_details.cached_tokens')='integer')
          THEN ${usage('j.value', '$.usage')} END) END)
       FROM json_each(attempts) j)
    WHEN json_type(result,'$.nativeTurns')='array' THEN
      (SELECT json_group_array(CASE WHEN j.type='object' THEN json_object(
        'tier',${tier('j.value', '$.serviceTier')},
        'usage',CASE WHEN json_extract(j.value,'$.usageComplete') IS NOT 0 THEN ${usage('j.value', '$.usage')} END) END)
        FROM json_each(result,'$.nativeTurns') j) END AS turns,NULL AS fee,chain
  FROM work WHERE admitted=1 OR attempts IS NOT NULL
  UNION ALL
  SELECT 'planner',created_at,NULL,NULL,NULL,
    json_array(json_extract(snapshot,'$.route.turnFrame.planner.inputTokens'),
      json_extract(snapshot,'$.route.turnFrame.planner.outputTokens'),
      json_extract(snapshot,'$.route.turnFrame.planner.cachedTokens')),NULL,NULL,NULL
  FROM runs WHERE admitted=1 AND json_extract(snapshot,'$.route.mode')='mixed'
    AND json_extract(snapshot,'$.route.turnFrame.planner.status') IN ('ok','timeout','error','http_error','invalid')
  UNION ALL
  SELECT 'planner',r.created_at,NULL,NULL,NULL,j.value,NULL,NULL,NULL
  FROM runs r JOIN json_each(r.snapshot,'$.plannerHistory') j
  WHERE r.mode='mixed' AND j.type='array' AND json_array_length(j.value)=3
    AND json_array_length(r.snapshot,'$.plannerHistory') BETWEEN 1 AND 34
  UNION ALL
  SELECT CASE WHEN p.response_id='local:'||p.task_id AND p.budget_micros=0 AND p.settled=1
    THEN 'local' ELSE 'classifier' END,p.created_at,NULL,NULL,NULL,NULL,NULL,
    CASE WHEN p.settled=1 AND typeof(p.budget_micros)='integer' AND typeof(p.input_tokens)='integer'
      AND typeof(p.output_tokens)='integer' AND p.input_tokens>=0 AND p.output_tokens>=0 THEN p.budget_micros END,NULL
  FROM history t JOIN proactive_runs p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
  WHERE p.schema_version=2 AND p.created_at BETWEEN ? AND ? AND p.created_at>=t.created_at
)
SELECT kind,created_at,astra,requested,reported,base,turns,fee,chain FROM admin LEFT JOIN costs ON 1`;

function astraFee(u,requested,actual) {
  const effective=actual??requested;
  if (!u || !valid(u.input_tokens) || !valid(u.output_tokens) || !effective || effective === 'unsupported') return null;
  if (u.input_tokens_details.cache_write_tokens_details === null) delete u.input_tokens_details.cache_write_tokens_details;
  return astraTokenMicros(u, {}, tierMultiplier(requested,actual));
}

function mainFee(row, turns) {
  if (!row.astra || !row.base) return null;
  const base = JSON.parse(row.base);
  // A sum of several short turns must never trigger the long-context rate.
  if (!turns.length && base.input_tokens > 272000) return null;
  // A mixed task's base covers Astra alone. Only legacy records without
  // any attempts can fall back to pricing the aggregate as a single call.
  turns = turns.length ? turns.filter(turn => !turn?.deep) : [{ usage: base, tier: row.reported }];
  if (!turns.length) return null;
  let input = 0, output = 0, cached = 0, total = 0;
  for (const turn of turns) {
    const u = turn?.usage;
    const actual = turn?.tier ?? (turns.length === 1 ? row.reported : null);
    const amount = astraFee(u,row.requested,actual);
    if (!valid(amount)) return null;
    input += u.input_tokens;
    output += u.output_tokens;
    cached += u.input_tokens_details.cached_tokens;
    total += amount;
  }
  return input === base.input_tokens && output === base.output_tokens && cached === base.input_tokens_details.cached_tokens
    && valid(total) ? total : null;
}

export async function privateCostReport(c, owner) {
  if (!adminOnly(c.env) || !contextInputsEnabled(c.env) || typeof owner !== 'string'
    || !/^[A-Za-z0-9_-]{1,128}$/.test(owner)) return denied;
  const hybrid=modelRouting(c.env);
  const offset=hybrid?8*3600000:0;
  const now = c.now(), today = Math.floor((now+offset) / DAY) * DAY-offset;
  const records = await rows(c, reportSql, [owner, today - DAY, now, today - DAY, now]);
  if (!records.length) return denied;
  // The background ledger uses the provider invocation's Beijing day.
  // A queued message may have been proposed on the previous calendar day.
  const dayLabel=start=>new Date(start+offset).toISOString().slice(0,10);
  let background=[],backgroundUnavailable=false;
  if(hybrid){
    try{
      background=await rows(c,`SELECT day,
        SUM(CASE WHEN provider='astra' AND astra_micros>0 THEN astra_micros ELSE 0 END) AS amount,
        SUM(CASE WHEN provider='astra' AND error_code IN ('astra_pending','astra_usage_unknown') THEN 1 ELSE 0 END) AS missing
        FROM nihilux_proactive_outreach_v1 WHERE owner_openid=? AND day IN (?,?) GROUP BY day`,
        [owner,dayLabel(today),dayLabel(today-DAY)]);
    }catch(error){
      backgroundUnavailable=!/no such table: (?:main\.)?nihilux_proactive_outreach_v1\b/i.test(String(error?.message));
    }
  }
  const lines = [hybrid?'本人 QQ 私聊 · 跨话题 · 北京时间，按开始日估算':'本人 QQ 私聊 · 跨话题 · 按各项开始日（UTC）估算'];
  for (const start of [today, today - DAY]) {
    let main = 0, classifier = 0, tasks = 0, decisions = 0, missing = 0, deep=0, deepMicros=0, local=0, plans=0, planCost=0, incomplete=0;
    for (const row of records) {
      if (!row.kind || row.created_at < start || row.created_at >= start + DAY) continue;
      if(row.kind==='planner'){
        const [input,output,cached]=JSON.parse(row.base);
        if(![input,output,cached].every(x=>valid(x)&&x<=1000000)||cached>input){incomplete++;continue;}
        plans++;
        planCost+=input-cached+cached*0.02+output*4;
        continue;
      }
      if(row.kind==='local'){local++; continue;}
      const attempts = (row.astra || row.kind === 'deepseek') && row.turns ? JSON.parse(row.turns) : [];
      let turns;
      if(row.chain){
        // Only the final provider owns the aggregate usage field. Price
        // independent, verified receipts while preparing and after handoff.
        const info=JSON.parse(row.chain), seen=new Set();
        if(info.admitted&&!info.unsent&&attempts.length===info.n)missing++;
        let billed=false;
        turns=[];
        for(const [index,t] of attempts.entries()){
          if(t?.declined)continue;
          const key=t&&[t.through,t.deep,!!t.read].join('/');
          if(!t?.receipt||(!t.astra&&!t.deep)||t.through<1||t.through>32||seen.has(key)
            ||(index<info.n?t.through>info.limit:t.through!==info.cursor)
            ||(info.mode==='astra'&&!t.astra)||(info.mode==='deepseek'&&!t.deep)
            ||(t.read&&(!t.deep||index!==0))){missing++;continue;}
          seen.add(key);
          if(t.deep){turns.push(t);continue;}
          const amount=astraFee(t.usage,t.requested,t.tier);
          if(!valid(amount)||amount!==t.micros){missing++;continue;}
          main+=amount;
          if(!billed){tasks++;billed=true;}
        }
      }else turns=attempts.filter(t=>!t?.declined);
      if(attempts.length&&!turns.length)continue;
      // One incomplete attempt invalidates the aggregate, not its neighbours.
      // Only older DeepSeek records without receipts need the aggregate.
      const deepTurns = row.kind === 'deepseek' ? turns : turns.filter(turn => turn?.deep);
      if (row.kind === 'deepseek' && !turns.length) deepTurns.push({deep:true,usage:row.base && JSON.parse(row.base)});
      for (const turn of deepTurns) {
        const base=turn?.deep && turn.usage;
        const hit=base?.input_tokens_details?.cached_tokens;
        if(!base||!valid(base.input_tokens)||!valid(base.output_tokens)||!valid(hit)||hit>base.input_tokens){missing++;continue;}
        deep++;
        // CNY per 1M, off peak. Show both rates rather than guessing the
        // provider's holiday schedule or treating CNY as USD.
        deepMicros+=base.input_tokens-hit+hit*0.02+base.output_tokens*4;
      }
      if (row.chain||row.kind === 'deepseek'||attempts.some(a=>a?.declined&&!a.deep)&&turns.every(a=>a?.deep)) continue;
      const amount = row.kind === 'main' ? mainFee(row, turns) : row.fee;
      if (!valid(amount)) { missing++; continue; }
      if (row.kind === 'main') { main += amount; tasks++; }
      else { classifier += amount; decisions++; }
    }
    const bg=background.find(r=>r.day===dayLabel(start));
    const extra=valid(bg?.amount)?bg.amount:0;
    if(bg)missing+=valid(bg.amount)&&valid(bg.missing)?bg.missing:1;
    const total=main+classifier+extra;
    lines.push(`${start === today ? '今日' : '昨日'} ${dayLabel(start)} · OpenAI ${usd(total)}`,
      `Astra 主任务 ${tasks} 个 ${usd(main)}，分类 ${decisions} 次 ${usd(classifier)}，缺记录或无法估价 ${missing} 条。`);
    if(extra>0)lines.push(`其中余思与主动消息的 Astra 估算为 ${usd(extra)}。`);
    if(backgroundUnavailable)lines.push('暂时读不到余思与主动消息的费用，本次未计入。');
    if (hybrid && start === today) {
      const capTag = total >= HARD_CAP_MICROS ? '（已达日硬顶，混合档切 DeepSeek）'
        : total >= SOFT_CAP_MICROS ? '（已达二档保护，仅保留 S1 深度轮用 6.3）'
        : total >= TIER1_CAP_MICROS ? '（已达一档保护，S3 和 D 档转 DeepSeek，优先为 S1/S2 保留 6.3）' : '';
      lines.push(`混合档 6.3 预算进度：$${(total / 1e6).toFixed(2)} / 一档 $${(TIER1_CAP_MICROS / 1e6).toFixed(2)} / 二档 $${(SOFT_CAP_MICROS / 1e6).toFixed(2)} / 硬顶 $${(HARD_CAP_MICROS / 1e6).toFixed(2)}${capTag}`);
    }
    if(plans||incomplete)lines.push(`另计 DeepSeek 语境判断 ${plans} 次，约 ¥${(planCost/1e6).toFixed(5)}～¥${(planCost/5e5).toFixed(5)}，缺用量 ${incomplete} 次。含已记录的合并与转交前判断。`);
    if(hybrid||deep)lines.push(`DeepSeek ${deep} 轮，约 ¥${(deepMicros/1e6).toFixed(5)}～¥${(deepMicros/5e5).toFixed(5)}。本地分流 ${local} 次免费。`);
  }
  return [...lines, '只按已记录用量估算，未回报或未完成的请求可能漏计。人民币区间按闲时至高峰费率。未计后台 DeepSeek、语音、额外工具、沙箱和外部测试，以账单为准。'].join('\n');
}

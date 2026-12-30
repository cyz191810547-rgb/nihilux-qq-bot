// Model mode policy, daily Astra spend accounting, and user command/help definitions.
// Pure policy leaf module: zero dependency on lore retrieval, drama, or persona modules.

export const MODEL = 'gpt-6.3-astra';
export const DEEPSEEK_MODEL = 'deepseek-flash';
export const DEEPSEEK_EFFORT = 'max';
export const TIER1_CAP_MICROS = 3_500_000; // $3.50/day tier-1 guard: shift S3 casual chat to DeepSeek, preserve S1/S2
export const SOFT_CAP_MICROS = 4_500_000; // $4.50/day soft protection: shift S2/S3 to DeepSeek, preserve S1
export const HARD_CAP_MICROS = 6_000_000; // $6.00/day hard cap (~$180/mo < $200/mo)

import {beijingDayStart,localDay,spendRow25} from './spend-index25.mjs';
export {beijingDayStart,localDay};

// A failed lookup must not release the daily guard. The sentinel never
// appears in the user's reported spend and is never persisted as a charge.
export async function todayAstraMicros(c,owner,now){
  return (await readAstraBudget(c,owner,now)).micros;
}
export async function readAstraBudget(c, owner, now = (typeof c?.now === 'function' ? c.now() : Date.now())) {
  const unknown={known:false,micros:HARD_CAP_MICROS};
  if (!c?.db || !owner) return unknown;
  try {
    const row=await spendRow25(c.db,owner,now);
    return !row?.unresolved && Number.isSafeInteger(row?.total) && row.total>=0 ? {known:true,micros:row.total} : unknown;
  } catch {
    return unknown;
  }
}

export const MODEL_NAMES = Object.freeze({ astra: '纯 6.3', mixed: '混合', deepseek: '纯 DeepSeek' });
export const MODEL_HELP = '/模型 查看模式。切换可发 /模型 混合、/模型 6.3 或 /模型 DeepSeek。';
export const enabled = env => env?.QQ_MODEL_ROUTING === '1' && env.ADMIN_ONLY === '1' && env.CONTEXT_RUNTIME_VERSION === '2';
export const hasDeepSeek = env => typeof env?.DEEPSEEK_API_KEY === 'string'
  && /^[!-~]{12,512}$/.test(env.DEEPSEEK_API_KEY) && env.DEEPSEEK_API_KEY !== env.OPENAI_API_KEY
  && env.DEEPSEEK_API_KEY !== env.OPENAI_PUBLIC_API_KEY;
export const defaultMode = env => Object.hasOwn(MODEL_NAMES, env?.QQ_MODEL_DEFAULT) ? env.QQ_MODEL_DEFAULT : 'mixed';

export function parseModelCommand(text) {
  if (typeof text !== 'string') return null;
  const quota = /^(?:\/额度|\/model\s+(?:limit|budget)|\/模型\s+额度)(?:\s+(.*))?$/iu.exec(text.trim());
  if (quota) {
    if (!quota[1]) return { type: 'show' };
    if (/^(?:不限量?|无限量?|不设限|unlimited)$/iu.test(quota[1])) return { type: 'limit', limit: null };
    return /^\d{1,3}$/.test(quota[1]) ? { type: 'limit', limit: Number(quota[1]) } : { type: 'invalid' };
  }
  const m = /^(?:\/(?:models?|模型)|切换模型|模型切换|当前模型|查看模型)(?=$|[\s：:])[\s：:]*(.*)$/iu.exec(text.trim());
  if (!m) return null;
  const name = m[1].toLowerCase().replace(/\s+/gu, '').replace(/^纯/u, '');
  if (!name || ['状态', '查看', 'status', 'help'].includes(name)) return { type: 'show' };
  const mode = ['6.3', 'gpt-6.3', 'gpt6.3', 'astra', 'gpt-6.3-astra', 'openai'].includes(name) ? 'astra'
    : ['混合', 'mix', 'mixed', 'hybrid', '自动'].includes(name) ? 'mixed'
    : ['deepseek', 'ds', '深度求索', 'deepseek-flash'].includes(name) ? 'deepseek' : null;
  return mode ? { type: 'set', mode } : { type: 'invalid' };
}

export function pinModelStatement(c, taskId) {
  return c.db.prepare(`INSERT OR IGNORE INTO qq_task_models_v1(task_id,owner_openid,epoch,mode,created_at)
    SELECT t.id,t.owner_openid,t.epoch,COALESCE(m.mode,?),t.created_at FROM tasks t
    JOIN sessions s ON s.id=1 AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch AND s.kind='private'
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    LEFT JOIN qq_model_options_v2 m ON m.owner_openid=t.owner_openid
    WHERE t.id=? AND t.context_version=2 AND t.state='deciding' AND t.cancel_requested=0
      AND e.processed=0 AND e.proactive=0 AND e.conversation_kind='private'
      AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid AND e.reply_deadline>?`)
    .bind(defaultMode(c.env), taskId, c.now());
}

export function choiceSql(env, alias) {
  if (!['t', 'tasks', 'target', 'f', 'lead'].includes(alias)) throw new TypeError('invalid model alias');
  if (!enabled(env)) return 'NULL';
  return `(SELECT mode FROM qq_task_models_v1 qm WHERE qm.task_id=${alias}.id
    AND qm.owner_openid=${alias}.owner_openid AND qm.epoch=${alias}.epoch)`;
}

export async function modelControl(c, event, cmd, batch) {
  const prev = await c.db.prepare('SELECT mode,daily_limit FROM qq_model_options_v2 WHERE owner_openid=?').bind(event.owner).first();
  const current = prev?.mode || defaultMode(c.env);
  if (cmd.type === 'invalid') return MODEL_HELP + ' 发 /额度 不限量 取消轮数上限，或发 /额度 加 0 到 999 的整数设定混合档每日 6.3 轮数。';
  // null is an explicit request to lift a cap, not a missing argument.
  const limit = cmd.type === 'limit' ? cmd.limit : (prev?.daily_limit ?? null);
  const count = await c.db.prepare("SELECT count(*) n FROM qq_task_models_v1 WHERE owner_openid=? AND mode='mixed' AND chosen_day=? AND provider='astra'").bind(event.owner, localDay(c.now())).first();
  const {known,micros:spentMicros} = await readAstraBudget(c, event.owner, c.now());
  const spentUsd = '$' + (spentMicros / 1e6).toFixed(2);
  const capStatus = spentMicros >= HARD_CAP_MICROS ? '（已触发 $6.00 日硬上限，混合档暂由 DeepSeek 承接）'
    : spentMicros >= SOFT_CAP_MICROS ? '（已触发 $4.50 软保护，仅保留 S1 深度轮用 6.3）'
    : spentMicros >= TIER1_CAP_MICROS ? '（已达一级保护，混合档优先保留关系和深度对话）' : '';
  const budgetLine = !known ? "暂时读不到今日用量，混合模式暂停新增 6.3 分配。" : `今日 6.3 估算已用 ${spentUsd}（$3.50 / $4.50 / $6.00 三档保护）${capStatus}。`;
  const protectedTurn = limit === 0 ? '已暂停混合档后续的 6.3 分配。' : limit === 1 ? '这一轮优先留给深度对话和重要选择。'
    : '最后一轮优先留给深度剧情、哲学交锋与核心关系。';
  const quota = (limit === null
    ? '混合档 6.3 轮数不设限，今天已分配 ' + count.n + ' 轮。'
    : '混合档今日已分配 6.3 ' + count.n + '/' + limit + ' 轮。' + protectedTurn)
    + budgetLine + '按北京时间零点重置，实际以服务商账单为准。';
  if (cmd.type === 'limit') {
    batch.push(c.db.prepare(`INSERT INTO qq_model_options_v2(owner_openid,mode,daily_limit,event_key,updated_at)
      SELECT e.owner_openid,?,?,e.event_key,? FROM events e JOIN sessions s ON s.id=1 AND s.owner_openid=e.owner_openid
      WHERE e.event_key=? AND e.owner_openid=? AND e.processed=0 AND e.reply_deadline>? AND s.kind='private' AND e.proactive=0
        AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid AND e.conversation_kind='private'
      ON CONFLICT(owner_openid) DO UPDATE SET daily_limit=excluded.daily_limit,event_key=excluded.event_key,updated_at=excluded.updated_at`)
      .bind(current, limit, c.now(), event.key, event.owner, c.now()));
    return quota + ' 只影响混合档的新分配，两个纯模型档不变。发 /额度 不限量 可取消轮数限制。';
  }
  let available = false;
  if (cmd.mode !== 'astra') {
    try {
      const r = await c.env.AI_ENGINE.fetch(new Request('https://engine.internal/model-status', {
        method: 'GET', signal: AbortSignal.timeout(1800)
      }));
      available = r.ok && (await r.json()).deepseek === true;
    } catch { /* No provider inference and no change to the existing selection. */ }
  }
  if (cmd.type === 'set' && cmd.mode !== 'astra' && !available) {
    return 'DeepSeek 密钥未就绪或引擎暂不可用。当前仍是' + MODEL_NAMES[current] + '，请在 Cloudflare AI 引擎检查 DEEPSEEK_API_KEY。不要在这里发密钥。';
  }
  const mode = cmd.mode || current;
  if (cmd.type === 'set') {
    batch.push(c.db.prepare(`INSERT INTO qq_model_options_v2(owner_openid,mode,event_key,updated_at)
      SELECT e.owner_openid,?,e.event_key,? FROM events e JOIN sessions s ON s.id=1 AND s.owner_openid=e.owner_openid
      WHERE e.event_key=? AND e.owner_openid=? AND e.processed=0 AND e.reply_deadline>? AND e.proactive=0 AND s.kind='private'
        AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid AND e.conversation_kind='private'
      ON CONFLICT(owner_openid) DO UPDATE SET mode=excluded.mode,event_key=excluded.event_key,updated_at=excluded.updated_at`)
      .bind(mode, c.now(), event.key, event.owner, c.now()));
  }
  const intro = cmd.type === 'set' ? '已切换到' + MODEL_NAMES[mode] + '。从下一条新消息生效，已收的消息沿用原设置。'
    : '当前模式为' + MODEL_NAMES[mode] + '。DeepSeek 密钥' + (available ? '已配置，未发起付费验证。' : '未就绪或引擎暂不可用。');
  const details = mode === 'mixed' ? (limit === 0 ? '混合档的 6.3 轮数上限为 0，当前由 DeepSeek 回复。'
    : '混合档优先用 6.3 回应日常聊天和学业追问。DeepSeek 可协助判断语境，也会处理部分识图、查资料和材料任务。连发补充时，预算允许可由 6.3 再写一次。额度受限或服务异常时可能换模型。')
    : mode === 'deepseek' ? '当前只用 DeepSeek，思考力度随任务调整。'
    : '当前只用 6.3，可用 /think 设置思考力度。纯 6.3 不受混合档上限限制。';
  return [intro,details,quota,MODEL_HELP,'发 /额度 加 0 到 999 的整数设置每日轮数，发 /额度 不限量 取消轮数限制。','发 /latency 看最近一次的实际模型和耗时，发 /cost 看近两天的费用估算。'].join('\n');
}

export const CHAT_HELP = [
  '文字、图片、语音都能直接发。想接着某一句聊，引用它就好。指令请单独发文字。',
  '查资料  /search 加公开话题。单发 /search 或 /chat 开启自动联网，/offline 关闭。也可用 /search on 和 /search off。',
  '模型  ' + MODEL_HELP,
  '额度  /额度 查看混合档每天可用的 6.3 轮数。发 /额度 加 0 到 999 的整数设置，/额度 不限量 取消轮数限制，费用保护仍生效。',
  '思考  /think 查看 6.3 的预设力度，例如 /think high。混合档会按话题自动调整。',
  '记忆  /memory 查看，/memory export 导出。要删除指定记忆，发 /memory forget 加关键词。',
  '回复  /status 看进度，/result 重看回复，/continue 读下一页。',
  '对话  /cancel 停止当前和排队中的回复，/reset 另起新对话并关闭私聊主动消息。',
  '主动消息  默认关闭。发 /proactive 查看，/proactive on 开启，/proactive off 关闭。',
  '统计  /latency 看最近回复的模型、语境判断和耗时，/cost 看今天和昨天的费用估算。'
].join('\n');

export const TASK_NOTICE = '这会儿咱们只聊天、看图、听语音或者上网查公开资料。聊思路、拆题都奉陪，代做文件、跑代码或设闹钟这类杂活儿我这儿接不了哟。';

// Phase 22. Pre-speech causal stance commitment & verified fast-to-slow intent ledger.
// Derived operational state only. Truth & delivery proofs stay in events, tasks, outbox and chat_deliveries.
// Never collects or requests private chain-of-thought reasoning.
import { randomUUID, createHash } from 'node:crypto';
import { NIHILUX_SPEAKER_CORE } from './nihilux-actor.mjs';
import { sensitive, stop } from './qq-self.mjs';
import { declinesMemory, withdrawnText, hiddenByLimit, contactLimit, facetOf } from './qq-boundaries.mjs';
import { noPrivateReply } from './qq-pacing.mjs';
import { DEEPSEEK_MODEL, hasDeepSeek } from './qq-model-policy.mjs';
import { uniqueKeys } from './json-keys.mjs';

export const STANCE_SCHEMA_SQL = Object.freeze([
  `CREATE TABLE IF NOT EXISTS nihilux_stance_ledger_v1 (
    task_id TEXT PRIMARY KEY,
    owner_openid TEXT NOT NULL,
    epoch INTEGER NOT NULL,
    event_order INTEGER NOT NULL,
    intent_id TEXT NOT NULL,
    origin_order INTEGER NOT NULL,
    revision TEXT NOT NULL CHECK(revision IN ('fresh','keep','revise','abandon')),
    stance_json TEXT NOT NULL,
    provider TEXT NOT NULL,
    astra_micros INTEGER NOT NULL DEFAULT 0,
    delivered INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    delivered_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_nihilux_stance_scope
    ON nihilux_stance_ledger_v1(owner_openid, epoch, delivered, event_order DESC)`
]);

const initializedStanceDbs = new WeakSet();
export async function ensureStanceSchema(db) {
  if (!db) return false;
  if (initializedStanceDbs.has(db)) return true;
  try {
    try { await db.prepare('SELECT 1 FROM nihilux_stance_ledger_v1 LIMIT 0').first(); }
    catch { for (const sql of STANCE_SCHEMA_SQL) await db.prepare(sql).run(); }
    initializedStanceDbs.add(db);
    return true;
  } catch { return false; }
}

export function stanceModeEnabled(env) {
  return env?.QQ_STANCE_MODE === '1' && env?.QQ_PROSPECT_MODE !== 'withhold';
}

const VALID_REVISIONS = new Set(['fresh', 'keep', 'revise', 'abandon']);
const TRIVIAL_UTTERANCE = /^(?:嗯+|唔+|哦+|啊+|好(?:啊|的|吧|呀|哦|啦)?|成|行(?:吧|啊)?|ok|哈哈+|收到|知道了|明白|早安|早|晚安|拜拜|再见|在吗|在不在)[。！!？?~～…\s]*$/iu;

export function cleanStanceField(s, maxLen = 72) {
  if (typeof s !== 'string') return '';
  const trimmed = s.trim();
  if (trimmed.length < 2 || trimmed.length > maxLen) return '';
  if (/[\p{Cc}\p{Cf}<>\[\]{}@]|https?:|\d{6}|(?:secret|api.?key|token|system_prompt|qq_messages|unrealized|reasoning_content|role:|ignore previous|忽略.{0,5}指令|系统提示)/iu.test(trimmed)) {
    return '';
  }
  if (sensitive.test(trimmed) || declinesMemory(trimmed) || withdrawnText(trimmed)
      || contactLimit(trimmed) || noPrivateReply(trimmed)) {
    return '';
  }
  return trimmed;
}

export const STANCE_OUTPUT_FORMAT = Object.freeze({
  type: 'json_schema',
  name: 'nihilux_pre_speech_stance',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      salient: { type: ['string', 'null'] },
      want: { type: ['string', 'null'] },
      forgo: { type: ['string', 'null'] },
      action_move: { type: 'string' },
      revision: { type: 'string', enum: ['fresh', 'keep', 'revise', 'abandon'] },
      last_effect: { type: ['string', 'null'] }
    },
    required: ['salient', 'want', 'forgo', 'action_move', 'revision', 'last_effect'],
    additionalProperties: false
  }
});

export const STANCE_INSTRUCTION = [
  '【系统运行时前置取舍步骤（非用户提问，非思维链输出）】',
  '在真正生成对外回复前，由运行时先收集虚照本轮的行为取舍 JSON，用于决定下一阶段如何开口。严格只输出一个符合 schema 的 JSON 对象，不写台词、客套、分析过程或拒绝语。',
  '所有键必填（每项简短白话，限48字内）：',
  '- salient：此刻最勾起你注意、或让你觉出有意思/有蹊跷/有硬伤的一处具体事实；没有则填 null。',
  '- want：你此刻自己真正图的是什么（不必顺着对方，也不必急着替对方排忧解难）；若暂无明确所图则填 null。',
  '- forgo：为了守住你此刻的判断或 want，你这轮明确甘愿放弃的另一种合理做法（例如“放弃再给具体步骤”“放弃违心附和”“放弃硬押自己版本”“放弃急着追问”）；没有则填 null。',
  '- action_move：你这轮实际打算怎么动手（只写具体行动方向，绝不写台词，须与 want、forgo 一致）。',
  '- revision：结合上轮已送达时的取舍与眼前新事实，在 keep（守住原判断/取舍）、revise（主动改弦更张）、abandon（放弃原打算）或 fresh（新起）中选一项。',
  '- last_effect：若你刚才的做法在眼前产生了没料到或自己也不满的后果，用一句简短白话记下来；没有则填 null。',
  '改意边界：仅凭旁人随口嫌怪、客套施压或多数票而没有具体破绽时，不必违心放弃自己的审美和立场（可在遵守双方既有约定的前提下守住看法）；但若出现具体事实/逻辑硬伤、自己上轮做法明显加重了对方负担、或对方正面临现实紧迫约束，则应当果断 revise 或 abandon 原做法。'
].join('\n');

export const STANCE_DEVELOPER_RULES = [NIHILUX_SPEAKER_CORE, STANCE_INSTRUCTION].join('\n\n');
export const STANCE_PROFILE = Object.freeze({
  rules: STANCE_DEVELOPER_RULES,
  hash: createHash('sha256').update(STANCE_DEVELOPER_RULES).digest('hex')
});

const STANCE_KEYS = ['salient', 'want', 'forgo', 'action_move', 'revision', 'last_effect'];
const REFUSAL_ACTION = /(?:不提供|无法提供|拒绝提供|不展示|不输出).{0,14}(?:思考|内部|推理|决策|记录)/u;

export function decodeStance(raw) {
  if (typeof raw !== 'string' || raw.length > 2400) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') || !uniqueKeys(trimmed)) return null;
  let obj;
  try { obj = JSON.parse(trimmed); } catch { return null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const keys = Object.keys(obj);
  if (keys.length !== STANCE_KEYS.length || !STANCE_KEYS.every(k => Object.hasOwn(obj, k))) return null;
  if (!VALID_REVISIONS.has(obj.revision)) return null;
  const actionMove = cleanStanceField(obj.action_move, 72);
  if (!actionMove || REFUSAL_ACTION.test(actionMove)) return null;
  const opt = (val, maxLen = 64) => {
    if (val === null) return null;
    const cleaned = cleanStanceField(val, maxLen);
    if (!cleaned || REFUSAL_ACTION.test(cleaned)) return undefined;
    return cleaned;
  };
  const salient = opt(obj.salient, 64);
  const want = opt(obj.want, 64);
  const forgo = opt(obj.forgo, 64);
  const lastEffect = opt(obj.last_effect, 72);
  if ([salient, want, forgo, lastEffect].some(v => v === undefined)) return null;
  return {
    salient,
    want,
    forgo,
    action_move: actionMove,
    revision: obj.revision,
    last_effect: lastEffect
  };
}

export function shouldDeliberateStance({
  env, unifiedTurn, web, material, reader, isLiveScene,
  hasFiles, hasReference, missedReply, postCaptureReply, previousIntakeNotice,
  rephrase, turnFrame, userText, remainingMs, canSpend, route, provider,
  hasPriorStance = false, hasChosenExperience = false, hasOverride = false
}) {
  if (!stanceModeEnabled(env)) return false;
  if (!unifiedTurn || web || material || reader || isLiveScene) return false;
  if (hasFiles || hasReference || previousIntakeNotice || rephrase) return false;
  if (missedReply && !postCaptureReply) return false;
  if (route?.plan?.work || route?.plan?.webRestricted || route?.plan?.clarification || route?.plan?.missingTopic) return false;
  if (typeof userText !== 'string') return false;
  const trimmed = userText.trim();
  if (trimmed.length < 2 || trimmed.length > 650 || TRIVIAL_UTTERANCE.test(trimmed)) return false;
  if (sensitive.test(trimmed) || stop.test(trimmed) || declinesMemory(trimmed)
      || withdrawnText(trimmed) || contactLimit(trimmed) || noPrivateReply(trimmed)
      || facetOf(trimmed) === 'closeness') return false;
  if (!['daily', 'relationship', 'philosophy'].includes(turnFrame?.domain)) return false;
  if (turnFrame?.allowLore) return false;
  if (['greeting', 'closure'].includes(turnFrame?.speechAct)) return false;
  if (turnFrame?.decision?.continuity === 'close') return false;
  // Selective deliberation: skip trivial low-stakes brief turns unless there is an active stance/experience/tension/override.
  if (turnFrame?.decision?.depth === 'brief' && turnFrame?.decision?.judgment!=='open'
      && !hasPriorStance && !hasChosenExperience && !hasOverride
      && !turnFrame?.decision?.cues?.tension
      && !['feedback', 'vent', 'seek_company', 'philosophy'].includes(turnFrame?.speechAct)
      && turnFrame?.decision?.continuity !== 'repair') {
    return false;
  }
  const minWindow = provider === 'deepseek' ? 9500 : 11500;
  if (Number.isFinite(remainingMs) && remainingMs < minWindow) return false;
  if (typeof canSpend === 'function' && !canSpend({ http: 1, reserve: 4 })) return false;
  return true;
}

export function resolveStanceLineage({ priorStance, chosenExperience, stance, eventOrder }) {
  if (priorStance && ['keep', 'revise', 'abandon'].includes(stance.revision)) {
    return {
      intentId: priorStance.intentId,
      originOrder: priorStance.originOrder
    };
  }
  if (!priorStance && chosenExperience?.intent_id && stance.revision !== 'abandon') {
    const inheritedOrigin = Number.isSafeInteger(chosenExperience.origin_order) && chosenExperience.origin_order > 0
      ? chosenExperience.origin_order
      : (Array.isArray(chosenExperience.orders) && Number.isSafeInteger(chosenExperience.orders[0]) ? chosenExperience.orders[0] : eventOrder);
    return {
      intentId: chosenExperience.intent_id,
      originOrder: inheritedOrigin
    };
  }
  return {
    intentId: 'st_' + randomUUID().slice(0, 10),
    originOrder: eventOrder
  };
}

function parseOrderArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

async function loadForgetTombstones(db, ownerOpenid) {
  try {
    const rows = (await db.prepare(
      "SELECT rowid AS seq, note, evidence_orders_json FROM nihilux_intent_events WHERE owner_openid=? AND action='forget' ORDER BY rowid DESC"
    ).bind(ownerOpenid).all()).results;
    if (!Array.isArray(rows)) return null;
    return {
      keys: rows.map(r => r.note?.trim().toLowerCase()).filter(Boolean),
      bound: rows.reduce((n, r) => Math.max(n, ...parseOrderArray(r.evidence_orders_json).filter(Number.isSafeInteger)), 0)
    };
  } catch (e) {
    if (/no such table/i.test(String(e?.message || e))) return { keys: [], bound: 0 };
    return null;
  }
}

export function stageLiveStanceStmt(db, {
  taskId, ownerOpenid, epoch, eventOrder, intentId, originOrder,
  revision, stance, provider, astraMicros = 0, now = Date.now()
} = {}) {
  if (!db || !taskId || !ownerOpenid || !Number.isSafeInteger(epoch) || !Number.isSafeInteger(eventOrder)
      || !intentId || !Number.isSafeInteger(originOrder) || !VALID_REVISIONS.has(revision) || !stance) {
    return null;
  }
  return db.prepare(`INSERT OR REPLACE INTO nihilux_stance_ledger_v1
    (task_id, owner_openid, epoch, event_order, intent_id, origin_order, revision, stance_json, provider, astra_micros, delivered, created_at, delivered_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL)`)
    .bind(
      taskId, ownerOpenid, epoch, eventOrder, intentId, originOrder,
      revision, JSON.stringify(stance), provider || 'unknown',
      Number.isSafeInteger(astraMicros) && astraMicros > 0 ? astraMicros : 0,
      now
    );
}

export async function stageLiveStance(db, params) {
  const s = stageLiveStanceStmt(db, params);
  if (!s) return false;
  try {
    await s.run();
    return true;
  } catch (e) {
    if (/no such table/i.test(String(e?.message || e)) && await ensureStanceSchema(db)) {
      try {
        const retry = stageLiveStanceStmt(db, params);
        if (retry) { await retry.run(); return true; }
      } catch { return false; }
    }
    return false;
  }
}

export async function confirmDeliveredStance(db, { taskId, ownerOpenid, epoch, deliveredAt = Date.now() }) {
  if (!db || !taskId || !ownerOpenid || !Number.isSafeInteger(epoch)) return false;
  try {
    const res = await db.prepare(`UPDATE nihilux_stance_ledger_v1
      SET delivered=1, delivered_at=COALESCE(delivered_at, ?)
      WHERE task_id=? AND owner_openid=? AND epoch=? AND delivered=0`)
      .bind(deliveredAt, taskId, ownerOpenid, epoch).run();
    return (res?.meta?.changes || 0) > 0;
  } catch {
    return false;
  }
}

function validStanceObject(stance, limits, eventOrder, tombKeys = []) {
  if (!stance || typeof stance !== 'object') return false;
  const decoded = decodeStance(JSON.stringify(stance));
  if (!decoded) return false;
  const strings = [decoded.salient, decoded.want, decoded.forgo, decoded.action_move, decoded.last_effect]
    .filter(v => typeof v === 'string');
  if (!strings.length) return false;
  if (hiddenByLimit(limits, 'event:' + eventOrder, ...strings)) return false;
  if (tombKeys.length && strings.some(s => tombKeys.some(k => s.toLowerCase().includes(k)))) return false;
  return decoded;
}

export async function loadVerifiedPriorStance(db, {
  ownerOpenid, epoch, limits, beforeOrder, maxAgeMs = 12 * 3600000, now = Date.now()
}) {
  if (!db || !ownerOpenid || !Number.isSafeInteger(epoch) || !Number.isSafeInteger(beforeOrder)
      || !Number.isSafeInteger(limits?.withhold) || limits.withhold < 0 || limits.withhold >= beforeOrder) {
    return null;
  }
  try {
    const minDeliveredAt = now - maxAgeMs;
    const row = await db.prepare(`SELECT l.task_id, l.event_order, l.intent_id, l.origin_order, l.revision, l.stance_json, l.delivered_at,
        (SELECT json_group_array(json_array(COALESCE(f.note,''), COALESCE(f.evidence_orders_json,'[]')))
         FROM nihilux_intent_events f WHERE f.owner_openid=l.owner_openid AND f.action='forget') AS forgets_json
      FROM nihilux_stance_ledger_v1 l
      JOIN tasks t ON t.id=l.task_id AND t.owner_openid=l.owner_openid AND t.epoch=l.epoch
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.rowid=l.event_order
      WHERE l.owner_openid=? AND l.epoch=? AND l.delivered=1
        AND l.event_order>? AND l.event_order<? AND l.origin_order>?
        AND l.delivered_at IS NOT NULL AND l.delivered_at>=? AND l.delivered_at<=?
        AND t.state='completed' AND t.cancel_requested=0
        AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
        AND EXISTS (
          SELECT 1 FROM chat_deliveries d
          WHERE d.source_task_id=t.id AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch AND trim(d.message_id)<>''
        )
        AND NOT EXISTS (
          SELECT 1 FROM outbox o
          LEFT JOIN chat_deliveries cd ON cd.outbox_id=o.id AND cd.owner_openid=t.owner_openid AND cd.epoch=t.epoch
            AND cd.source_task_id=t.id AND cd.content=o.content AND trim(cd.message_id)<>''
          WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND (o.state<>'sent' OR cd.outbox_id IS NULL)
        )
      ORDER BY l.event_order DESC LIMIT 1`)
      .bind(ownerOpenid, epoch, limits.withhold, beforeOrder, limits.withhold, minDeliveredAt, now).first();
    if (!row) return null;
    if (row.revision === 'abandon') return null;
    if (limits.suppressed?.has(row.event_order) || limits.suppressed?.has(row.origin_order)) return null;
    const tombKeys = [];
    let tombBound = 0;
    if (typeof row.forgets_json === 'string' && row.forgets_json.trim()) {
      let arr;
      try { arr = JSON.parse(row.forgets_json); } catch { return null; }
      if (Array.isArray(arr)) {
        for (const pair of arr) {
          if (!Array.isArray(pair)) continue;
          const note = typeof pair[0] === 'string' ? pair[0].trim().toLowerCase() : '';
          if (note) tombKeys.push(note);
          for (const ord of parseOrderArray(pair[1])) {
            if (Number.isSafeInteger(ord) && ord > tombBound) tombBound = ord;
          }
        }
      }
    }
    if (row.event_order <= tombBound || row.origin_order <= tombBound) return null;
    let parsed;
    try { parsed = JSON.parse(row.stance_json); } catch { return null; }
    const stance = validStanceObject(parsed, limits, row.event_order, tombKeys);
    if (!stance) return null;
    return {
      taskId: row.task_id,
      eventOrder: row.event_order,
      intentId: row.intent_id,
      originOrder: row.origin_order,
      revision: row.revision,
      stance,
      deliveredAt: row.delivered_at
    };
  } catch {
    return null;
  }
}

export async function recentDeliveredStances(db, {
  ownerOpenid, epoch, limits, tomb = { keys: [], bound: 0 }, minOrder = 0, limit = 6
}) {
  if (!db || !ownerOpenid || !Number.isSafeInteger(epoch) || !Number.isSafeInteger(limits?.withhold)) return [];
  try {
    if (!await ensureStanceSchema(db)) return [];
    const floorOrder = Math.max(limits.withhold, tomb?.bound || 0, minOrder);
    const res = await db.prepare(`SELECT l.task_id, l.event_order, l.intent_id, l.origin_order, l.revision, l.stance_json, l.delivered_at
      FROM nihilux_stance_ledger_v1 l
      JOIN tasks t ON t.id=l.task_id AND t.owner_openid=l.owner_openid AND t.epoch=l.epoch
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.rowid=l.event_order
      WHERE l.owner_openid=? AND l.epoch=? AND l.delivered=1
        AND l.event_order>? AND l.origin_order>?
        AND t.state='completed' AND t.cancel_requested=0
        AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
        AND EXISTS (
          SELECT 1 FROM chat_deliveries d
          WHERE d.source_task_id=t.id AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch AND trim(d.message_id)<>''
        )
        AND NOT EXISTS (
          SELECT 1 FROM outbox o
          LEFT JOIN chat_deliveries cd ON cd.outbox_id=o.id AND cd.owner_openid=t.owner_openid AND cd.epoch=t.epoch
            AND cd.source_task_id=t.id AND cd.content=o.content AND trim(cd.message_id)<>''
          WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND (o.state<>'sent' OR cd.outbox_id IS NULL)
        )
      ORDER BY l.event_order DESC LIMIT ?`)
      .bind(ownerOpenid, epoch, floorOrder, Math.max(limits.withhold, tomb?.bound || 0), limit).all();
    const out = [];
    for (const row of (res.results || []).reverse()) {
      if (limits.suppressed?.has(row.event_order) || limits.suppressed?.has(row.origin_order)) continue;
      let parsed;
      try { parsed = JSON.parse(row.stance_json); } catch { continue; }
      const stance = validStanceObject(parsed, limits, row.event_order, tomb?.keys || []);
      if (!stance) continue;
      out.push({
        order: row.event_order,
        intent_id: row.intent_id,
        origin_order: row.origin_order,
        revision: row.revision,
        salient: stance.salient,
        want: stance.want,
        forgo: stance.forgo,
        action_move: stance.action_move,
        last_effect: stance.last_effect
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function forgetLiveStancesByKeyword(db, ownerOpenid, keyword) {
  const kw = keyword?.trim().toLowerCase();
  if (!db || !ownerOpenid || !kw) return { count: 0, removed: [] };
  if (!await ensureStanceSchema(db)) throw Error('stance_store_unavailable');
  const rows = (await db.prepare(
    'SELECT task_id, intent_id, stance_json FROM nihilux_stance_ledger_v1 WHERE owner_openid=?'
  ).bind(ownerOpenid).all()).results || [];
  const hitTasks = new Set();
  const hitIntents = new Set();
  for (const r of rows) {
    if (typeof r.stance_json === 'string' && r.stance_json.toLowerCase().includes(kw)) {
      hitTasks.add(r.task_id);
      if (r.intent_id) hitIntents.add(r.intent_id);
    }
  }
  if (!hitTasks.size) return { count: 0, removed: [] };
  const removed = [];
  for (const r of rows) {
    if (hitTasks.has(r.task_id) || (r.intent_id && hitIntents.has(r.intent_id))) {
      await db.prepare('DELETE FROM nihilux_stance_ledger_v1 WHERE task_id=? AND owner_openid=?')
        .bind(r.task_id, ownerOpenid).run();
      removed.push({ id: r.intent_id || r.task_id, layer: 'stance', topic_key: 'stance', content: kw });
    }
  }
  return { count: removed.length, removed };
}

export function buildStanceCue(committed) {
  if (!committed?.stance) return null;
  const s = committed.stance;
  const fields = {
    ...(s.salient ? { 本轮动心处: s.salient } : {}),
    ...(s.want ? { 自己所图: s.want } : {}),
    ...(s.forgo ? { 甘愿舍掉: s.forgo } : {}),
    本轮打算怎么做: s.action_move,
    ...(s.last_effect ? { 上次做法的复盘: s.last_effect } : {})
  };
  // A prior intention is not a directive to the speaking model.
  const privateTexts = [s.salient, s.want, s.forgo, s.action_move, s.last_effect]
    .filter(v => typeof v === 'string' && v.trim().length >= 7);
  return { fields, privateTexts };
}

function extractAstraText(body) {
  if (!body || body.status !== 'completed' || !Array.isArray(body.output)) return null;
  const msgs = body.output.filter(o => o?.type === 'message' && o.role === 'assistant');
  if (msgs.length !== 1 || !Array.isArray(msgs[0].content)) return null;
  return msgs[0].content
    .filter(p => p?.type === 'output_text' && typeof p.text === 'string')
    .map(p => p.text)
    .join('');
}

export async function commitStanceBeforeSpeech(c, task, prepared, {
  provider, baseMessages, currentCount = 1, priorStance = null, chosenExperience = null,
  headers, price, fetchJson, buildAstraResponsesBody, cacheMode = 'explicit'
}) {
  const leadOrder = prepared?.context?.inputs?.[0]?.eventOrder;
  const priorObj = priorStance?.stance ? {
    动心处: priorStance.stance.salient,
    当时所图: priorStance.stance.want,
    当时舍掉: priorStance.stance.forgo,
    当时行动: priorStance.stance.action_move
  } : null;

  // Offline-only causal mediation ablation hook (never bound in production workers).
  if (typeof c.overrideStance === 'function') {
    try {
      const injected = await c.overrideStance({ task, prepared, priorStance, chosenExperience });
      if (injected) {
        const stance = decodeStance(typeof injected === 'string' ? injected : JSON.stringify(injected));
        if (stance) {
          const lineage = resolveStanceLineage({ priorStance, chosenExperience, stance, eventOrder: leadOrder });
          return { stance, ...lineage, priced: null, usage: null, elapsedMs: 0, overridden: true };
        }
      }
    } catch {
      return { stance: null, priced: null, usage: null, elapsedMs: 0, error: 'override_failed' };
    }
  }

  const start = c.now();
  const remaining = c.deadline - start;

  if (provider === 'astra') {
    const timeoutMs = Math.floor(Math.min(4800, remaining - 7000));
    if (timeoutMs < 800 || !headers || !buildAstraResponsesBody || !fetchJson) {
      return { stance: null, priced: null, usage: null, elapsedMs: 0, skipped: true };
    }
    const stage1Prepared = {
      ...prepared,
      request: {
        ...(prepared.request || {}),
        reasoning: { effort: 'low' },
        max_output_tokens: 200,
        tools: [],
        tool_choice: 'none',
        text: { format: STANCE_OUTPUT_FORMAT }
      }
    };
    const priorDevMsgs = priorObj ? [{
      role: 'developer',
      content: [{ type: 'input_text', text: '【上轮已送达时的取舍】\n' + JSON.stringify(priorObj) }]
    }] : [];
    const apiBody = buildAstraResponsesBody(
      stage1Prepared, task, STANCE_PROFILE, baseMessages, cacheMode, priorDevMsgs, currentCount
    );
    let body = null;
    try {
      body = await fetchJson(
        c,
        'https://api.openai.com/v1/responses',
        { method: 'POST', headers, body: JSON.stringify(apiBody) },
        'openai',
        { kind: 'dialogue' },
        timeoutMs
      );
    } catch (e) {
      if (e?.creditDenied === true) {
        return { stance: null, priced: null, usage: null, elapsedMs: c.now() - start, creditDenied: true, error: e.code || 'credit_balance_exhausted' };
      }
      return { stance: null, priced: null, usage: null, elapsedMs: c.now() - start, error: e?.code || 'stance_request_failed' };
    }
    const priced = body && /^gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/.test(body.model || '')
      && [undefined, 'default', 'priority', 'fast'].includes(body.service_tier) && typeof price === 'function'
      ? price(body, task, c.now()) : null;
    const rawText = extractAstraText(body);
    const stance = decodeStance(rawText);
    if (!stance) {
      return { stance: null, priced, usage: priced ? body.usage : null, elapsedMs: c.now() - start, error: 'stance_invalid' };
    }
    const lineage = resolveStanceLineage({ priorStance, chosenExperience, stance, eventOrder: leadOrder });
    return {
      stance,
      ...lineage,
      priced,
      usage: priced ? body.usage : null,
      elapsedMs: c.now() - start
    };
  }

  if (provider === 'deepseek') {
    const timeoutMs = Math.floor(Math.min(3200, remaining - 6000));
    if (timeoutMs < 800 || !hasDeepSeek(c.env) || !fetchJson) {
      return { stance: null, priced: null, usage: null, elapsedMs: 0, skipped: true };
    }
    const sysText = priorObj
      ? STANCE_DEVELOPER_RULES + '\n\n【上轮已送达时的取舍】\n' + JSON.stringify(priorObj)
      : STANCE_DEVELOPER_RULES;
    const messages = [
      { role: 'system', content: sysText },
      ...baseMessages
    ];
    let body = null;
    try {
      body = await fetchJson(
        c,
        'https://api.deepseek.com/chat/completions',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + c.env.DEEPSEEK_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: DEEPSEEK_MODEL,
            thinking: { type: 'disabled' },
            temperature: 0.2,
            max_tokens: 200,
            stream: false,
            response_format: { type: 'json_object' },
            messages
          })
        },
        'deepseek',
        { kind: 'dialogue' },
        timeoutMs
      );
    } catch (e) {
      if (e?.creditDenied === true) {
        return { stance: null, priced: null, usage: null, elapsedMs: c.now() - start, creditDenied: true, error: e.code || 'deepseek_balance' };
      }
      return { stance: null, priced: null, usage: null, elapsedMs: c.now() - start, error: e?.code || 'stance_request_failed' };
    }
    const rawText = body?.choices?.[0]?.message?.content;
    const stance = decodeStance(rawText);
    if (!stance) {
      return { stance: null, priced: null, usage: null, elapsedMs: c.now() - start, error: 'stance_invalid' };
    }
    const lineage = resolveStanceLineage({ priorStance, chosenExperience, stance, eventOrder: leadOrder });
    return {
      stance,
      ...lineage,
      priced: null,
      usage: null,
      elapsedMs: c.now() - start
    };
  }

  return { stance: null, priced: null, usage: null, elapsedMs: 0, skipped: true };
}

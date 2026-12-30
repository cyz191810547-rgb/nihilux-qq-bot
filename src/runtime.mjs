import { grantIdentity } from './d1-usage.mjs';
import { enabled as modelRouting, CHAT_HELP, taskOnly, TASK_NOTICE,  modelControl, parseModelCommand, pinModelStatement, choiceSql } from './qq-models.mjs';
import { Buffer } from 'node:buffer';
import { createHash, timingSafeEqual } from 'node:crypto';
import { adminOnly, adminRoute, queueEventScope, taskScope, processingScope, outboxScope } from './admin-scope.mjs';
import { PRIVATE_OPENER_MS, PRIVATE_DANGLING_MS, isPrivateOpener, noPrivateReply, privateOpenerDelay, privateOpenerWindowMs, privateTaskControl, withdrawsPrevious } from './qq-pacing.mjs';
import { latencyReport } from './qq-latency.mjs';
import { privateCostReport } from './qq-cost.mjs';
import { MONTHLY_LIMIT, LEASE_MS, POLL_MS, singaporeMonth, textLimit, resultPage, context, createInvocationBudget, stmt, rows, first, run, RemoteError, fetchJson, taskHandoffReady, finishTaskModelEvents, budgetEnforced, messageRoute, admittedWorkSql, maintenanceEnabled, pendingMemoryExport, pendingPrivateResult, privateIntakeReady } from './state.mjs';
import { normalizeAttachments, attachmentStatements, artifactBytes, privateVoiceSource, spokenMessage, MAX_MESSAGE_FILE_BYTES } from './files.mjs';
import { answerStatements, latestAnswer, nextResultPage, ensureCompletedGroupDelivery, displayTaskResult } from './delivery.mjs';
import { paginateResult, taskPages, qqPlainText, qqAnswerText, userFacingError, isNaturalStatusQuery } from './chat-format.mjs';
import { chatEventStatements, deliveryContextStatements, normalizeMessageReference, resolveIncomingQuote } from './chat-context.mjs';
import { afterPrivateDelivery, withdrawal } from './qq-persona-store.mjs';
import { latestLimits } from './qq-boundaries.mjs';
import { publicLine } from './qq-life-wire.mjs';
import { runSubjectAutonomousTick, subjectTimeoutCap } from './nihilux-subject.mjs';
import { refusesPrivateContact } from './nihilux-outreach.mjs';
import { decideDelegationApproval, pendingDelegationApprovals, SHARED_DAILY_TOKEN_LIMIT } from './delegation.mjs';
import { defaultReasoningEffort, parseReasoningCommand, reasoningPreference, reasoningPreferenceStatement, taskReasoningStatement } from './reasoning.mjs';
import { loadMemoryContext, memoryPreview } from './memory.mjs';
import { contextMemoryPreview, contextMemoryExportProvider } from './context-memory.mjs';
import { forgetNihiluxMemoryByKeyword } from './nihilux-memory.mjs';
import { storeMemoryExport } from './memory-export.mjs';
import { queueGroupProgress, groupProgressWaiting, GROUP_PROGRESS_INTERVAL_MS, GROUP_NOTICE_HEALTHY_SQL } from './group-progress.mjs';
import { acceptedGroupIntakeSql, earlierGroupIntakeSql, groupIntakeErrorSql, groupIntakeInputError } from './group-intake.mjs';
import { contextInputsEnabled, contextCaptureStatements, legacyContextReferenceStatements, contextIntakeAllowedSql, acceptedContextIntakeSql, researchFileRequest, joinPrivateMessages, pendingPrivateDraft,
  contextClassificationBlocker, wakeContextClassificationParents, publicationCurrentSql, publicationReadySql, publicationReady } from './context-inputs.mjs';
export { MODEL, MONTHLY_LIMIT, MAX_INPUT_TOKENS, MODEL_OUTPUT_CAPACITY, MAX_OUTPUT_TOKENS, singaporeMonth, messageHandoffReady, finishModelEvent } from './state.mjs';

const QQ = 'https://api.bot.qq.com';
const QUEUED_RECEIPT = `EXISTS(SELECT 1 FROM outbox_delivery qd
  LEFT JOIN tasks t ON t.id=o.task_id AND t.owner_openid=o.owner_openid
  WHERE (qd.outbox_id=o.id AND qd.purpose='queued_ack')
    AND (qd.mode='passive' OR (qd.mode='active' AND ${acceptedGroupIntakeSql('t')})))`;
const VISIBLE_MODEL_TASK = `(t.event_key LIKE 'c2c:%' OR t.event_key LIKE 'group:%') AND NOT (t.context_version=2 AND t.state='merged') AND (
  NOT EXISTS(SELECT 1 FROM events e WHERE e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.proactive=1)
  OR t.response_id IS NOT NULL OR t.output_text IS NOT NULL
  OR EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id)
  OR ((t.active=1 OR t.state='waiting') AND EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=t.id
    AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch AND p.state='decided' AND p.should_reply=1)))`;
const helpText = env => '我是虚照。先说好，找我聊天可不算催稿。'
  + '\n查资料、算数据、读图、做文档都行。有原件就发来，顺便告诉我你想核对哪儿。'
  + '\n\n/status 查看进度，/result 取回回复和附件。“继续”可以接着读长回复。'
  + '\n“停止”会取消当前和排队中的请求。“新对话”还会切换话题，保留联网和思考偏好。'
  + '\n/search 加问题，让我联网查证。/offline 关闭后续问题的联网，/chat 恢复自动选择。'
  + '\n/code、/files、/skills 查看代码、文件和云端工具的用法。'
  + '\n“记忆”或 /memory 查看本会话记忆。“导出记忆”或 /memory export 获取 Markdown 快照。'
  + `\n/think 查看思考力度，后加 low、medium、high、xhigh 或 max 切换，默认 ${defaultReasoningEffort(env)}。`
  + '\n/agents 查看子任务和审批，/usage 查看本月用量。'
  + '\n\n每月应用预算100美元，包含记忆维护；临时预留不是实际扣费。';
const FILE_HELP = '直接在 QQ 发文件或图片，再告诉我想做什么，例如“总结这份PDF”“检查表格并计算合计”“把数据画成图”。\n支持常见文档、表格、文本、代码和图片；单个文件最多10 MiB，一条消息最多4个、合计20 MiB。生成的附件最多4 MiB/个，每次最多2个。\n文件可在当前对话中继续追问；上传副本和生成文件保留7天。';
const CODE_HELP = '直接告诉我要计算或制作什么，也可以发送代码或数据文件。例如：“计算这些数据的平均值并生成图表”“整理成Word和PDF”“制作一页中文海报”。\n代码在云端隔离沙箱运行，支持Python、Node及已有文档工具，配有数据、文档、设计技能。沙箱网络关闭，不访问你的电脑；仅在真实执行后说明结果。';

function bindingTokenMatches(env, supplied, now) {
  if (typeof env.OWNER_BIND_TOKEN !== 'string' || env.OWNER_BIND_TOKEN.length < 24
    || typeof supplied !== 'string' || supplied.length > 256) return false;
  const expires = Date.parse(env.OWNER_BIND_EXPIRES || '');
  if (!Number.isFinite(expires) || now >= expires) return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(env.OWNER_BIND_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

function replyStatement(c, event, content, taskId = null, id = `reply:${event.key}`) {
  return stmt(c, `INSERT OR IGNORE INTO outbox
    (id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
    SELECT ?,e.event_key,?,e.owner_openid,e.msg_id,1,?,?,e.reply_deadline FROM events e
    WHERE e.event_key=? AND e.processed=0 AND e.reply_deadline>?
      AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
      AND EXISTS(SELECT 1 FROM sessions WHERE owner_openid=e.owner_openid)`,
  [id, taskId, textLimit(content, 2500), c.now(), event.key, c.now()]);
}

// A merged supplement belongs to the last primary input at or before its own
// cursor. A later reuse of the same workset must never become the target.
async function quotedTaskId(c, session, resolved) {
  const quote = resolved?.quote;
  if (quote?.status !== 'resolved' || !quote.taskId) return null;
  const owner = session.owner_openid, epoch = session.epoch;
  const original = await first(c, `SELECT t.id,t.state,t.context_workset_id FROM tasks t WHERE t.id=?
    AND t.owner_openid=? AND t.epoch=? AND ${taskScope(c.env,'t')}`, [quote.taskId, owner, epoch]);
  if (original?.state !== 'merged') return original?.id ?? null;
  const parent = await first(c, `SELECT t.id FROM context_inputs i
    JOIN context_workset_inputs part ON part.input_id=i.id AND part.workset_id=?
    JOIN context_workset_inputs root ON root.workset_id=part.workset_id AND root.cursor<part.cursor
    JOIN context_inputs lead ON lead.id=root.input_id AND lead.owner_openid=i.owner_openid AND lead.epoch=i.epoch
    JOIN tasks t ON t.id=lead.intake_task_id AND t.context_workset_id=root.workset_id
    WHERE i.intake_task_id=? AND i.owner_openid=? AND i.epoch=? AND i.actor_openid=i.owner_openid
      AND part.relation IN ('add_to_task','clarify_task') AND root.relation<>'material'
      AND t.owner_openid=i.owner_openid AND t.epoch=i.epoch AND t.state<>'merged' AND ${taskScope(c.env,'t')}
    ORDER BY root.cursor DESC LIMIT 1`, [original.context_workset_id, original.id, owner, epoch]);
  return parent?.id ?? null;
}

async function stopPrivateTask(c, event, session, targetId) {
  const now = c.now(), open = "(t.active=1 OR t.state IN ('waiting','deciding')) AND t.cancel_requested=0";
  const candidates = await rows(c, `SELECT t.id FROM tasks t WHERE t.owner_openid=? AND t.epoch=?
    AND (? IS NULL OR t.id=?) AND ${open} AND ${taskScope(c.env,'t')} LIMIT 2`,
  [event.owner, session.epoch, targetId, targetId]);
  if (!candidates.length) return [replyStatement(c, event, targetId ? '这件已经结束了。' : '我手头已经没活儿啦。')];
  if (candidates.length > 1) return [replyStatement(c, event, '停哪件？引用一下原消息，跟我说“取消这条”就行。')];
  const id = candidates[0].id;
  // Pin the primary key before the transaction. Never switch to the next task
  // if completion, reset or a redelivery won the race.
  return [stmt(c, `UPDATE tasks AS t SET cancel_requested=1,updated_at=?,next_run_at=?,
      state=CASE WHEN state='waiting' THEN 'cancelled' ELSE state END,
      settled=CASE WHEN state='waiting' THEN 1 ELSE settled END
    WHERE t.id=? AND t.owner_openid=? AND t.epoch=? AND ${open} AND ${taskScope(c.env,'t')}
      AND EXISTS(SELECT 1 FROM events e WHERE e.event_key=? AND e.owner_openid=t.owner_openid AND e.processed=0
        AND e.reply_deadline>? AND e.actor_openid=t.owner_openid AND e.conversation_kind='private')`,
  [now, now, id, event.owner, session.epoch, event.key, now]),
  stmt(c, `INSERT OR IGNORE INTO outbox(id,event_key,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
    SELECT 'reply:'||e.event_key,e.event_key,e.owner_openid,e.msg_id,1,
      CASE WHEN t.state='cancelled' THEN '好，这件取消了。' WHEN t.cancel_requested=1 THEN '好，这件我先停下。'
        ELSE '刚才这件已经结束了，没赶上。' END,?,e.reply_deadline
    FROM events e JOIN tasks t ON t.id=? AND t.owner_openid=e.owner_openid AND t.epoch=?
    WHERE e.event_key=? AND e.owner_openid=? AND e.processed=0 AND e.reply_deadline>? AND ${taskScope(c.env,'t')}`,
  [now, id, session.epoch, event.key, event.owner, now])];
}

// Resolve only the immediate predecessor, including a merged tail. A
// completed generation is still retractable while its first automatic QQ
// page is pending. Never reinterpret a started or uncertain QQ POST.
function withdrawPredecessor(c,event,epoch,now){
  return stmt(c,`UPDATE tasks AS t SET cancel_requested=1,next_run_at=?,updated_at=?,
      state=CASE WHEN state='waiting' THEN 'cancelled' ELSE state END,
      settled=CASE WHEN state='waiting' THEN 1 ELSE settled END
    WHERE t.owner_openid=? AND t.epoch=? AND t.context_version=2 AND t.cancel_requested=0
      AND (t.active=1 OR t.state IN ('deciding','waiting') OR
        (t.state='completed' AND t.active=0 AND EXISTS(
          SELECT 1 FROM outbox o WHERE o.id='task:'||t.id||':1' AND o.task_id=t.id
            AND o.event_key=t.event_key AND o.owner_openid=t.owner_openid AND o.state='pending'
            AND ${outboxScope(c.env,'o')}))) AND ${taskScope(c.env,'t')}
      AND t.id=(
        SELECT CASE WHEN f.state='merged' THEN w.current_task_id ELSE f.id END
        FROM events e JOIN sessions s ON s.id=1 AND s.owner_openid=e.owner_openid AND s.epoch=?
          AND s.halted=0 AND s.kind='private' AND s.target_id=s.owner_openid
        JOIN events prev ON prev.rowid=(SELECT max(o.rowid) FROM events o
          WHERE o.owner_openid=e.owner_openid AND o.rowid<e.rowid)
        JOIN context_inputs i ON i.event_key=prev.event_key AND i.owner_openid=e.owner_openid AND i.epoch=s.epoch
          AND i.actor_openid=i.owner_openid AND i.source_kind='qq' AND i.input_error IS NULL
        JOIN tasks f ON f.id=i.intake_task_id AND f.event_key=prev.event_key AND f.owner_openid=i.owner_openid
          AND f.epoch=i.epoch AND f.context_version=2 AND f.created_at=prev.received_at
        LEFT JOIN context_worksets w ON w.id=f.context_workset_id AND w.owner_openid=f.owner_openid AND w.epoch=f.epoch
          AND w.closed_at IS NULL AND w.next_task_id IS NULL AND EXISTS(
            SELECT 1 FROM context_workset_inputs x WHERE x.workset_id=w.id AND x.cursor=w.accepted_cursor
              AND x.input_id=i.id AND x.accepted_by_input_id=w.created_input_id AND x.relation='add_to_task')
        WHERE e.event_key=? AND e.owner_openid=? AND e.processed=0 AND e.reply_deadline>?
          AND e.actor_openid=e.owner_openid AND e.target_id=e.owner_openid AND e.proactive=0 AND e.conversation_kind='private'
          AND prev.actor_openid=e.owner_openid AND prev.target_id=e.owner_openid AND prev.proactive=0 AND prev.processed=1
          AND prev.conversation_kind='private' AND prev.event_key='c2c:'||prev.owner_openid||':'||prev.msg_id
          AND prev.received_at<=e.received_at AND prev.reply_deadline>e.received_at
      )`,[now,now,event.owner,epoch,epoch,event.key,event.owner,now]);
}

async function monthlyUsage(c, month, owner) {
  return first(c, `SELECT COALESCE(SUM(budget_micros),0) total,
    COALESCE(SUM(CASE WHEN settled=0 THEN budget_micros ELSE 0 END),0) held FROM
    (SELECT owner_openid,budget_micros,settled,budget_month,settled_month FROM tasks
      UNION ALL SELECT owner_openid,budget_micros,settled,budget_month,settled_month FROM memory_runs)
    WHERE owner_openid=? AND (budget_month=? OR settled_month=? OR (settled=0 AND budget_micros>0))`, [owner, month, month]);
}

function privateApprovalText(job) {
  const code = job.id.slice(0, 8);
  return `需要批准私有子任务：${textLimit(qqPlainText(job.name), 80)}\n${textLimit(qqPlainText(job.brief), 550)}\n`
    + `它将使用私有项目处理这份任务说明并保留用量记录。\n完整说明：/agent show ${code}\n批准：/agent approve ${code}\n拒绝：/agent reject ${code}`;
}

function commandTextStatements(c, event, text, taskId = null) {
  return paginateResult(qqPlainText(text)).slice(0, event.kind === 'group' ? 5 : 4).map((page, index) => stmt(c, `INSERT OR IGNORE INTO outbox
    (id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
    SELECT ?,e.event_key,?,e.owner_openid,e.msg_id,?,?,?,e.reply_deadline FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
    WHERE e.event_key=? AND e.processed=0 AND e.reply_deadline>? AND s.owner_openid=e.owner_openid
      AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
      AND (? IS NULL OR EXISTS(SELECT 1 FROM tasks t WHERE t.id=? AND t.owner_openid=s.owner_openid AND t.epoch=s.epoch AND t.cancel_requested=0))`,
  [`reply:${event.key}:${index + 1}`, taskId, index + 1, page.text, c.now(), event.key, c.now(), taskId, taskId]));
}

async function queuePrivateApprovals(c, taskId) {
  const jobs = await pendingDelegationApprovals(c, taskId);
  if (!jobs.length) return;
  const groupId = job => job.approval_group_id || job.round_id || job.call_id;
  const rounds = [...new Set(jobs.map(groupId).filter(Boolean))];
  await c.db.batch(rounds.map(roundId => stmt(c, `INSERT OR IGNORE INTO outbox
    (id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
    SELECT ?,e.event_key,t.id,e.owner_openid,e.msg_id,
      (SELECT COALESCE(MAX(msg_seq),0)+1 FROM outbox o WHERE owner_openid=e.owner_openid AND msg_id=e.msg_id
        AND NOT EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=o.id AND d.mode='active')),?,?,e.reply_deadline
    FROM tasks t JOIN events e ON e.event_key=t.event_key JOIN sessions s ON s.owner_openid=t.owner_openid
    WHERE t.id=? AND t.active=1 AND t.cancel_requested=0 AND t.owner_openid=s.owner_openid AND t.epoch=s.epoch
      AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
      AND e.reply_deadline>? AND EXISTS(SELECT 1 FROM delegation_runs r WHERE COALESCE(r.round_id,r.call_id)=?
        AND r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.state='awaiting_approval')
      AND (SELECT COALESCE(MAX(msg_seq),0) FROM outbox o WHERE owner_openid=e.owner_openid AND msg_id=e.msg_id
        AND NOT EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=o.id AND d.mode='active'))<CASE WHEN e.conversation_kind='group' THEN 5 ELSE 4 END`,
  [`approval:${roundId}`, jobs.filter(job => groupId(job) === roundId).map(privateApprovalText).join('\n\n'), c.now(), taskId, c.now(), roundId])));
}

// Consent is revoked atomically with the incoming event. Removing old
// pending text is best effort on pre-migration installations without a ledger.
async function clearDisabledOutreach(c,owner){
  try {
    await run(c,`UPDATE nihilux_proactive_outreach_v1 SET state='cancelled',trigger_summary='',content='',
      error_code='private_contact_disabled',updated_at=? WHERE owner_openid=? AND state='pending'
      AND EXISTS (SELECT 1 FROM sessions WHERE id=1 AND owner_openid=? AND kind='private' AND proactive_enabled=0)`,
      [c.now(),owner,owner]);
  } catch { /* The disabled session and newer event independently fence the sender. */ }
}

async function acceptMaintenanceMessage(payload, env, options) {
  const route = messageRoute(payload);
  if (!route) return false;
  const sourceTime = typeof payload.d.timestamp === 'string' ? Date.parse(payload.d.timestamp) : NaN;
  if (!Number.isFinite(sourceTime)) return false;
  if (!env.DB) throw new Error('database_unconfigured');
  const c = context(env, options);
  if (!await adminRoute(c, route)) return false;
  const now = c.now();
  // Only platform mentions or references to our confirmed, same-conversation
  // deliveries address the bot. Do not run the participation/context classifier.
  if (route.proactive) {
    const reference = normalizeMessageReference(payload.d);
    if (!reference || reference.invalid) return false;
    const ids = [[reference.message_reference?.message_id || reference.referenced_message?.id, 'message_id'],
      [reference.native_reference_id, 'reference_id']].filter(([id]) => id);
    if (!ids.length) return false;
    let identity;
    for (const [id, column] of ids) {
      const matches = await rows(c, `SELECT outbox_id FROM chat_deliveries WHERE owner_openid=?
        AND ${column}=? AND delivered_at<=? LIMIT 2`,
      [route.owner, id, now]);
      if (matches.length !== 1 || (identity && identity !== matches[0].outbox_id)) return false;
      identity = matches[0].outbox_id;
    }
  }
  const existing = await first(c, 'SELECT event_key FROM events WHERE owner_openid=? AND msg_id=?', [route.owner, route.msg]);
  if (existing) return !!await first(c, 'SELECT id FROM outbox WHERE id=? AND event_key=?',
    [`maintenance:${existing.event_key}`, existing.event_key]);
  const deadline = Math.min(now, sourceTime) + route.replyMs;
  const refusal=route.kind==='private'&&refusesPrivateContact(payload.d.content);
  const ext = payload.d.message_scene?.ext;
  const reference = Array.isArray(ext) ? ext.find(value => typeof value === 'string' && value.startsWith('msg_idx='))?.slice(8) : null;
  const referenceId = reference && reference.length <= 512 && !/[\s\u0000-\u001f\u007f]/u.test(reference) ? reference : null;
  await c.db.batch([
    stmt(c, `INSERT OR IGNORE INTO events
      (event_key,owner_openid,msg_id,received_at,reply_deadline,actor_openid,conversation_kind,target_id,reference_id,proactive)
      VALUES (?,?,?,?,?,?,?,?,?,0)`, [route.key, route.owner, route.msg, now, deadline, route.actor, route.kind, route.target, referenceId]),
    ...(refusal
      ? [stmt(c,`UPDATE sessions SET proactive_enabled=0,updated_at=?
          WHERE id=1 AND kind='private' AND owner_openid=? AND EXISTS(
            SELECT 1 FROM events WHERE event_key=? AND processed=0)`,[now,route.owner,route.key])] : []),
    stmt(c, `INSERT OR IGNORE INTO outbox(id,event_key,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT 'maintenance:'||event_key,event_key,owner_openid,msg_id,1,'维护中',?,reply_deadline FROM events
      WHERE event_key=? AND processed=0 AND received_at=? AND reply_deadline>?`, [now, route.key, now, now]),
    stmt(c, 'UPDATE events SET processed=1 WHERE event_key=? AND processed=0 AND received_at=?', [route.key, now]),
  ]);
  if(refusal)await clearDisabledOutreach(c,route.owner);
  return true;
}

export async function acceptMessage(payload, env, options = {}) {
  if (maintenanceEnabled(env)) return acceptMaintenanceMessage(payload, env, options);
  const route = messageRoute(payload);
  if (!route || (adminOnly(env) && route.kind !== 'private')) return false;
  let d = payload.d;
  const { owner } = route;
  if (d.content !== undefined && typeof d.content !== 'string') return false;
  if (!env.DB) throw new Error('database_unconfigured');
  const c = context(env, options);
  const now = c.now();
  const contextV2 = contextInputsEnabled(env);
  let contextTaskId = null, contextInputError = null;
  let rawContent = (d.content || '').trim();
  if (payload.t === 'GROUP_MESSAGE_CREATE' && !route.proactive && Array.isArray(d.mentions)) {
    for (const mention of d.mentions) {
      if (!mention || typeof mention !== 'object' || Array.isArray(mention) || mention.is_you !== true) continue;
      const ownId = [mention.member_openid, mention.id, mention.user_openid]
        .find(value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value));
      if (ownId) rawContent = rawContent.replaceAll(`<@${ownId}>`, '').replaceAll(`<@!${ownId}>`, '');
    }
    rawContent = rawContent.trim();
  }
  const aliases = { '新对话': '/reset', '开始新对话': '/reset', '/new': '/reset', '停止': '/cancel', '停止回复': '/cancel', '/stop': '/cancel', '帮助': '/help', '使用帮助': '/help', '文件处理': '/files', '代码计算': '/code', '继续阅读': '继续', '/continue': '继续', '/more': '继续', '智能对话': '/chat', '自动模式': '/chat', '恢复自动': '/chat', '/auto': '/chat', '关闭联网': '/search off', '/offline': '/search off', '开启联网': '/search on' };
  Object.assign(aliases, { '记忆': '/memory', '会话记忆': '/memory', '导出记忆': '/memory export', '技能': '/skills', '回复耗时': '/latency', '最近花费': '/cost' });
  let content = !route.proactive && Object.hasOwn(aliases, rawContent) ? aliases[rawContent] : rawContent;
  const textOnly = d.attachments == null || (Array.isArray(d.attachments) && d.attachments.length === 0);
  let command = route.proactive ? '' : textOnly && isNaturalStatusQuery(content) ? '/status' : content;
  const reasoningCommand = parseReasoningCommand(command);
  const sourceTime = typeof d.timestamp === 'string' && d.timestamp.trim() ? Date.parse(d.timestamp) : NaN;
  if (!Number.isFinite(sourceTime)) return false;
  const cost = rawContent === '/cost' || rawContent === '最近花费';
  const report = cost || rawContent === '/latency' || rawContent === '回复耗时';
  let administrator = await first(c, 'SELECT * FROM sessions WHERE id=1');
  const bind = /^\/bind\s+(\S+)$/.exec(command);
  const enrollment = route.kind === 'private' && route.actor === owner && route.target === owner
    && textOnly && d.message_reference == null && d.referenced_message == null
    && !normalizeMessageReference(d) && sourceTime > now - 300_000 && sourceTime <= now + 60_000
    && administrator?.kind === 'private' && administrator.owner_openid === null
    && administrator.target_id === null && bindingTokenMatches(env, bind?.[1], now);
  // Claim the empty slot once. The same administrator checks apply to this and every later event.
  if (enrollment) {
    administrator = await first(c, "UPDATE sessions SET owner_openid=?,target_id=?,updated_at=? WHERE id=1 AND kind='private' AND owner_openid IS NULL AND target_id IS NULL RETURNING *",
      [owner, route.target, now]);
    if (!administrator) return false;
  }
  if (/^\/bind(?:\s|$)/i.test(command)) {
    if (!enrollment) return false;
    rawContent = content = command = '/bind';
    d = { ...d, content };
  }
  if (adminOnly(env) && (!administrator || !await adminRoute(c, route, administrator, !report))) return false;
  if (!administrator) throw new Error('database_uninitialized');
  const canCheckLatency = contextV2 && route.kind === 'private' && administrator.kind === 'private'
    && owner === administrator.owner_openid && (administrator.target_id == null || administrator.target_id === owner);
  if (report && (!canCheckLatency || !textOnly || (cost && !adminOnly(env)))) return false;
  if (!administrator.owner_openid) return false;
  let session = enrollment || (adminOnly(env)&&administrator.owner_openid===owner) ? administrator : await first(c, 'SELECT * FROM sessions WHERE owner_openid=?', [owner]);
  if (route.proactive && !session?.proactive_enabled) return false;
  if (!session) {
    await c.db.batch([
      stmt(c, `INSERT OR IGNORE INTO sessions(owner_openid,kind,target_id,updated_at)
        SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM sessions WHERE id=1 AND owner_openid IS NOT NULL)`,
      [owner, route.kind, route.target, now]),
      stmt(c, 'INSERT OR IGNORE INTO chat_options(id) SELECT id FROM sessions WHERE owner_openid=?', [owner]),
      stmt(c, 'INSERT OR IGNORE INTO reasoning_options(id) SELECT id FROM sessions WHERE owner_openid=?', [owner]),
    ]);
    session = await first(c, 'SELECT * FROM sessions WHERE owner_openid=?', [owner]);
    if (!session) return false;
  }
  const quoteReference = normalizeMessageReference(d);
  const hasQuote = !!quoteReference || d.message_reference != null || d.referenced_message != null;
  const privateAdmin = adminOnly(env) && canCheckLatency && session.id === 1;
  const conversationOnly = privateAdmin && modelRouting(env);
  const modelCommand = conversationOnly ? parseModelCommand(command) : null;
  // Mixed media is never proof of a control or approval. Keep explicit /code
  // and /search requests with their input files on the normal task path.
  const mixedControl = privateAdmin && !textOnly && (reasoningCommand || modelCommand ||
    (/^\//.test(command) && (!/^\/(?:code|search)\s+\S/.test(command) || ['/search on','/search off'].includes(command)))
    || /^(?:允许|批准|拒绝)私有(?:\s|$)/.test(command));
  if (mixedControl) content = '（指令与附件一起发送，未执行）';
  // QQ can put the recording beside a caption and images. Keep original
  // image order and validate all download sources before creating a task.
  const mixedVoice = conversationOnly && Array.isArray(d.attachments) && d.attachments.length > 1
    && d.attachments.length <= 4 && d.attachments.filter(f => f?.content_type === 'voice').length === 1;
  let voice = privateAdmin ? privateVoiceSource(mixedVoice ? d.attachments.filter(f => f?.content_type === 'voice')
    : d.attachments, sourceTime, now, conversationOnly) : null;
  let attachments = [], attachmentError = null;
  if (voice) {
    if (mixedVoice) {
      try {
        attachments = normalizeAttachments(d.attachments.filter(f => f?.content_type !== 'voice'));
        if (attachments.some(f => !f.mime.startsWith('image/'))) attachmentError = 'file_type_unsupported';
        const total = attachments.reduce((n,f) => n + (f.size || 0), Number(d.attachments.find(f => f?.content_type === 'voice').size) || 0);
        if (total > MAX_MESSAGE_FILE_BYTES) attachmentError = 'file_total_limit';
      } catch (error) { attachmentError = error.code || 'file_metadata_invalid'; }
    }
    if (mixedControl || session.halted || rawContent.length > 3000
        || (voice.transcription !== 'pending' && !(conversationOnly && (content || attachments.length))))
      attachmentError = 'voice_unavailable';
  } else {
    try { attachments = normalizeAttachments(d.attachments); }
    catch (error) { attachmentError = error.code || 'file_metadata_invalid'; }
  }
  const control = privateAdmin && textOnly ? privateTaskControl(rawContent, command, hasQuote) : null;
  // A scoped stop must not create the all-tasks /cancel delivery fence.
  if (control === 'stop') content = '取消这条';
  if (control === 'result' && !command.startsWith('/result')) content = command = '/result';
  if (control === 'status') content = '/status';
  const rejectedFile = privateAdmin && !session.halted && ['voice_unavailable','file_type_unsupported','file_size_limit',
    'file_total_limit','file_count_limit'].includes(attachmentError);
  const refusal=route.kind==='private' && session.id===1 && refusesPrivateContact(rawContent);
  const standaloneRefusal=refusal && rawContent.length<=40 && !command.startsWith('/')
    && !/[？?，,；;“”「」《》\n]/u.test(rawContent);
  const quiet = adminOnly(env) && contextV2 && route.kind === 'private' && session.id === 1 && !session.halted
    && textOnly && !attachmentError && !quoteReference && d.message_reference == null && d.referenced_message == null
    && (noPrivateReply(rawContent) || standaloneRefusal);
  const activate = !quiet && !modelCommand && !report && !control && !rejectedFile && !mixedControl;
  const withPreferences=!(report || (control && control !== 'continue') || rejectedFile || mixedControl);
  const eventRead=stmt(c, `SELECT e.event_key,e.reply_deadline,e.processed,
      ${withPreferences?'(SELECT search_enabled FROM chat_options WHERE id=?)':'NULL'} AS search_enabled
    FROM (SELECT 1) seed LEFT JOIN events e ON e.owner_openid=? AND e.msg_id=?`,
    [...(withPreferences?[session.id]:[]),owner,route.msg]);
  const existing=(activate ? await readAfterActivation(c, owner, eventRead) : (await eventRead.all()).results)[0];
  if (existing?.processed === 1) return true;
  const preferences=withPreferences?existing:null;
  const bindResult = task => privateAdmin && task.context_version === 2 && !task.active && task.state === 'completed';
  const event = { ...route, key: existing?.event_key || route.key,
    deadline: existing?.reply_deadline ?? Math.min(now, sourceTime) + route.replyMs };
  const reference = Array.isArray(d.message_scene?.ext)
    ? d.message_scene.ext.find(value => typeof value === 'string' && value.startsWith('msg_idx='))?.slice(8) : null;
  const referenceId = reference && reference.length <= 512 && !/[\r\n\0]/.test(reference) ? reference : null;
  const privateDecision = /^\/agent\s+(?:approve|reject)(?:\s|$)/i.test(command) || /^(?:允许|批准|拒绝)私有(?:\s|$)/.test(command);
  const groupMutation = ['/reset', '/cancel', '/search', '/search on', '/search off', '/chat', '/proactive on', '/proactive off'].includes(command)
    || reasoningCommand?.type === 'set';
  const canManageGroup = route.kind !== 'group' || ['owner', 'admin'].includes(route.role);
  const pending = 'EXISTS(SELECT 1 FROM events WHERE event_key=? AND processed=0)';
  const batch = [stmt(c, `INSERT OR IGNORE INTO events
    (event_key,owner_openid,msg_id,received_at,reply_deadline,actor_openid,conversation_kind,target_id,reference_id,proactive)
    VALUES (?,?,?,?,?,?,?,?,?,?)`,
  [event.key, owner, route.msg, now, event.deadline, route.actor, route.kind, route.target, referenceId, route.proactive ? 1 : 0])];
  const resolvedEarly = !route.proactive && (!content || control) && !attachments.length && !attachmentError && quoteReference && event.deadline > now
    ? await resolveIncomingQuote(c, { owner_openid: owner, epoch: session.epoch, created_at: now, event_key: event.key },
      quoteReference, { includeFiles: !control }) : null;
  const targetId = control && hasQuote ? await quotedTaskId(c, session, resolvedEarly) : null;
  const previousAnswer = command === '继续' && (!privateAdmin || textOnly) && (!control || targetId)
    ? await latestAnswer(c, owner, session.epoch, targetId) : null;
  const continuePage = previousAnswer ? await nextResultPage(c, previousAnswer.id) : 1;
  const hasMore = previousAnswer && continuePage <= taskPages(previousAnswer).length;

  // An explicit refusal is effective in the same transaction as receipt, even
  // when no reply is requested. A normal conversation never opts a user in.
  const privateContact = route.kind==='private' && session.id===1 && session.kind==='private'
    && session.owner_openid===owner && route.actor===owner && route.target===owner;
  if (privateContact && (command==='/proactive off' || refusal)) {
    batch.push(stmt(c, `UPDATE sessions SET proactive_enabled=0,updated_at=?
      WHERE id=1 AND owner_openid=? AND kind='private' AND ${pending}`, [now,owner,event.key]));
  }
  if (event.deadline <= now || quiet) {
    // Deduplicate stale deliveries, but do not start paid work or replay old commands.
    // A request to hold the floor never cancels earlier work.
  } else if (mixedControl) {
    batch.push(replyStatement(c, event, '这条指令没执行。把指令和附件分开发吧。'));
  } else if (modelCommand) {
    const label=hasQuote ? '切换模型请单独发文字指令，别带引用。' : await modelControl(c,event,modelCommand,batch);
    batch.push(replyStatement(c,event,label,null,'model:'+event.key));
  } else if (conversationOnly && (taskOnly(command) || attachments.some(a=>!a.mime.startsWith('image/')))) {
    batch.push(replyStatement(c,event,TASK_NOTICE));
  } else if (conversationOnly && command==='/help') {
    batch.push(replyStatement(c,event,CHAT_HELP));
  } else if (control && hasQuote && !targetId) {
    batch.push(replyStatement(c, event, '我没认出你指的是哪件事。能引用一下你最开始发我的那条吗？'));
  } else if (control === 'result' && command !== '/result' && command.split(/\s+/)[1] !== targetId) {
    batch.push(replyStatement(c, event, '你引用的消息和编号对不上。要取这条的结果，引用它发 /result 就行。'));
  } else if (control === 'stop') {
    batch.push(...await stopPrivateTask(c, event, session, targetId));
  } else if (rejectedFile) {
    batch.push(replyStatement(c, event, userFacingError('failed', attachmentError)));
  } else if (enrollment) {
    batch.push(replyStatement(c, event, '已绑定机器人管理员。发送 /help 查看功能。'));
  } else if (privateDecision && (route.kind !== 'private' || session.id !== 1)) {
    batch.push(replyStatement(c, event, '私有子任务只能由机器人管理员在私聊中逐项批准或拒绝。'));
  } else if (groupMutation && !canManageGroup) {
    batch.push(replyStatement(c, event, '这是全群共享的设置，只能由群主或群管理员修改。普通聊天和查看结果不受影响。'));
  } else if (command === '/help' || /^\/bind(?:\s|$)/.test(command)) {
    const help = budgetEnforced(c.env) ? helpText(c.env) : helpText(c.env).replace('每月应用预算100美元，包含记忆维护；临时预留不是实际扣费。',
      '应用金额和共享用量拦截已关闭；用量仍会记录，临时预留不是实际扣费，也不会阻止后续任务。');
    batch.push(replyStatement(c, event, command === '/help' ? help
      + (canCheckLatency ? '\n/latency 或“回复耗时”查看当前话题最近一次回复的分段耗时。' : '')
      + (privateAdmin ? '\n/cost 或“最近花费”看今天和昨天的 QQ 用量估算。'
        + '\n可直接发语音。要改设置、批准或叫停任务，请打字。'
        + '\n引用原消息，发“做好了吗”“把结果再发一遍”或“取消这条”，就只看这一件。' : '') + (route.kind === 'group'
      ? '\n\n本群成员共享对话上下文；群主或群管理员可用 /proactive on 开启主动参与，/proactive off 关闭。新对话、停止及设置更改也由群主或管理员操作。' : '')
      : '机器人管理员已经绑定，无需再次发送口令。'));
  } else if (['/proactive', '/proactive on', '/proactive off'].includes(command)) {
    if (privateContact) {
      if (command === '/proactive') {
        batch.push(replyStatement(c,event,`私聊主动消息已${session.proactive_enabled ? '开启' : '关闭'}。发 /proactive on 开启，发 /proactive off 关闭。`));
      } else if (command === '/proactive off') {
        batch.push(replyStatement(c,event,'已关闭私聊主动消息。'));
      } else if (!conversationOnly || env.QQ_PROSPECT_MODE==='withhold' || !textOnly || hasQuote || session.halted) {
        batch.push(replyStatement(c,event,'未开启。请在可聊天时单独发送 /proactive on，不要带引用或附件。'));
      } else {
        batch.push(stmt(c,`UPDATE sessions SET proactive_enabled=1,updated_at=?
          WHERE id=1 AND owner_openid=? AND target_id=owner_openid AND kind='private'
            AND epoch=? AND halted=0 AND ${pending}`,[now,owner,session.epoch,event.key]));
        batch.push(replyStatement(c,event,'已开启私聊主动消息。北京时间 09:30 到 23:00 之间每天最多一条，未回复不会追发。发 /proactive off 随时关闭。'));
      }
    }
    else if (route.kind !== 'group') batch.push(replyStatement(c,event,'此私聊不能设置主动消息。'));
    else if (command === '/proactive') batch.push(replyStatement(c, event, `本群主动参与已${session.proactive_enabled ? '开启' : '关闭'}。群主或管理员可用 /proactive on 开启，/proactive off 关闭。`));
    else {
      const enabled = command === '/proactive on';
      batch.push(stmt(c, `UPDATE sessions SET proactive_enabled=?,updated_at=? WHERE owner_openid=? AND ${pending}`,
        [enabled ? 1 : 0, now, owner, event.key]));
      if (!enabled) {
        batch.push(stmt(c, `UPDATE tasks SET cancel_requested=1,next_run_at=?,updated_at=?
          WHERE owner_openid=? AND (active=1 OR state='deciding') AND EXISTS(SELECT 1 FROM events source WHERE source.event_key=tasks.event_key AND source.proactive=1)
            AND ${pending}`, [now, now, owner, event.key]));
        batch.push(stmt(c, `UPDATE tasks SET state='cancelled',cancel_requested=1,settled=1,updated_at=?
          WHERE owner_openid=? AND state='waiting' AND EXISTS(SELECT 1 FROM events source WHERE source.event_key=tasks.event_key AND source.proactive=1)
            AND ${pending}`, [now, owner, event.key]));
        batch.push(stmt(c, `UPDATE outbox SET state='cancelled' WHERE owner_openid=? AND state='pending'
          AND EXISTS(SELECT 1 FROM events source WHERE source.event_key=outbox.event_key AND source.proactive=1)
          AND ${pending}`, [owner, event.key]));
      }
      batch.push(replyStatement(c, event, enabled
        ? '已开启本群主动参与。收到群内消息后，我会先判断是否需要补充；适合回应时才发言。群主还需在 QQ 中允许机器人接收全部消息和主动发送。'
        : '已关闭本群主动参与。群成员仍可 @ 我提问。'));
    }
  } else if (command === '/reset') {
    // Authorize the original tasks before advancing the epoch in this same batch.
    batch.push(stmt(c, `UPDATE tasks SET cancel_requested=1,next_run_at=?,updated_at=?
      WHERE owner_openid=? AND (active=1 OR state='deciding') AND ${taskScope(env,'tasks')} AND ${pending}`, [now, now, owner, event.key]));
    batch.push(stmt(c, `UPDATE tasks SET state='cancelled',cancel_requested=1,settled=1,updated_at=?
      WHERE owner_openid=? AND state='waiting' AND ${taskScope(env,'tasks')} AND ${pending}`, [now, owner, event.key]));
    batch.push(stmt(c, `UPDATE sessions SET epoch=epoch+1,updated_at=?,
      proactive_enabled=CASE WHEN kind='private' THEN 0 ELSE proactive_enabled END WHERE id=?
      AND owner_openid=? AND ${pending}`, [now, session.id, owner, event.key]));
    batch.push(stmt(c, `UPDATE outbox SET state='cancelled' WHERE owner_openid=?
      AND (task_id IS NOT NULL OR id IN (SELECT outbox_id FROM outbox_pages)
        OR id IN (SELECT outbox_id FROM outbox_files)) AND state='pending' AND ${pending}`, [owner, event.key]));
    batch.push(replyStatement(c, event, conversationOnly ? '好，另起一段对话。之前的私聊片段和角色近况不带进来，私聊主动消息也已关闭。' : contextV2 ? '好，换个话题。之前记下来的事还在。' : '已开始新对话。想聊什么？'));
  } else if (command === '/cancel') {
    batch.push(stmt(c, `UPDATE tasks SET cancel_requested=1,next_run_at=?,updated_at=?
      WHERE owner_openid=? AND (active=1 OR state='deciding') AND ${taskScope(env,'tasks')} AND ${pending}`, [now, now, owner, event.key]));
    batch.push(stmt(c, `UPDATE tasks SET state='cancelled',cancel_requested=1,settled=1,updated_at=?
      WHERE owner_openid=? AND state='waiting' AND ${taskScope(env,'tasks')} AND ${pending}`, [now, owner, event.key]));
    batch.push(stmt(c, `UPDATE outbox SET state='cancelled' WHERE owner_openid=?
      AND (task_id IS NOT NULL OR id IN (SELECT outbox_id FROM outbox_pages)
        OR id IN (SELECT outbox_id FROM outbox_files)) AND state='pending' AND ${pending}`, [owner, event.key]));
    batch.push(replyStatement(c, event, '已请求停止，等待中的问题也已取消。你可以换个问题。'));
  } else if (command === '/files' || command === '/code') {
    batch.push(replyStatement(c, event, command === '/files' ? FILE_HELP : CODE_HELP));
  } else if (command === '/skills') {
    batch.push(replyStatement(c, event, '已配备数据表格、文档和视觉设计三类云端技能。直接描述需求即可，我会按需读取技能并使用沙箱中的 Python、Node、Office/PDF 工具；不会访问你的电脑。'));
  } else if (reasoningCommand) {
    if (reasoningCommand.type === 'set') batch.push(reasoningPreferenceStatement(c, event.key, reasoningCommand.effort));
    const effort = reasoningCommand.type === 'set' ? reasoningCommand.effort : await reasoningPreference(c, owner);
    batch.push(replyStatement(c, event, reasoningCommand.type === 'invalid'
      ? '可选思考力度：low（低）、medium（中）、high（高）、xhigh（很高）、max（最高）。例如：/think high。'
      : `${conversationOnly ? '6.3 的预设思考力度' : '当前思考力度'}为 ${effort}。${conversationOnly?'纯 6.3 使用这项设置，混合档和 DeepSeek 按任务调整。发 /latency 看实际档位。':''}${reasoningCommand.type === 'set' ? '从下一个新问题生效，已开始和已排队的任务保持原档位。' : ''}\n可用 low / medium / high / xhigh / max；发送 /think 加档位切换。`));
  } else if (command === '/agents' || /^\/agent(?:\s|$)/.test(command) || /^(?:允许|批准|拒绝)私有(?:\s|$)/.test(command)) {
    await c.db.batch(batch); batch.length = 0;
    const pendingEvent = await first(c, 'SELECT event_key FROM events WHERE event_key=? AND processed=0 AND reply_deadline>?', [event.key, now]);
    if (pendingEvent) {
      const active = await first(c, 'SELECT id FROM tasks WHERE owner_openid=? AND epoch=? AND active=1', [owner, session.epoch]);
      const jobs = active ? await pendingDelegationApprovals(c, active.id) : [];
      const decision = /^\/agent\s+(approve|reject)\s+([A-Za-z0-9_-]{6,128})$/i.exec(command)
        || /^(允许|批准|拒绝)私有(?:\s+([A-Za-z0-9_-]{6,128}))?$/.exec(command);
      const show = /^\/agent\s+show\s+([A-Za-z0-9_-]{6,128})$/i.exec(command);
      if (decision) {
        const candidates = decision[2] ? jobs.filter(job => job.id === decision[2] || job.id.startsWith(decision[2])) : jobs;
        const selected = candidates.length === 1 ? candidates[0] : null;
        const approved = ['approve', '允许', '批准'].includes(decision[1].toLowerCase());
        const result = await decideDelegationApproval(c, owner, session.epoch, selected?.id || null, approved, event.key);
        batch.push(replyStatement(c, event, result?.status === 'approved' ? '已批准这一个私有子任务，主模型会继续处理。'
          : result?.status === 'rejected' ? '已拒绝这个私有子任务，主模型会根据已有信息继续。'
            : jobs.length > 1 ? '有多个待审批的私有子任务，请分别使用完整编号：\n' + jobs.map(job => `${job.name}\n/agent approve ${job.id}\n/agent reject ${job.id}`).join('\n\n') : '当前没有匹配的有效私有子任务申请。'));
      } else if (show) {
        const candidates = jobs.filter(job => job.id === show[1] || job.id.startsWith(show[1]));
        if (candidates.length === 1) {
          const job = candidates[0];
          batch.push(...commandTextStatements(c, event, `私有子任务完整说明：${job.name}\n\n${job.brief}\n\n批准：/agent approve ${job.id}\n拒绝：/agent reject ${job.id}`, job.task_id));
        } else batch.push(replyStatement(c, event, candidates.length ? '编号不唯一，请使用完整编号：\n' + candidates.map(job => `/agent show ${job.id}`).join('\n') : '当前没有匹配的有效私有子任务申请。'));
      } else {
        const quotaDay = new Date(now).toISOString().slice(0, 10);
        const quota = await first(c, `SELECT COALESCE(SUM(CASE WHEN quota_settled=1 THEN quota_tokens ELSE quota_reserved_tokens END),0) used
          FROM delegation_runs WHERE owner_openid=? AND privacy='shared' AND (quota_settled=0 OR quota_day=? OR quota_settled_day=?)`, [owner, quotaDay, quotaDay]);
        const privateApprovals = route.kind === 'private' && session.id === 1;
        batch.push(replyStatement(c, event, (privateApprovals
          ? '主模型自动管理子代理，默认共享；私有子任务只允许机器人管理员在私聊中逐项批准。\n'
          : '本会话可使用主模型和共享子代理。私有子任务只允许机器人管理员在自己的私聊中逐项批准，本会话不发起私有子任务审批。\n')
          + (budgetEnforced(c.env) ? `本会话共享子代理今日计数（含预留）：${quota.used} tokens，按UTC日统计。应用全局保护上限为 ${SHARED_DAILY_TOKEN_LIMIT} tokens，其他会话也共用该上限。`
            : `本会话共享子代理今日记录（含预留）：${quota.used} tokens，按UTC日统计。本应用不按金额或共享计数拦截任务；平台赠额及实际费用以平台记录为准。`)
          + (privateApprovals ? jobs.length ? '\n\n' + jobs.map(privateApprovalText).join('\n\n') : '\n当前没有待审批的私有子任务。' : '')));
      }
    }
  } else if (command === '/memory' && contextV2) {
    // The v2 snapshot authenticates the pending command and takes its event order as a read boundary.
    await c.db.batch(batch);
    batch.length = 0;
    const preview = await contextMemoryPreview(c, event, session);
    if (preview) batch.push(replyStatement(c, event, preview));
  } else if (command === '/memory') {
    const history = await loadMemoryContext(c, { owner_openid: owner, epoch: session.epoch });
    batch.push(replyStatement(c, event, memoryPreview(history)));
  } else if (command === '/memory export') {
    await c.db.batch(batch);
    batch.length = 0;
    try {
      const exported = await storeMemoryExport(c, event, session, contextV2 ? contextMemoryExportProvider : null);
      if (exported) batch.push(...await answerStatements(c, exported, { eventKey: event.key, includeFiles: true, bindTask: true }));
    } catch (error) {
      batch.push(replyStatement(c, event, userFacingError('failed', error.code || 'memory_export_failed')));
    }
  } else if (privateAdmin && textOnly && /^(?:\/memory\s+(?:forget|del|delete|remove)|(?:忘掉|删除|忘却)记忆)\s+\S/iu.test(rawContent)) {
    const kw = rawContent.replace(/^(?:\/memory\s+(?:forget|del|delete|remove)|(?:忘掉|删除|忘却)记忆)\s+/iu, '').trim();
    if (kw.length>64) batch.push(replyStatement(c,event,'关键词过长，请把要删除的关键词缩短到 64 个字符以内。'));
    else try {
      const res = await forgetNihiluxMemoryByKeyword(c, owner, session.epoch, kw);
      batch.push(replyStatement(c,event,res.count ? `已清理 ${res.count} 条相关记忆。` : '没找到相关的活跃记忆。'));
    } catch {
      batch.push(replyStatement(c,event,'未能确认全部清理完成，请稍后重试。'));
    }
  } else if (['/search', '/search on', '/search off', '/chat'].includes(command)) {
    const enabled = command !== '/search off';
    batch.push(stmt(c, `UPDATE chat_options SET search_enabled=? WHERE id=? AND ${pending}`, [enabled ? 1 : 0, session.id, event.key]));
    batch.push(replyStatement(c, event, conversationOnly
      ? enabled ? '已开启自动联网。可以直接聊天，也可以发 /search 加公开话题。' : '已关闭自动联网。仍能聊天、听语音和看图片。'
      : enabled ? '已启用自动工具。直接说需求，我会判断是否需要查资料、计算或处理文件，不用切换模式。'
      : '已关闭后续新问题的联网，仍可读取文件和运行 Python。要停止正在处理的问题可发送“停止”；发送 /chat 可恢复自动联网。'));
  } else if (conversationOnly && command==='/usage') {
    batch.push(replyStatement(c,event,await privateCostReport(c,owner)));
  } else if (command === '/usage') {
    const month = singaporeMonth(now);
    const usage = await monthlyUsage(c, month, owner);
    const memoryCost = await first(c, `SELECT COALESCE(SUM(budget_micros),0) total FROM memory_runs
      WHERE owner_openid=? AND (budget_month=? OR settled_month=? OR (settled=0 AND budget_micros>0))`, [owner, month, month]);
    let judgment = '';
    if (route.kind === 'group' || contextV2) {
      const group = route.kind === 'group';
      const [year, monthNumber] = month.split('-').map(Number);
      const cost = await first(c, `SELECT COALESCE(SUM(CASE WHEN settled=1 THEN budget_micros ELSE 0 END),0) total,
        COALESCE(SUM(CASE WHEN settled=0 THEN 1 ELSE 0 END),0) pending FROM proactive_runs
        WHERE owner_openid=? AND created_at>=? AND created_at<? ${group ? '' : 'AND schema_version=2'}`,
      [owner, Date.UTC(year, monthNumber - 1, 1) - 8 * 60 * 60 * 1000, Date.UTC(year, monthNumber, 1) - 8 * 60 * 60 * 1000]);
      judgment = `\n另计${group ? '本群参与判断' : '本私聊消息分类'}费用估算：$${(cost.total / 1e6).toFixed(group ? 4 : 6)}${cost.pending ? `；另有${cost.pending}次请求费用待核实` : ''}。`;
    }
    batch.push(replyStatement(c, event, (budgetEnforced(c.env)
       ? `${month}（新加坡时间）\n本会话保守预算占用：$${(usage.total / 1e6).toFixed(4)}\n其中未结算预留：$${(usage.held / 1e6).toFixed(4)}\n其中记忆维护占用：$${(memoryCost.total / 1e6).toFixed(4)}\n含跨月未结算及本月结算任务；所有会话共用应用每月100美元预算。这是本会话账本，不是全账户实时赠送余额。`
       : `${month}（新加坡时间）\n本会话已核算部分的费用估算：$${((usage.total - usage.held) / 1e6).toFixed(4)}\n仍待核实的请求预留：$${(usage.held / 1e6).toFixed(4)}（不是实际扣费）\n应用金额和共享用量拦截已关闭，预留不会阻止后续任务。\n这是本会话的用量记录，平台实际费用和额度以平台记录为准。`) + judgment));
  } else if (report) {
    const text = cost ? await privateCostReport(c, owner) : await latencyReport(c, owner, session.epoch);
    batch.push(replyStatement(c, event, text, null, `${cost ? 'cost' : 'latency'}:${event.key}`));
  } else if (command === '/status') {
    const storedTask = await first(c, `SELECT t.*,EXISTS(SELECT 1 FROM generated_files f WHERE f.task_id=t.id
      AND f.size=0 AND f.state IN ('file_download_failed','file_expired','file_size_limit','file_empty')) AS unavailable_outputs
      FROM tasks t WHERE t.owner_openid=? AND t.epoch=? AND (? IS NULL OR t.id=?) AND ${VISIBLE_MODEL_TASK}
      ORDER BY t.active DESC,t.created_at DESC,t.rowid DESC LIMIT 1`, [owner, session.epoch, targetId, targetId]);
    const task = await displayTaskResult(c, storedTask);
    const waiting = targetId ? { count: 0 } : await first(c, `SELECT COUNT(*) count FROM tasks t WHERE t.owner_openid=? AND t.epoch=? AND t.state='waiting'
      AND ${VISIBLE_MODEL_TASK}`, [owner, session.epoch]);
    batch.push(replyStatement(c, event, task ? task.cancel_requested && task.active ? '这就收手，上一条停住了。'
      : task.state === 'intake_interrupted' ? '刚才收消息时断了半拍，原话还留着，还没来得及开工。'
      : task.error_code === 'queue_delivery_exhausted' ? '刚才那趟半道卡住了，我借这回顺手接回来。'
      : task.error_code === 'private_agent_approval_required' ? '这步私有操作等着你拍板呢，发 /agents 看看申请。'
      : ['workspace_submission_unknown','workspace_creation_unknown'].includes(task.error_code) ? '刚才那趟提交还没落稳回音，我先对一下底稿，免得白跑两遍。'
      : task.state === 'rendering' ? '话都理好了，正把公式排成清楚的图。'
      : task.display_error ? qqAnswerText(task)
      : (task.unavailable_outputs || task.error_code === 'output_files_unavailable') && ['completed','incomplete'].includes(task.state) ? '文字我替你留着呢，就是附件还没取回来，文件暂时递不出去。'
      : task.state === 'waiting' ? targetId ? '你问的这件还在队里，还没轮到呢。' : '排上队了，按顺序理完就回你。'
      : task.state === 'deciding' ? '消息收到了，正对着前文看这句搭在哪儿。'
      : ['queued', 'submitting', 'running', 'delegating'].includes(task.state) ? `手头正理着你这件呢。${task.state === 'delegating' ? '分头办的进度发 /agents 就能看。' : ''}${waiting.count ? `后头还排着${waiting.count}条消息。` : ''}`
      : task.state === 'completed' && !task.output_text ? '上一趟已经收尾了，眼下没留待领的回信。'
      : task.state === 'completed' ? targetId ? '这件写好了，引用原消息发 /result，我再递你一遍。' : '上一条早就回完了，要没看全，发 /result 再看一遍就行。'
      : task.context_version === 2 && !task.context_workset_id && task.state === 'failed' && task.output_text ? task.output_text
      : userFacingError(task.state, task.error_code) : '咱俩这会儿还没开场呢，直接发消息就行。'));
  } else if (command === '继续' && hasMore) {
    batch.push(...await answerStatements(c, previousAnswer, { eventKey: event.key, startPage: continuePage, includeFiles: false,
      bindTask: bindResult(previousAnswer), continuation: privateAdmin }));
  } else if (/^\/result(?:\s|$)/.test(command)) {
    const parts = command.split(/\s+/);
    const storedTask = targetId || parts[1]
      ? await first(c, `SELECT t.* FROM tasks t WHERE t.id=? AND t.owner_openid=? AND t.epoch=? AND (${VISIBLE_MODEL_TASK}
        OR ((t.event_key LIKE 'memory-export:c2c:%' OR t.event_key LIKE 'memory-export:group:%') AND t.cancel_requested=0))`,
      [targetId || parts[1], owner, session.epoch])
      : await first(c, `SELECT t.* FROM tasks t WHERE t.owner_openid=? AND t.epoch=? AND ${VISIBLE_MODEL_TASK}
        ORDER BY t.created_at DESC,t.rowid DESC LIMIT 1`, [owner, session.epoch]);
    const task = await displayTaskResult(c, storedTask);
    const page = parts[2] === undefined ? 1 : Number(parts[2]);
    const currentResult = !task || (task.context_version !== 2 && !task.context_workset_id)
      || await publicationReady(c, task, task.context_output_cursor ?? 0, { outcome: 'stored' });
    if (task?.context_version === 2 && !task.context_workset_id && task.state === 'failed' && task.output_text) {
      batch.push(replyStatement(c, event, task.output_text));
    } else if (task?.output_text && !currentResult) {
      batch.push(replyStatement(c, event, '新补充的那几句我也接住了，正合在一起重理，弄完把新的递给你。'));
    } else if (task?.output_text && Number.isSafeInteger(page) && page >= 1 && page <= taskPages(task).length) {
      batch.push(...await answerStatements(c, task, { eventKey: event.key, startPage: page, includeFiles: page === 1,
        bindTask: bindResult(task) || task.event_key.startsWith('memory-export:') }));
    } else batch.push(replyStatement(c, event, !task ? '手头还没存着可翻看的回信呢。' : task.output_text
      ? resultPage(task, page) : task.state === 'waiting' ? '这件已经排上队了，理完直接回你。'
        : task.state === 'deciding' ? '消息收到了，正核对这件和前头的材料。'
        : task.active ? '还在弄着呢，写完立刻回你。' : userFacingError(task.state, task.error_code)));
  } else if (command.startsWith('/') && !/^\/(?:search|code)\s+\S/.test(command)) {
    batch.push(replyStatement(c, event, '这指令我没认出来。直接说你想聊什么，或者发 /help 看看能用哪些命令。'));
  } else if (contextV2) {
    const searchQuery = /^\/search\s+([\s\S]+)$/.exec(command);
    const codeQuery = /^\/code\s+([\s\S]+)$/.exec(command);
    // Native transcripts need no provider and can join a pending draft in
    // this very transaction's wake. Never dispatch the transcript as a command.
    if (conversationOnly && !attachmentError && voice?.asr_refer_text) {
      try {
        content = spokenMessage(content, voice.asr_refer_text);
        voice = { content_type:'voice', transcription:'qq' };
      } catch (error) {
        if (error.code !== 'voice_control') throw error;
        if (content || attachments.length) voice = { content_type:'voice', transcription:'unavailable' };
        // A standalone invalid caption follows the existing quiet failure path.
      }
    }
    contextTaskId = (voice ? 'qqasr-' : '') + c.uuid();
    contextInputError = attachmentError || (content.length > 48000 ? 'input_text_limit'
      : !content && !voice && !attachments.length && !quoteReference ? 'input_empty' : null);
    batch.push(stmt(c, `INSERT OR IGNORE INTO tasks
      (id,event_key,owner_openid,epoch,mode,input_text,created_at,updated_at,next_run_at,state,active,error_code,context_version)
      SELECT ?,?,owner_openid,epoch,?,?,?,?,?,'deciding',0,?,2 FROM sessions
      WHERE owner_openid=? AND epoch=? AND halted=0 AND ${pending} ${route.proactive ? 'AND proactive_enabled=1' : ''}`,
    [contextTaskId, event.key, searchQuery || preferences?.search_enabled !== 0 ? 'search' : 'chat',
      searchQuery ? `请联网查证：${searchQuery[1].trim()}` : codeQuery ? `请使用代码工具处理：${codeQuery[1].trim()}` : content,
      now, now, now, contextInputError, owner, session.epoch, event.key]));
    if(conversationOnly&&textOnly&&!contextInputError&&!hasQuote&&!d.message_reference&&!d.referenced_message
        &&withdrawsPrevious(rawContent))batch.push(withdrawPredecessor(c,event,session.epoch,now));
    batch.push(...attachmentStatements(c, contextTaskId, attachments));
    batch.push(taskReasoningStatement(c, contextTaskId));
    if (privateAdmin && modelRouting(env)) batch.push(pinModelStatement(c,contextTaskId));
    if (!route.proactive) batch.push(stmt(c, `INSERT OR IGNORE INTO outbox(id,event_key,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,e.owner_openid,e.msg_id,1,?, ?,e.reply_deadline FROM events e
      WHERE e.event_key=? AND e.processed=0 AND e.reply_deadline>?
        AND EXISTS(SELECT 1 FROM sessions fresh WHERE fresh.owner_openid=e.owner_openid AND fresh.epoch=?)
        AND NOT EXISTS(SELECT 1 FROM tasks t WHERE t.event_key=e.event_key)`,
    [`reply:${event.key}`, '这句我先收下了。眼下暂时腾不出手接新件，之前的回信还可以发 /result 翻看。', now, event.key, now, session.epoch]));
  } else if (!route.proactive && attachmentError) {
    batch.push(replyStatement(c, event, userFacingError('failed', attachmentError)));
  } else if (resolvedEarly && (resolvedEarly.quote.status !== 'resolved'
    || (!resolvedEarly.quote.text?.trim() && !resolvedEarly.hasSourceMetadata))) {
    batch.push(replyStatement(c, event, resolvedEarly.quote.status === 'resolved'
      ? '你引用的这条消息没有保留下可读取的文字或附件。请把原图或原文重新发来，我再接着处理。'
      : '这条引用暂时无法在当前会话中确认。请把原图或原文重新发来，我再接着处理。'));
  } else if (!route.proactive && !content && !attachments.length && !quoteReference) {
    batch.push(replyStatement(c, event, '可以发一段文字、图片或文件，我会接着帮你处理。'));
  } else if (!route.proactive && content.length > 48000) {
    batch.push(replyStatement(c, event, '这条消息太长，可以保存为文本文件发给我。'));
  } else {
    const searchQuery = /^\/search\s+([\s\S]+)$/.exec(command);
    const codeQuery = /^\/code\s+([\s\S]+)$/.exec(command);
    const search = !!searchQuery || preferences?.search_enabled !== 0;
    const taskId = c.uuid();
    const inputError = route.proactive ? attachmentError || (content.length > 48000 ? 'input_text_limit'
      : !content && !attachments.length && !quoteReference ? 'input_empty' : null) : null;
    const busy = `EXISTS(SELECT 1 FROM tasks t WHERE t.owner_openid=sessions.owner_openid AND t.active=1)
      OR EXISTS(SELECT 1 FROM tasks t WHERE t.owner_openid=sessions.owner_openid
        AND unlikely(t.state IN ('waiting','deciding')) AND (t.state='waiting' OR t.cancel_requested=0))
      OR EXISTS(SELECT 1 FROM outbox o INDEXED BY outbox_due_scoped WHERE o.owner_openid=sessions.owner_openid AND o.task_id IS NOT NULL AND o.state IN ('pending','sending')
        AND NOT ${QUEUED_RECEIPT})`;
    batch.push(stmt(c, `INSERT OR IGNORE INTO tasks
      (id,event_key,owner_openid,epoch,mode,input_text,created_at,updated_at,next_run_at,state,active,error_code)
      SELECT ?,?,owner_openid,epoch,?,?,?,?,?,
        ${route.proactive ? "'deciding',0" : `CASE WHEN ${busy} THEN 'waiting' ELSE 'queued' END,CASE WHEN ${busy} THEN 0 ELSE 1 END`},? FROM sessions
      WHERE owner_openid=? AND halted=0 AND ${pending}
        ${route.proactive ? 'AND proactive_enabled=1' : ''}
        AND (kind='group' OR (SELECT COUNT(*) FROM tasks WHERE owner_openid=? AND state='waiting')<3)`,
    [taskId, event.key, search ? 'search' : 'chat', searchQuery ? `请联网查证：${searchQuery[1].trim()}` : codeQuery ? `请使用代码工具处理：${codeQuery[1].trim()}`
      : content || (quoteReference && !attachments.length ? '请接着处理我引用的这条消息。'
        : '我发来了附件。请结合此前的对话处理；如果没有明确任务，简短说明收到的文件并问我希望如何处理。'),
      now, now, now, inputError, owner, event.key, owner]));
    batch.push(...attachmentStatements(c, taskId, attachments));
    batch.push(taskReasoningStatement(c, taskId));
    if (route.kind === 'group' && !route.proactive) {
      const receiptId = `ack:queued:${event.key}`;
      batch.push(stmt(c, `INSERT OR IGNORE INTO outbox
        (id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
        SELECT ?,e.event_key,t.id,e.owner_openid,e.msg_id,1,?,?,e.reply_deadline
        FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
        JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch
        WHERE t.id=? AND e.event_key=? AND t.state='waiting' AND t.active=0 AND t.cancel_requested=0 AND s.halted=0
          AND s.kind='group' AND e.conversation_kind='group' AND e.target_id=s.target_id
          AND e.owner_openid='group:'||e.target_id AND e.event_key='group:'||e.target_id||':'||e.msg_id
          AND e.processed=0 AND e.proactive=0 AND e.reply_deadline>?`,
      [receiptId, '已收到，你的问题已排队，前面还有任务在处理。', now, taskId, event.key, now]));
      batch.push(stmt(c, `INSERT OR IGNORE INTO outbox_delivery(outbox_id,mode,purpose,created_at)
        SELECT id,'passive','queued_ack',? FROM outbox WHERE id=? AND task_id=? AND owner_openid=?`,
      [now, receiptId, taskId, owner]));
      batch.push(stmt(c, `INSERT OR IGNORE INTO task_notifications(task_id,owner_openid,epoch,created_at)
        SELECT t.id,t.owner_openid,t.epoch,? FROM tasks t JOIN outbox o ON o.task_id=t.id AND o.owner_openid=t.owner_openid
        JOIN outbox_delivery d ON d.outbox_id=o.id WHERE t.id=? AND o.id=? AND d.mode='passive' AND d.purpose='queued_ack'`,
      [now, taskId, receiptId]));
    }
    if (!route.proactive && researchFileRequest(content, search)) batch.push(stmt(c, `INSERT OR IGNORE INTO outbox
      (id,event_key,task_id,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,e.event_key,t.id,e.owner_openid,e.msg_id,1,?,?,e.reply_deadline
      FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      JOIN sessions s ON s.owner_openid=t.owner_openid AND s.epoch=t.epoch
      WHERE t.id=? AND e.event_key=? AND t.state='queued' AND t.active=1 AND t.cancel_requested=0 AND s.halted=0
        AND e.processed=0 AND e.proactive=0 AND e.reply_deadline>?
        AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')`,
    [`ack:${event.key}`, '收到，我会检索核对资料并整理成文件，完成后发给你。', now, taskId, event.key, now]));
    if (!route.proactive) batch.push(stmt(c, `INSERT OR IGNORE INTO outbox
      (id,event_key,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT ?,event_key,owner_openid,msg_id,1,?, ?,reply_deadline FROM events
      WHERE event_key=? AND processed=0 AND reply_deadline>?
        AND (event_key LIKE 'c2c:%' OR event_key LIKE 'group:%')
        AND NOT EXISTS(SELECT 1 FROM tasks WHERE event_key=?)`,
    [`reply:${event.key}`, session.halted ? '服务暂时停止接收新问题，费用核算需要检查。已完成的回复仍可查看。'
      : '前面的问题还没处理完，等待中的消息已经较多。稍等我回复，或发送“停止”后再问。', now, event.key, now, event.key]));
  }
  if (!quiet && !modelCommand && !report && !control && !rejectedFile && !mixedControl && !route.proactive && event.deadline > now && session.owner_openid === owner) {
    batch.push(stmt(c, `UPDATE tasks SET next_run_at=? WHERE owner_openid=? AND active=1 AND ${pending}`,
      [now, owner, event.key]));
  }
  batch.push(...chatEventStatements(c, event.key, d, content, contextTaskId ? session.epoch : null));
  if (contextV2) {
    const resolved = !report && quoteReference && event.deadline > now ? resolvedEarly || await resolveIncomingQuote(c,
      { owner_openid: owner, epoch: session.epoch, created_at: now, event_key: event.key }, quoteReference) : null;
    const referenceTaskId = resolved?.quote.status === 'resolved' ? resolved.quote.taskId || null : null;
    let referenceWorkIds = [];
    if (referenceTaskId && (!control || contextTaskId) && !mixedControl) {
      const source = await first(c, 'SELECT context_version FROM tasks WHERE id=? AND owner_openid=? AND epoch=? AND cancel_requested=0',
        [referenceTaskId, owner, session.epoch]);
      if (source?.context_version === 1) {
        batch.push(...legacyContextReferenceStatements(c, referenceTaskId, owner, session.epoch, now));
        referenceWorkIds = [`work:legacy:${referenceTaskId}`];
      } else referenceWorkIds = (await rows(c, `SELECT DISTINCT w.id FROM context_worksets w
        JOIN context_workset_inputs wi ON wi.workset_id=w.id JOIN context_inputs ci ON ci.id=wi.input_id
        WHERE (w.owner_openid=? AND w.epoch=? AND w.closed_at IS NULL) AND ci.intake_task_id=? LIMIT 8`,
      [owner, session.epoch, referenceTaskId])).map(work => work.id);
    }
    // Empty QQ reference objects are not plain text on a later queue wake either.
    const reference = quoteReference || (adminOnly(env) && route.kind === 'private'
      && (d.message_reference != null || d.referenced_message != null) ? { invalid: true } : null);
    batch.push(...contextCaptureStatements(c, event, { taskId: contextTaskId, rawText: d.content || '', userText: content,
      reference, referenceTaskId, referenceWorkIds, attachments,
      rawAttachments: voice ? [contextTaskId && !attachmentError ? voice : { content_type: 'voice' }] : d.attachments ?? [],
      inputError: contextInputError || attachmentError, epoch: session.epoch, control: !contextTaskId }));
  }
  batch.push(stmt(c, 'UPDATE events SET processed=1 WHERE event_key=?', [event.key]));
  await c.db.batch(batch);
  // Only a committed, in-window request can explain a silent intake.
  // Neither expired events nor undelivered replies imply a choice to listen.
  if(quiet&&event.deadline>now)console.log(JSON.stringify({
    code:'qq_private_silent',reason:standaloneRefusal?'contact_refused':'listen_requested'
  }));
  if(privateContact&&(refusal||command==='/reset'))await clearDisabledOutreach(c,owner);
  return true;
}

function qqFailureState(code, status) {
  if (code === 'qq_40054005' || status === 408 || status >= 500) return 'unknown';
  if (['qq_304103', 'qq_40034005', 'qq_40034128'].includes(code)) return 'expired';
  return /^qq_-?\d+$/.test(code) || (status >= 400 && status < 500) ? 'failed' : 'unknown';
}

const validDeliveryId = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\s\p{Cc}\p{Cf}]/u.test(value) && value.isWellFormed?.()!==false;

function confirmedQQMessage(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result) || result.error!=null) return false;
  const codes = [result.err_code, result.code].filter(v=>v!==undefined);
  if (codes.some(v=>!Number.isSafeInteger(v) && !(typeof v==='string' && /^-?\d+$/.test(v) && Number.isSafeInteger(Number(v))))
    || codes.some(v=>Number(v)!==Number(codes[0]))) return false;
  if (Number(codes[0])) {
    if (validDeliveryId(result.id)) return false;
    throw new RemoteError('qq_'+Number(codes[0]), 200);
  }
  return validDeliveryId(result.id);
}

// A D1 response can be lost on either side of COMMIT. Reconcile this
// exact lease and QQ id. Only a still-unwritten local receipt may retry.
async function saveQQReceipt(c,item,messageId,statements) {
  try {
    const [saved]=await c.db.batch(statements);
    return !!saved.results.length;
  } catch (error) {
    if (!messageId || !c.canSpend({d1:2,reserve:3})) throw error;
    const current=await first(c,`SELECT o.state,o.lease_until,d.message_id FROM outbox o
      LEFT JOIN chat_deliveries d ON d.outbox_id=o.id
      WHERE o.id=? AND o.lease_token=?`, [item.id,item.lease_token]);
    if (current?.state==='sent' && current.message_id===messageId) return true;
    if (current?.state!=='sending' || current.lease_until<=c.now() || current.message_id!=null) throw error;
    const [saved]=await c.db.batch(statements);
    return !!saved.results.length;
  }
}

function maintenanceDeliveryStatements(c, item, delivered) {
  if (!validDeliveryId(delivered.id)) return [];
  // Epoch zero is only a confirmed-address receipt. There is no chat_events row,
  // so these notices never become normal model context or conversation memory.
  return [stmt(c, `INSERT OR IGNORE INTO chat_deliveries
    (outbox_id,event_key,owner_openid,epoch,message_id,reference_id,content,delivered_at,observed_event_order)
    SELECT o.id,o.event_key,o.owner_openid,0,?,?,'维护中',?,e.rowid FROM outbox o
    JOIN events e ON e.event_key=o.event_key AND e.owner_openid=o.owner_openid
    WHERE o.id=? AND o.lease_token=? AND o.state='sent' AND o.id='maintenance:'||e.event_key
      AND o.task_id IS NULL AND o.content='维护中'`,
  [delivered.id, validDeliveryId(delivered.ext_info?.ref_idx) ? delivered.ext_info.ref_idx : null, c.now(), item.id, item.lease_token])];
}

// QQ returns remaining seconds, and issues a replacement during the last
// 60 s. Cache only a completed value in this warm binding, never a Request,
// a pending Promise, a recipient, or a message from another invocation.
const appGrants=new WeakMap();
async function qqGrant(c){
  const {QQ_APP_ID:appId,QQ_APP_SECRET:clientSecret}=c.env;
  if(!appId||!clientSecret)throw new RemoteError('qq_token_rejected');
  const body=JSON.stringify({appId,clientSecret});
  const binding=createHash('sha256').update(body).digest('hex');
  const now=c.now(),identity=grantIdentity(c.env),prior=appGrants.get(identity);
  if(prior&&prior.binding===binding&&now>=prior.started&&now<prior.refresh)
    return {grant:prior,reused:true};
  appGrants.delete(identity);
  const result=await fetchJson(c,`${QQ}/app/getAppAccessToken`,{
    method:'POST',headers:{'Content-Type':'application/json'},body
  },'qq');
  const code=result?.err_code??result?.code;
  if(code!==undefined&&Number(code)!==0)throw new RemoteError(`qq_${Number.isSafeInteger(Number(code))?Number(code):'token_rejected'}`);
  const token=result?.access_token,seconds=result?.expires_in;
  const ttl=typeof seconds==='string'&&/^\d{1,6}$/u.test(seconds)?Number(seconds):seconds;
  if(typeof token!=='string'||!token||token.length>8192||/[\s\p{Cc}\p{Cf}]/u.test(token)
    ||!Number.isSafeInteger(ttl)||ttl<1||now+ttl*1000<=c.now())throw new RemoteError('qq_token_rejected');
  const grant={token,binding,started:now,refresh:now+(Math.min(7200,ttl)-60)*1000};
  if(grant.refresh>c.now())appGrants.set(identity,grant);
  return {grant,reused:false};
}
const releaseGrant=(c,grant)=>{
  const identity=grantIdentity(c.env);
  if(appGrants.get(identity)===grant)appGrants.delete(identity);
};

// Only fetching a fresh token can use these short waits. No QQ message
// POST has started. Keep the original row, sequence and three-claim cap.
const grantDelays=[1000,2000];
const transientGrantError=e=>e.status>=500&&e.status<600
  || !e.status&&e.code==='network_unknown'
  || e.status>=200&&e.status<300&&e.code==='response_read_unknown';
function waitForGrant(continuation,due,now){
  continuation.grantRetry=true;
  continuation.delaySeconds=Math.max(1,Math.ceil((due-now)/1000));
}

const destinationFields = `e.conversation_kind,e.target_id,e.reference_id,e.proactive,e.reply_deadline,
      e.msg_id AS source_msg_id,s.proactive_enabled,d.mode,d.purpose`;

async function sendReply(c, item, route = null, continuation = null) {
  const started=c.now();
  const maintenance = maintenanceEnabled(c.env);
  if (maintenance && (item.id !== `maintenance:${item.event_key}` || item.task_id != null
    || item.content !== '维护中' || item.msg_seq !== 1)) return;
  const destination = route?.outbox_id === item.id ? route : await first(c, `SELECT ${destinationFields}
    FROM events e ${maintenance ? 'LEFT JOIN' : 'JOIN'} sessions s ON s.owner_openid=e.owner_openid
    LEFT JOIN outbox_delivery d ON d.outbox_id=?
    WHERE e.event_key=? AND e.owner_openid=?
      AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')`, [item.id, item.event_key, item.owner_openid]);
  const active = destination?.mode === 'active';
  const queuedAck = destination?.purpose === 'queued_ack';
  const notice = ['ack', 'progress', 'queued_ack'].includes(destination?.purpose) || /^(?:ack|progress):/.test(item.id);
  const target = destination?.target_id || (destination?.conversation_kind === 'private' ? item.owner_openid : null);
  if (!['private', 'group'].includes(destination?.conversation_kind) || typeof target !== 'string'
    || !/^[A-Za-z0-9_-]{1,128}$/.test(target)
    || (destination.mode != null && !['passive', 'active'].includes(destination.mode))
    || (queuedAck && active && (item.id !== `ack:queued:${item.event_key}` || item.msg_id !== `active:queued_ack:${item.task_id}:accepted`))
    || (active ? destination.conversation_kind !== 'group' || !item.msg_id.startsWith('active:')
      || !item.event_key.startsWith('group:') || item.owner_openid !== `group:${target}` || !item.task_id
      : item.msg_id.startsWith('active:') || destination.source_msg_id !== item.msg_id)) {
    return run(c, "UPDATE outbox SET state='failed',lease_until=0,error_code='qq_route_invalid' WHERE id=? AND lease_token=?",
      [item.id, item.lease_token]);
  }
  if (item.deadline <= c.now()) {
    return run(c, "UPDATE outbox SET state='expired',lease_until=0 WHERE id=? AND lease_token=?", [item.id, item.lease_token]);
  }
  // Reuse the same scope check before credentials, at the sending claim, and immediately
  // before transmission. An active local delivery key is never a QQ message identifier.
  const privateResult = !maintenance && adminOnly(c.env) && !active && !notice && item.task_id && item.id.startsWith(`task:${item.task_id}:`);
  // /cancel only marks pending rows. A completed task may have claimed its row
  // just before the command arrived, while the message POST has not yet started.
  // Every delivery fence must see a concurrent /cancel. Start after the
  // source event and resolve only those later events' unique input keys.
  const stopGuard = privateResult ? `AND NOT EXISTS(SELECT 1 FROM events later NOT INDEXED CROSS JOIN context_inputs command
    ON later.event_key=command.event_key AND later.owner_openid=command.owner_openid
    WHERE (t.context_version=2 AND command.owner_openid=t.owner_openid AND command.epoch=t.epoch)
      AND (command.state='control' AND command.user_text='/cancel' AND command.actor_openid=e.actor_openid)
      AND (later.rowid>e.rowid AND later.processed=1 AND later.received_at<later.reply_deadline)
      AND (later.conversation_kind='private' AND later.actor_openid=e.actor_openid AND later.proactive=0))` : '';
  const reportType = item.id.startsWith('latency:') ? 'latency' : item.id.startsWith('cost:') ? 'cost' : null;
  const deliveryScope = publication => maintenance ? `EXISTS(SELECT 1 FROM events e WHERE e.event_key=outbox.event_key
      AND e.owner_openid=outbox.owner_openid AND e.msg_id=outbox.msg_id AND e.processed=1 AND e.proactive=0
      AND e.reply_deadline>? AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%')
      AND outbox.id='maintenance:'||e.event_key AND outbox.task_id IS NULL AND outbox.content='维护中' AND outbox.msg_seq=1
      AND NOT EXISTS(SELECT 1 FROM outbox_delivery d WHERE d.outbox_id=outbox.id AND d.mode='active')
      AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=outbox.id)
      AND NOT EXISTS(SELECT 1 FROM outbox_pages p WHERE p.outbox_id=outbox.id))`
    : `EXISTS(SELECT 1 FROM events e JOIN sessions s ON s.owner_openid=e.owner_openid
    LEFT JOIN tasks t ON t.id=outbox.task_id LEFT JOIN outbox_delivery d ON d.outbox_id=outbox.id
    WHERE (e.event_key=outbox.event_key AND e.owner_openid=outbox.owner_openid
      AND (e.event_key LIKE 'c2c:%' OR e.event_key LIKE 'group:%'))
      AND (${active ? `d.mode='active' AND e.event_key LIKE 'group:%' AND e.conversation_kind='group'
        AND s.kind='group' AND s.proactive_enabled=1 AND s.halted=0
        AND e.target_id=s.target_id AND e.owner_openid='group:'||e.target_id
        AND t.event_key=e.event_key AND t.owner_openid=e.owner_openid
        AND EXISTS(SELECT 1 FROM task_notifications n WHERE n.task_id=t.id AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch)
        AND (e.proactive=0 OR EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=t.id
          AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch AND p.state='decided' AND p.should_reply=1))`
      : `(d.mode IS NULL OR d.mode='passive') AND e.msg_id=outbox.msg_id AND e.reply_deadline>?
        AND (e.proactive=0 OR s.proactive_enabled=1)`})
      AND (outbox.task_id IS NULL OR (t.owner_openid=s.owner_openid AND t.epoch=s.epoch AND t.cancel_requested=0))
      ${reportType ? `AND ${contextInputsEnabled(c.env) && (reportType === 'latency' || adminOnly(c.env)) ? 1 : 0}
        AND s.id=1 AND s.kind='private' AND (s.target_id=s.owner_openid OR s.target_id IS NULL)
        AND e.conversation_kind='private' AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid
        AND e.processed=1 AND e.proactive=0 AND outbox.id='${reportType}:'||e.event_key AND outbox.task_id IS NULL
        AND EXISTS(SELECT 1 FROM context_inputs i WHERE i.event_key=e.event_key AND i.owner_openid=s.owner_openid
          AND i.epoch=s.epoch AND i.actor_openid=s.owner_openid AND i.state='control' AND i.user_text='/${reportType}')` : ''}
      ${stopGuard}
      AND (NOT (outbox.id LIKE 'task:%' OR COALESCE(d.purpose,'')='result'
        OR EXISTS(SELECT 1 FROM outbox_pages page WHERE page.outbox_id=outbox.id)
        OR EXISTS(SELECT 1 FROM outbox_files artifact WHERE artifact.outbox_id=outbox.id))
        OR EXISTS(SELECT 1 FROM tasks t WHERE t.id=COALESCE(outbox.task_id,
          (SELECT page.task_id FROM outbox_pages page WHERE page.outbox_id=outbox.id),
          (SELECT file.task_id FROM outbox_files artifact JOIN generated_files file ON file.id=artifact.file_id WHERE artifact.outbox_id=outbox.id))
          AND (${publication})))
      AND (outbox.id NOT LIKE 'reply:intake-error:%' OR ${groupIntakeErrorSql('t')})
      ${notice ? `AND (${queuedAck ? `(d.purpose='queued_ack' AND t.state='waiting' AND t.active=0)
        AND (e.conversation_kind='group' AND s.kind='group' AND e.target_id=s.target_id
          AND e.owner_openid='group:'||e.target_id AND e.event_key='group:'||e.target_id||':'||e.msg_id)
        AND (t.event_key=e.event_key AND outbox.id='ack:queued:'||e.event_key
          AND EXISTS(SELECT 1 FROM task_notifications n WHERE n.task_id=t.id AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch))
        AND ((e.proactive=0 AND d.mode='passive') OR ${acceptedGroupIntakeSql('t')})`
      : "t.active=1 AND t.state IN ('queued','submitting','running','delegating','rendering')"}
        AND s.halted=0 AND ${GROUP_NOTICE_HEALTHY_SQL})` : ''})`;
  const ready = publicationReadySql('t', null, { outcome: 'stored' });
  const authorized = adminOnly(c.env) ? `(${outboxScope(c.env,'outbox')}) AND ` : '';
  const scope = authorized + deliveryScope(`(t.context_version<>2 AND t.context_workset_id IS NULL) OR ${ready}`);
  const deliveryCheck=state=>stmt(c, `SELECT id FROM outbox WHERE (id=? AND lease_token=? AND state=? AND deadline>?) AND ${scope}`,
    [item.id, item.lease_token, state, c.now(), ...(!active ? [c.now()] : [])]);
  const eligible=state=>deliveryCheck(state).first();
  const stop = async state => {
    const now = c.now();
    const expired = item.deadline <= now || (!active && destination.reply_deadline <= now);
    // Only reached before the message POST. Keep the original sequence and recheck
    // every fence on the next claim, even if classification finished during this stop.
    if (!expired && privateResult) {
      const current = deliveryScope(`t.context_version=2 AND t.active=0 AND t.state='completed'
        AND t.event_key=outbox.event_key AND ${publicationCurrentSql('t', null, { outcome: 'stored' })}`);
      const held = await first(c, `UPDATE outbox SET state='pending',lease_until=0,attempts=attempts-1,
        error_code='context_classification_pending',next_run_at=CASE WHEN EXISTS(
          SELECT 1 FROM tasks t WHERE t.id=outbox.task_id AND ${ready}) THEN ? ELSE MIN(deadline,?) END
        WHERE (id=? AND lease_token=? AND state=? AND deadline>? AND task_id=?)
          AND (error_code IS NULL OR error_code IN ('context_classification_pending','qq_grant_retry'))
          AND ${authorized}${current} RETURNING id`,
      [now, Math.min(destination.reply_deadline, now + POLL_MS), item.id, item.lease_token, state, now, item.task_id, now]);
      if (held) {
        if(continuation)continuation.held=true;
        return;
      }
    }
    return run(c, `UPDATE outbox SET state=?,lease_until=0 WHERE id=? AND lease_token=? AND state=?`,
      [expired ? 'expired' : 'cancelled', item.id, item.lease_token, state]);
  };
  if ((!active && destination.reply_deadline <= c.now()) || !await eligible('pending')) return stop('pending');
  const recipient = `${QQ}/v2/${destination.conversation_kind === 'group' ? 'groups' : 'users'}/${encodeURIComponent(target)}`;
  const acquiring=c.now();
  let grant,reused;
  try {
    ({grant,reused}=await qqGrant(c));
  } catch (e) {
    console.log(JSON.stringify({code:'qq_delivery_timing',phase:'grant',tokenMs:c.now()-acquiring,posted:false}));
    const delay=continuation && privateResult && modelRouting(c.env) && destination.conversation_kind==='private'
      && item.id===`task:${item.task_id}:1` && transientGrantError(e) && grantDelays[item.attempts-1];
    if(delay){
      const pending=await first(c,`UPDATE outbox SET next_run_at=?,lease_until=0,error_code='qq_grant_retry'
        WHERE id=? AND lease_token=? AND state='pending' AND attempts=? RETURNING next_run_at`,
      [Math.min(item.deadline,c.now()+delay),item.id,item.lease_token,item.attempts]);
      if(pending)waitForGrant(continuation,pending.next_run_at,c.now());
      return;
    }
    return run(c, `UPDATE outbox SET state=?,next_run_at=?,lease_until=0,error_code=? WHERE id=? AND lease_token=? AND state='pending'`,
      [item.attempts >= 3 ? 'failed' : 'pending', c.now() + POLL_MS, e.code || 'qq_token_failed', item.id, item.lease_token]);
  }
  const token=grant.token,tokenMs=c.now()-acquiring;
  if(!active&&destination.reply_deadline<=c.now())return stop('pending');
  // For a private text reply the post-grant check, absence of media and
  // sending claim can share a transaction. Keep the final sending check
  // separate so a concurrent withdrawal still blocks the message POST.
  const claimText = privateResult && modelRouting(c.env);
  const markSending = textOnly => stmt(c, `UPDATE outbox SET state='sending'
    WHERE id=? AND lease_token=? AND state='pending' AND deadline>?
      ${textOnly ? 'AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=outbox.id)' : ''}
      AND ${scope} RETURNING id`, [item.id, item.lease_token, c.now(), ...(!active ? [c.now()] : [])]);
  const [permission,attachments,claimed]=await c.db.batch([deliveryCheck('pending'),
    stmt(c,'SELECT * FROM outbox_files WHERE outbox_id=?',[item.id]), ...(claimText ? [markSending(true)] : [])]);
  if(!permission.results[0])return stop('pending');
  let media=attachments.results[0];
  if (media && (!media.qq_file_info || media.qq_file_expires_at <= c.now())) {
    try {
      const file = await artifactBytes(c, media.file_id);
      const uploaded = await fetchJson(c, `${recipient}/files`, {
        method: 'POST', headers: { Authorization: `QQBot ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_type: file.mime.startsWith('image/') ? 1 : 4, file_name: file.filename,
          file_data: file.bytes.toString('base64'), srv_send_msg: false }),
      }, 'qq');
      const code = uploaded.err_code ?? uploaded.code;
      if (code !== undefined && Number(code) !== 0) throw new RemoteError(`qq_${Number.isSafeInteger(Number(code)) ? Number(code) : 'file_rejected'}`, 400);
      const ttl = typeof uploaded.ttl === 'number' ? uploaded.ttl
        : typeof uploaded.ttl === 'string' && /^\d{1,10}$/.test(uploaded.ttl) ? Number(uploaded.ttl) : NaN;
      if (typeof uploaded.file_info !== 'string' || !uploaded.file_info || uploaded.file_info.length > 65536
        || !Number.isSafeInteger(ttl) || ttl < 0) throw new RemoteError('qq_file_upload_unconfirmed');
      const uploadExpiresAt = ttl === 0 ? file.expires_at : Math.min(file.expires_at, c.now() + ttl * 1000);
      await run(c, 'UPDATE outbox_files SET qq_file_info=?,qq_file_expires_at=? WHERE outbox_id=?',
        [uploaded.file_info, uploadExpiresAt, item.id]);
      media = { ...media, qq_file_info: uploaded.file_info };
    } catch (error) {
      releaseGrant(c,grant);
      if (item.attempts < 3 && !['file_expired', 'file_cache_incomplete'].includes(error.code)
        && !(error.status >= 400 && error.status < 500 && error.status !== 429)) {
        return run(c, `UPDATE outbox SET next_run_at=?,lease_until=0,error_code=? WHERE id=? AND lease_token=? AND state='pending'`,
          [c.now() + POLL_MS, error.code || 'file_upload_failed', item.id, item.lease_token]);
      }
      // Uploading with srv_send_msg=false cannot send a message. A failed upload can safely become a plain-language notice.
      item = { ...item, content: '文件附件暂时未能送达。结果仍已保存，可以发送 /result 再领取；超过保留期限的文件需要重新生成。' };
      media = null;
      await run(c, "UPDATE outbox SET content=?,error_code=? WHERE id=? AND lease_token=? AND state='pending'",
        [item.content, error.code || 'file_upload_failed', item.id, item.lease_token]);
    }
  }
  const current = claimText && !attachments.results.length ? claimed.results[0] : await markSending(false).first();
  if (!current) return stop('pending');
  if ((!active && destination.reply_deadline <= c.now()) || !await eligible('sending')) return stop('sending');
  const sending=c.now();
  const post={kind:'qq_message',attempted:false};
  let sendMs,confirmed=false;
  try {
    const reply = media ? { msg_type: 7, media: { file_info: media.qq_file_info } } : { content: item.content, msg_type: 0 };
    if (!active) Object.assign(reply, { msg_id: item.msg_id, msg_seq: item.msg_seq });
    if (destination.conversation_kind === 'group' && typeof destination.reference_id === 'string'
      && destination.reference_id.length > 0 && destination.reference_id.length <= 512
      && !/[\s\u0000-\u001f\u007f]/u.test(destination.reference_id)) {
      reply.message_reference = { message_id: destination.reference_id };
    }
    const result = await fetchJson(c, `${recipient}/messages`, {
      method: 'POST', headers: { Authorization: `QQBot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(reply),
    }, 'qq',post);
    sendMs=c.now()-sending;
    const success = confirmedQQMessage(result);
    if(!success)releaseGrant(c,grant);
    const saved=await saveQQReceipt(c,item,success?result.id:null,[
      stmt(c, "UPDATE outbox SET state=?,lease_until=0,error_code=? WHERE id=? AND lease_token=? AND state='sending' RETURNING id",
        [success ? 'sent' : 'unknown', success ? null : 'qq_response_unconfirmed', item.id, item.lease_token]),
      ...(success && !maintenance ? deliveryContextStatements(c, item, { id: result.id, reference_id: result.ext_info?.ref_idx, content: media ? '' : item.content }) : []),
      ...(success && maintenance ? maintenanceDeliveryStatements(c, item, result) : []),
      ...(success && !maintenance ? [stmt(c, `UPDATE sessions SET last_proactive_at=MAX(last_proactive_at,?)
        WHERE owner_openid=? AND kind='group' AND EXISTS(
          SELECT 1 FROM outbox o JOIN events e ON e.event_key=o.event_key AND e.owner_openid=o.owner_openid
          WHERE o.id=? AND o.lease_token=? AND o.state='sent' AND o.owner_openid=sessions.owner_openid
            AND e.conversation_kind='group' AND e.proactive=1)`,
      [c.now(), item.owner_openid, item.id, item.lease_token])] : []),
    ]);
    confirmed=success&&saved;
    if (confirmed && privateResult && !media) await afterPrivateDelivery(c,item,result.id);
  } catch (e) {
    releaseGrant(c,grant);
    // A timeout may have delivered the message. Never allocate a new sequence or resend blindly.
    if (!post.attempted && e.code === 'pump_deadline_exhausted') {
      return run(c, `UPDATE outbox SET state='pending',next_run_at=?,lease_until=0,error_code=?
        WHERE id=? AND lease_token=? AND state='sending'`,
      [c.now(), e.code, item.id, item.lease_token]);
    }
    await run(c, "UPDATE outbox SET state=?,lease_until=0,error_code=? WHERE id=? AND lease_token=? AND state='sending'",
      [qqFailureState(e.code || 'qq_delivery_unknown', e.status), e.code || 'qq_delivery_unknown', item.id, item.lease_token]);
  } finally {
    console.log(JSON.stringify({code:'qq_delivery_timing',phase:'send',tokenMs,reused,confirmed,
      prepareMs:sending-started-tokenMs,sendMs:sendMs??c.now()-sending,totalMs:c.now()-started}));
  }
}

async function engineResponse(c, request) {
  if (!c.env.AI_ENGINE || typeof c.env.AI_ENGINE.fetch !== 'function') throw new RemoteError('engine_unconfigured');
  let response;
  c.invocationBudget.http++;
  try { response = await c.env.AI_ENGINE.fetch(request); }
  catch { throw new RemoteError('engine_network_unknown'); }
  const observed = response.headers.get('cf-placement');
  if (observed && /^(?:remote|local)-[A-Z0-9]{3}$/.test(observed)) {
    // Observation of the private service's response; never an authorization gate or a claimed SLA.
    console.log(JSON.stringify({ code: 'engine_placement_observed', placement: observed }));
  }
  let result;
  try { result = await response.json(); }
  catch { throw new RemoteError('engine_invalid_response', response.status); }
  if (!response.ok) throw new RemoteError(
    typeof result.state === 'string' && /^[a-z_]{1,80}$/.test(result.state) ? result.state : 'engine_rejected', response.status);
  if (!['processed', 'idle', 'accepted', 'done', 'ignored'].includes(result.status)
    || (result.taskId !== undefined && (typeof result.taskId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(result.taskId)))) {
    throw new RemoteError('engine_invalid_response');
  }
  return result;
}

function internalSignal(c) {
  const remaining = c.deadline - c.now() - 500;
  if (remaining < 1000) throw new RemoteError('pump_deadline_exhausted');
  return AbortSignal.timeout(Math.floor(Math.min(c.longModelRequest ? 91_000 : 23_000, remaining)));
}

async function dispatchTask(c, taskId) {
  // New request, task identity only. No original request, geographic headers, prompt, or key crosses this interface.
  const request = new Request('https://engine.internal/run', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ taskId }), signal: internalSignal(c),
  });
  const result = await engineResponse(c, request);
  return result;
}

export async function forwardModelCompletion(rawBody, incomingHeaders, env, options = {}) {
  if (maintenanceEnabled(env)) return { status: 'ignored', maintenance: true };
  const c = context(env, options);
  const headers = new Headers({ 'Content-Type': 'application/json' });
  for (const name of ['webhook-id', 'webhook-timestamp', 'webhook-signature']) {
    headers.set(name, incomingHeaders.get(name) || '');
  }
  return engineResponse(c, new Request('https://engine.internal/completion', {
    method: 'POST', headers, body: rawBody, signal: internalSignal(c),
  }));
}

// Read the same original text and immediate neighbour on webhook and queue wakes.
// A control, quote or file is a boundary, not a continuation of the opener.
const plainSource = `i.source_kind='qq' AND i.actor_openid=t.owner_openid AND i.owner_openid=t.owner_openid AND i.epoch=t.epoch
  AND i.input_error IS NULL AND i.reference_json IS NULL AND i.reference_task_id IS NULL
  AND i.reference_work_ids_json='[]' AND i.raw_attachments_json='[]'
  AND length(i.user_text) BETWEEN 1 AND 3000 AND substr(trim(i.user_text),1,1)<>'/'
  AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id)`;
const privatePlain = `i.state='captured' AND ${plainSource}`;
const freshPrivateText = `i.intake_task_id=t.id AND i.event_key=t.event_key
    AND t.context_version=2 AND t.state='deciding' AND t.active=0 AND t.cancel_requested=0 AND t.lease_until=0
    AND t.request_json IS NULL AND t.response_id IS NULL AND t.error_code IS NULL AND t.context_workset_id IS NULL
    AND t.created_at=e.received_at AND e.target_id=t.owner_openid AND ${privatePlain}
    AND EXISTS(SELECT 1 FROM sessions a WHERE a.id=1 AND a.owner_openid=t.owner_openid AND a.epoch=t.epoch AND a.halted=0)
    AND NOT EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=t.id)`;
// Seek the next event by rowid. The (owner_openid,msg_id) index would sort
// the owner's history on every queue wake.
const privateTiming = `,e.received_at,e.reply_deadline,
  (SELECT i.raw_text FROM context_inputs i WHERE ${freshPrivateText}) AS private_text,
  CASE WHEN t.state='deciding' THEN (SELECT CASE WHEN ${privatePlain} THEN json_object('key',n.event_key,'text',i.raw_text) END
    FROM events n NOT INDEXED
    LEFT JOIN context_inputs i ON i.event_key=n.event_key AND i.owner_openid=n.owner_openid
    WHERE n.owner_openid=t.owner_openid AND n.rowid>e.rowid ORDER BY n.rowid LIMIT 1) END AS following`;

function openerWait(task, now) {
  const delay = privateOpenerDelay(task.private_text, task.received_at, now);
  if (!task.following) {
    if (!delay || now + delay * 1000 >= task.reply_deadline) return 0;
    return delay;
  }
  let next;
  try { next = JSON.parse(task.following); } catch { return 0; }
  if (!isPrivateOpener(next?.text)) return 0;
  // A second unfinished opener extends coalescing within a bounded short cap from the lead bubble.
  const leadCap = Math.max(PRIVATE_DANGLING_MS, privateOpenerWindowMs(task.private_text));
  const nextWin = privateOpenerWindowMs(next?.text) || PRIVATE_OPENER_MS;
  const chainDelay = Math.max(delay, Math.ceil((Math.min(task.received_at + leadCap, now + nextWin) - now) / 1000));
  if (chainDelay <= 0 || now + chainDelay * 1000 >= task.reply_deadline) return 0;
  return chainDelay;
}

// A complete third (or later) bubble can already be in the inbox while
// both the head and its immediate neighbour still look unfinished. Inspect
// only that case. Keep every row, including boundaries and an overflow
// sentinel. This is a timing hint only. The normal lease and transactional
// join still decide which inputs, if any, belong to the request.
const BURST_LOOKAHEAD = 8;
async function closedPrivateBurst(c, owner, leadId, lastId) {
  const now = c.now();
  const part = await rows(c, `SELECT t.id,t.mode,m.mode AS pin,e.received_at,
    CASE WHEN ${freshPrivateText} AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
      AND e.actor_openid=t.owner_openid AND e.event_key='c2c:'||e.target_id||':'||e.msg_id AND e.reply_deadline>?
      AND i.id='ctx:'||e.event_key AND i.raw_text=i.user_text AND t.input_text=i.user_text AND t.id NOT GLOB 'qqasr-*'
      AND t.attempts=0 AND t.reserved_micros=0 AND t.next_run_at<=? AND m.provider IS NULL
      AND NOT EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id)
      THEN i.raw_text END AS text
    FROM events e NOT INDEXED
    LEFT JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=e.owner_openid AND i.owner_openid=?
    LEFT JOIN tasks t ON t.id=i.intake_task_id AND t.owner_openid=e.owner_openid
    LEFT JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch
    WHERE e.rowid >= (SELECT anchor.rowid FROM events anchor JOIN tasks h ON h.event_key=anchor.event_key
      JOIN sessions s ON s.id=1 AND s.owner_openid=h.owner_openid AND s.epoch=h.epoch
      WHERE h.id=? AND anchor.owner_openid=h.owner_openid AND s.kind='private' AND s.target_id=s.owner_openid
        AND NOT EXISTS(SELECT 1 FROM tasks live WHERE live.owner_openid=h.owner_openid AND live.active=1)
        AND NOT EXISTS(SELECT 1 FROM tasks prior WHERE prior.owner_openid=h.owner_openid AND prior.epoch=h.epoch
          AND prior.state IN ('deciding','waiting') AND prior.rowid<h.rowid))
    ORDER BY e.rowid LIMIT ${BURST_LOOKAHEAD + 1}`, [now, now, owner, leadId]).catch(() => []);
  const head = part[0];
  if (part.length < 3 || part.length > BURST_LOOKAHEAD || head.id !== leadId || !head.pin
      || (lastId && part.at(-1).id !== lastId)) return false;
  return part.every((p, i) => p.text && p.pin === head.pin && p.mode === head.mode
    && p.received_at >= (part[i-1]?.received_at ?? head.received_at)
    && p.received_at < head.received_at + PRIVATE_DANGLING_MS
    && !withdrawsPrevious(p.text) && !noPrivateReply(p.text) && !privateTaskControl(p.text,p.text,false)
    && isPrivateOpener(p.text) === (i < part.length - 1));
}

// No active task in any epoch and no other potential lead or waiter in
// this epoch. Live tasks remain rare even when all rows in a statistics
// sample share one terminal state. unlikely() is only a planner hint.
// Recheck in the consumer: a predecessor can classify after the webhook.
const onlyIntake = `(NOT EXISTS(SELECT 1 FROM tasks live
    WHERE live.owner_openid=t.owner_openid AND live.active=1)
  AND NOT EXISTS(SELECT 1 FROM tasks other
    WHERE other.owner_openid=t.owner_openid AND other.epoch=t.epoch AND other.id<>t.id
      AND unlikely(other.state IN ('deciding','waiting','queued','running','submitting'))))`;
// processingScope can also wake a stopped pre-reset intake or callback.
// Those cannot join this turn, but the webhook must still wake them.
const noResetCleanup = `NOT EXISTS(SELECT 1 FROM tasks prior
  WHERE prior.owner_openid=t.owner_openid AND prior.epoch<t.epoch
    AND prior.state IN ('deciding','running') AND prior.cancel_requested=1)`;

export async function enqueueMessageTasks(payload, env, options = {}) {
  if (maintenanceEnabled(env)) return [];
  const route = messageRoute(payload);
  if (!route) return [];
  const c = context(env, options);
  const privateRouting = modelRouting(env) && route.kind === 'private';
  const event = await first(c, `SELECT ev.*,(i.intake_task_id IS NOT NULL AND i.state='captured') AS direct_input,
      CASE WHEN i.state='control' THEN i.user_text END AS control_text,
      i.reference_json IS NOT NULL AS referenced,i.input_error AS input_error
      ${privateRouting ? `,t.id AS intake_id,CASE WHEN t.id IS NOT NULL AND t.attempts=0 AND t.lease_until=0
        AND t.error_code IS NULL AND ev.target_id=t.owner_openid AND ${privatePlain}
        AND EXISTS(SELECT 1 FROM tasks WHERE id=t.id AND ${unstartedPrivateIntake(env)})
        AND ${onlyIntake} AND ${noResetCleanup} AND NOT EXISTS(SELECT 1 FROM events n NOT INDEXED
          WHERE n.owner_openid=ev.owner_openid AND n.rowid>ev.rowid) THEN i.raw_text END AS solo_text` : ''}
    FROM events ev LEFT JOIN context_inputs i ON i.event_key=ev.event_key AND i.owner_openid=ev.owner_openid
    ${privateRouting ? 'LEFT JOIN tasks t ON t.id=i.intake_task_id AND t.event_key=ev.event_key AND t.owner_openid=ev.owner_openid' : ''}
    WHERE ev.owner_openid=? AND ev.msg_id=? AND ev.processed=1 AND ${queueEventScope(env,route)}`, [route.owner, route.msg]);
  if (!event) return [];
  if (modelRouting(env) && parseModelCommand(event.control_text)) {
    options.reportReply = 'model:'+event.event_key;
    return [];
  }
  if (event.control_text === '/latency' || event.control_text === '/cost') {
    // The webhook shares its request options with pump. Only send this control's
    // reply and leave earlier tasks, deliveries and scheduled wakeups untouched.
    options.reportReply = `${event.control_text.slice(1)}:${event.event_key}`;
    return [];
  }
  const paced = adminOnly(env) && contextInputsEnabled(env) && route.kind === 'private' && event.event_key === route.key;
  if (paced && (event.control_text === '继续' || /^\/result(?:\s|$)/.test(event.control_text))) {
    const saved = await pendingPrivateResult(c, route.owner, route.key);
    if (saved && /^[A-Za-z0-9_-]{1,128}$/.test(saved.id)) {
      if (saved.parts === 1 && c.canSpend({ d1: 15, http: 3, reserve: 12 })) return [];
      if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
      await env.AI_TASKS.send({ taskId: saved.id });
      options.queuedRetrieval = true;
      return [saved.id];
    }
  }
  if (paced && (noPrivateReply(event.control_text) || (event.referenced && ['/result','/status'].includes(event.control_text))
    || (event.control_text != null && event.input_error))) return [];
  const isolated = privateRouting && event.solo_text && !isPrivateOpener(event.solo_text) && event.reply_deadline > c.now();
  if (!isolated && event.direct_input && route.kind === 'private') await joinPrivateMessages(c, route.owner);
  const fresh = event.reply_deadline > c.now() ? 1 : 0;
  // Only unclaimed plain inputs can wait. Use persisted sources and QQ event order
  // so a redelivery cannot restart the window or jump over a command or quote.
  const timing = paced && fresh && event.direct_input ? privateTiming : '';
  // Split the active and state probes so SQLite never has to filter an
  // owner's entire task history to evaluate an OR. IN deduplicates an
  // active running task. Keep all wake guards in the same statement.
  const tasks = isolated ? [{id:event.intake_id,event_key:event.event_key}] :
    await readAfterActivation(c, route.owner, stmt(c, `SELECT t.id,t.event_key,t.active,t.cancel_requested,t.error_code,t.lease_until,t.next_run_at${timing} FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    LEFT JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.rowid IN (SELECT rowid FROM tasks WHERE owner_openid=? AND active=1
      UNION ALL SELECT rowid FROM tasks WHERE owner_openid=? AND state IN ('running','deciding'))
      AND ${processingScope(env,'t')} AND (
      ((t.active=1 OR (t.state='running' AND EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=t.id AND m.processed_at IS NULL)))
        AND (?=0 OR t.event_key=?) AND (?=1 OR (t.event_key=? AND ${admittedWorkSql('t')})))
      OR (t.state='deciding' AND t.active=0 AND (
        (?=0 AND ?=1 AND t.cancel_requested=1)
        OR ((t.event_key=? OR (?=0 AND ?=1 AND t.next_run_at<=? AND t.lease_until<=?))
          AND ((t.epoch=s.epoch AND s.kind='group' AND s.proactive_enabled=1 AND s.halted=0 AND t.cancel_requested=0
          AND e.proactive=1 AND e.processed=1 AND e.conversation_kind='group' AND e.target_id=s.target_id
          AND t.owner_openid='group:'||e.target_id AND e.event_key='group:'||e.target_id||':'||e.msg_id
          AND t.created_at=e.received_at AND t.created_at<e.reply_deadline) OR ${contextIntakeAllowedSql('t')})))))
    ORDER BY t.active DESC,e.rowid,t.id`,
  [route.owner, route.owner, event.proactive, event.event_key, fresh, event.event_key, event.proactive, fresh, event.event_key,
    event.proactive, fresh, c.now(), c.now()]));
  if (fresh && contextInputsEnabled(env) && route.kind === 'private' && event.event_key === route.key
    && ['/memory export', '导出记忆'].includes(payload.d.content?.trim())) {
    const saved = await pendingMemoryExport(c, route.owner, route.key);
    if (saved) tasks.push(saved);
  }
  // Wake this input and, if still waiting, one unfinished predecessor.
  const incoming = adminOnly(env) && event.direct_input && tasks.find(t => t.event_key === route.key);
  const wake = incoming ? [incoming] : tasks;
  // The only wake of an older queue item may have been lost after handoff.
  // A new message can wake that expired lease, never an in-flight generator.
  if(incoming && modelRouting(env)){
    const stale=tasks.find(t=>t.id!==incoming.id && t.lease_until<=c.now() && (t.cancel_requested===1||
      t.active&&(t.error_code==='queue_delivery_exhausted'||t.next_run_at<=c.now()-120000)));
    if(stale)wake.unshift(stale);
  }
  const immediate=privateRouting&&paced&&env.QQ_DISPATCH_KEY&&typeof env.SG_RUNNER?.fetch==='function';
  if (incoming?.private_text && !isPrivateOpener(incoming.private_text)) {
    const opener = tasks.find(t => t.following && privateOpenerDelay(t.private_text, t.received_at, c.now())
      && JSON.parse(t.following).key === incoming.event_key);
    if (opener) {
      // Reuse the predecessor wake. Never enqueue an extra model attempt.
      const lead = tasks[0];
      const closed = immediate && tasks.length >= 3 && tasks.length <= BURST_LOOKAHEAD && tasks.at(-1) === incoming
        && tasks.at(-2) === opener && isPrivateOpener(lead.private_text) && openerWait(lead,c.now())
        && c.canSpend({d1:15,http:3,reserve:12}) && await closedPrivateBurst(c,route.owner,lead.id,incoming.id);
      wake.unshift(closed ? lead : opener);
    }
  }
  if (!wake.length) return [];
  if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
  for (const task of wake) {
    // The signed SG consumer can count queue transit toward the same
    // hold. A durable wake is still required before acknowledging QQ.
    const delaySeconds = !immediate && task === incoming && openerWait(task, c.now());
    if (delaySeconds) await env.AI_TASKS.send({ taskId: task.id }, { delaySeconds });
    else await env.AI_TASKS.send({ taskId: task.id });
    if(immediate&&task===incoming&&fresh&&(incoming.private_text||event.solo_text))
      options.intakeBackup=task.id;
  }
  return wake.map(task => task.id);
}

function activationStatements(c, owner) {
  // Expire unaccepted jobs before the claim, in the same D1 transaction.
  return [stmt(c, `UPDATE tasks SET state='failed',active=0,settled=1,error_code='reply_window_expired',updated_at=?
    WHERE owner_openid=? AND unlikely(state='waiting') AND ${taskScope(c.env,'tasks')} AND NOT ${admittedWorkSql('tasks')}
      AND EXISTS(SELECT 1 FROM events e WHERE e.event_key=tasks.event_key AND e.reply_deadline<=?)`, [c.now(), owner, c.now()]),
  stmt(c, `UPDATE tasks SET state='queued',active=1,next_run_at=?,updated_at=?
    WHERE id=(SELECT t.id FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
      LEFT JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      WHERE t.owner_openid=? AND unlikely(t.state='waiting') AND t.cancel_requested=0 AND t.epoch=s.epoch AND s.halted=0 AND ${taskScope(c.env,'t')}
        AND (s.kind<>'group' OR NOT ${earlierGroupIntakeSql('t')})
      ORDER BY CASE WHEN s.kind='group' THEN e.rowid ELSE t.created_at END,t.rowid LIMIT 1)
      AND NOT EXISTS(SELECT 1 FROM tasks a WHERE a.owner_openid=tasks.owner_openid AND a.active=1)
      AND NOT EXISTS(SELECT 1 FROM outbox o INDEXED BY outbox_due_scoped WHERE o.owner_openid=tasks.owner_openid AND o.task_id IS NOT NULL AND o.state IN ('pending','sending')
        AND ${outboxScope(c.env,'o')} AND NOT ${QUEUED_RECEIPT})
    RETURNING id`, [c.now(), c.now(), owner]),
  // one_active_task guarantees at most one row. Use its workset key
  // instead of visiting every closed workset inside this transaction.
  stmt(c, `UPDATE context_worksets SET current_task_id=next_task_id,next_task_id=NULL,updated_at=?
    WHERE (id,next_task_id,owner_openid,epoch)=(SELECT next.context_workset_id,next.id,next.owner_openid,next.epoch
      FROM tasks next INDEXED BY one_active_task JOIN sessions s ON s.owner_openid=next.owner_openid AND s.epoch=next.epoch
      WHERE next.owner_openid=? AND next.active=1 AND next.state='queued')
      AND closed_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM tasks old WHERE old.id=context_worksets.current_task_id AND old.active=1)`, [c.now(), owner])];
}

async function readAfterActivation(c, owner, query) {
  const batch = await c.db.batch([...activationStatements(c, owner), query]);
  return batch.at(-1).results;
}
async function activateNextTask(c, owner) {
  const [, activated] = await c.db.batch(activationStatements(c, owner));
  return activated?.results?.[0] || null;
}

export async function runOne(env, options = {}) {
  if (!env.DB) return false;
  const c = context(env, options);
  const now = c.now();
  if (c.deadline - now < 1000) return false;
  // The last queued segment still needs the handoff checks and successor wake.
  // Before dispatch, callback reconciliation and progress checks also remain.
  const reserve = options.pumpState ? (options.beforeDispatch ? 26 : 19) : 12;
  if (!c.canSpend({ d1: 15, http: 3, reserve })) {
    if (options.pumpState) options.pumpState.budgetPending = true;
    return false;
  }
  if (maintenanceEnabled(env)) {
    // Historical business deliveries, including uncertain sends, remain untouched.
    await run(c, `UPDATE outbox SET state='unknown',error_code='delivery_interrupted',lease_until=0
      WHERE id='maintenance:'||event_key AND task_id IS NULL AND content='维护中' AND msg_seq=1
        AND state='sending' AND lease_until<=? AND ${outboxScope(env,'outbox')}`, [now]);
    const outbox = await first(c, `UPDATE outbox SET lease_token=?,lease_until=?,attempts=attempts+1
      WHERE id=(SELECT id FROM outbox WHERE id='maintenance:'||event_key AND task_id IS NULL AND content='维护中' AND msg_seq=1
        AND state='pending' AND next_run_at<=? AND lease_until<=? AND ${outboxScope(env,'outbox')} ORDER BY next_run_at,id LIMIT 1)
        AND state='pending' AND lease_until<=? RETURNING *`, [c.uuid(), now + LEASE_MS, now, now, now]);
    if (outbox) { await sendReply(c, outbox); return true; }
    return false;
  }
  // Keep cleanup and the ordered claim in a single D1 transaction. Each step
  // observes the previous one before the external send is allowed to begin.
  const only = options.reportReply ? [options.reportReply] : [];
  const scope = alias => (only.length ? `${alias}.id=? AND ` : '') + outboxScope(env, alias);
  // A report is a primary-key operation. Otherwise cleanup starts with
  // the tiny set of live deliveries even if all sampled rows were sent.
  const dueIndex = only.length ? '' : 'INDEXED BY outbox_due_scoped';
  const lease = c.uuid();
  const [, , claim, route] = await c.db.batch([
    stmt(c, `UPDATE outbox ${dueIndex} SET state='unknown',error_code='delivery_interrupted',lease_until=0 WHERE state='sending' AND lease_until<=? AND ${scope('outbox')}`, [now, ...only]),
    // Receipts and progress notices are not result segments; an uncertain notice cannot discard the answer.
    stmt(c, `UPDATE outbox ${dueIndex} SET state='blocked',error_code='previous_reply_unconfirmed',lease_until=0
    WHERE state='pending' AND ${scope('outbox')} AND EXISTS(SELECT 1 FROM outbox earlier
      WHERE earlier.owner_openid=outbox.owner_openid AND earlier.msg_id=outbox.msg_id AND earlier.msg_seq<outbox.msg_seq
        AND earlier.id NOT LIKE 'ack:%' AND earlier.id NOT LIKE 'progress:%'
        AND NOT (earlier.id='reply:context:'||outbox.event_key AND earlier.event_key=outbox.event_key
          AND earlier.event_key LIKE 'c2c:%' AND earlier.msg_seq=1 AND earlier.state IN ('failed','unknown'))
        AND earlier.state IN ('unknown','failed','expired','cancelled','blocked'))`, only),
    stmt(c, `UPDATE outbox SET lease_token=?,lease_until=?,attempts=attempts+1
    WHERE id=(SELECT o.id FROM outbox o WHERE o.state='pending' AND o.next_run_at<=? AND o.lease_until<=?
      AND ${scope('o')}
      AND (? IS NULL OR o.task_id=?)
      AND NOT EXISTS(SELECT 1 FROM outbox earlier WHERE earlier.owner_openid=o.owner_openid AND earlier.msg_id=o.msg_id AND earlier.msg_seq<o.msg_seq
        AND earlier.state IN ('pending','sending')) ORDER BY o.next_run_at,o.id LIMIT 1)
      AND state='pending' AND lease_until<=? RETURNING *`,
    [lease, now + LEASE_MS, now, now, ...only, options.taskId || null, options.taskId || null, now]),
    // Read the first private page's route under the exact new lease. Later
    // pages and controls still resolve their destination from the claimed row.
    ...(options.taskId && modelRouting(env) ? [stmt(c, `SELECT o.id AS outbox_id,${destinationFields}
      FROM outbox o JOIN events e ON e.event_key=o.event_key AND e.owner_openid=o.owner_openid
      JOIN sessions s ON s.owner_openid=e.owner_openid
      LEFT JOIN outbox_delivery d ON d.outbox_id=o.id
      WHERE o.id=? AND o.lease_token=? AND o.state='pending' AND o.task_id=?
        AND e.event_key LIKE 'c2c:%'`, [`task:${options.taskId}:1`,lease,options.taskId])] : []),
  ]);
  const outbox = claim.results?.[0];
  if (outbox) { await sendReply(c, outbox, route?.results?.[0], options.pumpState?.grantWait??options.heldGrant); return true; }
  return false;
}

export async function pump(env, options = {}) {
  if (options.queuedRetrieval) {
    delete options.queuedRetrieval;
    return 0;
  }
  const now = options.now || Date.now;
  const deadline = Math.min(options.deadline ?? Infinity, now() + 24_000);
  if (options.reportReply) {
    const scoped = { ...options, deadline };
    delete options.reportReply;
    return Number(await runOne(env, scoped));
  }
  options = { ...options, invocationBudget: options.invocationBudget || createInvocationBudget() };
  let processed = 0;
  // There is no timer, recurring trigger, sleep, or unbounded polling loop.
  while (processed < 5 && deadline - now() >= 1000) {
    if (!await runOne(env, { ...options, deadline })) break;
    processed++;
    if(options.queueContinuation?.grantRetry)break;
  }
  return processed;
}

// Keep cross-epoch exclusion checks cheap, including the case of no work.
// Split active from queued tasks. The outbox's state index sees only
// unsent work, regardless of how many past messages share the owner.
function noQueuedWork(excludeSelf) {
  const other = excludeSelf ? 'AND x.id<>t.id' : '';
  return `NOT EXISTS(SELECT 1 FROM tasks x WHERE x.owner_openid=t.owner_openid ${other} AND x.active=1)
    AND NOT EXISTS(SELECT 1 FROM tasks x WHERE x.owner_openid=t.owner_openid ${other}
      AND unlikely(x.state IN ('waiting','queued','deciding')))
    AND NOT EXISTS(SELECT 1 FROM outbox o INDEXED BY outbox_due_scoped WHERE o.owner_openid=t.owner_openid AND o.state IN ('pending','sending'))`;
}

// At activation the only waiting task already owns its workset. No other
// intake, expired job, callback or pending delivery can need a queue step.
// The receipt proof is read-only and requires the original QQ delivery.
function isolatedConversationSql(done){
  // D1 caps expression depth at 100, including joined predicates in
  // nested SELECTs. Keep independent validation groups parenthesized.
  // Start with the bounded cursor set. Otherwise SQLite may choose
  // child.response_id IS NULL first, matching almost every local task.
  const phase=done?`
    t.state='completed' AND t.active=0 AND t.error_code IS NULL AND q.provider IS NOT NULL
    AND EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id AND w.owner_openid=t.owner_openid
      AND w.epoch=t.epoch AND w.state='finished' AND w.workspace_id IS NULL AND w.admitted=1
      AND json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.transport')='qq-dialogue-v1')
    AND EXISTS(SELECT 1 FROM outbox o JOIN chat_deliveries d ON d.outbox_id=o.id AND d.source_task_id=t.id
      AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch AND d.event_key=t.event_key AND d.message_id<>''
      WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND o.state='sent' AND o.id='task:'||t.id||':1')
    AND NOT EXISTS(SELECT 1 FROM outbox o WHERE o.task_id=t.id AND o.state<>'sent')`:`
    (t.state='waiting' AND t.active=0 AND t.request_json IS NULL AND t.error_code IS NULL AND q.provider IS NULL
      AND t.lease_until=0 AND t.next_run_at<=? AND e.reply_deadline>? AND t.reserved_micros=0)
    AND NOT EXISTS(SELECT 1 FROM outbox o WHERE o.task_id=t.id AND o.state IN ('pending','sending'))
    AND NOT EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id)
    AND EXISTS(SELECT 1 FROM context_worksets w WHERE w.id=t.context_workset_id AND w.owner_openid=t.owner_openid
      AND w.epoch=t.epoch AND w.current_task_id=t.id AND w.closed_at IS NULL AND w.next_task_id IS NULL
      AND w.accepted_cursor BETWEEN 1 AND 8 AND w.submitted_cursor=0 AND w.consumed_cursor=0
      AND (SELECT count(*) FROM context_workset_inputs wi
        CROSS JOIN context_inputs i ON i.id=wi.input_id
        CROSS JOIN events b ON b.event_key=i.event_key AND b.owner_openid=i.owner_openid
        CROSS JOIN tasks child ON child.id=i.intake_task_id AND child.event_key=i.event_key
        CROSS JOIN qq_task_models_v1 cm ON cm.task_id=child.id AND cm.owner_openid=t.owner_openid AND cm.epoch=t.epoch
          AND cm.mode=q.mode AND cm.provider IS NULL
        WHERE wi.workset_id=w.id AND wi.cursor BETWEEN 1 AND w.accepted_cursor AND wi.accepted_by_input_id=w.created_input_id
          AND (i.state='classified' AND (${plainSource})) AND (b.processed=1 AND b.proactive=0
          AND b.conversation_kind='private' AND b.actor_openid=t.owner_openid AND b.target_id=t.owner_openid
          AND b.event_key='c2c:'||t.owner_openid||':'||b.msg_id AND b.reply_deadline>?)
          AND (child.owner_openid=t.owner_openid AND child.epoch=t.epoch AND child.cancel_requested=0
          AND child.context_version=2 AND child.context_workset_id=w.id AND child.response_id IS NULL)
          AND NOT EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=child.id AND m.processed_at IS NULL)
          AND NOT EXISTS(SELECT 1 FROM workspace_events h WHERE h.task_id=child.id AND h.processed_at IS NULL)
          AND ((wi.cursor=1 AND wi.relation='new_task' AND i.id=w.created_input_id AND child.id=t.id)
            OR (wi.cursor>1 AND wi.relation='add_to_task' AND child.state='merged' AND child.active=0
              AND child.lease_until=0 AND child.request_json IS NULL AND b.rowid>e.rowid))
        )=w.accepted_cursor)`;
  return `SELECT t.id FROM tasks t
    JOIN qq_task_models_v1 q ON q.task_id=t.id AND q.owner_openid=t.owner_openid AND q.epoch=t.epoch
    JOIN sessions s ON s.id=1 AND s.kind='private' AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch
      AND s.target_id=t.owner_openid AND s.halted=0
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      AND e.event_key='c2c:'||e.target_id||':'||e.msg_id AND e.actor_openid=s.owner_openid
      AND e.target_id=s.owner_openid AND e.conversation_kind='private' AND e.proactive=0 AND e.processed=1
    JOIN proactive_runs p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
      AND p.state='decided' AND p.should_reply=1 AND p.settled=1 AND p.response_id='local:'||t.id
    WHERE t.id=? AND t.context_version=2 AND t.cancel_requested=0 AND t.response_id IS NULL
      AND ${phase}
      AND (${noQueuedWork(true)}
      AND NOT EXISTS(SELECT 1 FROM model_events WHERE task_id=t.id AND processed_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM workspace_events WHERE task_id=t.id AND processed_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM math_render_runs WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM delegation_rounds WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM delegation_runs WHERE task_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM memory_runs WHERE task_id=t.id))`;
}

async function isolatedReceipt(c,id){
  if(!modelRouting(c.env)||maintenanceEnabled(c.env))return false;
  try {
    return !!await first(c,isolatedConversationSql(true),[id]);
  } catch {
    console.warn(JSON.stringify({code:'qq_fast_path_unavailable',phase:'receipt'}));
    return false;
  }
}

async function activateIsolatedConversation(c,id){
  if(!modelRouting(c.env)||maintenanceEnabled(c.env))return 'fallback';
  const now=c.now();
  try {
    // Test admission and exclusion at the same instant as the transition.
    // Only the engine can take the new lease and choose a paid provider.
    const activated=await first(c,`WITH
      admitted AS MATERIALIZED (SELECT id FROM tasks WHERE id=? AND ${taskScope(c.env,'tasks')}
        AND ${acceptedContextIntakeSql('tasks')}),
      isolated AS MATERIALIZED (${isolatedConversationSql(false)})
      UPDATE tasks SET state='queued',active=1,next_run_at=?,updated_at=?
      WHERE id=(SELECT id FROM admitted) AND id=(SELECT id FROM isolated) RETURNING id`,
    [id,id,now,now+90000,now+90000,now,now]);
    return activated ? 'activated' : 'fallback';
  } catch {
    console.warn(JSON.stringify({code:'qq_fast_path_unavailable',phase:'eligibility'}));
    // A write may have committed even when its receipt was lost. A wake
    // can recover the new state, but this attempt cannot dispatch it.
    if(await first(c,`SELECT id FROM tasks WHERE id=? AND state='queued' AND active=1
      AND ${taskScope(c.env,'tasks')}`,[id]))return 'wake';
    return 'fallback';
  }
}

// A delayed queue message can outlive QQ's reply window. Only retire a
// captured private input with no admission or submission to reconcile.
const unstartedPrivateIntake = env => `${taskScope(env,'tasks')} AND ${contextIntakeAllowedSql('tasks')}
  AND (tasks.context_workset_id IS NULL AND tasks.request_json IS NULL AND tasks.response_id IS NULL
    AND tasks.reserved_micros=0)
  AND EXISTS(SELECT 1 FROM qq_task_models_v1 m WHERE m.task_id=tasks.id AND m.owner_openid=tasks.owner_openid
    AND m.epoch=tasks.epoch AND m.provider IS NULL)
  AND EXISTS(SELECT 1 FROM context_inputs i WHERE i.intake_task_id=tasks.id AND i.event_key=tasks.event_key
    AND i.owner_openid=tasks.owner_openid AND i.epoch=tasks.epoch AND i.actor_openid=tasks.owner_openid
    AND i.source_kind='qq' AND i.state='captured')
  AND NOT EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=tasks.id)
  AND NOT EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=tasks.id)`;

async function expirePrivateIntake(c,task){
  const now=c.now(),tag='expired-'+c.uuid();
  const [closed]=await c.db.batch([
    stmt(c,`UPDATE tasks SET state='failed',error_code='reply_window_expired',lease_token=?,lease_until=0,
        updated_at=?,settled=1
      WHERE (id=? AND lease_token IS ? AND lease_until<=? AND id NOT GLOB 'qqasr-*')
        AND EXISTS(SELECT 1 FROM events e WHERE e.event_key=tasks.event_key AND e.reply_deadline<=?)
        AND ${unstartedPrivateIntake(c.env)} RETURNING id`,[tag,now,task.id,task.lease_token,now,now]),
    stmt(c,`UPDATE context_inputs SET state='interrupted',classified_at=?
      WHERE intake_task_id=? AND state='captured' AND EXISTS(
        SELECT 1 FROM tasks t WHERE t.id=context_inputs.intake_task_id AND t.lease_token=?)`,[now,task.id,tag])
  ]);
  return !!closed.results.length;
}

export async function processQueuedTask(taskId, env, options = {}) {
  if (maintenanceEnabled(env)) return true;
  options = { ...options, invocationBudget: options.invocationBudget || createInvocationBudget(), pumpState: {} };
  const now = options.now || Date.now;
  let deadline = Math.min(options.deadline ?? Infinity, now() + 24_000);
  const c = context(env, { ...options, deadline });
  const paced = adminOnly(env) && contextInputsEnabled(env);
  const task = await first(c, `SELECT t.id,t.owner_openid,t.event_key,t.error_code,t.state,t.active,t.lease_token,${choiceSql(env,'t')} AS pinned_mode${paced ? privateTiming : ''},
    ${modelRouting(env)?`CASE WHEN t.state='completed' AND t.active=0 THEN (
        SELECT o.next_run_at FROM outbox o WHERE o.id='task:'||t.id||':1' AND o.task_id=t.id
          AND o.owner_openid=t.owner_openid AND o.event_key=t.event_key AND o.state='pending'
          AND o.error_code='qq_grant_retry' AND o.lease_until=0 AND o.attempts BETWEEN 1 AND 2) END AS grant_due,
      CASE WHEN t.state='deciding' THEN ${pendingPrivateDraft} END AS pending_draft,
      CASE WHEN t.state='deciding' THEN ${onlyIntake} END AS only_intake,`:''}
    CASE WHEN t.context_version=2 AND t.active=0 AND t.state IN ('completed','merged','failed','cancelled')
      AND t.error_code IS NOT 'queue_delivery_exhausted' AND t.event_key LIKE 'c2c:%'
      THEN ${noQueuedWork(false)} ELSE 0 END AS drained,
    CASE WHEN t.state='merged' AND t.context_version=2 THEN NOT EXISTS(SELECT 1 FROM outbox o
      WHERE o.task_id=t.id AND o.state IN ('pending','sending')) AND EXISTS(
        SELECT 1 FROM context_inputs src JOIN context_workset_inputs wi ON wi.input_id=src.id
        WHERE src.intake_task_id=t.id AND src.state='classified' AND wi.workset_id=t.context_workset_id
          AND wi.relation='add_to_task' AND wi.accepted_by_input_id<>src.id) ELSE 0 END AS absorbed,
    (EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=t.id AND m.processed_at IS NULL)
      OR EXISTS(SELECT 1 FROM workspace_events w WHERE w.task_id=t.id AND w.processed_at IS NULL)) AS pending_callback
     FROM tasks t ${paced ? 'LEFT JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid' : ''}
     WHERE t.id=? AND ${processingScope(env,'t',true)}`, [taskId]);
  if (!task || (adminOnly(env) && (task.absorbed || task.drained) && !task.pending_callback)) return true;
  // A duplicate can arrive before the scheduled retry. Do not let it
  // claim another token or replace the pending delivery with a 60s poll.
  if(task.pinned_mode && !task.pending_callback)options.pumpState.grantWait=options.queueContinuation;
  if(task.grant_due>c.now() && options.pumpState.grantWait){
    waitForGrant(options.queueContinuation,task.grant_due,c.now());
    return false;
  }
  if (task.active && task.pinned_mode) {
    deadline = c.deadline = Math.min(options.deadline ?? Infinity, now()+95_000);
    c.longModelRequest = true;
  }
  const exportDelivery = task.event_key.startsWith('memory-export:');
  const exportKey = exportDelivery && task.event_key.slice('memory-export:'.length);
  if (exportDelivery && (await pendingMemoryExport(c, task.owner_openid, exportKey))?.id !== taskId) return true;
  const intake = task.state === 'deciding' && task.active === 0;
  const groups = !adminOnly(env);
  const skipJoin = !!(intake && task.only_intake && task.pinned_mode && task.private_text
    && !task.following && !task.pending_callback && !task.pending_draft);
  if (intake && !groups) {
    if(task.pinned_mode && task.reply_deadline<=c.now() && await expirePrivateIntake(c,task)){
      await queueContextDependents(c,taskId);
      return true;
    }
    // A live draft owns the decision to include this text. Keep a durable
    // wake in case it fails or closes without absorbing the next input.
    // Do not consume any of the independent waiting slots in the meantime.
    let at = c.now();
    let delaySeconds = openerWait(task, at);
    if (delaySeconds && task.following && task.pinned_mode && isPrivateOpener(task.private_text)
        && !task.pending_callback && !task.pending_draft && options.queueContinuation
        && c.canSpend({d1:25,http:4,reserve:19})) {
      const closed = await closedPrivateBurst(c,task.owner_openid,task.id);
      at = c.now();
      delaySeconds = closed ? 0 : openerWait(task,at);
    }
    // Re-read after waiting, before taking any lease or starting a model.
    // One unfinished continuation can extend the window once. Its cap is
    // anchored to the original receipt, so duplicates cannot reset it.
    if(delaySeconds && task.pinned_mode && !task.pending_draft && !task.pending_callback
      && typeof options.waitBurst==='function' && options.queueContinuation
      && Number.isSafeInteger(task.received_at) && task.received_at<=at
      && Number.isFinite(options.deadline) && options.deadline-at>=100_000+PRIVATE_DANGLING_MS
      && c.canSpend({d1:24,http:4,reserve:19})){
      const win=task.following?PRIVATE_DANGLING_MS:privateOpenerWindowMs(task.private_text);
      const ms=task.received_at+win-at;
      if(ms>0&&ms<=PRIVATE_DANGLING_MS&&at+ms<task.reply_deadline){
        await options.waitBurst(ms);
        options.queueContinuation.burstMs=(options.queueContinuation.burstMs||0)+ms;
        return processQueuedTask(taskId,env,{...options,
          waitBurst:!task.following&&!options.extendedBurst&&now()>at?options.waitBurst:null,extendedBurst:true});
      }
    }
    if (task.private_text && task.pending_draft && task.reply_deadline>at) {
      const [parent, due] = JSON.parse(task.pending_draft);
      // The previous wake may have been lost after handoff. Only wake an
      // already due parent, never a generator with an outstanding lease.
      if (due<=at) await env.AI_TASKS.send({ taskId: parent });
      delaySeconds = Math.ceil(Math.min(POLL_MS, task.reply_deadline-at, due>at ? due-at : POLL_MS)/1000);
    }
    if (delaySeconds) {
      if (options.queueContinuation) options.queueContinuation.delaySeconds = delaySeconds;
      return false;
    }
    // The prior classification can commit between the webhook and this queue claim.
    const joined = skipJoin ? null : await joinPrivateMessages(c, task.owner_openid);
    if (joined?.includes('ctx:' + task.event_key)) {
      await queueContextDependents(c, taskId);
      return true;
    }
  }
  if (!groups && task.active && (task.state === 'queued' || ['workspace_context_pending','queue_delivery_exhausted'].includes(task.error_code))) {
    const wait = {taskId};
    await joinPrivateMessages(c, task.owner_openid, true, null, wait);
    // The next contiguous recording has its own deciding lease. Give that
    // lease the floor before admitting the main request. The absolute cap
    // cannot move on duplicates and a claimed recording is never resubmitted.
    const pending = wait.voice;
    if (pending && task.pinned_mode && !task.pending_callback && task.state === 'queued'
        && options.queueContinuation && c.now() < pending.received_at + 24000) {
      if (pending.lease_until <= c.now() && pending.next_run_at <= c.now())
        await env.AI_TASKS.send({taskId:pending.waiting_voice});
      options.queueContinuation.delaySeconds = Math.max(1, Math.min(4,
        Math.ceil((pending.received_at + 24000 - c.now()) / 1000)));
      return false;
    }
  }
  const checkpoint = task.error_code === 'workspace_checkpoint_pending' && await nativeTaskWait(c, taskId);
  if (!checkpoint && !intake && !exportDelivery) {
    if (groups) await queueGroupProgress(c, taskId);
    await pump(env, { ...options, taskId, deadline, beforeDispatch: true });
    if (await deliveryCheckpoint(c, taskId, options)) return false;
    if(task.grant_due && !task.pending_callback && await isolatedReceipt(c,taskId))return true;
  }
  const finished = !task.active && !intake && !task.pending_callback && !['waiting','queued','submitting','running','delegating','rendering'].includes(task.state);
  const dispatched = finished || exportDelivery ? null : await dispatchTask(c, taskId);
  const classified = intake && dispatched?.status === 'processed';
  const fresh = classified && paced && task.event_key.startsWith('c2c:') && dispatched.taskId === taskId
    && dispatched.state === 'waiting' && !dispatched.resumeSoon;
  const candidate = fresh && !checkpoint && task.pinned_mode && task.private_text && !task.pending_callback;
  // Keep the original headroom for dispatch and account for D1 calls saved
  // by the combined check (join scan, empty pump, admission and activation).
  const hasTime = () => (options.deadline ?? Infinity) - c.now() >= 95000;
  const dispatchBudget = 18 + Number(skipJoin);
  const canActivate = saved => candidate && hasTime() && c.canSpend({ d1: dispatchBudget + saved, http: 4, reserve: 19 });
  const solo = !task.following && canActivate(4);
  let activation = solo ? await activateIsolatedConversation(c, taskId) : 'fallback';
  if (classified && activation === 'fallback') {
    const joined = await joinPrivateMessages(c, task.owner_openid);
    // A new neighbour can race the classifier. Check again only if the
    // merge committed. In that case the first check already cost a call.
    if ((!solo || joined?.length) && canActivate(solo ? 2 : 3))
      activation = await activateIsolatedConversation(c, taskId);
  }
  // The current message remains unacked through the new engine lease.
  // Confirm the QQ receipt or a successor wake before releasing it.
  if (activation !== 'fallback') {
    if (activation === 'activated' && hasTime()) {
      c.deadline = Math.min(options.deadline ?? Infinity, c.now() + 95000);
      c.longModelRequest = true;
      let reply = await dispatchTask(c, taskId);
      // A new /run acquires a new lease, with the full signal window and
      // cancellation checks. At most one hint of each kind can be used:
      // the speaker may encounter a correction before it sends its POST.
      // Without a bounded outer consumer clock stay in the original window.
      for(let hop=0;hop<2;hop++){
        if(reply?.status!=='processed'||reply.taskId!==taskId||reply.state!=='running'
            ||reply.resumeSoon!==true||task.pinned_mode!=='mixed'
            ||!(hop===0&&(reply.speakerReady===true||reply.handoffReady===true)||reply.revisionReady===true)
            ||!hasTime()||!c.canSpend({d1:dispatchBudget,http:4,reserve:19}))break;
        const now=c.now();
        const freshWindow=Number.isFinite(options.deadline)&&options.deadline-now>=100000;
        // A revision needs a new selection as well as a new lease. Only a
        // consumer with an explicit outer budget can schedule that extra work.
        if(reply.speakerReady!==true&&!freshWindow)break;
        const next=freshWindow?now+95000:c.deadline;
        if(next-now<92000||task.reply_deadline<next)break;
        const revision=reply.revisionReady===true;
        c.deadline=next;
        reply=await dispatchTask(c,taskId);
        if(revision)break;
      }
      if (reply?.status === 'processed' && reply.taskId === taskId && reply.state === 'completed') {
        await pump(env, { ...options, taskId, deadline: c.deadline });
        if(options.queueContinuation?.grantRetry)return false;
        if (await isolatedReceipt(c, taskId)) return true;
      }
    }
    if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
    await env.AI_TASKS.send({ taskId });
    return true;
  }
  const nextWait = checkpoint || dispatched?.resumeSoon === true ? await nativeTaskWait(c, taskId, dispatched, task.lease_token) : null;
  if (nextWait?.executionCheckpoint) {
    // The existing timer may be the only wake that picked up a callback.
    // Always confirm its successor after processing. Coalesce only an early
    // duplicate of the same unchanged, future turn check.
    const timer = checkpoint?.turnTimer, next = nextWait.turnTimer;
    if (timer && next && !task.pending_callback && dispatched?.status === 'idle' && dispatched.taskId === taskId
      && dispatched.state === 'running' && timer.turnId === next.turnId && timer.due === next.due
      && timer.lease === task.lease_token && timer.lease === next.lease) return true;
    if (options.queueContinuation) options.queueContinuation.delaySeconds = nextWait.delaySeconds;
    return false;
  }
  if (!intake && !exportDelivery && !task.pinned_mode) {
    await queuePrivateApprovals(c, taskId);
    if (groups) await queueGroupProgress(c, taskId);
    // A known completed answer can prepare one formatting continuation. Start that
    // persisted stage promptly when this bounded queue invocation has time left.
    if (c.deadline - c.now() > 1000 && await first(c, `SELECT t.id FROM tasks t JOIN math_render_runs mr ON mr.task_id=t.id
      AND mr.owner_openid=t.owner_openid AND mr.epoch=t.epoch JOIN sessions s ON s.owner_openid=t.owner_openid
      WHERE t.id=? AND t.state='rendering' AND t.active=1 AND t.cancel_requested=0 AND t.epoch=s.epoch AND s.halted=0
        AND t.lease_until<=? AND t.next_run_at<=? AND mr.state='prepared' AND mr.post_attempts=0 AND mr.response_id IS NULL`,
    [taskId, c.now(), c.now()])) {
      await pump(env, { ...options, taskId, deadline });
      if (c.deadline - c.now() > 1000) await dispatchTask(c, taskId);
      if (groups) await queueGroupProgress(c, taskId);
    }
    if (groups) await ensureCompletedGroupDelivery(c, taskId);
  }
  await pump(env, { ...options, taskId, deadline });
  if (await deliveryCheckpoint(c, taskId, options)) return false;
  if(!intake&&task.pinned_mode&&dispatched?.state==='completed'&&dispatched.taskId===taskId
    &&!task.pending_callback&&await isolatedReceipt(c,taskId))return true;
  const admitted = fresh && await privateIntakeReady(c, taskId);
  const ready = exportDelivery ? !await pendingMemoryExport(c, task.owner_openid, exportKey)
    : admitted || (await taskHandoffReady(taskId, env, options) && (intake || !groups || !await knownGroupPollFailure(c, taskId)));
  if (ready) {
    if (!admitted) {
      await finishTaskModelEvents(taskId, env, options);
      await run(c, "UPDATE tasks SET error_code=NULL WHERE id=? AND error_code='queue_delivery_exhausted'", [taskId]);
    }
    const activated = await activateNextTask(c, task.owner_openid);
    const next = await first(c, `SELECT id FROM tasks WHERE owner_openid=? AND state='queued' AND active=1 AND ${taskScope(env,'tasks')}
      AND (id<>? OR id=?) ORDER BY created_at,id LIMIT 1`, [task.owner_openid, taskId, activated?.id || null]);
    if (next) {
      if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
      await env.AI_TASKS.send({ taskId: next.id });
    }
    await queueContextDependents(c, taskId, next?.id);
    // A successful early receipt check can precede completion. Keep one later check if the session never calls back.
    if (checkpoint?.acceptedReceipt && dispatched?.status === 'processed' && dispatched.state === 'running' && options.queueContinuation) {
      options.queueContinuation.delaySeconds = Math.ceil(POLL_MS / 1000);
      return false;
    }
  }
  return ready;
}

async function deliveryCheckpoint(c, taskId, options) {
  if(options.queueContinuation?.grantRetry)return true;
  if (!options.pumpState?.budgetPending) return false;
  const pending = await first(c, `SELECT o.id FROM outbox o JOIN tasks t ON t.id=o.task_id AND t.owner_openid=o.owner_openid
    JOIN sessions s ON s.owner_openid=t.owner_openid
    WHERE (t.id=? AND t.epoch=s.epoch AND t.cancel_requested=0 AND s.halted=0)
      AND (o.state='pending' AND o.error_code IS NULL AND o.next_run_at<=? AND o.lease_until<=? AND o.deadline>?) LIMIT 1`,
  [taskId, c.now(), c.now(), c.now()]);
  if (!pending) return false;
  if (options.queueContinuation) { options.queueContinuation.delaySeconds = 1; options.queueContinuation.deliveryCheckpoint = true; }
  return true;
}

// Completed tasks are absent from the active classification parents. Wake their
// held deliveries even when a correction has made the stored answer obsolete.
const heldPrivateResults = env => `FROM outbox o JOIN tasks t ON t.id=o.task_id AND t.owner_openid=o.owner_openid
  JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
  WHERE (o.state='pending' AND o.error_code='context_classification_pending' AND o.event_key=e.event_key)
    AND (t.context_version=2 AND t.state='completed' AND t.active=0 AND t.cancel_requested=0)
    AND ${outboxScope(env,'o')}`;

async function queueContextDependents(c, taskId, skipId = null) {
  const classified = await first(c, `SELECT i.id,i.owner_openid,i.epoch,i.actor_openid,i.event_key,
      ${adminOnly(c.env) ? `EXISTS(SELECT 1 FROM outbox o WHERE o.owner_openid=i.owner_openid
        AND o.state='pending' AND o.error_code='context_classification_pending')` : '0'} AS held_result FROM context_inputs i
      WHERE i.intake_task_id=? AND i.state IN ('classified','silent','rejected','cancelled','interrupted')`, [taskId]);
    if (classified) {
      const parents = await wakeContextClassificationParents(c, classified.id);
      const waiting = await rows(c, `SELECT t.id FROM tasks t JOIN context_inputs i ON i.intake_task_id=t.id
        WHERE (i.owner_openid=? AND i.epoch=? AND i.state='captured' AND t.state='deciding' AND t.cancel_requested=0)
          AND (i.actor_openid=? OR i.reference_task_id=?) AND t.lease_until<=? ORDER BY t.created_at,t.rowid LIMIT 1`,
      [classified.owner_openid, classified.epoch, classified.actor_openid, taskId, c.now()]);
      if (waiting.length) await run(c, `UPDATE tasks SET next_run_at=? WHERE id=? AND context_version=2 AND state='deciding' AND cancel_requested=0`,
        [c.now(), waiting[0].id]);
      const held = classified.held_result ? await rows(c, `UPDATE outbox SET next_run_at=? WHERE id IN (
        SELECT o.id ${heldPrivateResults(c.env)} AND (t.owner_openid=? AND t.epoch=? AND e.actor_openid=?)
          AND e.rowid<(SELECT rowid FROM events WHERE event_key=? AND owner_openid=?) AND o.lease_until<=?)
        RETURNING task_id`, [c.now(), classified.owner_openid, classified.epoch, classified.actor_openid,
        classified.event_key, classified.owner_openid, c.now()]) : [];
      const ids = [...new Set([...parents, ...waiting.map(row => row.id), ...held.map(row => row.task_id)])]
        .filter(id => id !== taskId && id !== skipId);
      for (const id of ids) {
        if (!c.env.AI_TASKS || typeof c.env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
        await c.env.AI_TASKS.send({ taskId: id });
      }
      return held[0]?.task_id;
  }
}

// Late text may arrive during the QQ grant, after the answer has left the
// engine. The original queue wake can release it without letting a slow queue
// round-trip hold the conversation. The webhook backup runs this local step
// only. A paid speaker is always owned by a durable Queue invocation.
export async function advanceIntake(id,env,options={},parent=false){
  if(!modelRouting(env)||maintenanceEnabled(env)||!id)return;
  const c=context(env,options),start=c.now();
  if(!c.canSpend({d1:14,http:3,reserve:8})||c.deadline-start<6000)return;
  const candidate=parent?`(SELECT i.intake_task_id FROM tasks p
    JOIN events a ON a.event_key=p.event_key AND a.owner_openid=p.owner_openid
    CROSS JOIN events b NOT INDEXED ON b.rowid>a.rowid AND b.owner_openid=p.owner_openid
    CROSS JOIN context_inputs i ON i.event_key=b.event_key AND i.owner_openid=p.owner_openid AND i.epoch=p.epoch
    WHERE p.id=? AND p.state='completed' AND p.active=0 AND p.cancel_requested=0
      AND a.reply_deadline>? AND b.rowid<=a.rowid+128
      AND i.state='captured' AND i.actor_openid=p.owner_openid AND i.intake_task_id IS NOT NULL
      AND EXISTS(SELECT 1 FROM outbox o WHERE o.owner_openid=p.owner_openid AND o.msg_id=a.msg_id
        AND o.task_id=p.id AND o.event_key=p.event_key
        AND o.state='pending' AND o.error_code='context_classification_pending')
    ORDER BY b.rowid LIMIT 1)`:'?';
  const read=()=>first(c,`SELECT t.id,t.owner_openid,t.epoch,${onlyIntake} AS solo ${privateTiming}
    FROM tasks t JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.id=${candidate} AND t.state='deciding' AND t.lease_until=0 AND t.attempts=0
      AND t.next_run_at<=? AND e.reply_deadline>? AND ${taskScope(env,'t')}`,
    [id,...(parent?[c.now()]:[]),c.now(),c.now()]);
  let row=await read();
  if(!row?.solo||!row.private_text)return;
  if(parent&&openerWait(row,c.now())&&typeof options.waitBurst==='function'){
    const wait=row.received_at+(row.following?PRIVATE_DANGLING_MS:privateOpenerWindowMs(row.private_text))-c.now();
    if(wait>0&&wait<=PRIVATE_DANGLING_MS&&c.now()+wait+6000<c.deadline){
      await options.waitBurst(wait);
      row=await read();
    }
  }
  if(!row?.solo||!row.private_text||openerWait(row,c.now()))return;
  const committed=await engineResponse(c,new Request('https://engine.internal/admit',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({taskId:row.id}),
    signal:AbortSignal.timeout(6000)
  }));
  if(committed.status!=='processed'||committed.taskId!==row.id)return;
  const held=await queueContextDependents(c,row.id);
  // Preserve the identical claim, cancellation, cursor, grant and QQ receipt
  // guards. A real durable wake for the held task has already been submitted.
  if(held&&c.deadline-c.now()>=5000){
    const heldGrant={};
    await runOne(env,{...options,taskId:held,heldGrant});
    if(heldGrant.grantRetry)await env.AI_TASKS.send({taskId:held},{delaySeconds:heldGrant.delaySeconds});
  }
  const next=await activateNextTask(c,row.owner_openid);
  if(next)await env.AI_TASKS.send({taskId:next.id});
  console.log(JSON.stringify({code:'qq_admission_wake',origin:parent?'held':'ingress',
    held:!!held,activated:!!next,elapsedMs:c.now()-start}));
  if(next?.id===row.id)return next.id;
}

async function knownGroupPollFailure(c, taskId) {
  return !!await first(c, `SELECT t.id FROM tasks t JOIN task_notifications n
    ON n.task_id=t.id AND n.owner_openid=t.owner_openid AND n.epoch=t.epoch
    JOIN sessions s ON s.owner_openid=t.owner_openid JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.id=? AND t.id NOT LIKE 'acceptance-%' AND t.active=1 AND t.cancel_requested=0 AND t.error_code IS NOT NULL
      AND t.epoch=s.epoch AND s.kind='group' AND e.conversation_kind='group' AND e.target_id=s.target_id
      AND t.owner_openid='group:'||e.target_id AND e.event_key='group:'||e.target_id||':'||e.msg_id
      AND ((t.state='running' AND t.response_id GLOB 'resp_*' AND length(t.response_id) BETWEEN 6 AND 245
        AND t.response_id NOT GLOB '*[^A-Za-z0-9_-]*')
      OR (t.state='queued' AND t.response_id IS NULL AND EXISTS(SELECT 1 FROM memory_runs m
        WHERE m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch AND m.state='running'
          AND m.response_id GLOB 'resp_*' AND length(m.response_id) BETWEEN 6 AND 245
          AND m.response_id NOT GLOB '*[^A-Za-z0-9_-]*')))`, [taskId]);
}

async function scheduleGroupProgressWakeup(c, taskId, delayMs) {
  if (!await groupProgressWaiting(c, taskId)) return;
  const now = c.now();
  const token = c.uuid();
  const claimed = await first(c, `UPDATE task_notifications SET wakeup_claim_token=?,wakeup_claim_until=?
    WHERE task_id=? AND next_wakeup_at<=? AND wakeup_claim_until<=? RETURNING task_id`,
  [token, now + 30000, taskId, now, now]);
  if (!claimed) {
    if (await first(c, 'SELECT task_id FROM task_notifications WHERE task_id=? AND next_wakeup_at>?', [taskId, c.now()])) return;
    if (!await groupProgressWaiting(c, taskId)) return;
    throw new RemoteError('group_progress_wakeup_pending');
  }
  try {
    if (!c.env.AI_TASKS || typeof c.env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
    await c.env.AI_TASKS.send({ taskId }, { delaySeconds: Math.ceil(delayMs / 1000) });
    const saved = await first(c, `UPDATE task_notifications SET next_wakeup_at=?,wakeup_claim_until=0,wakeup_claim_token=NULL
      WHERE task_id=? AND wakeup_claim_token=? RETURNING task_id`, [now + delayMs, taskId, token]);
    if (!saved && await groupProgressWaiting(c, taskId)) throw new RemoteError('group_progress_wakeup_unconfirmed');
  } catch (error) {
    // A queue send may have succeeded despite losing its receipt. Keep the original
    // queue message retryable; a duplicate wakeup merges into the confirmed schedule.
    await run(c, `UPDATE task_notifications SET wakeup_claim_until=0,wakeup_claim_token=NULL
      WHERE task_id=? AND wakeup_claim_token=?`, [taskId, token]);
    throw error;
  }
}

async function normalTaskWait(c, taskId) {
  const native = await nativeTaskWait(c, taskId);
  if (native) return native;
  const contextWaiting = await first(c, `SELECT t.id,t.owner_openid,t.epoch,t.lease_token,t.next_run_at,NULL AS delivery_due,
      NULL AS delivery_id,NULL AS delivery_token FROM tasks t
    WHERE t.id=? AND ${contextIntakeAllowedSql('t')} AND t.error_code='context_classification_pending'
      AND t.lease_until<=? AND t.next_run_at BETWEEN t.updated_at AND t.updated_at+60000
    ${adminOnly(c.env) ? `UNION ALL SELECT t.id,t.owner_openid,t.epoch,t.lease_token,t.next_run_at,o.next_run_at,o.id,o.lease_token ${heldPrivateResults(c.env)}
      AND t.id=? AND o.lease_until<=?` : ''}`, [taskId, c.now(), ...(adminOnly(c.env) ? [taskId, c.now()] : [])]);
  if (contextWaiting?.delivery_due != null) {
    const due=Math.max(1,Math.ceil((contextWaiting.delivery_due-c.now())/1000));
    const retry=modelRouting(c.env)&&c.canSpend({d1:1,http:1,reserve:3})
      &&await wakeLatePrivateIntake(c,contextWaiting);
    return {id:taskId,delaySeconds:Math.min(due,retry?.delaySeconds??due)};
  }
  const blocker = contextWaiting && await contextClassificationBlocker(c, contextWaiting);
  if (blocker) {
    // The predecessor can have been persisted but never enqueued. Wake only
    // the oldest due blocker, preserving the original opener window and
    // the successor's own delayed wake. The engine still claims its lease.
    if (modelRouting(c.env)) {
      const now=c.now();
      const missed=await first(c,`SELECT id,created_at,input_text FROM tasks
        WHERE (id=? AND owner_openid=? AND epoch=? AND next_run_at<=? AND lease_until<=?)
          AND ${unstartedPrivateIntake(c.env)}
          AND EXISTS(SELECT 1 FROM tasks t
            WHERE (t.id=? AND t.owner_openid=tasks.owner_openid AND t.epoch=tasks.epoch)
              AND (t.lease_token IS ? AND t.lease_until<=? AND t.next_run_at=? AND t.error_code='context_classification_pending')
              AND ${taskScope(c.env,'t')} AND ${contextIntakeAllowedSql('t')})`,
      [blocker.id,contextWaiting.owner_openid,contextWaiting.epoch,now,now,
        taskId,contextWaiting.lease_token,now,contextWaiting.next_run_at]);
      if(missed){
        const win=privateOpenerWindowMs(missed.input_text)||PRIVATE_OPENER_MS;
        const delaySeconds=Math.max(0,Math.ceil((missed.created_at+win-now)/1000));
        if(delaySeconds)await c.env.AI_TASKS.send({taskId:missed.id},{delaySeconds});
        else await c.env.AI_TASKS.send({taskId:missed.id});
      }
    }
    return { id: taskId, delaySeconds: 60 };
  }
  const now = c.now();
  if (contextWaiting && adminOnly(c.env) && contextInputsEnabled(c.env)) {
    // The predecessor may have finished while this input still held its lease.
    // Recheck scope, the original wait and event order atomically before waking.
    const released = await first(c, `UPDATE tasks SET next_run_at=MIN(next_run_at,?)
      WHERE (id=? AND owner_openid=? AND epoch=? AND lease_token IS ? AND lease_until<=?)
        AND (error_code='context_classification_pending' AND next_run_at=?)
        AND ${taskScope(c.env,'tasks')} AND ${contextIntakeAllowedSql('tasks')}
        AND EXISTS(SELECT 1 FROM context_inputs i JOIN events e ON e.event_key=i.event_key
          WHERE i.intake_task_id=tasks.id AND i.event_key=tasks.event_key AND i.actor_openid=tasks.owner_openid
            AND NOT EXISTS(SELECT 1 FROM context_inputs older JOIN events oe ON oe.event_key=older.event_key
              JOIN tasks t ON t.id=older.intake_task_id
              WHERE older.owner_openid=tasks.owner_openid AND older.epoch=tasks.epoch AND oe.rowid<e.rowid
                AND older.state='captured' AND t.state='deciding' AND t.cancel_requested=0
                AND (older.actor_openid=i.actor_openid OR older.intake_task_id=i.reference_task_id)))
      RETURNING id`, [now, taskId, contextWaiting.owner_openid, contextWaiting.epoch,
        contextWaiting.lease_token, now, contextWaiting.next_run_at]);
    if (released) return { id: taskId, delaySeconds: 0 };
  }
  const deciding = await first(c, `SELECT t.id,t.next_run_at,EXISTS(SELECT 1 FROM model_events m
      WHERE m.task_id=p.task_id AND m.response_id=p.response_id AND m.processed_at IS NULL) AS pending_decision
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    JOIN proactive_runs p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
    WHERE t.id=? AND t.state='deciding' AND t.active=0 AND t.cancel_requested=0 AND t.error_code IS NULL
      AND ((s.epoch=t.epoch AND s.kind='group' AND s.proactive_enabled=1 AND s.halted=0
      AND e.conversation_kind='group' AND e.proactive=1 AND e.processed=1 AND e.target_id=s.target_id
      AND t.owner_openid='group:'||e.target_id AND e.event_key='group:'||e.target_id||':'||e.msg_id
      AND t.created_at=e.received_at AND t.created_at<e.reply_deadline) OR ${contextIntakeAllowedSql('t')})
      AND t.lease_until<=?
      AND p.state='running' AND p.error_code IS NULL AND p.response_id GLOB 'resp_*'
      AND length(p.response_id) BETWEEN 6 AND 245 AND p.response_id NOT GLOB '*[^A-Za-z0-9_-]*'`, [taskId, now]);
  if (deciding?.next_run_at > now) return deciding;
  if (deciding?.pending_decision) return { id: taskId, delaySeconds: 1 };
  if (!adminOnly(c.env) && await groupProgressWaiting(c, taskId)) {
    const tracked = await first(c, `SELECT id FROM tasks WHERE id=? AND error_code IS NULL AND lease_until<=? AND next_run_at>?`,
      [taskId, c.now(), c.now()]);
    if (tracked) return tracked;
  }
  return first(c, `SELECT t.id FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    WHERE t.id=? AND t.active=1 AND t.cancel_requested=0 AND t.state IN ('queued','running','delegating','rendering')
      AND s.epoch=t.epoch AND s.halted=0 AND t.lease_until<=? AND t.next_run_at>?
      AND ${admittedWorkSql('t')} AND (
        (t.error_code IS NULL AND (
          EXISTS(SELECT 1 FROM delegation_runs r JOIN delegation_rounds d ON d.id=r.round_id
            WHERE r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND d.state<>'completed'
              AND r.privacy='shared' AND r.state='running' AND r.error_code IS NULL
              AND r.response_id GLOB 'resp_*' AND length(r.response_id) BETWEEN 6 AND 245
              AND r.response_id NOT GLOB '*[^A-Za-z0-9_-]*')
          OR EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=t.id AND w.owner_openid=t.owner_openid
            AND w.epoch=t.epoch AND w.admitted=1 AND w.state IN ('bootstrapping','installing','ready','configuring','collecting','finishing'))))
        OR (t.error_code='private_agent_approval_required' AND s.id=1 AND s.kind='private'
          AND EXISTS(SELECT 1 FROM delegation_runs r WHERE r.task_id=t.id AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch
            AND r.privacy='private' AND r.state='awaiting_approval' AND r.approval_state='awaiting_approval'))
      )`, [taskId, c.now(), c.now()]);
}

// A later webhook can lose its wake while a reply is frozen in the engine
// or held before the QQ POST. Confirm the exact phase and lease again.
// Only the oldest captured input can make progress, even if others are due.
async function wakeLatePrivateIntake(c, record) {
  const now=c.now(),held=record.delivery_due!=null;
  const phase=held?`t.active=0 AND t.state='completed' AND w.state='finished'
    AND EXISTS(SELECT 1 FROM outbox o WHERE o.id=? AND o.lease_token=? AND o.next_run_at=?
      AND o.task_id=t.id AND o.owner_openid=t.owner_openid AND o.event_key=t.event_key
      AND o.state='pending' AND o.error_code='context_classification_pending' AND o.lease_until<=?
      AND ${outboxScope(c.env,'o')})`:
    `t.active=1 AND t.state='submitting' AND t.error_code='workspace_checkpoint_pending' AND w.state='finishing'`;
  const missed=await first(c,`WITH blocker AS (
    SELECT i.intake_task_id AS id,i.event_key,i.owner_openid,i.epoch
    FROM tasks t JOIN events anchor ON anchor.event_key=t.event_key AND anchor.owner_openid=t.owner_openid
    JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    -- Start just beyond this message, not at the beginning of the session.
    CROSS JOIN events e NOT INDEXED ON e.owner_openid=t.owner_openid AND e.rowid>anchor.rowid
    CROSS JOIN context_inputs i ON i.event_key=e.event_key AND i.owner_openid=t.owner_openid AND i.epoch=t.epoch
    WHERE (t.id=? AND t.lease_token=? AND t.lease_until=0 AND t.next_run_at=?) AND (${phase})
      AND (t.context_version=2 AND t.cancel_requested=0 AND t.response_id IS NULL) AND ${taskScope(c.env,'t')}
      AND (w.admitted=1 AND w.workspace_id IS NULL
        AND json_extract(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.transport')='qq-dialogue-v1')
      AND i.state='captured' AND i.actor_openid=t.owner_openid AND i.intake_task_id IS NOT NULL
    ORDER BY e.rowid LIMIT 1
  ) SELECT tasks.id,tasks.created_at,tasks.input_text FROM blocker JOIN tasks ON tasks.id=blocker.id AND tasks.event_key=blocker.event_key
    AND tasks.owner_openid=blocker.owner_openid AND tasks.epoch=blocker.epoch
    WHERE (tasks.lease_until<=? AND tasks.next_run_at<=? AND tasks.created_at<=?)
      AND ${unstartedPrivateIntake(c.env)}`,
  [record.id,record.lease_token,record.next_run_at,...(held?[record.delivery_id,record.delivery_token,record.delivery_due,now]:[]),
    now,now,held?now:now-PRIVATE_OPENER_MS]);
  if(!missed)return false;
  // Let the webhook and any live classifier go first. Recheck this parent
  // at the original opener deadline, not a minute later.
  const win=privateOpenerWindowMs(missed.input_text)||PRIVATE_OPENER_MS;
  if(missed.created_at+win>now)
    return {delaySeconds:Math.ceil((missed.created_at+win-now)/1000)};
  await c.env.AI_TASKS.send({taskId:missed.id});
  return {delaySeconds:Math.ceil(POLL_MS/1000)};
}

async function nativeTaskWait(c, taskId, dispatched, previousLease) {
  const record = await first(c, `SELECT t.*,w.workspace_id,w.turn_id,
      CASE WHEN json_valid(w.snapshot_json) THEN COALESCE(json_extract(w.snapshot_json,'$.contextVersion'),1) ELSE 1 END AS snapshot_version
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    WHERE (t.id=? AND t.active=1 AND t.cancel_requested=0 AND s.epoch=t.epoch AND s.halted=0 AND t.lease_until<=?)
      AND (t.error_code IN ('workspace_checkpoint_pending','workspace_action_pending','private_agent_approval_required')
        OR (t.error_code IS NULL AND t.context_version=2 AND t.state='running' AND t.next_run_at<=?
          AND w.state='running' AND w.admitted=1 AND EXISTS(
            SELECT 1 FROM workspace_events e JOIN workspace_roots r ON r.session_id=e.session_id AND r.id=w.workspace_id
            WHERE e.task_id=t.id AND e.processed_at IS NULL AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.project_id=w.project_id)))
      AND ((w.state IN ('preparing','prepared','bootstrapping','ready','running','collecting','finishing')
          AND (t.context_version<>1 OR t.state<>'rendering'))
        OR (w.state='finished' AND t.context_version=2 AND t.state='rendering' AND t.error_code='workspace_checkpoint_pending'
          AND EXISTS(SELECT 1 FROM math_render_runs mr WHERE (mr.task_id=t.id AND mr.owner_openid=t.owner_openid AND mr.epoch=t.epoch)
            AND (mr.parent_finalized_at IS NULL AND mr.state IN ('prepared','running','collecting','completed','failed','response_unknown','cancelled_unknown'))
            AND (json_valid(mr.source_result_json) AND json_extract(mr.source_result_json,'$.context.version')=2
              AND json_extract(mr.source_result_json,'$.context.worksetId')=t.context_workset_id))))
      AND (json_valid(w.snapshot_json) OR (w.state='preparing' AND w.snapshot_json IS NULL))
      AND (w.admitted=1 OR ${admittedWorkSql('t')} OR EXISTS(SELECT 1 FROM events e WHERE e.event_key=t.event_key
        AND e.owner_openid=t.owner_openid AND e.reply_deadline>?)
        OR (t.id LIKE 'acceptance-workspace-%' AND t.event_key='acceptance-workspace:'||t.id))
      AND (t.error_code IS NULL OR t.error_code<>'workspace_checkpoint_pending' OR t.next_run_at BETWEEN t.updated_at AND t.updated_at+2000
        OR (${adminOnly(c.env) && contextInputsEnabled(c.env) ? 1 : 0} AND t.context_version=2
          AND s.id=1 AND s.kind='private' AND w.admitted=1 AND w.state='running'
          AND t.next_run_at BETWEEN t.updated_at AND t.updated_at+30000 AND EXISTS(
            SELECT 1 FROM agent_context_input_receipts b JOIN workspace_roots r ON r.id=b.workspace_id
            JOIN agent_context_turns a ON a.session_id=r.session_id AND a.turn_id=b.turn_id AND a.task_id=b.task_id
            WHERE b.task_id=t.id AND b.workspace_id=w.workspace_id AND b.batch_key=w.submission_key AND b.turn_id=w.turn_id
              AND b.state='recorded' AND r.state='created' AND a.result_json IS NULL
              AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.project_id=w.project_id))
        OR (t.context_version=2 AND s.id=1 AND s.kind='private' AND w.admitted=1 AND w.state='ready'
          AND t.next_run_at BETWEEN t.updated_at AND t.updated_at+40000 AND EXISTS(
            SELECT 1 FROM agent_context_input_receipts b JOIN workspace_roots r ON r.id=b.workspace_id
            WHERE b.task_id=t.id AND b.workspace_id=w.workspace_id AND b.state='planned' AND b.from_cursor=0
              AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch AND r.project_id=w.project_id
              AND r.state='created' AND r.last_completed_task_id IS NULL AND t.updated_at>=b.created_at+15000)))
    UNION ALL
    SELECT t.*,NULL AS workspace_id,n.turn_id,1 AS snapshot_version
    FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
    JOIN math_render_runs m ON m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch
    JOIN math_render_native_runs n ON n.task_id=m.task_id AND n.owner_openid=m.owner_openid AND n.epoch=m.epoch AND n.project_id=m.project_id
    WHERE (t.id=? AND t.context_version=1 AND t.state='rendering' AND t.error_code='workspace_checkpoint_pending')
      AND (t.active=1 AND t.cancel_requested=0 AND s.epoch=t.epoch AND s.halted=0 AND t.lease_until<=?)
      AND (t.next_run_at BETWEEN t.updated_at AND t.updated_at+2000 AND m.parent_finalized_at IS NULL AND length(m.project_id)>0)
      AND m.response_id IS NULL
      AND ((m.source_backend='responses' AND m.source_response_id=t.response_id
          AND t.response_id GLOB 'resp_*' AND length(t.response_id) BETWEEN 6 AND 245 AND t.response_id NOT GLOB '*[^A-Za-z0-9_-]*')
        OR (m.source_backend='agents' AND m.source_response_id IS NULL AND EXISTS(
          SELECT 1 FROM workspace_task_runs source WHERE (source.task_id=t.id AND source.owner_openid=t.owner_openid AND source.epoch=t.epoch)
            AND (source.project_id=m.project_id AND source.state='finished' AND source.admitted=1)
            AND (json_valid(source.snapshot_json) AND COALESCE(json_extract(source.snapshot_json,'$.contextVersion'),1)=1)
            AND (json_valid(source.result_json) AND json_extract(source.result_json,'$.status')='completed'))))
      AND (json_valid(m.source_result_json) AND json_extract(m.source_result_json,'$.state')='completed'
        AND json_extract(m.source_result_json,'$.output')=t.output_text)
      AND (json_valid(n.create_json) AND n.create_json=m.render_request_json)
      AND (json_extract(n.create_json,'$.metadata.qq_math')=n.run_key AND json_extract(n.create_json,'$.metadata.source_sha256')=m.source_sha256)
      AND (length(m.source_sha256)=64 AND m.source_sha256 NOT GLOB '*[^a-f0-9]*'
        AND n.run_key GLOB 'math-*' AND length(n.run_key) BETWEEN 6 AND 256 AND n.run_key NOT GLOB '*[^A-Za-z0-9_-]*')
      AND (json_extract(n.create_json,'$.environment.type')='openai_hosted'
        AND instr(json_extract(n.create_json,'$.input[0].content[0].text'),'QQ_MATH_RENDER '||n.run_key||' '||m.source_sha256||char(10))=1)
      AND ((n.state='prepared' AND m.state='prepared' AND m.post_attempts=0 AND m.post_claim_token IS NULL
          AND n.session_id IS NULL AND n.environment_id IS NULL AND n.turn_id IS NULL)
        OR (m.post_attempts=1 AND length(m.post_claim_token)>0 AND (
          (n.state IN ('rejected','not_started') AND m.state='running' AND n.session_id IS NULL AND n.environment_id IS NULL AND n.turn_id IS NULL)
          OR ((length(n.session_id) BETWEEN 1 AND 256 AND n.session_id NOT GLOB '*[^A-Za-z0-9_-]*'
              AND length(n.environment_id) BETWEEN 1 AND 256 AND n.environment_id NOT GLOB '*[^A-Za-z0-9_-]*')
            AND ((n.state='running' AND m.state='running')
              OR (n.state IN ('collecting','failed','cancelled') AND m.state=n.state AND json_valid(n.turn_json)
                AND (json_extract(n.turn_json,'$.id')=n.turn_id AND json_extract(n.turn_json,'$.session_id')=n.session_id
                  AND json_type(n.turn_json,'$.subagent_id')='null'
                  AND json_extract(n.turn_json,'$.status')=CASE WHEN n.state='collecting' THEN 'completed' ELSE n.state END)))))))`,
  [taskId, c.now(), c.now(), c.now(), taskId, c.now()]);
  if (!record) return null;
  if ((record.context_version ?? 1) !== record.snapshot_version) return null;
  let acceptedReceipt = false, immediate = false, turnTimer = null;
  if (record.snapshot_version === 2) {
    const evidence = await first(c, `SELECT t.id,t.lease_token,t.next_run_at,EXISTS(SELECT 1 FROM agent_context_input_receipts r
        WHERE w.state='running' AND w.admitted=1 AND r.task_id=t.id AND r.workspace_id=w.workspace_id
          AND r.batch_key=w.submission_key AND r.batch_key=a.active_batch_key AND r.state='accepted') AS accepted_receipt,
        (SELECT r.turn_id FROM agent_context_input_receipts r JOIN workspace_roots root ON root.id=r.workspace_id
          JOIN agent_context_turns x ON x.session_id=root.session_id AND x.task_id=r.task_id AND x.turn_id=r.turn_id
          WHERE w.admitted=1 AND w.state='running' AND a.active_batch_key IS NULL AND r.task_id=t.id
            AND s.id=1 AND s.kind='private' AND t.state='running' AND t.error_code='workspace_checkpoint_pending'
            AND r.workspace_id=w.workspace_id AND r.batch_key=w.submission_key AND r.turn_id=w.turn_id
            AND root.owner_openid=t.owner_openid AND root.epoch=t.epoch AND root.project_id=w.project_id
            AND root.state='created' AND r.state='recorded' AND r.error_code IS NULL AND x.result_json IS NULL
            AND NOT EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=t.id AND m.processed_at IS NULL)
            AND NOT EXISTS(SELECT 1 FROM workspace_events e WHERE e.task_id=t.id AND e.processed_at IS NULL)) AS pending_turn,
        (w.admitted=1 AND w.state IN ('ready','finishing') AND a.active_batch_key IS NULL AND s.id=1 AND s.kind='private'
          AND t.state='running' AND t.lease_until=0 AND t.error_code='workspace_checkpoint_pending' AND t.next_run_at=t.updated_at
          AND NOT EXISTS(SELECT 1 FROM workspace_events e WHERE e.task_id=t.id AND e.processed_at IS NULL)) AS local_phase
      FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
      JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
      JOIN agent_context_runs a ON a.task_id=t.id AND a.workset_id=t.context_workset_id
      WHERE (t.id=? AND t.context_version=2 AND t.active=1 AND t.cancel_requested=0 AND s.epoch=t.epoch AND s.halted=0)
        AND (a.policy_version=2 AND json_valid(w.snapshot_json) AND json_extract(w.snapshot_json,'$.contextVersion')=2)`, [taskId]);
    if (!evidence) return null;
    acceptedReceipt = !!evidence.accepted_receipt;
    // Queue a fallback for the parent as well. The intake's own lease and
    // deadline checks remain authoritative if its original wake also arrives.
    if(modelRouting(c.env) && record.state==='submitting' && !record.workspace_id
      && dispatched?.status==='processed' && dispatched.taskId===taskId && dispatched.state==='submitting'
      && record.lease_token && record.lease_token!==previousLease && record.lease_token===evidence.lease_token
      && record.next_run_at===evidence.next_run_at && c.canSpend({d1:1,http:1,reserve:3})
      && await wakeLatePrivateIntake(c,record))
      return {id:taskId,delaySeconds:Math.ceil(POLL_MS/1000),executionCheckpoint:true};
    if (evidence.pending_turn && adminOnly(c.env) && contextInputsEnabled(c.env) && record.event_key.startsWith('c2c:')
      && record.lease_token && record.lease_token === evidence.lease_token
      && record.next_run_at === evidence.next_run_at && record.next_run_at > c.now())
      turnTimer = { turnId: evidence.pending_turn, due: record.next_run_at, lease: record.lease_token };
    // A stale checkpoint, an idle claim or a callback can also be due now.
    // Only the just-processed private task can request a zero-delay continuation.
    immediate = evidence.local_phase && adminOnly(c.env) && contextInputsEnabled(c.env) && record.event_key.startsWith('c2c:')
      && dispatched?.status === 'processed' && dispatched.taskId === taskId && dispatched.state === 'running'
      && record.lease_token && record.lease_token !== previousLease && record.lease_token === evidence.lease_token
      && dispatched.resumeSoon === true && record.next_run_at === record.updated_at && record.next_run_at <= c.now();
  }
  // The callback's own queue message may have arrived while the previous poll still held the lease.
  if (record.error_code === 'workspace_checkpoint_pending' || record.error_code === null) {
    const delaySeconds = immediate ? 0 : Math.max(1, Math.ceil((record.next_run_at - c.now()) / 1000));
    return { id: taskId, delaySeconds, executionCheckpoint: true, acceptedReceipt, turnTimer };
  }
  if (record.snapshot_version !== 2 || !record.workspace_id || !record.turn_id) return null;
  const action = await first(c, `SELECT f.call_key FROM agent_context_function_calls f
    JOIN workspace_roots r ON r.id=f.workspace_id AND r.session_id=f.session_id
    JOIN tasks t ON t.id=f.task_id AND t.owner_openid=r.owner_openid AND t.epoch=r.epoch
    WHERE (t.id=? AND f.workspace_id=? AND f.turn_id=? AND f.state='executing' AND f.result_json IS NULL)
      AND (t.active=1 AND t.cancel_requested=0 AND r.owner_openid=t.owner_openid AND r.epoch=t.epoch) LIMIT 1`,
  [taskId, record.workspace_id, record.turn_id]);
  if (!action) return null;
  if (record.error_code === 'private_agent_approval_required') {
    const approval = await first(c, `SELECT t.id FROM tasks t JOIN sessions s ON s.owner_openid=t.owner_openid
      WHERE (t.id=? AND s.id=1 AND s.kind='private') AND EXISTS(SELECT 1 FROM delegation_runs d
        WHERE d.task_id=t.id AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch AND d.call_id=?
          AND d.privacy='private' AND d.state='awaiting_approval' AND d.approval_state='awaiting_approval')`, [taskId, action.call_key]);
    if (!approval) return null;
  }
  return { id: taskId, delaySeconds: 60, executionCheckpoint: false };
}

// Exhaustion must never leave the one private chat slot occupied forever.
// A live lease gets to finish. A frozen answer gets one extra finalization
// wake without replaying the POST. An expired, permanently broken claim is
// fenced and released atomically before admitting the next waiting message.
async function exhaustedConversation(c,id,active,wake,options) {
  const row=await first(c,`SELECT t.id,t.owner_openid,t.epoch,t.event_key,t.lease_until,t.lease_token,t.state,
      CASE WHEN o.state IN ('pending','sending') THEN MAX(o.next_run_at,o.lease_until) ELSE 0 END AS receipt_due,
      w.state AS stage,m.recovery FROM tasks t JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.epoch=t.epoch
        AND m.owner_openid=t.owner_openid JOIN sessions s ON s.owner_openid=t.owner_openid AND s.kind='private' AND s.id=1
      LEFT JOIN workspace_task_runs w ON w.task_id=t.id
      LEFT JOIN outbox o ON t.active=0 AND o.id='reply:context:'||t.event_key AND o.task_id=t.id
        AND o.event_key=t.event_key AND o.owner_openid=t.owner_openid AND o.msg_seq=1
      WHERE t.id=? AND t.active=? AND t.context_version=2 AND t.response_id IS NULL AND w.workspace_id IS NULL AND t.event_key LIKE 'c2c:%'
        AND ((t.active=1 AND t.state IN ('queued','submitting','running'))
          OR (t.active=0 AND t.state='waiting' AND o.id IS NOT NULL AND w.task_id IS NULL
            AND s.epoch=t.epoch AND s.halted=0 AND t.cancel_requested=0 AND ${acceptedContextIntakeSql('t')}))`,[id,active]);
  if(!row)return false;
  // An accepted intake cannot activate until its receipt settles. Wait only for
  // the existing grant backoff or lease, even if it expired during dispatch.
  // The pump caps grant attempts and expires sending without a second POST.
  const now=c.now(),live=row.lease_until>now || row.receipt_due>wake;
  if(live || row.stage==='finishing' && !row.recovery){
    const due=Math.max(now,row.lease_until,row.receipt_due);
    const delaySeconds=live?Math.min(125,Math.ceil((due-now)/1000)+1):2;
    await c.env.AI_TASKS.send({taskId:id},{delaySeconds});
    if(!live)await run(c,'UPDATE qq_task_models_v1 SET recovery=1 WHERE task_id=?',[id]);
    return true;
  }
  const tag='closed-'+c.uuid(),notice='这轮回复中断了，没有重复提交。可以继续发下一条。';
  const [closed]=await c.db.batch([
    stmt(c,`UPDATE tasks SET state=CASE WHEN cancel_requested=1 OR NOT EXISTS(
          SELECT 1 FROM sessions s WHERE s.id=1 AND s.epoch=tasks.epoch AND s.owner_openid=tasks.owner_openid AND s.halted=0)
        THEN 'cancelled' ELSE 'failed' END,active=0,lease_until=0,lease_token=?,updated_at=?,error_code='dialogue_interrupted',
        settled=CASE WHEN reserved_micros=0 THEN 1 ELSE settled END
      WHERE id=? AND owner_openid=? AND epoch=? AND active=? AND state=? AND lease_token IS ? AND lease_until<=?
        AND context_version=2 AND response_id IS NULL AND NOT EXISTS(
          SELECT 1 FROM outbox o WHERE o.task_id=tasks.id AND NOT (
            o.id='reply:context:'||tasks.event_key AND o.event_key=tasks.event_key AND o.owner_openid=tasks.owner_openid
            AND o.msg_seq=1 AND o.state IN ('sent','unknown','failed','cancelled','expired')))
      RETURNING id`,[tag,now,id,row.owner_openid,row.epoch,active,row.state,row.lease_token,now]),
    stmt(c,`INSERT OR IGNORE INTO outbox(id,event_key,owner_openid,msg_id,msg_seq,content,next_run_at,deadline)
      SELECT 'reply:interrupted:'||e.event_key,e.event_key,e.owner_openid,e.msg_id,
        1+EXISTS(SELECT 1 FROM outbox o WHERE o.id='reply:context:'||e.event_key AND o.task_id=t.id),?,?,e.reply_deadline
      FROM events e JOIN tasks t ON t.event_key=e.event_key AND t.owner_openid=e.owner_openid
      WHERE t.id=? AND t.lease_token=? AND t.state='failed' AND e.processed=1 AND e.proactive=0
        AND e.target_id=e.owner_openid AND e.actor_openid=e.owner_openid AND e.conversation_kind='private'
        AND e.reply_deadline>?`,[notice,now,id,tag,now]),
  ]);
  if(!closed?.results?.length)return false;
  console.log(JSON.stringify({code:'private_queue_slot_released'}));
  const next=await activateNextTask(c,row.owner_openid);
  if(next)await c.env.AI_TASKS.send({taskId:next.id});
  await queueContextDependents(c,id,next?.id);
  if(c.canSpend({d1:10,http:2,reserve:2}))await pump(c.env,{...options,reportReply:'reply:interrupted:'+row.event_key});
  return true;
}

export async function consumeTasks(batch, env, options = {}) {
  if (maintenanceEnabled(env)) {
    // Discard wakeups, not tasks. Resuming requires an explicit operator action.
    for (const message of batch.messages) message.ack();
    return;
  }
  options = { ...options, invocationBudget: options.invocationBudget || createInvocationBudget() };
  for (const message of batch.messages) {
    const body = message.body;
    if (!body || Array.isArray(body) || Object.keys(body).length !== 1
      || typeof body.taskId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(body.taskId)) {
      console.log(JSON.stringify({ code: 'invalid_task_queue_message' }));
      message.ack();
      continue;
    }
    // Leave a later batch item on the queue when this physical invocation no longer
    // has room for a complete handoff, including its final persistence and ACK.
    if (options.invocationBudget.d1 + options.invocationBudget.http > 10) {
      message.retry({ delaySeconds: 1 });
      continue;
    }
    let ready = false, processed = false;
    const continuation = {};
    const clock=options.now||Date.now,wake=clock(),startCalls=options.invocationBudget.d1,startMs=options.invocationBudget.d1Ms||0;
    const enqueued=message.timestamp instanceof Date?message.timestamp.valueOf():null;
    try {
      ready = await processQueuedTask(body.taskId, env, { ...options, queueContinuation: continuation }); processed = true;
      if (!adminOnly(env) && ready && await groupProgressWaiting(context(env, options), body.taskId)) {
        await scheduleGroupProgressWakeup(context(env, options), body.taskId, GROUP_PROGRESS_INTERVAL_MS);
      }
    } catch { ready = false; processed = false; console.log(JSON.stringify({ code: 'task_queue_attempt_failed' })); }
    const budget=options.invocationBudget;
    console.log(JSON.stringify({code:'qq_queue_timing',ready,processed,held:!!continuation.held,burstMs:continuation.burstMs||0,
      waitMs:Number.isSafeInteger(enqueued)&&enqueued<=wake?wake-enqueued:null,runMs:clock()-wake,
      d1Calls:budget.d1-startCalls,d1Ms:(budget.d1Ms||0)-startMs}));
    const finishWake=async()=>{
      if(continuation.held&&typeof options.released==='function'&&typeof options.waitBurst==='function'){
        try{options.released(await advanceIntake(body.taskId,env,options,true));}
        catch{console.log(JSON.stringify({code:'qq_admission_deferred',origin:'held'}));}
      }
      message.ack();
    };
    if (!ready && processed) {
      try {
        const waiting = continuation.delaySeconds !== undefined ? continuation : await normalTaskWait(context(env, options), body.taskId);
        if (waiting) {
          // A successful poll/collection step is progress, not a failed delivery attempt.
          // Confirm the next wakeup before acknowledging; duplicate wakeups remain lease-safe.
          if (!adminOnly(env) && waiting.delaySeconds !== 1 && await groupProgressWaiting(context(env, options), body.taskId)) {
            await scheduleGroupProgressWakeup(context(env, options), body.taskId, POLL_MS);
          } else {
            if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
            if (waiting.delaySeconds === 0) await env.AI_TASKS.send({ taskId: body.taskId });
            else await env.AI_TASKS.send({ taskId: body.taskId }, { delaySeconds: waiting.delaySeconds ?? Math.ceil(POLL_MS / 1000) });
          }
          await finishWake();
          continue;
        }
      } catch {
        console.log(JSON.stringify({ code: 'task_queue_wakeup_failed' }));
        if(continuation.grantRetry){
          // The sixth delivery has no normal Queue retries left. Repeat
          // only this same delayed wake, never the grant or message POST.
          if(Number.isInteger(message.attempts)&&message.attempts>=6){
            await env.AI_TASKS.send({taskId:body.taskId},{delaySeconds:continuation.delaySeconds});
            message.ack();
            continue;
          }
          message.retry({delaySeconds:continuation.delaySeconds});
          continue;
        }
      }
    }
    if (ready) await finishWake();
    else if (Number.isInteger(message.attempts) && message.attempts >= 6) {
      const c = context(env, options);
      const task = await first(c, 'SELECT owner_openid,state,active,error_code FROM tasks WHERE id=?', [body.taskId]);
      let exhausted;
      if((task?.active || task?.state==='waiting') && modelRouting(env)
        && await exhaustedConversation(c,body.taskId,task.active,wake,options)){
        message.ack();
        continue;
      }
      if (task?.state === 'deciding' && task.active === 0) {
        await c.db.batch([
          stmt(c, `UPDATE proactive_runs SET state='interrupted',error_code=COALESCE(error_code,
            (SELECT error_code FROM tasks WHERE id=?),'queue_delivery_exhausted'),updated_at=?
            WHERE task_id=? AND state IN ('prepared','submitting','running') AND accepted_at IS NULL
              AND EXISTS(SELECT 1 FROM tasks WHERE id=proactive_runs.task_id AND state='deciding' AND active=0)`,
          [body.taskId, c.now(), body.taskId]),
          stmt(c, `UPDATE tasks SET state='intake_interrupted',active=0,error_code=?,updated_at=?,lease_until=0
            WHERE id=? AND state='deciding' AND active=0`,
          [groupIntakeInputError(task) || 'queue_delivery_exhausted', c.now(), body.taskId]),
          stmt(c, `UPDATE context_inputs SET state='interrupted',classified_at=? WHERE intake_task_id=? AND state='captured'
            AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=context_inputs.intake_task_id AND t.state='intake_interrupted' AND t.context_version=2)`,
          [c.now(), body.taskId]),
        ]);
        exhausted = await first(c, "SELECT id FROM tasks WHERE id=? AND state='intake_interrupted'", [body.taskId]);
        const next = await activateNextTask(c, task.owner_openid);
        if (next) {
          try {
            if (!env.AI_TASKS || typeof env.AI_TASKS.send !== 'function') throw new RemoteError('queue_unconfigured');
            await env.AI_TASKS.send({ taskId: next.id });
          } catch {
            await run(c, "UPDATE tasks SET error_code='queue_delivery_exhausted' WHERE id=? AND state='queued' AND active=1", [next.id]);
            console.log(JSON.stringify({ code: 'task_queue_wakeup_failed' }));
          }
        }
        try { await queueContextDependents(c, body.taskId, next?.id); }
        catch {
          console.log(JSON.stringify({ code: 'context_dependents_wakeup_failed' }));
          message.retry({ delaySeconds: 60 });
          continue;
        }
      } else exhausted = await first(c, `UPDATE tasks SET error_code='queue_delivery_exhausted',updated_at=?
        WHERE id=? AND active=1 AND state IN ('queued','submitting','running','delegating','rendering') RETURNING id`, [c.now(), body.taskId]);
      if (exhausted) console.log(JSON.stringify({ code: 'task_queue_retry_exhausted' }));
      message.ack();
    } else message.retry({ delaySeconds: 60 });
  }
}

export async function runPrivateSubjectTick(env, ctx, options = {}) {
  if (maintenanceEnabled(env) || !env?.DB || !modelRouting(env)) return { status: 'skipped', d1Only: true };
  const c = context(env, { ...options, invocationBudget: options.invocationBudget || createInvocationBudget() });
  const sendQQActiveMessage = async (owner, content, authorize) => {
    if (typeof owner!=='string' || !/^[A-Za-z0-9_-]{1,128}$/.test(owner) || !publicLine(content) || typeof authorize!=='function')
      return {ok:false,errorCode:'invalid_proactive_payload'};
    let grant;
    try { ({grant}=await qqGrant(c)); }
    catch { return {ok:false,errorCode:'qq_token_failed'}; }
    const post={kind:'qq_message',attempted:false};
    try {
      // Fetching the access token may take several seconds. Only a fresh,
      // successful final check may cross the network delivery boundary.
      if (!await authorize(c.now()) || maintenanceEnabled(env)) return {ok:false,cancelled:true};
      const result=await fetchJson(c,QQ+'/v2/users/'+encodeURIComponent(owner)+'/messages',{
        method:'POST',headers:{Authorization:'QQBot '+grant.token,'Content-Type':'application/json'},
        body:JSON.stringify({content,msg_type:0})
      },'qq',post);
      if (!confirmedQQMessage(result)) {
        releaseGrant(c,grant);
        return {ok:false,unknown:true};
      }
      return {ok:true,id:result.id,reference_id:validDeliveryId(result.ext_info?.ref_idx)?result.ext_info.ref_idx:null};
    } catch (e) {
      releaseGrant(c,grant);
      if (!post.attempted) return {ok:false,cancelled:true};
      if (qqFailureState(e.code||'',e.status)==='unknown') return {ok:false,unknown:true};
      return {ok:false,quotaBlocked:e.status===429,errorCode:'qq_rejected'};
    }
  };
  const callLLM = env.AI_ENGINE && typeof env.AI_ENGINE.fetch === 'function'
    ? async (opts) => {
        // The remote clock starts only after the binding hop. Leave enough
        // time for its JSON reply, then for local bookkeeping and release.
        const remaining = Math.floor(c.deadline - c.now());
        const timeoutMs = Math.min(subjectTimeoutCap(opts), Math.max(5_000, Number(opts?.timeoutMs) || 22_000), remaining - 4_000);
        if (timeoutMs < 5_000) throw new Error('subject_engine_deadline');
        const resp = await env.AI_ENGINE.fetch('https://engine.internal/subject-llm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({...opts, timeoutMs}),
          signal: AbortSignal.timeout(timeoutMs + 2_500)
        });
        const data = await resp.json();
        if (!resp.ok || !data?.ok) {
          const known = ['provider_unavailable','provider_timeout','provider_rejected',
            'provider_rate_limit','provider_failed','provider_envelope'];
          const failure=new Error(known.includes(data?.error) ? data.error : 'subject_engine_failed');
          if(resp.status===502&&known.includes(data?.error)&&Number.isInteger(data.httpStatus)
             &&data.httpStatus>=400&&data.httpStatus<=599)failure.httpStatus=data.httpStatus;
          throw failure;
        }
        return { content: data.content || '', provider: data.provider, astraMicros: data.astraMicros || 0,
          ...(data.incomplete ? { incomplete: data.incomplete === 'truncated' ? 'truncated' : 'interrupted' } : {}) };
      }
    : undefined;
  const loadLimits = async (owner, epoch, now, maxOrder) => {
    try {
      const row = await withdrawal({ ...c, modelMode: true }, { owner_openid: owner, epoch },
        { received_at: now, event_order: maxOrder }).first();
      return latestLimits(row, now, maxOrder) || { withhold: Number.MAX_SAFE_INTEGER, relationship: null, suppressed: new Set() };
    } catch {
      return { withhold: Number.MAX_SAFE_INTEGER, relationship: null, suppressed: new Set() };
    }
  };
  const summary = await runSubjectAutonomousTick(env, {
    now: c.now(), clock: c.now,
    resume:options.resume,
    sendQQActiveMessage:options.resume?undefined:sendQQActiveMessage,
    callLLM,
    loadLimits,
    validatePublic: publicLine
  });
  console.log(JSON.stringify({ code: 'qq_subject_tick', ...summary }));
  return summary;
}

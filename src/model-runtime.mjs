import {confirmedBridge} from './nihilux-resume.mjs';
import {beginParticipant} from './nihilux-subject.mjs';
import {armReadings,beginReadings} from './qq-explore.mjs';
import {matchSystem} from './nihilux-experience.mjs';
import {memoryMatchSystem} from './nihilux-meaning.mjs';
import {jointMatchSystem} from './nihilux-turn.mjs';
import {isEventPlan} from './turn-frame.mjs';
import {describe,discover} from './qq-choice.mjs';
import { choiceSql, enabled as modelRouting, chooseProvider, speechText, hasDeepSeek, DEEPSEEK_MODEL } from './qq-models.mjs';
import { Buffer } from 'node:buffer';
import { processingScope, taskAllowed } from './admin-scope.mjs';
import { readTurn } from './qq-boundaries.mjs';
import { MODEL, QQ_SERVICE_TIER, tierMultiplier, astraTokenMicros, MONTHLY_LIMIT, MAX_INPUT_TOKENS, LEASE_MS, POLL_MS, singaporeMonth, textLimit, context, stmt, rows, first, run, RemoteError, fetchJson, budgetEnforced, admittedWorkSql, maintenanceEnabled } from './state.mjs';
import { PAGE_SIZE, userFacingError, appendSourceLinks, WRITING_RULES, MATH_DISPLAY_RULES, MAIN_RETRIEVAL_RULES } from './chat-format.mjs';
import { loadTaskChatContext, chatContextMessage } from './chat-context.mjs';
import { answerStatements } from './delivery.mjs';
import { prepareInputFiles, collectOutputFiles } from './model-files.mjs';
import { answerMessages, executionTrace } from './model-tools.mjs';
import { taskReasoningEffort } from './reasoning.mjs';
import { lifeMode } from './qq-life.mjs';
import { chatHistoryHashes, materialHistoryHashes, speakerReceipts, browseReceipts, BROWSE_2763, BROWSE_2762, BROWSE_2760, BROWSE_2719, BROWSE_2738, DIRECT_TRANSPORT, UNIFIED_SPEAKER_2763, UNIFIED_SPEAKER_2762, UNIFIED_SPEAKER_2761, REPLY_HASH, REPLY_2754, TEXT_REPLY_2754, REPLY_2738, TEXT_REPLY_HASH, TEXT_REPLY_2739 } from './qq-life-wire.mjs';
import { referencedRunSql, registerReferencedTurn } from './nihilux-referenced-turn.mjs';
import {keepContactWindow} from './nihilux-context.mjs';
import { registerOpening, registerStorySource, advanceDialogue, prepareDialogue, focusScene, focusQuote, pairSpokenMoves, routingPrefix, recentDialogue, transcriptLimit, SHORT_TURNS, CONTINUATION_LIMIT, loadPostCaptureCommittedReply } from './qq-dialogue.mjs';
import { spokenSubject } from './nihilux-actor.mjs';
import { registerWorkspaceSkills, workspaceSkillReferences } from './workspace-skill-registry.mjs';
import { BUDGET_TOTAL_SQL, loadMemoryContext, memoryMessage, planMemoryUpdate } from './memory.mjs';
import { advanceMemoryRun, beginMemoryRun } from './memory-model.mjs';
import { DELEGATE_TOOL, NATIVE_DELEGATE_TOOL, NATIVE_ROUTINE_MODEL, DELEGATION_INSTRUCTIONS, SHARED_MODEL, advanceDelegation, beginDelegation, delegationAggregate, delegationFileResponse, delegationResponseTask, invokeNativeDelegation, reconcileNativeDelegation } from './delegation.mjs';
import { advanceWorkspaceTask, workspaceTaskRun, acceptWorkspaceEvent } from './workspace-runtime.mjs';
import { MAX_BOOTSTRAP_BYTES, QQ_MAIN_ROLE } from './agent-context-runtime.mjs';
import { NIHILUX_NAME } from './nihilux.mjs';
import { isFaceMarker } from './qq-voice.mjs';
import { mediaHistory } from './qq-history38.mjs';
import { COMPACT_CJK_FONT, registerWorkspaceFont, selectWorkspaceCjkFont } from './workspace-font.mjs';
import { advanceProactive } from './proactive.mjs';
import { acceptSpokenInput } from './qq-spoken.mjs';
import { beginMathRender, advanceMathRender, reconcileMathSourceAccounting } from './math-render.mjs';
import { acceptNativeMathEvent } from './math-render-native.mjs';
import { taskInputBundle, taskInputFence, claimNativeInputBatch, markNativeInputSubmitted, acknowledgeNativeInput, publicationGuard, publicationState, completedVoice, contextIntakeAllowedSql } from './context-inputs.mjs';
import { getContextTools, buildContextIndex, invokeContextTool } from './context-memory.mjs';
import { prepareContextArtifact } from './context-files.mjs';

const TOOL_RESERVE = 20_000_000;
const MAX_REQUEST_BYTES = 1536 * 1024;
const OPENAI = 'https://api.openai.com/v1';
const INSTRUCTIONS = QQ_MAIN_ROLE
  + '不主动介绍底层模型或供应商，不虚构开发公司。直接回答实质问题，保留对话上下文，区分已证实事实、推断和不确定性。适合QQ纯文本阅读：用短段落和清楚列表，少用大表格；代码用围栏保留复制语义。不要每轮自报型号、工具名、预算、任务编号或进度模板。\n'
  + '优先处理当前问题，仅在相关时使用历史对话和最近附件。普通问候或新问题不反复提旧文件、验证码或其他私密内容；不要仅因有附件或工具可用就读取、计算或调用工具。\n'
  + '日常对话先直接回应重点，优先使用一两段自然表达；用户要求分析、步骤或详细说明时再展开。不要把每次聊天写成报告，不重复前言、分节结论和来源清单；普通文件名、模型名和数字不加反引号。服务补充的历史命令回复是机器人已经发过的内容，不要误称为用户刚贴来的材料。\n'
  + WRITING_RULES + '\n'
  + MATH_DISPLAY_RULES + '\n'
  + '根据本轮实际提供的工具判断能力，不要因为历史回复曾说不能联网、读文件或运行代码，就否认当前已有工具。用户不需要切换模式或记住命令：涉及今天、最新、当前价格、新闻、政策、日程、版本或其他时效与不确定事实，且本轮允许联网时，主动用web_search核实；用户明确要求本次不联网时必须遵守。简单闲聊、改写、翻译或已经有充分资料的问题直接回答，不为展示能力而强行调用工具。\n'
  + '精确计算、数据分析、验证代码和生成文件时使用实际提供的云端shell，可按需运行Python、Node和文档工具。需要检索再计算时，先用web_search获取可靠资料，再在沙箱计算。沙箱网络关闭，不要在代码里联网、使用代理或安装网络包，不执行用户电脑上的命令。文档、表格和设计任务先读取对应的已挂载技能，优先用已有依赖；检查数值、文件结构和渲染输出，未实际查看图像时不要声称完成视觉检查。工具次数有限，合理合并步骤，为验证保留次数。只有真实工具结果支持时才声称执行或检索过；搜索失败就说明缺口，不伪造已核实资料，并保留实际来源。\n'
  + '调研并交付报告时，先明确年份、适用范围与关键问题，优先核查官方和一手资料；报告保留完整可追溯来源、重要日期、已证实事实和未核实缺口，不把不确定数字补成事实。判断条件是否强制时，必须连同上级标题、适用对象、例外和时间条件核对；保留“优先”“原则上”“可”等限定，不能把孤立句子或优先条件改写成硬性门槛。子任务即使失败，主助手也须自行补证并完成能交付的成果，如实说明覆盖范围。用户要求PDF或其他文件时，必须用工具实际生成和验证文件；不要以计划、纯聊天正文或不存在的文件名代替。\n'
  + '报告围绕读者要解决的问题组织，避免重复解释研究过程；正文通常12pt、表格11pt，连续合理排版，不用大面积空白拉长篇幅。阅读效果也须验收，不能以文件存在、页数多或来源条目多代替可用的内容。\n'
  + MAIN_RETRIEVAL_RULES
  + '输入或附件不足以确定关键条件时，只询问必要问题，不编造缺失数据。\n'
  + '实际生成文件后，在最终输出提供指向真实文件的sandbox:下载链接以形成原生文件引用，服务会转换为QQ附件并隐藏内部路径；仅写文件名不能交付附件。其余正文简述文件名和必要结论，不展示容器内部路径。生成数据文件时检查列结构和计算结果，CSV各行列数一致，面向Excel的中文CSV使用UTF-8 BOM。不要声称拥有本服务未提供的电脑控制或外部操作权限。';

async function modelFetch(c, url, init = {}, receipt = null) {
  try { return await fetchJson(c, url, init, 'openai', receipt); }
  catch (error) {
    if (error.status >= 300 && error.status <= 599) {
      const phase = url.endsWith('/input_tokens') ? 'count' : url.endsWith('/cancel') ? 'cancel'
        : init.method === 'POST' ? 'create' : 'get';
      console.log(JSON.stringify({ code: 'openai_request_rejected', status: error.status,
        error_code: error.code, phase, ...(error.requestId ? { request_id: error.requestId } : {}),
        ...(c.debugProviderErrors === true && error.providerMessage ? { diagnostic: error.providerMessage } : {}),
        ...(error.cfRay ? { cf_ray: error.cfRay } : {}) }));
    }
    throw error;
  }
}

const RESPONSE_EVENTS = new Set(['response.completed', 'response.failed', 'response.cancelled', 'response.incomplete']);

export async function acceptModelEvent(event, webhookId, env, options = {}) {
  if (maintenanceEnabled(env)) return null;
  if (event?.type?.startsWith('agent.session.')) {
    const c = context(env, options);
    return await acceptNativeMathEvent(c, event, webhookId) || acceptWorkspaceEvent(c, event, webhookId);
  }
  if (!RESPONSE_EVENTS.has(event.type)) return null;
  if (typeof event.id !== 'string' || event.id.length > 256
    || typeof event.data?.id !== 'string' || !/^resp_[A-Za-z0-9_-]{1,240}$/.test(event.data.id)) {
    throw new Error('invalid_model_event');
  }
  if (!env.DB) throw new Error('database_unconfigured');
  const c = context(env, options);
  const task = await first(c, `SELECT id FROM tasks WHERE response_id=?
    UNION ALL SELECT task_id AS id FROM memory_runs WHERE response_id=?
    UNION ALL SELECT task_id AS id FROM proactive_runs WHERE response_id=?
    UNION ALL SELECT task_id AS id FROM math_render_runs WHERE response_id=? LIMIT 1`, [event.data.id, event.data.id, event.data.id, event.data.id])
    || await delegationResponseTask(c, event.data.id);
  // A project webhook can also report a synchronous direct response. Its
  // verified result is local already. Only acknowledge an exact scoped receipt,
  // never wake a classifying parent or start a duplicate generation for it.
  if (!task && env.OPENAI_PROJECT_ID) {
    const done = await first(c, `SELECT z.task_id FROM workspace_task_runs z
      JOIN tasks t ON t.id=z.task_id AND t.owner_openid=z.owner_openid AND t.epoch=z.epoch
      WHERE z.project_id=? AND z.workspace_id IS NULL AND z.admitted=1 AND z.state IN ('finishing','finished')
        AND t.context_version=2 AND t.event_key LIKE 'c2c:%'
        AND json_extract(${transcriptSnapshot},'$.transport')=?
        AND CASE json_type(${transcriptSnapshot},'$.settings.webSearch')
          WHEN 'true' THEN ${transcriptProfileSql.web}
          WHEN 'false' THEN ${transcriptProfileSql.chat} END
        AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(z.result_json) THEN z.result_json END,'$.dialogueAttempts') a
          WHERE a.type='object' AND json_extract(a.value,'$.id')=?) LIMIT 1`,
      [env.OPENAI_PROJECT_ID, DIRECT_TRANSPORT, event.data.id]);
    if (done) return {taskId:done.task_id,done:true};
  }
  // The completion can race persistence of the create response. Never ACK an unmatched event.
  if (!task) throw new Error('model_response_not_ready');
  if (!await taskAllowed(c,task.id)) return null;
  await c.db.batch([
    stmt(c, `INSERT OR IGNORE INTO model_events
      (webhook_id,event_id,event_type,response_id,task_id,received_at) VALUES (?,?,?,?,?,?)`,
    [webhookId, event.id, event.type, event.data.id, task.id, c.now()]),
    stmt(c, `UPDATE tasks SET next_run_at=?,state=CASE WHEN state IN ('response_unknown','cancelled_unknown')
        AND NOT EXISTS(SELECT 1 FROM delegation_runs d WHERE d.task_id=tasks.id) THEN 'running' ELSE state END
      WHERE id=? AND (active=1 OR state IN ('response_unknown','cancelled_unknown')
        OR EXISTS(SELECT 1 FROM memory_runs r WHERE r.task_id=tasks.id AND r.response_id=?)
        OR EXISTS(SELECT 1 FROM delegation_runs r WHERE r.task_id=tasks.id AND r.response_id=?)
        OR EXISTS(SELECT 1 FROM proactive_runs r WHERE r.task_id=tasks.id AND r.response_id=?)
        OR EXISTS(SELECT 1 FROM math_render_runs r WHERE r.task_id=tasks.id AND r.response_id=?))
      AND EXISTS(SELECT 1 FROM model_events WHERE webhook_id=? AND response_id=? AND processed_at IS NULL)`,
    [c.now(), task.id, event.data.id, event.data.id, event.data.id, event.data.id, webhookId, event.data.id]),
  ]);
  const saved = await first(c, 'SELECT * FROM model_events WHERE webhook_id=?', [webhookId]);
  if (saved.response_id !== event.data.id || saved.event_id !== event.id || saved.event_type !== event.type) {
    throw new Error('model_event_conflict');
  }
  return { taskId: task.id, done: saved.processed_at !== null };
}

function openaiHeaders(env) {
  if (!env.OPENAI_API_KEY) throw new RemoteError('openai_unconfigured');
  return { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json',
    ...(env.OPENAI_ORG_ID ? { 'OpenAI-Organization': env.OPENAI_ORG_ID } : {}),
    ...(env.OPENAI_PROJECT_ID ? { 'OpenAI-Project': env.OPENAI_PROJECT_ID } : {}) };
}

async function requestSnapshot(c, task) {
  if (task.request_json) return JSON.parse(task.request_json);
  const chat = await loadTaskChatContext(c, task);
  const history = await loadMemoryContext(c, task);
  c.memoryContext = history;
  const files = await c.prepareInputFiles(c, task, openaiHeaders(c.env), chat);
  c.preparedFiles = files;
  c.chatContext = chat;
  const skills = workspaceSkillReferences(c.env);
  const remembered = memoryMessage(history.memory);
  const incoming = await first(c, 'SELECT conversation_kind,actor_openid,proactive FROM events WHERE event_key=? AND owner_openid=?',
    [task.event_key, task.owner_openid]);
  const group = incoming?.conversation_kind === 'group';
  const input = [...(remembered ? [remembered] : []), ...history.turns.flatMap(x => [
    { role: 'user', content: group && x.actor_openid ? `[群成员 ${x.actor_openid}]\n${x.input_text}` : x.input_text },
    { role: 'assistant', content: x.output_text },
  ])];
  const chatEvidence = chatContextMessage(chat);
  if (chatEvidence) input.push(chatEvidence);
  const currentText = group && incoming.actor_openid ? `[群成员 ${incoming.actor_openid}]\n${task.input_text}` : task.input_text;
  input.push({ role: 'user', content: files.content.length
    ? [{ type: 'input_text', text: currentText }, ...files.content] : currentText });
  let managedFont = null;
  if (c.env.WORKSPACE_CJK_FONT_FILE_ID !== undefined && (files.fileIds.length || requestsFileWork(task.input_text)
    || /公式|推导|积分|微分|方程|矩阵|分式|根号|上下标|数学|\\(?:frac|sqrt|int|sum|begin)\b/i.test(task.input_text))) {
    if (!/^file[-_][A-Za-z0-9_-]{1,240}$/.test(c.env.WORKSPACE_CJK_FONT_FILE_ID || '')) throw new RemoteError('workspace_font_configuration_invalid');
    managedFont = selectWorkspaceCjkFont(c.env.WORKSPACE_CJK_FONT_ASSET);
  }
  const shellFiles = [...new Set([...files.fileIds, ...(managedFont ? [c.env.WORKSPACE_CJK_FONT_FILE_ID] : [])])];
  const fontInstructions = managedFont ? `\nShell已配备常备中文字体文件${managedFont.filename}，它是工具依赖，不是用户附件，不要分析或反复介绍该文件。需要生成中文文件时先在实际挂载目录定位字体，核对${managedFont.bytes}字节及SHA256=${managedFont.sha256}，再注册使用；不要猜挂载路径。`
    + (managedFont === COMPACT_CJK_FONT
      ? '这是中文补充字体，不含ASCII字母和数字且不是完整Unicode覆盖；ReportLab必须对拉丁字母、数字及未覆盖标点显式分段使用已有Helvetica或已验证的其他字体，不能把所有文字交给该字体。逐字符检查实际覆盖；最终PDF渲染为PNG后实际看图，确认中文、日期、数字和标点可读且无缺字框，不手绘或编造缺失字形。'
      : '使用真实字体排版，不手工拼画汉字或编造临时字形；最终PDF渲染后实际检查缺字、重叠和截断。')
    + '不要把字体二进制当作用户成果交付。' : '';
  const codeTool = { type: 'shell', environment: { type: 'container_auto', memory_limit: '1g',
    network_policy: { type: 'disabled' }, ...(skills.length ? { skills } : {}),
    ...(shellFiles.length ? { file_ids: shellFiles } : {}) } };
  const date = new Date(c.now() + 8 * 3600_000).toISOString().slice(0, 10);
  const effort = await taskReasoningEffort(c, task);
  const body = { model: MODEL, reasoning: { effort }, background: true, store: true,
    service_tier: QQ_SERVICE_TIER, prompt_cache_options: { ttl: '30m' },
    instructions: `${INSTRUCTIONS}${DELEGATION_INSTRUCTIONS}\n当前日期（Asia/Singapore）：${date}。`
      + `\n服务已确认的运行配置：本轮实际模型为${MODEL}，本任务思考档位为${effort}，通过OpenAI API运行。用户明确追问技术型号或思考档位时据此如实回答，不声称无法确认。`
      + `共享子代理的配置型号是${SHARED_MODEL}，私有子代理的配置型号是${MODEL}，均继承本任务冻结的思考档位。当前应用金额与共享计数拦截${budgetEnforced(c.env) ? '启用' : '关闭'}；你无法读取平台实时余额、赠额或剩余限流额度，不编造具体剩余金额，也不把应用设置当作平台免费承诺。`
      + '当前会话支持滚动记忆：服务提供本会话已保存摘要和近期完整问答，较长历史会整理后继续使用；不能保证逐字、永久或完全无损记忆。私聊与群聊及不同会话的数据彼此隔离，新对话不带入旧会话记忆。仅根据本轮实际提供的上下文回答记得什么，不编造未提供的细节。'
      + fontInstructions
      + '\nQQ聊天正文用简洁自然的中文，不使用Markdown标题、加粗或普通网页链接语法；确有必要时给出一到三个可读的主要来源。这个聊天样式不限制报告文件的标题、表格、详尽内容及完整参考来源，也不禁止交付附件所需的sandbox:文件链接。优先处理已确认的引用和用户当前纠正；无法辨认引用时简短确认，不猜测引用内容。/usage显示的是本应用保守费用估算，不是平台余额或完整账单。'
      + (group ? '\n你正在当前群的共享会话中交谈。区分各成员观点，不把某一位成员的个人资料或偏好视为全群事实；成员标识仅用于内部辨认，不要在回复中展示。你只能看到本群范围的数据，不能声称能读取任何人的私聊或其他群。'
        + (incoming.proactive ? '这是经过参与判断的非@群聊：自然、简短地接话，不报状态、不重复已有答案、不主动提起无关附件。没有明确文件处理请求时不要读取文件或创建工作区。' : '') : '')
      + (task.mode === 'chat' ? '\n用户已关闭联网；本轮没有web_search，只能根据已有知识、对话和附件作答，不能声称查到了最新资料。' : ''), input,
    tools: task.mode === 'search' ? [{ type: 'web_search' }, codeTool, DELEGATE_TOOL] : [codeTool, DELEGATE_TOOL],
    tool_choice: 'auto', max_tool_calls: 6 };
  return body;
}

function memoryIO(c) {
  return { fetch: modelFetch, headers: openaiHeaders(c.env), finish };
}

function delegationIO(c) {
  return { fetch: modelFetch, headers: openaiHeaders(c.env), finish, charge: usageCharge, reconcileMathAccounting: reconcileMathSourceAccounting };
}

function mathRenderIO(c) {
  return { fetch: modelFetch, get headers() { return openaiHeaders(c.env); }, charge: usageCharge, collectOutputFiles: c.collectOutputFiles,
    finish: (_c, task, result, extraStatements) => persistTaskResult(c, task, { ...result, extraStatements, skipMathRender: true }) };
}

async function compactHistory(c, task, inputTokens, requestBytes) {
  if (!c.memoryContext) return false; // Resume already-frozen requests without reinterpretation.
  let limit = 40;
  while (limit >= 1) {
    const plan = planMemoryUpdate(c.memoryContext, { inputTokens, requestBytes, sourceLimit: limit });
    if (!plan) return false;
    const result = await beginMemoryRun(c, task, plan, memoryIO(c));
    if (result.status !== 'too_large') return true;
    if (plan.sourceTaskIds.length === 1) throw new RemoteError('memory_source_limit');
    limit = Math.max(1, Math.floor(plan.sourceTaskIds.length / 2));
  }
  throw new RemoteError('memory_source_limit');
}

function billingRequest(task) {
  if (typeof task.request_json !== 'string') return null;
  try {
    const request = JSON.parse(task.request_json);
    return request && typeof request === 'object' && !Array.isArray(request) ? request : null;
  } catch { return null; }
}

function snapshotAllowsTool(request, type) {
  if (!request) return null;
  if (request.tool_choice === 'none' || request.tools === undefined) return false;
  if (!Array.isArray(request.tools) || request.tools.some(tool => !tool || typeof tool.type !== 'string')) return null;
  return request.tools.some(tool => tool.type === type || (type === 'web_search' && tool.type.startsWith('web_search_preview')));
}

function billableSearches(body, request, hasWebCall) {
  const usage = body.tool_usage;
  if (usage !== undefined && usage !== null && (typeof usage !== 'object' || Array.isArray(usage))) return null;
  if (usage && Object.hasOwn(usage, 'web_search')) {
    const web = usage.web_search;
    if (!web || typeof web !== 'object' || Array.isArray(web)
      || !Number.isSafeInteger(web.num_requests) || web.num_requests < 0) return null;
    return web.num_requests;
  }
  // The web-search guide guarantees a web_search_call item for tool use. Absence proves zero
  // only for a complete output trace, or when the frozen request did not allow this tool.
  if (!hasWebCall && (body.status === 'completed' || snapshotAllowsTool(request, 'web_search') === false)) return 0;
  return null;
}

function usageCharge(body, task, now) {
  const input = body?.usage?.input_tokens;
  const output = body?.usage?.output_tokens;
  if (!Number.isSafeInteger(input) || input < 0 || !Number.isSafeInteger(output) || output < 0) return null;
  if (!Array.isArray(body.output) || body.output.some(item => !item || typeof item !== 'object'
    || Array.isArray(item) || typeof item.type !== 'string')) return null;
  const hasWebCall = body.output.some(item => item.type === 'web_search_call');
  const request = billingRequest(task);
  const calls = billableSearches(body, request, hasWebCall);
  if (calls === null) return null;
  const execution = executionTrace(body);
  let containerMicros = 0;
  let containerCount = 0;
  if (execution.calls) {
    if (!execution.accounted) return null;
    const elapsed = now - task.created_at;
    if (!Number.isSafeInteger(task.created_at) || !Number.isFinite(elapsed) || elapsed < 0) return null;
    // Finalization may reuse a provider-confirmed container across responses.
    // Retain the existing conservative per-response lifetime estimate and evidence.
    // Round the entire task lifetime up, plus one 20-minute idle window after the last operation.
    const sessions = Math.ceil(elapsed / 1_200_000) + 1;
    containerCount = execution.containerIds.size;
    containerMicros = containerCount * sessions * 30_000;
  } else if (body.status !== 'completed' && (snapshotAllowsTool(request, 'code_interpreter') !== false
    || snapshotAllowsTool(request, 'shell') !== false)) {
    // An incomplete tool execution without a complete output record does not prove zero container use.
    return null;
  }
  const usedTools = calls > 0 || execution.calls > 0 || hasWebCall;
  // The current default cannot identify a historical request. Retain its original estimate without Astra evidence.
  const astra = /^gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/;
  if (body.model && request?.model && astra.test(body.model) !== astra.test(request.model)) return null;
  const multiplier = tierMultiplier(request?.service_tier, body.service_tier);
  const tokens = astra.test(body.model || request?.model) ? astraTokenMicros(body.usage, request, multiplier)
    : (input * (usedTools ? 5 : 2.5) + output * (usedTools ? 15 : 10)) * multiplier;
  if (tokens === null) return null;
  const micros = Math.ceil(tokens + calls * 10000 + containerMicros);
  return Number.isSafeInteger(micros) ? { micros, input, output, calls, codeCalls: execution.calls, containerCount, containerMicros } : null;
}

function outputText(body) {
  if (!Array.isArray(body?.output)) return '';
  const parts = answerMessages(body)
    .flatMap(x => Array.isArray(x.content) ? x.content : [])
    .flatMap(x => x.type === 'output_text' && typeof x.text === 'string' ? [x]
      : x.type === 'refusal' && typeof x.refusal === 'string' ? [{ text: x.refusal, annotations: [] }] : []);
  const sources = new Map();
  for (const part of parts) {
    for (const citation of Array.isArray(part.annotations) ? part.annotations : []) {
      if (citation.type === 'url_citation' && typeof citation.url === 'string'
        && /^https?:\/\//.test(citation.url) && citation.url.length <= 2048 && sources.size < 10) {
        sources.set(citation.url, textLimit(String(citation.title || '来源'), 120));
      }
    }
  }
  const filename = path => {
    let name = path.split('/').at(-1) || '附件';
    try { name = decodeURIComponent(name); } catch { /* Retain the encoded filename. */ }
    return name.replace(/[\r\n\u0000-\u001f]/g, '').slice(0, 180) || '附件';
  };
  const text = parts.map(x => x.text.replace(/(?:cite|filecite)[^]*/g, '')
    .replace(/\[([^\]\n]*)\]\((sandbox:\/[^)\s]+)\)/g, (_match, _label, path) => filename(path))
    .replace(/sandbox:\/[^\s)<>]+/g, path => filename(path))).join('\n');
  return appendSourceLinks(text, [...sources].map(([url, title]) => ({ url, title })));
}

async function finish(c, task, state, body = null, code = null, knownNoCharge = false) {
  const files = body ? await c.collectOutputFiles(c, task, await delegationFileResponse(c, task, body), openaiHeaders(c.env)) : { files: [], notes: [] };
  if (state === 'completed' && files.incomplete === true) { state = 'incomplete'; code ||= 'output_files_unavailable'; }
  const output = [outputText(body), ...(files.notes || [])].filter(Boolean).join('\n\n')
    || (files.files?.length ? '文件已生成，见附件。' : userFacingError(state, code));
  const aggregate = await delegationAggregate(c, task);
  const charge = aggregate ? aggregate.charge : usageCharge(body, task, c.now());
  const settled = aggregate ? aggregate.settled : charge !== null || knownNoCharge;
  const amount = aggregate ? aggregate.amount : charge ? charge.micros : knownNoCharge ? 0 : task.budget_micros;
  return persistTaskResult(c, task, { state, output, charge, settled, amount, code });
}

async function persistTaskResult(c, task, { state, output, charge, settled, amount, code, usage, extraStatements = [],
  displayOutput, displayFileIds, skipMathRender = false, context: resultContext, silent = false, qqBubbleCuts }) {
  if (task.context_version === 2 || task.context_workset_id) return persistContextTaskResult(c, task,
    { state, output, charge, settled, amount, code, usage, extraStatements, displayOutput, displayFileIds, skipMathRender, context: resultContext, silent, qqBubbleCuts });
  if (!skipMathRender && await beginMathRender(c, task, { state, output, charge, settled, amount, code, usage, extraStatements }, mathRenderIO(c))) return;
  const mismatch = budgetEnforced(c.env) && amount > task.reserved_micros;
  const active = state === 'submission_unknown' ? 1 : 0;
  const finalState = mismatch ? 'budget_mismatch' : state;
  const now = c.now();
  const finalTask = { ...task, state: finalState, output_text: output,
    ...(displayOutput === undefined || displayFileIds === undefined ? {} : { display_finalizing: true }),
    ...(displayOutput === undefined ? {} : { display_output_text: displayOutput }),
    ...(displayFileIds === undefined ? {} : { display_file_ids: displayFileIds }) };
  const replies = await answerStatements(c, finalTask, { automatic: true });
  await c.db.batch([
    ...extraStatements,
    ...(state !== 'submission_unknown' ? [stmt(c, `UPDATE workspace_task_runs SET state='finished',updated_at=?,error_code=COALESCE(?,error_code)
      WHERE task_id=? AND admitted=0 AND EXISTS(SELECT 1 FROM tasks WHERE id=? AND lease_token=? AND lease_until>?)`,
    [now, code, task.id, task.id, task.lease_token, now])] : []),
    stmt(c, `UPDATE tasks SET state=?,active=?,output_text=?,error_code=?,settled=?,budget_micros=?,settled_month=?,
      input_tokens=COALESCE(?,input_tokens),output_tokens=?,search_calls=?,updated_at=?,next_run_at=?,
      lease_until=0 WHERE id=? AND lease_token=?`,
    [finalState, active, output || null, code, settled ? 1 : 0, amount, settled ? singaporeMonth(now) : null, charge?.input ?? usage?.input_tokens ?? null,
      charge?.output ?? usage?.output_tokens ?? null, charge?.calls ?? null, now, now + POLL_MS, task.id, task.lease_token]),
    stmt(c, `UPDATE sessions SET halted=1 WHERE owner_openid=? AND ?=1
      AND EXISTS(SELECT 1 FROM tasks WHERE id=? AND lease_token=?)`, [task.owner_openid, mismatch ? 1 : 0, task.id, task.lease_token]),
    ...(charge ? [stmt(c, `INSERT OR REPLACE INTO task_tool_usage
      (task_id,code_calls,container_count,container_micros,accounting,recorded_at)
      SELECT id,?,?,?,'conservative_lifetime',? FROM tasks WHERE id=? AND lease_token=?`,
    [charge.codeCalls, charge.containerCount, charge.containerMicros, now, task.id, task.lease_token])] : []),
    ...replies,
  ]);
}

// The result fence is committed before dependent workspace/outbox writes in the
// same transaction. A clarification racing this transaction makes every guarded
// write a no-op; it cannot release the task or publish the older answer.
async function persistContextTaskResult(c, task, result) {
  if (!c.canSpend({ d1: 18, reserve: 3 })) { c.resumeSoon = true; return { pending: true, resumeSoon: true }; }
  const { state, output, charge, settled, amount, code, usage, extraStatements = [] } = result;
  const success = ['completed', 'incomplete'].includes(state);
  const consumed = result.context?.consumedCursor ?? task.context_output_cursor ?? 0;
  const covered = success ? consumed : result.context?.attemptedCursor ?? consumed;
  const readiness = await publicationState(c, task, covered, { outcome: success ? 'completed' : 'failed' });
  const superseded = readiness.reason === 'next_execution';
  const stopped = readiness.reason === 'scope_changed';
  if (!readiness.ready && !superseded && !stopped) {
    // The classifier's durable completion wakes this parent. A one-second poll
    // while the cheap model is still working only wastes free-tier requests.
    if (readiness.reason === 'pending_classification') return { pending: true };
    c.resumeSoon = true; return { pending: true, resumeSoon: true };
  }
  const finalizeToken = result.context?.finalizeToken || `context-finalize-${c.uuid()}`;
  const finalContext = { ...result.context, consumedCursor: consumed, attemptedCursor: covered, finalizeToken };
  if (!superseded && !stopped && !result.skipMathRender) {
    const rendering = await beginMathRender(c, task, { ...result, context: finalContext }, mathRenderIO(c));
    if (rendering) return rendering?.pending ? rendering : undefined;
  }
  const mismatch = budgetEnforced(c.env) && amount > task.reserved_micros;
  const finalState = stopped ? (state === 'cancelled_unknown' ? state : 'cancelled') : mismatch ? 'budget_mismatch' : state;
  const now = c.now();
  const finalTask = { ...task, state: finalState, output_text: output, context_output_cursor: covered,
    ...(finalState==='completed' && result.qqBubbleCuts ? {qqBubbleCuts:result.qqBubbleCuts} : {}),
    ...(result.displayOutput === undefined || result.displayFileIds === undefined ? {} : { display_finalizing: true }),
    ...(result.displayOutput === undefined ? {} : { display_output_text: result.displayOutput }),
    ...(result.displayFileIds === undefined ? {} : { display_file_ids: result.displayFileIds }) };
  const replies = stopped || superseded || result.silent ? [] : await answerStatements(c, finalTask, { automatic: true, finalizeToken });
  const guard = publicationGuard('tasks', covered, { outcome: superseded ? 'next_execution' : success ? 'completed' : 'failed' });
  const stoppedSql = `(cancel_requested=1 OR NOT EXISTS(SELECT 1 FROM sessions cs
    WHERE cs.owner_openid=tasks.owner_openid AND cs.epoch=tasks.epoch AND cs.halted=0))`;
  const tokenSql = 'EXISTS(SELECT 1 FROM tasks ct WHERE ct.id=? AND ct.lease_token=? AND ct.lease_until>? AND ct.context_finalize_token=?)';
  const tokenArgs = [task.id, task.lease_token, now, finalizeToken];
  const committed = await c.db.batch([
    stmt(c, `UPDATE tasks SET state=?,active=?,output_text=?,error_code=?,settled=?,budget_micros=?,settled_month=?,
      input_tokens=COALESCE(?,input_tokens),output_tokens=?,search_calls=?,updated_at=?,next_run_at=?,
      context_output_cursor=?,context_finalize_token=?
      WHERE (id=? AND owner_openid=? AND epoch=? AND lease_token=? AND lease_until>?)
        AND ${stopped ? stoppedSql : guard.sql} RETURNING id`,
    [finalState, state === 'submission_unknown' && !stopped && !superseded ? 1 : 0, output || null, code, settled ? 1 : 0,
      amount, settled ? singaporeMonth(now) : null, charge?.input ?? usage?.input_tokens ?? null,
      charge?.output ?? usage?.output_tokens ?? null, charge?.calls ?? null, now, now + POLL_MS, covered, finalizeToken,
      task.id, task.owner_openid, task.epoch, task.lease_token, now, ...(stopped ? [] : guard.params)]),
    ...extraStatements,
    stmt(c, `UPDATE sessions SET halted=1 WHERE owner_openid=? AND ?=1 AND ${tokenSql}`,
      [task.owner_openid, mismatch && !stopped ? 1 : 0, ...tokenArgs]),
    ...(charge ? [stmt(c, `INSERT OR REPLACE INTO task_tool_usage
      (task_id,code_calls,container_count,container_micros,accounting,recorded_at)
      SELECT id,?,?,?,'conservative_lifetime',? FROM tasks WHERE id=? AND ${tokenSql}`,
    [charge.codeCalls, charge.containerCount, charge.containerMicros, now, task.id, ...tokenArgs])] : []),
    ...replies,
    stmt(c, `UPDATE tasks SET lease_until=0 WHERE id=? AND lease_token=? AND context_finalize_token=?`,
      [task.id, task.lease_token, finalizeToken]),
  ]);
  if (!committed[0]?.results?.length) { c.resumeSoon = true; return { pending: true, resumeSoon: true }; }
  return { finished: true, superseded };
}

const fileCapabilityQuestion = text => !/帮我|给我|替我|for me/i.test(text)
  && /^(?:你|你们)?(?:能|可以|会|能不能|是否支持).*?(?:吗|么|[?？])\s*$/.test(text.trim());
const fileOutput = /\b(?:pdf|docx?|xlsx?|csv|tsv|pptx?|png|jpe?g|svg|html)\b|文件|文档|表格|幻灯片|演示文稿|海报|图表|折线图|柱状图/i;
const cancelFileWork = /(?:不要|不用|无需|不必|别|不需要)\s*(?:再|继续)?\s*(?:生成|制作|创建|导出|修改|编辑|文件|附件|文档|报告|pdf|pptx?|docx?|xlsx?)|(?:do not|don't)\s*(?:create|generate|export|edit)|no\s+(?:files?|attachments?)\s+(?:needed|please)/i;

export function requestsFileWork(text) {
  if (typeof text !== 'string' || /(?:不要|不用|无需|不必|别|do not|don't)\s*(?:生成|制作|创建|导出|修改|编辑|create|generate|export|edit)/i.test(text)) return false;
  if (fileCapabilityQuestion(text)) return false;
  if (!/(?:不要|不用|无需|不必|别)\s*(?:用)?(?:图片|图像|长图|图解)/.test(text)
    && (/(?:生成|制作|导出|渲染|排成|转成|转换为)[^\n。？！]{0,8}(?:图片|图像|长图|图解)/.test(text)
      || /用(?:图片|图像|长图|图解)[^\n。？！]{0,8}(?:讲解|解释|推导|展示|说明)/.test(text))) return true;
  const action = /生成|制作|创建|导出|排版|修改|编辑|绘制|画(?:一|个|张)|帮我做|做(?:一份|一个|一张)|\b(?:create|generate|export|edit|revise|render|plot|make)\b/i;
  return fileOutput.test(text) && action.test(text);
}

const quotedCopy = /“[^“”]*”|「[^「」]*」|『[^『』]*』|‘[^‘’]*’|"[^"]*"|`[^`]*`/gu;
const fileNamePattern = `(?:${fileOutput.source}|附件|报告|图片|图像|长图|图解)`;
// “PDF 文件” is one target, while “文档和 PDF” names two.
const privateFileNames = new RegExp(`(${fileNamePattern})(?:\\s*(?:文件|附件|文档|报告))?`, 'gi');
const decline = '(?:不要|不用|无需|不必|别|不需要)';
const declinedFormat = new RegExp(`${decline}\\s*${fileNamePattern}|${fileNamePattern}\\s*(?:[也都]\\s*)?${decline}`, 'i');

function fileTargets(text) {
  return Array.from(text.toLowerCase().matchAll(privateFileNames), match => match[1]);
}

// Join split requests up to each correction. Keep other requested formats
// when the user rules out just one, including a format never requested.
function privateFileIntent(inputs) {
  const parts = [];
  const due = new Set();
  let cancelled = false;
  const collect = () => {
    const text = parts.join(' ');
    parts.length = 0;
    if (!requestsFileWork(text)) return;
    for (const name of fileTargets(text)) due.add(name);
  };
  const clauses = inputs.flatMap(({ userText }) => {
    const text = userText.replace(quotedCopy, ' ');
    return fileCapabilityQuestion(text) ? [] : text.split(/[，,。；;\n]+|(?=(?:改|换)[成为用]|只要)/);
  });
  for (const clause of clauses) {
    const stop = cancelFileWork.exec(clause);
    if (stop || declinedFormat.test(clause)) {
      const names = fileTargets(clause);
      // A restriction on editing a title or other detail leaves the file due.
      if (stop && !names.length && /(?:修改|编辑|edit)$/i.test(stop[0])
        && /^[^了！？!?]/.test(clause.slice(stop.index + stop[0].length).trim())) continue;
      collect();
      cancelled = true;
      if (!names.length || names.includes('文件') || names.includes('附件')) due.clear();
      else for (const name of names) due.delete(name);
    } else if (cancelled && /^(?:(?:改|换)[成为用]|只要)/.test(clause)) {
      for (const name of fileTargets(clause)) due.add(name);
    } else {
      parts.push(clause);
    }
  }
  collect();
  if (due.size) return 'request';
  // A quoted first line may already have set the single-message snapshot.
  // Only the complete first batch can clear that stale requirement.
  const superseded = inputs[0].cursor === 1 && requestsFileWork(inputs[0].userText);
  return cancelled || superseded ? 'cancel' : 'unchanged';
}

export function needsExternalResearch(text) {
  if (typeof text !== 'string' || /不(?:要|用|必)?联网|无需联网|禁止联网|离线|without (?:web|internet)|do not (?:browse|search)/i.test(text)) return false;
  return /联网|互联网|网上|在线|搜索|检索|调研|核实|真实性|真假|查证|查找|查资料|官网|最新|新闻|今天|今日|今年|实时|汇率|现价|政策|法规|旅游|旅行|酒店|餐厅|攻略|选购|推荐|药物|诊断|医疗|法律|投资|金融|税务|\b(?:search|browse|online|latest|current price|today|news|recommend)\b/i.test(text);
}

async function useWorkspace(c, task) {
  if (task.context_version === 2) return true;
  if (await workspaceTaskRun(c, task.id)) return true;
  if (c.env.WORKSPACE_BACKEND !== 'agents') return false;
  const acceptance = task.event_key === `acceptance-workspace:${task.id}` && task.id.startsWith('acceptance-workspace-');
  // Historical frozen requests keep their original backend. Internal synthetic acceptance is explicit.
  if (task.request_json && !acceptance) return false;
  if (acceptance) return true;
  if (/子代理|多代理|并行[^\n。？！]{0,12}(?:检查|分析|复核)|\b(?:subagent|sub-agent|delegate)\b/i.test(task.input_text)) return false;
  // Keep research-plus-file work on the already verified combined web/shell path.
  if (task.mode === 'search' && needsExternalResearch(task.input_text)) return false;
  if (await first(c, 'SELECT file_index FROM input_files WHERE task_id=? LIMIT 1', [task.id])) return true;
  const chat = await loadTaskChatContext(c, task);
  if (Object.hasOwn(chat, 'generatedFileIds')) return chat.generatedFileIds.length > 0 && !chat.generatedFileIssue;
  return !!chat.recentFileTaskId || requestsFileWork(chat.unfinishedRequest?.inputText) || requestsFileWork(task.input_text);
}

function workspaceIO(c, task) {
  const contextV2 = task?.context_version === 2;
  return {
    ...(contextV2 ? {
      contextVersion: 2, prepareD1Budget: 20, prepareHttpBudget: 0,
      dialogue: (...args) => advanceDialogue(...args, c.modelMode && c.provider!=='astra' ? null : openaiHeaders(c.env), usageCharge),
      contextFence: taskInputFence, claimContext: claimNativeInputBatch,
      recordContextSubmission: markNativeInputSubmitted, consumeContext: acknowledgeNativeInput,
      contextTools: { definitions: [...getContextTools(), NATIVE_DELEGATE_TOOL],
        execute: async (_c, current, action) => {
          if (action.name !== 'delegate_tasks') return invokeContextTool(c, current, action);
          const result = await invokeNativeDelegation(c, current, action, delegationIO(c));
          if (result.childUsage) c.nativeChildUsage = result.childUsage;
          return result;
        },
        resolveArtifact: (_c, current, id) => prepareContextArtifact(c, current, id, openaiHeaders(c.env)) },
    } : {}),
    async prepare(_c, task, options = {}) {
      if (contextV2) return prepareContextRequest(c, task, options);
      try {
        const original = await requestSnapshot(c, task);
        const request = { ...original, tools: (original.tools || []).filter(tool => !tool.type.startsWith('web_search')) };
        const requestBytes = Buffer.byteLength(JSON.stringify(request));
        if (await compactHistory(c, task, 0, requestBytes)) return null;
        if (requestBytes > MAX_REQUEST_BYTES) throw new RemoteError('input_token_limit');
        const counted = await modelFetch(c, `${OPENAI}/responses/input_tokens`, { method: 'POST', headers: openaiHeaders(c.env),
          body: JSON.stringify({ model: request.model, instructions: request.instructions, input: request.input,
            reasoning: request.reasoning, tools: request.tools, tool_choice: request.tool_choice }) });
        if (!Number.isSafeInteger(counted.input_tokens) || counted.input_tokens < 0) throw new RemoteError('input_token_limit');
        if (await compactHistory(c, task, counted.input_tokens, requestBytes)) return null;
        if (counted.input_tokens > MAX_INPUT_TOKENS) throw new RemoteError('input_token_limit');
        await run(c, 'UPDATE tasks SET input_tokens=? WHERE id=? AND lease_token=?', [counted.input_tokens, task.id, task.lease_token]);
        const files = c.preparedFiles?.files || [];
        const sources = [...new Set(files.map(file => file.sourceTaskId).filter(id => id && id !== task.id))];
        // File provenance remains the original upload; a continuous explanation follows
        // the latest related turn's workspace instead of branching from that older upload.
        const sourceId = sources.length === 1 && c.chatContext?.recentFileTaskId === sources[0]
          && typeof c.chatContext.recentFileContextTaskId === 'string' ? c.chatContext.recentFileContextTaskId : sources[0];
        const source = sources.length === 1 ? await first(c, 'SELECT id,state,cancel_requested FROM tasks WHERE id=? AND owner_openid=? AND epoch=?',
          [sourceId, task.owner_openid, task.epoch]) : null;
        return { request, files, sourceTaskId: source && !source.cancel_requested && ['completed','incomplete'].includes(source.state) ? source.id : null,
          hasNewUploads: !!await first(c, 'SELECT file_index FROM input_files WHERE task_id=? LIMIT 1', [task.id]),
          requiresArtifacts: requestsFileWork(task.input_text) || (requestsFileWork(c.chatContext?.unfinishedRequest?.inputText)
            && !/(?:不要|不用|无需|不必|别|do not|don't)\s*(?:生成|制作|创建|导出|create|generate|export)/i.test(task.input_text)) };
      } catch (error) {
        if (['pump_deadline_exhausted', 'network_unknown', 'response_read_unknown', 'file_network_unavailable', 'file_source_pending', 'file_upload_pending'].includes(error.code)
          || error.status === 429 || error.status >= 500) return { pending: true };
        throw error;
      }
    },
    async admit(_c, task) {
      const month = singaporeMonth(c.now());
      // A freshly claimed speaker already carries the original reservation.
      // Skip the guaranteed no-op UPDATE, not the live reservation check.
      const held=c.modelMode && contextV2 && task.state==='running' && task.reserved_micros>0;
      const admitted = held ? null : await first(c, `UPDATE tasks SET state='running',budget_month=?,reserved_micros=?,budget_micros=?,updated_at=?
        WHERE id=? AND lease_token=? AND lease_until>? AND reserved_micros=0 AND response_id IS NULL AND cancel_requested=0
          AND EXISTS(SELECT 1 FROM sessions WHERE owner_openid=tasks.owner_openid AND epoch=tasks.epoch AND halted=0)
          AND (${admittedWorkSql('tasks')} OR (event_key NOT LIKE 'c2c:%' AND event_key NOT LIKE 'group:%') OR EXISTS(SELECT 1 FROM events e WHERE e.event_key=tasks.event_key AND e.owner_openid=tasks.owner_openid AND e.reply_deadline>?))
          AND (?=0 OR (${BUDGET_TOTAL_SQL}) + ? <= ?) RETURNING *`,
      [month, TOOL_RESERVE, TOOL_RESERVE, c.now(), task.id, task.lease_token, c.now(), c.now(), budgetEnforced(c.env) ? 1 : 0, month, month, TOOL_RESERVE, MONTHLY_LIMIT]);
      if (admitted) return admitted;
      // Recovery only. A retry may reuse its reservation while the same lease
      // and session are live. Never extend or book that reservation again.
      return first(c, `SELECT * FROM tasks WHERE id=? AND lease_token=? AND lease_until>?
        AND reserved_micros>0 AND response_id IS NULL AND cancel_requested=0
        AND EXISTS(SELECT 1 FROM sessions s WHERE s.owner_openid=tasks.owner_openid AND s.epoch=tasks.epoch AND s.halted=0)`,
        [task.id,task.lease_token,c.now()]);
    },
    async finish(_c, task, result, extraStatements = []) {
      const usage = result.usage && Number.isSafeInteger(result.usage.input_tokens) && result.usage.input_tokens >= 0
        && Number.isSafeInteger(result.usage.output_tokens) && result.usage.output_tokens >= 0 ? result.usage : null;
      // Agents token records are retained independently of unresolved tool/sandbox charges.
      // This integration does not reinterpret them as an official bill or change budget policy.
      const children = c.nativeChildUsage;
      const direct = result.backend === DIRECT_TRANSPORT;
      const charge = direct && result.usageComplete ? result.charge : null;
      const deep=direct && result.provider==='deepseek';
      const settled = !!charge || deep && result.usageComplete===true || (result.knownNoCharge === true && (!children || children.allSettled));
      // A later DeepSeek timeout cannot erase a verified charge for an
      // earlier Astra draft. Keep that lower bound without settling the run.
      const withdrawn=deep&&result.dialogueAttempts?.find(a=>a.provider==='astra'&&a.error===null)?.charge;
      const nativeAccounting = contextV2 ? { version: 1, baseAmountMicros: charge?.micros ?? withdrawn?.micros ?? (deep || result.knownNoCharge ? 0 : task.reserved_micros),
        baseSettled: settled, baseUsage: usage } : null;
      const nativeAmount = nativeAccounting?.baseSettled ? nativeAccounting.baseAmountMicros + (children?.amountMicros || 0)
        : Math.max(nativeAccounting?.baseAmountMicros || 0, children?.amountMicros || 0);
      const accountingStatements = contextV2 ? [stmt(c, `UPDATE workspace_task_runs
        SET result_json=json_set(result_json,'$.native_accounting',json(?))
        WHERE (task_id=? AND owner_openid=? AND epoch=? AND json_valid(result_json))
          AND EXISTS(SELECT 1 FROM tasks t WHERE t.id=workspace_task_runs.task_id
            AND t.lease_token=? AND t.lease_until>? AND t.context_finalize_token=?)`,
      [JSON.stringify(nativeAccounting), task.id, task.owner_openid, task.epoch,
        task.lease_token, c.now(), result.context?.finalizeToken || ''])] : [];
      const silent = contextV2 && result.qqActor?.quiet === true && result.status === 'completed'
        && !result.text && !result.notes?.length && !result.files?.length;
      const output = silent ? null : [result.text, ...(result.notes || [])].filter(Boolean).join('\n\n')
        || (result.files?.length ? '文件已生成，见附件。' : userFacingError(result.status, result.errorCode));
      return persistTaskResult(c, task, { state: result.status, output, silent, skipMathRender: silent || direct, charge, settled,
        qqBubbleCuts: direct && output===result.text ? result.qqBubbleCuts : undefined,
        amount: contextV2 ? nativeAmount : settled ? 0 : task.budget_micros, code: result.errorCode,
        usage: usage && children ? { input_tokens: usage.input_tokens + children.observedInputTokens,
          output_tokens: usage.output_tokens + children.observedOutputTokens } : usage,
        context: result.context, extraStatements: [...extraStatements, ...accountingStatements] });
    },
  };
}

// Keep each sender's text attached to its own original event. A missing member
// in a claimed burst is not evidence that we can splice the rest together.
function recentUtterance(row) {
  const parts = row.bubbles;
  const lead = isFaceMarker(row.input_text) ? '（QQ 表情）' : row.input_text || '';
  if (!parts?.length || parts.length !== row.through - 1 ||
      parts.some(([cursor,order],i) => cursor !== i+2 || order <= (parts[i-1]?.[1] ?? row.event_order))) {
    return { userExcerpt: textLimit(lead, 1200) };
  }
  const userExcerpt = textLimit(lead, 320);
  const followups = [];
  let room = 1200 - [...userExcerpt].length;
  for (let i = parts.length-1; i >= 0 && room > 0; i--) {
    const [, order, text] = parts[i], chars = [...(isFaceMarker(text) ? '（QQ 表情）' : text)];
    followups.unshift({ sourceId: 'event:' + order, userExcerpt: chars.slice(-room).join(''),
      ...(chars.length > room ? { partial:true } : {}) });
    room -= chars.length;
  }
  return { userExcerpt, followups, ...(followups.length < parts.length ? { earlierFollowupsOmitted:true } : {}) };
}

// Use the bounded recent-task window, before expanding QQ delivery pages.
// Only a complete run of authenticated, text-only reports can bridge a gap.
// Never renumber events: receipts, withdrawal cutoffs and citations use rowid.
export const reportNeighborsSql = `
    , neighbors AS (
      SELECT r.*, lag(event_order,1,cutoff) OVER by_order AS next_order,
        lag(received_at,1,until_at) OVER by_order AS next_at
      FROM recent r WINDOW by_order AS (ORDER BY event_order DESC)
    ), linked AS (
      SELECT n.*, CASE WHEN n.outcome='completed' AND n.through BETWEEN 1 AND 32
        AND n.next_order-n.event_order-n.through BETWEEN 1 AND 32
        AND n.next_order-n.event_order-n.through=(
          SELECT count(*) FROM events e NOT INDEXED
          CROSS JOIN context_inputs i ON i.event_key=e.event_key
          CROSS JOIN outbox o ON o.id=substr(i.user_text,2)||':'||e.event_key
          WHERE e.rowid>=n.event_order+n.through AND e.rowid<n.next_order
            AND e.received_at BETWEEN n.received_at AND n.next_at
            AND e.owner_openid=n.owner_openid AND e.processed=1 AND e.proactive=0
            AND e.conversation_kind='private' AND e.actor_openid=n.owner_openid AND e.target_id=n.owner_openid
            AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
            AND i.owner_openid=n.owner_openid AND i.actor_openid=n.owner_openid AND i.epoch=n.epoch
            AND i.source_kind='qq' AND i.state='control' AND i.user_text IN ('/latency','/cost')
            AND i.captured_at=e.received_at AND i.intake_task_id IS NULL AND i.input_error IS NULL
            AND i.reference_json IS NULL AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]'
            AND i.raw_attachments_json='[]' AND o.task_id IS NULL AND o.event_key=e.event_key
            AND o.owner_openid=n.owner_openid AND o.msg_id=e.msg_id AND o.state='sent'
        ) THEN n.next_order END AS report_next
      FROM neighbors n
    )`;

function recentBootstrap(index, rows) {
  const recent = rows.map(row => ({ sourceId: 'event:' + row.event_order, ...recentUtterance(row),
    excerpt: true, ...(row.earlier ? { earlier:true } : {}),
    ...(row.missed ? { replyStatus:'not_sent' } : row.output_text != null ? { assistantExcerpt:textLimit(row.output_text,1200) } : {}) }));
  const data = { index, recent };
  // UTF-8, JSON escaping and per-message source labels count against the
  // native limit. Drop a whole older exchange before any recent correction.
  const over = () => Buffer.byteLength(JSON.stringify(data)) > MAX_BOOTSTRAP_BYTES;
  if (recent.length > 1 && over()) {
    recent.shift();
    data.earlierTurnsOmitted = true;
  }
  if (over() && index.memories.length) {
    data.index = { ...index, memories:index.memories.slice(), hasMoreMemories:true };
    while (data.index.memories.length && over()) data.index.memories.pop();
  }
  return data;
}

// These lists are built exclusively from the production prompt registry.
// Transport, cursor, delivery and owner checks still apply to every row.
const transcriptSnapshot='CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END';
const transcriptHash=`json_extract(${transcriptSnapshot},'$.settings.instructionsHash')`;
const photoHashes=[...speakerReceipts,UNIFIED_SPEAKER_2763,UNIFIED_SPEAKER_2762,UNIFIED_SPEAKER_2761,
  REPLY_HASH,REPLY_2754,REPLY_2738];
const webHashes=[...browseReceipts,BROWSE_2763,BROWSE_2762,BROWSE_2760,BROWSE_2738,BROWSE_2719];
// These digests are fixed at module evaluation. SQLite can build
// constant membership sets directly instead of iterating json_each
// over the full prompt registry every time a message arrives.
function transcriptSet(values){
  if(!values.length||!values.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x)))throw Error('invalid_transcript_registry');
  return values.map(x=>"'"+x+"'").join(',');
}
export const transcriptProfileSql=Object.freeze({
  chat:`(${transcriptHash} IN (${transcriptSet(chatHistoryHashes)})
      OR (${transcriptHash} IN (${transcriptSet(materialHistoryHashes)})
        AND json_extract(${transcriptSnapshot},'$.route.provider','$.route.reason')='["deepseek","material"]'))`,
  web:`${transcriptHash} IN (${transcriptSet(webHashes)})`,
  photo:`json_extract(${transcriptSnapshot},'$.settings.model','$.settings.instructionsHash')
    IN (${photoHashes.flatMap(hash=>[MODEL,DEEPSEEK_MODEL].map(model=>`json_array('${model}','${hash}')`)).join(',')},
      json_array('${DEEPSEEK_MODEL}','${TEXT_REPLY_HASH}'),
      json_array('${DEEPSEEK_MODEL}','${TEXT_REPLY_2754}'),
      json_array('${DEEPSEEK_MODEL}','${TEXT_REPLY_2739}'))`
});

// A private photo has a material acknowledgement at QQ sequence 1. Its
// sole result page is sequence 2. Keep the ordinary transcript and actor
// receipt rules unchanged. Check both upload pointers locally, return
// only a status or the confirmed short answer with its digest, never
// file metadata. A later receipt cannot supply the body of a crossed turn.
const photoReceipt=`CASE WHEN r.media AND r.same_lead AND NOT r.referenced AND r.route_reason='image'
    AND r.event_order BETWEEN r.cutoff-16 AND r.cutoff-1 AND r.through=1
    AND (r.received_at>=r.until_at-43200000 OR
      (r.event_order=r.cutoff-1 AND r.outcome='completed' AND d.outbox_id IS NOT NULL))
    AND length(r.input_text)<=3000
    AND o.id='task:'||r.id||':1' AND o.msg_seq IN (1,2) AND length(o.content) BETWEEN 1 AND 4000
    AND EXISTS(SELECT 1 FROM outbox_pages p WHERE p.outbox_id=o.id AND p.task_id=r.id AND p.page=1)
    AND NOT EXISTS(SELECT 1 FROM outbox x WHERE x.owner_openid=r.owner_openid AND x.msg_id=r.msg_id AND x.msg_seq>4)
    AND ((o.msg_seq=1 AND (o.content=d.content OR o.state IN ('pending','sending')))
      OR (o.msg_seq=2 AND EXISTS(SELECT 1 FROM outbox ack JOIN chat_deliveries a ON a.outbox_id=ack.id AND a.content=ack.content
      LEFT JOIN chat_deliveries later ON later.outbox_id=o.id AND d.outbox_id IS NULL
      WHERE ack.id='reply:context:'||r.event_key AND ack.task_id=r.id AND ack.msg_seq=1 AND ack.state='sent'
        AND ack.owner_openid=r.owner_openid AND ack.event_key=r.event_key AND ack.msg_id=r.msg_id
        AND a.source_task_id=r.id AND a.event_key=r.event_key AND a.owner_openid=r.owner_openid AND a.epoch=r.epoch
        AND trim(a.message_id)<>'' AND ((a.observed_event_order=r.event_order AND a.delivered_at BETWEEN r.received_at AND r.until_at)
          OR (a.observed_event_order=r.cutoff AND a.delivered_at>=r.until_at))
        AND ((o.content=d.content AND a.observed_event_order=r.event_order AND a.delivered_at<=d.delivered_at)
          OR (o.state IN ('pending','sending') AND later.outbox_id IS NULL)
          OR (o.state='sent' AND later.observed_event_order=r.cutoff AND later.delivered_at>=r.until_at
            AND later.delivered_at>=a.delivered_at AND later.content=o.content AND trim(later.message_id)<>''
            AND later.source_task_id=r.id AND later.event_key=r.event_key AND later.owner_openid=r.owner_openid AND later.epoch=r.epoch)))))
  THEN (SELECT CASE WHEN d.outbox_id IS NULL THEN 'pending' WHEN t.state='failed' THEN 'failed'
      ELSE json_array(json_extract(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,'$.textHash'),t.output_text) END
    FROM tasks t JOIN context_inputs i ON i.id=r.lead AND i.id='ctx:'||r.event_key
    JOIN context_input_files f ON f.input_id=i.id AND f.file_index=0 AND f.legacy_task_id=t.id AND f.legacy_file_index=0
    JOIN input_files u ON u.task_id=t.id AND u.file_index=0 AND u.source_url=f.source_url AND u.mime=f.mime
      AND u.filename=f.filename AND u.declared_size IS f.declared_size
    JOIN context_worksets w ON w.id=r.workset AND w.current_task_id=t.id AND w.created_input_id=i.id
      AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch AND w.creator_actor_openid=t.owner_openid
      AND w.next_task_id IS NULL AND w.closed_at IS NULL AND w.accepted_cursor=1
      AND w.submitted_cursor=w.consumed_cursor AND w.consumed_cursor=(t.state='completed')
    JOIN context_workset_inputs a ON a.workset_id=w.id AND a.input_id=i.id AND a.cursor=1
      AND a.accepted_by_input_id=i.id AND a.relation='new_task'
    JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch AND m.recovery=0
    JOIN workspace_task_runs z ON z.task_id=t.id AND z.epoch=t.epoch AND z.owner_openid=t.owner_openid
      AND z.admitted=1 AND z.state='finished' AND z.workspace_id IS NULL AND z.project_id=? AND z.cancel_sent=0
    WHERE t.id=r.id AND t.context_version=2 AND t.context_finalize_token IS NOT NULL
      AND (t.output_text=o.content OR (d.outbox_id IS NOT NULL AND t.state='completed' AND length(t.output_text) BETWEEN 1 AND 4000))
      AND t.mode IN ('chat','search') AND z.items_done=1 AND z.artifacts_done=1
      AND t.created_at=i.captured_at AND i.captured_at=r.received_at AND trim(i.raw_text)=i.user_text
      AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]' AND t.id NOT GLOB 'qqasr-*'
      AND f.mime IN ('image/jpeg','image/png','image/gif','image/webp')
      AND NOT EXISTS(SELECT 1 FROM context_input_files x WHERE x.input_id=i.id AND x.file_index<>0)
      AND json_array_length(CASE WHEN json_valid(i.raw_attachments_json) THEN i.raw_attachments_json END)=1
      AND json_extract(CASE WHEN json_valid(i.raw_attachments_json) THEN i.raw_attachments_json END,'$[0].content_type')=f.mime
      AND json_extract(CASE WHEN json_valid(i.raw_attachments_json) THEN i.raw_attachments_json END,'$[0].url')
        IN (f.source_url,substr(f.source_url,7))
      AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
        '$.contextVersion','$.transport','$.throughCursor','$.route.reason','$.route.mode','$.settings.webSearch')
        =json_array(2,'${DIRECT_TRANSPORT}',1,'image',m.mode,json('false'))
      AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,'$.route.provider') IN ('astra','deepseek')
      AND ${transcriptProfileSql.photo}
      AND t.error_code IS z.error_code AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
        '$.backend','$.status','$.errorCode','$.text','$.toolItems','$.files','$.context.worksetId','$.context.finalizeToken',
        '$.context.attemptedCursor','$.context.consumedCursor','$.context.submittedCursor')
        =json_array('${DIRECT_TRANSPORT}',t.state,t.error_code,t.output_text,json('[]'),json('[]'),w.id,t.context_finalize_token,
          1,w.consumed_cursor,w.submitted_cursor)
      AND ((t.state='failed' AND t.error_code IS NOT NULL AND z.turn_id IS NULL)
        OR (t.state='completed' AND t.error_code IS NULL AND z.turn_id IS NOT NULL AND z.submission_key IS NOT NULL
          AND json_extract(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,
            '$.transport','$.inputHash','$.id','$.tools','$.change')
            =json_array('${DIRECT_TRANSPORT}',z.submission_key,z.turn_id,0,NULL)
          AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
            '$.turnStatus','$.turnId','$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider','$.dialogueAttempts[#-1].error')
            =json_array('completed',z.turn_id,z.turn_id,json_extract(z.snapshot_json,'$.route.provider'),NULL)))
  ) END`;

async function prepareContextRequest(c, task, { afterCursor = 0, bootstrap = false, allowDialogue = false } = {}) {
  let scene;
  const bundle = await taskInputBundle(c, task, { afterCursor, deferScene:s=>{scene=s;},maxInputs: c.env.ADMIN_ONLY === '1' ? 32 : 8 });
  if (!bundle?.inputs.length) throw new RemoteError('context_input_fence_invalid');
  // Keep the old page size for long texts, quoted evidence and ordinary files.
  // A batch of 32 full-length task documents could exceed the native input limit.
  if (!c.modelMode && bundle.inputs.length > 8 && bundle.replyMode !== 'burst'
    && bundle.inputs.some(input => input.userText.length > 3000 || input.reference || input.attachments.length)) {
    bundle.inputs = bundle.inputs.slice(0, 8);
    bundle.throughCursor = bundle.inputs.at(-1).cursor;
    bundle.hasMore = true;
  }
  // Files remain authoritative originals. The agent selects them through
  // read_context; that host bridge installs real bytes before returning a path.
  let recent = [];
  const moves=new Map(),storyProofs=new Map();
  const normalLimit=c.modelMode?transcriptLimit(bundle.inputs,scene?.before):2;
  if (bootstrap && c.env.ADMIN_ONLY === '1' && task.event_key.startsWith('c2c:')) {
    // Capture a bounded window of prior turns before joining their pages. A later
    // follow-up must not move the delivery cutoff past the original question.
    // Walk backwards by event rowid instead of sorting the owner's entire inbox.
    const pageLimit=c.modelMode?PAGE_SIZE+100:1200;
    // For a named personal subject only, check what the older re-answer
    // actually referred to. No prior request body or model state is read.
    const replies=c.modelMode&&bundle.inputs.length===1&&!bundle.inputs[0].reference
      &&!bundle.inputs[0].attachments?.length&&spokenSubject(bundle.inputs[0].userText);
    // A definitive balance rejection can still leave a verified user
    // message. Never replay a failed or indeterminate model request.
    // A new image has no actor scene. The read-only transcript resolves
    // withdrawals independently before exposing even a verified reply.
    const photo=c.modelMode&&!task.id.startsWith('qqasr-')&&!bundle.inputs[0].reference
      &&!bundle.previousIntakeNotice&&(bundle.replyMode==='dialogue'||bundle.replyMode==='burst'
        ||bundle.inputs.length===1&&bundle.inputs[0].attachments.length===1);
    const recoverable=c.modelMode?`OR (t.state='failed' AND t.error_code IN
      ('credit_balance_exhausted','insufficient_quota','deepseek_balance','deepseek_limit'))`:'';
    const photoFailure=photo?`OR (t.state='failed' AND e.rowid=cur.rowid-1 AND i.raw_attachments_json<>'[]'
      AND EXISTS(SELECT 1 FROM qq_task_models_v1 m WHERE m.task_id=t.id AND m.owner_openid=t.owner_openid
        AND m.epoch=t.epoch AND m.reason='image'))`:'';
    // One eligible workspace row supplies the continuation proof and
    // transcript scope. LEFT JOIN preserves a gap if no such row exists.
    // Only the latter scope may authorize replay and still needs the project.
    const parts = await rows(c, `WITH recent AS (
      SELECT e.rowid AS event_order,e.event_key,e.msg_id,e.received_at,t.id,t.owner_openid,t.epoch,
        ${modelRouting(c.env) ? "(SELECT m.reason FROM qq_task_models_v1 m WHERE m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch)" : "NULL"} AS route_reason,
        ${c.modelMode?`CASE WHEN z.task_id IS NOT NULL THEN json_array(
            json_type(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
              '$.route.turnFrame.reflecting') IS 'true',
            CASE WHEN z.turn_id GLOB 'resp_*'
              AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
                '$.route.provider')='astra'
              AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
                '$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider','$.status')
                  =json_array(z.turn_id,'astra','completed') THEN z.turn_id END,
            json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
              '$.dialogueAttempts[#-1].contextFrom'),
            json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
              '$.dialogueAttempts[#-1].episodeFrom'),
            CASE WHEN z.turn_id GLOB 'ds:*' AND z.error_code IS NULL
              AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
                '$.route.provider','$.settings.webSearch','$.throughCursor')=json_array('deepseek',json('false'),1)
              AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
                '$.status','$.turnId','$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider',
                '$.dialogueAttempts[#-1].error','$.dialogueAttempts[#-1].exposure.mode',
                '$.dialogueAttempts[#-1].exposure.boundary')=json_array('completed',z.turn_id,z.turn_id,'deepseek',NULL,'full',NULL)
              AND json_type(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
                '$.dialogueAttempts[#-1].visibleBridge')='text'
              THEN json_array(json_extract(z.result_json,'$.dialogueAttempts[#-1].visibleBridge'),z.turn_id,z.submission_key,
                json_extract(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,'$.exposureHash'),
                json_extract(z.result_json,'$.dialogueAttempts[#-1].exposure')) END,
            CASE WHEN json_valid(z.snapshot_json) THEN
              json_extract(z.snapshot_json,'$.route.turnFrame.decision.continuity') IN ('continue','clarify','repair')
              AND json_extract(z.snapshot_json,'$.route.turnFrame.referent')='present_dyad'
              AND json_extract(z.snapshot_json,'$.route.turnFrame.speechAct') NOT IN ('closure','greeting')
              AND json_extract(z.snapshot_json,'$.route.turnFrame.allowLore')=0
            END,
            CASE WHEN json_valid(z.snapshot_json) THEN
              json_extract(z.snapshot_json,'$.route.turnFrame.decision.continuity') IN ('new_topic','close')
              OR json_extract(z.snapshot_json,'$.route.turnFrame.speechAct')='closure'
            END,
            CASE WHEN e.rowid>=cur.rowid-6 AND t.context_output_cursor BETWEEN 1 AND 6 AND z.error_code IS NULL
              AND t.state='completed' AND t.error_code IS NULL AND t.context_finalize_token IS NOT NULL
              AND length(t.output_text) BETWEEN 1 AND 650 AND z.turn_id IS NOT NULL AND json_valid(z.result_json) AND json_valid(z.snapshot_json)
              THEN CASE WHEN json_extract(z.snapshot_json,'$.route.turnFrame.planner.status',
                '$.route.turnFrame.referent','$.route.turnFrame.allowLore')
                =json_array('ok','present_dyad',json('false'))
              AND length(json_extract(z.snapshot_json,'$.route.turnFrame.rawText')) BETWEEN 1 AND 320
              AND json_extract(z.result_json,'$.backend','$.status','$.turnId','$.text',
                '$.context.worksetId','$.context.finalizeToken','$.context.consumedCursor',
                '$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider','$.dialogueAttempts[#-1].error')
                =json_array('${DIRECT_TRANSPORT}','completed',z.turn_id,t.output_text,t.context_workset_id,
                  t.context_finalize_token,t.context_output_cursor,z.turn_id,json_extract(z.snapshot_json,'$.route.provider'),NULL)
              AND json_extract(z.snapshot_json,'$.route.provider') IN ('astra','deepseek')
              THEN json_array(json_extract(z.snapshot_json,'$.route.turnFrame.domain','$.route.turnFrame.speechAct',
                '$.route.turnFrame.decision.continuity','$.route.turnFrame.rawText'),t.output_text) END
            END,
            CASE WHEN e.rowid>=cur.rowid-16 AND t.state='completed' AND z.error_code IS NULL
              AND z.turn_id IS NOT NULL AND json_valid(z.result_json)
              THEN CASE WHEN json_type(z.result_json,'$.storyBasis')='array'
              AND json_extract(z.result_json,'$.status','$.turnId','$.text',
                '$.context.worksetId','$.context.finalizeToken','$.context.consumedCursor')
                =json_array('completed',z.turn_id,t.output_text,t.context_workset_id,t.context_finalize_token,t.context_output_cursor)
              THEN json_array(z.submission_key,z.turn_id,json_extract(z.result_json,'$.storyBasis'),json_extract(z.result_json,'$.storyHash')) END
            END,
            CASE WHEN json_valid(z.snapshot_json) THEN
              instr(json_extract(z.snapshot_json,'$.route.turnFrame.decision.materials'),'"recent"')>0
            END,
            CASE WHEN e.rowid>=cur.rowid-6 AND json_valid(z.snapshot_json) THEN
              json_extract(z.snapshot_json,'$.route.contextUse.exchange.kind','$.route.contextUse.exchange.bound')
                =json_array('adjacent',json('true'))
            END) END`:'NULL'} AS thinking,
        ${c.modelMode?`e.reference_id, ${referencedRunSql} AS referenced_run,`:''}
        i.reference_json IS NOT NULL AS referenced, i.raw_attachments_json<>'[]' AS media, t.state AS outcome,
        (t.input_text=i.user_text AND length(i.user_text)<=3000) AS same_lead,
        ${c.modelMode?`CASE WHEN z.project_id=? AND t.context_version=2 AND t.created_at=i.captured_at AND i.captured_at=e.received_at
          AND i.id='ctx:'||e.event_key AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]'
          AND NOT EXISTS(SELECT 1 FROM context_input_files f WHERE f.input_id=i.id)
          AND EXISTS(SELECT 1 FROM context_worksets w JOIN context_workset_inputs a ON a.workset_id=w.id
            WHERE w.id=t.context_workset_id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
              AND w.creator_actor_openid=w.owner_openid AND w.created_input_id=i.id AND w.current_task_id=t.id
              AND w.closed_at IS NULL AND w.next_task_id IS NULL AND w.accepted_cursor=t.context_output_cursor
              AND (w.consumed_cursor=w.accepted_cursor OR t.state='failed')
              AND a.cursor=1 AND a.input_id=i.id AND a.accepted_by_input_id=i.id AND a.relation='new_task')
          THEN CASE
            WHEN t.state='completed' AND t.context_output_cursor=1 AND ${completedVoice('i')}
              AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
                '$.transport','$.throughCursor','$.settings.webSearch')=json_array('${DIRECT_TRANSPORT}',1,json('false'))
              AND ${transcriptProfileSql.chat}
              AND json_extract(CASE WHEN json_valid(z.input_json) THEN z.input_json END,'$[0].content[1].text')=i.user_text
              THEN 'voice'
            WHEN json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
              '$.transport','$.throughCursor','$.settings.webSearch')=json_array('${DIRECT_TRANSPORT}',t.context_output_cursor,json('false'))
              AND ${transcriptProfileSql.chat}
              THEN CASE WHEN t.state='completed' AND i.raw_attachments_json='[]' AND t.id NOT GLOB 'qqasr-*'
                AND t.context_output_cursor BETWEEN 1 AND 6 AND length(i.user_text)<=3000
                AND (json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
                  '$.dialogueAttempts[#-1].beforeSpeech') IN ('omitted')
                  OR json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
                  '$.dialogueAttempts[#-1].beforeSpeech') IS NULL)
                AND json_extract(CASE WHEN json_valid(z.input_json) THEN z.input_json END,'$[0].content[1].text')=i.user_text
                AND json_type(CASE WHEN json_valid(z.result_json) THEN z.result_json END,'$.qqLife.change') IS NULL
                AND json_type(CASE WHEN json_valid(z.result_json) THEN z.result_json END,'$.qqActor.dropped') IS NOT 'true'
                THEN 'unmarked' ELSE 'chat' END
            WHEN t.mode='search' AND t.state='completed' AND e.received_at>=cur.received_at-86400000
              AND t.id NOT GLOB 'qqasr-*' AND t.context_finalize_token IS NOT NULL AND length(i.user_text)<=3000
              AND (t.input_text=i.user_text OR (i.user_text GLOB '/search *' AND t.input_text='请联网查证：'||trim(substr(i.user_text,9))))
              AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
                '$.transport','$.throughCursor','$.settings.webSearch')=json_array('${DIRECT_TRANSPORT}',t.context_output_cursor,json('true'))
              AND ${transcriptProfileSql.web}
              AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
                '$.backend','$.status','$.turnStatus','$.webVerified','$.context.worksetId','$.context.finalizeToken')
                =json_array('${DIRECT_TRANSPORT}','completed','completed',json('true'),t.context_workset_id,t.context_finalize_token)
              THEN 'web' END END`:'NULL'} AS scope,
        i.id AS lead,t.context_workset_id AS workset,t.context_output_cursor AS through,
        substr(COALESCE(i.user_text,t.input_text),1,3000) AS input_text,cur.rowid AS cutoff,cur.received_at AS until_at
      -- Start at the unique current event, then walk its predecessors. After
      -- ANALYZE, scanning a singleton session first can still force a full sort.
      FROM events cur
      CROSS JOIN events e NOT INDEXED ON e.owner_openid=cur.owner_openid AND e.rowid<cur.rowid AND e.received_at<=cur.received_at
      CROSS JOIN sessions s ON cur.event_key=? AND cur.owner_openid=s.owner_openid
      CROSS JOIN tasks t ON t.event_key=e.event_key AND t.owner_openid=s.owner_openid AND t.epoch=s.epoch
      LEFT JOIN context_inputs i ON t.context_version=2 AND i.event_key=e.event_key
      ${c.modelMode?`LEFT JOIN workspace_task_runs z ON z.task_id=t.id AND z.owner_openid=t.owner_openid
        AND z.epoch=t.epoch AND z.admitted=1 AND z.state='finished' AND z.workspace_id IS NULL AND z.cancel_sent=0`:''}
      WHERE s.id=1 AND s.owner_openid=? AND s.epoch=? AND s.kind='private' AND s.halted=0
        AND (s.target_id IS NULL OR s.target_id=s.owner_openid)
        AND cur.processed=1 AND cur.proactive=0 AND cur.conversation_kind='private'
        AND cur.actor_openid=s.owner_openid AND cur.target_id=s.owner_openid AND cur.event_key='c2c:'||cur.target_id||':'||cur.msg_id
        AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
        AND e.actor_openid=s.owner_openid AND e.target_id=s.owner_openid AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
        AND t.active=0 AND t.cancel_requested=0 AND (t.state IN ('completed','incomplete') ${recoverable} ${photoFailure}) AND t.output_text IS NOT NULL
        AND (t.context_version=1 OR (i.intake_task_id=t.id AND i.actor_openid=s.owner_openid AND i.owner_openid=s.owner_openid
          AND i.epoch=s.epoch AND i.source_kind='qq' AND i.state='classified' AND i.input_error IS NULL))
      ORDER BY e.rowid DESC LIMIT ${c.modelMode ? Math.max(normalLimit,CONTINUATION_LIMIT) : 2}
    )
    ${c.modelMode?reportNeighborsSql:''}
    SELECT r.event_order,r.received_at,r.route_reason,r.thinking,r.referenced,r.media,r.input_text,r.through,o.msg_seq,o.state,
      ${c.modelMode?`r.next_order,r.report_next,r.referenced_run,r.id AS proof_id,r.workset AS proof_work,
        r.reference_id AS incoming_ref,d.reference_id AS sent_ref,r.msg_id AS incoming_id,d.message_id AS sent_id,`:''}
      ${photo?photoReceipt:'NULL'} AS photo_receipt,
      r.scope IN ('chat','unmarked') AND r.same_lead AS scoped,r.scope='web' AS web_reply,r.same_lead,r.outcome,
      r.scope='unmarked' AS unmarked,
      CASE WHEN r.scope IN ('chat','unmarked') AND r.same_lead AND (r.event_order+r.through=r.cutoff${c.modelMode?' OR (r.next_order=r.cutoff AND r.report_next=r.cutoff)':''})
          AND r.received_at>=r.until_at-1800000 AND r.outcome='completed'
        THEN (SELECT json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,'$.recallLink')
          FROM workspace_task_runs z WHERE z.task_id=r.id AND z.state='finished' AND z.admitted=1
            AND z.epoch=r.epoch AND z.owner_openid=r.owner_openid) END AS recall_link,
      r.scope='voice' AND r.same_lead AS voice_reply,
      ${c.modelMode?`(d.outbox_id IS NULL AND o.state='sent' AND r.outcome='completed'
        AND EXISTS(SELECT 1 FROM chat_deliveries later WHERE later.outbox_id=o.id
          AND later.event_key=r.event_key AND later.source_task_id=r.id
          AND later.owner_openid=r.owner_openid AND later.epoch=r.epoch AND trim(later.message_id)<>''
          AND later.content=o.content AND later.observed_event_order>=r.cutoff AND later.delivered_at>=r.until_at))`:'0'} AS late,
      ${replies?`(SELECT json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,'$.respondsTo')
        FROM workspace_task_runs z WHERE z.task_id=r.id AND z.state='finished' AND z.admitted=1)`:'NULL'} AS responds_to,
      (o.content=d.content AND length(d.content) BETWEEN 1 AND ${pageLimit} AND r.outcome='completed' AND (r.same_lead OR r.scope='web')) AS exact_page,
      substr(d.content,1,${pageLimit}) AS content,
      d.delivered_at<r.until_at-1800000 AS earlier,d.observed_event_order,d.delivered_at,d.rowid AS receipt,
      CASE WHEN r.lead IS NOT NULL AND r.through BETWEEN 2 AND 32 THEN (
        SELECT json_group_array(json_array(cursor,seq,utterance,arrived,attachment)) FROM (
          SELECT a.cursor,e.rowid AS seq,e.received_at AS arrived,i.raw_attachments_json<>'[]' AS attachment,
            CASE WHEN i.raw_attachments_json='[]' THEN i.user_text ELSE '（QQ 表情）' END AS utterance
          FROM context_worksets w JOIN context_workset_inputs a ON a.workset_id=w.id
          JOIN context_workset_inputs first ON first.workset_id=w.id AND first.cursor=1 AND first.input_id=r.lead
            AND first.relation='new_task' AND first.accepted_by_input_id=r.lead
          JOIN context_inputs i ON i.id=a.input_id JOIN events e ON e.event_key=i.event_key
          JOIN tasks t ON t.id=i.intake_task_id AND t.event_key=i.event_key
          WHERE w.id=r.workset AND w.created_input_id=r.lead AND w.owner_openid=r.owner_openid AND w.epoch=r.epoch
            AND w.creator_actor_openid=r.owner_openid AND (w.consumed_cursor>=r.through OR r.outcome='failed' AND r.scope='chat')
            AND a.cursor BETWEEN 2 AND r.through AND a.relation='add_to_task' AND a.accepted_by_input_id=r.lead
            AND i.owner_openid=r.owner_openid AND i.epoch=r.epoch AND i.actor_openid=r.owner_openid
            AND i.source_kind='qq' AND i.state='classified' AND i.input_error IS NULL AND i.reference_json IS NULL
            AND length(i.user_text) BETWEEN 1 AND 3000 AND substr(trim(i.user_text),1,1)<>'/'
            AND i.reference_task_id IS NULL AND i.reference_work_ids_json='[]'
            AND ((i.raw_attachments_json='[]' AND NOT EXISTS(SELECT 1 FROM context_input_files z WHERE z.input_id=i.id))
              OR (i.raw_attachments_json<>'[]' AND i.user_text GLOB '<faceType=*,faceId="*",ext="*">'
                AND EXISTS(SELECT 1 FROM context_input_files z WHERE z.input_id=i.id AND z.file_index=0 AND z.mime LIKE 'image/%')))
            AND t.context_workset_id=w.id AND t.owner_openid=r.owner_openid AND t.epoch=r.epoch
            AND t.context_version=2 AND t.active=0 AND t.state='merged' AND t.cancel_requested=0
            AND (${c.modelMode?"i.id='ctx:'||i.event_key AND t.input_text=i.user_text AND t.created_at=i.captured_at AND i.captured_at=e.received_at":'1'})
            AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private' AND e.owner_openid=r.owner_openid
            AND e.actor_openid=r.owner_openid AND e.target_id=r.owner_openid AND e.event_key='c2c:'||e.target_id||':'||e.msg_id
            AND e.rowid>r.event_order AND e.rowid<r.cutoff AND e.received_at BETWEEN r.received_at AND r.until_at
          ORDER BY a.cursor
        )
      ) END AS bubbles
    FROM ${c.modelMode?'linked':'recent'} r LEFT JOIN outbox o ON o.owner_openid=r.owner_openid AND o.msg_id=r.msg_id
      AND o.task_id=r.id AND o.event_key=r.event_key AND substr(o.id,1,length(r.id)+6)='task:'||r.id||':'
      AND substr(o.id,length(r.id)+7) GLOB '[1-5]'
      AND NOT EXISTS(SELECT 1 FROM outbox_files f WHERE f.outbox_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM outbox_delivery n WHERE n.outbox_id=o.id AND (n.mode<>'passive' OR n.purpose<>'result'))
    LEFT JOIN chat_deliveries d ON d.outbox_id=o.id AND o.state='sent' AND trim(d.message_id)<>''
      AND d.source_task_id=r.id AND d.event_key=r.event_key AND d.owner_openid=r.owner_openid AND d.epoch=r.epoch
      AND d.observed_event_order>=r.event_order AND d.observed_event_order<r.cutoff
      AND d.delivered_at BETWEEN r.received_at AND r.until_at
    ORDER BY r.event_order DESC,o.msg_seq`, [...(c.modelMode?[c.env.OPENAI_PROJECT_ID]:[]),task.event_key, task.owner_openid, task.epoch,
      ...(photo?[c.env.OPENAI_PROJECT_ID]:[])]);
    for (const part of parts) {
      if (recent.at(-1)?.event_order !== part.event_order){
        const [depth,turnId,contextFrom,episodeFrom,proof,continued,topicStart,move,story,linksEarlier,dependentTurn]=part.thinking?JSON.parse(part.thinking):[];
        if(Array.isArray(story))storyProofs.set(part.event_order,story);
        if(Array.isArray(move))moves.set(part.event_order,move);
        const visibleBridge=confirmedBridge(proof);
        recent.push({ event_order: part.event_order, reason:part.route_reason, reflecting:depth===1, turnId, contextFrom, episodeFrom, ...(continued===1?{continued:true}:{}), ...(dependentTurn===1?{dependentTurn:true}:{}), ...(topicStart===1?{topicStart:true,...(linksEarlier===1?{linksEarlier:true}:{})}:{}), ...(visibleBridge?{visibleBridge}:{}), reference:part.referenced,media:part.media,input_text: part.input_text, through: part.through,
          bubbles: part.bubbles ? JSON.parse(part.bubbles) : [], missed: 1 });
      }
      const row = recent.at(-1);
      if(c.modelMode){
        row.nextOrder=part.next_order;
        if(part.report_next!=null)row.reportNext=part.report_next;
        const plain=!row.bubbles.some(b=>b[4]);
        row.scoped=part.scoped===1&&plain;
        row.unmarked=row.scoped&&part.unmarked===1;
        if(row.scoped&&typeof part.recall_link==='string'&&part.recall_link.length<256)row.recallLink=part.recall_link;
        row.voice=part.voice_reply===1&&plain;
        row.webReply=part.web_reply===1&&plain;
        row.searchCommand=part.web_reply===1&&!part.same_lead;
        row.failed=part.outcome==='failed';
        if(part.photo_receipt){
          // Older photo captions may only qualify for adjacent dialogue.
          // They must never revive image access, provider routing or tools.
          const key=bundle.inputs[0].receivedAt-part.received_at>43200000?'captionProof':'photo';
          row[key]={receipt:part.photo_receipt,...(!row.failed&&part.content?{text:part.content}:{})};
        }
        row.late ||= part.late===1 || part.outcome==='completed'&&(part.state==='pending'||part.state==='sending');
        if(typeof part.responds_to==='string'&&/^event:\d{1,15}$/u.test(part.responds_to))row.respondsTo=part.responds_to;
        row.arrived=part.received_at;
        row.delivered=part.delivered_at;
        row.observed=part.observed_event_order;
        const expectedSeq = row.next === undefined ? (part.media && part.msg_seq === 2 ? 2 : 1) : row.next;
        if(!part.exact_page || part.msg_seq!==expectedSeq)row.unconfirmed=true;
        else (row.pages??=[]).push({at:part.delivered_at,order:part.observed_event_order,
          receipt:part.receipt,text:part.content});
      }
      if (!['cancelled','expired','failed','blocked'].includes(part.state)) row.missed = 0;
      // Never splice together fragments separated by an unconfirmed message.
      if (part.content && (row.next === undefined || part.msg_seq === row.next)
        && row.bubbles.every(([,seq,,at]) => seq <= part.observed_event_order && at <= part.delivered_at)) {
        row.earlier = part.earlier === 1;
        row.output_text = row.output_text ? row.output_text + '\n' + part.content : part.content;
        row.next = part.msg_seq + 1;
      }
    }
    if(c.modelMode)registerReferencedTurn(recent,parts,c.env.OPENAI_PROJECT_ID);
  } else if (bootstrap) recent = await rows(c, `SELECT e.rowid AS event_order,t.input_text,t.output_text,
      (e.conversation_kind='private' AND EXISTS(SELECT 1 FROM outbox o
        WHERE o.task_id=t.id AND o.owner_openid=t.owner_openid AND o.id LIKE 'task:%'
          AND o.state IN ('cancelled','expired','failed','blocked'))
        AND NOT EXISTS(SELECT 1 FROM chat_deliveries d WHERE d.source_task_id=t.id
          AND d.owner_openid=t.owner_openid AND d.epoch=t.epoch)) AS missed
    FROM tasks t
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE (t.owner_openid=? AND t.epoch=? AND t.id<>? AND e.rowid<?)
      AND t.state IN ('completed','incomplete') AND t.output_text IS NOT NULL
    ORDER BY e.rowid DESC LIMIT 2`, [task.owner_openid, task.epoch, task.id, bundle.eventOrder]);
  const missedReply = recent[0]?.missed === 1||!!(recent[0]?.late||recent[0]?.failed);
  const waiting = c.now() - bundle.inputs[0].receivedAt >= 20_000;
  const currentText = bundle.inputs.map(input => input.userText).join('\n');
  if(c.modelMode){
    if(!allowDialogue || afterCursor)throw new RemoteError('conversation_only');
    // Read the actual sequence before the stricter, alternating-turn proof
    // used for routing, repairs and memory changes discards crossed replies.
    for(const row of recent)if(storyProofs.has(row.event_order))registerStorySource(row,storyProofs.get(row.event_order));
    const current=readTurn(bundle.inputs.map(speechText).join('\n'));
    const foreground=await mediaHistory(c,task,bundle,recent.slice(0,normalLimit));
    const contactWindow=keepContactWindow(task,bundle.inputs[0],foreground.slice(0,24));
    const history=await recentDialogue(c,task,bundle,foreground,scene?.limits,current);
    // The headroom is only for an exact match to a previous, still authorized
    // session. Never widen normal retrieval, routing or memory writes.
    let extended;
    const from=recent[0]?.contextFrom;
    if(!foreground.some(r=>r.multimodal)&&recent[0]?.turnId&&Number.isSafeInteger(from)&&history?.lines?.length
        &&!history.background&&!history.photos&&!history.browseSource
        &&history.lines[0].source!=='event:'+from){
      const start=recent.findIndex(r=>r.event_order===from);
      if(start>=0&&start<CONTINUATION_LIMIT){
        const more=await recentDialogue(c,task,bundle,recent.slice(0,start+1),history.limits,current,true);
        if(more?.lines?.length>history.lines.length&&!more.background&&!more.photos&&!more.browseSource
            &&more.lines[0].source==='event:'+from
            &&JSON.stringify(more.lines.slice(-history.lines.length))===JSON.stringify(history.lines))
          extended=more.lines;
      }
    }
    // The broader read-only window must not expand routing or mark evidence.
    if(recent.length>SHORT_TURNS)recent.length=SHORT_TURNS;
    // Preserve photo/web/long turns for provider routing before the strict mark-evidence check.
    // Shallow-clone row objects so in-place mutating `recent` below never wipes `routingRecent`.
    const routingLimits=scene?.limits || history?.limits;
    const routingRecent = routingLimits
      ? routingPrefix(recent,routingLimits,bundle.inputs[0]).map(r => ({ ...r })) : null;
    // Stop at a delivery that was not complete when the next turn began.
    // A later bubble cannot establish that an earlier reply had been seen.
    let at=bundle.inputs[0].receivedAt, order=bundle.inputs[0].eventOrder;
    for(const row of recent){
      if(row.webReply || row.searchCommand || row.unconfirmed || !row.output_text || !Number.isSafeInteger(row.delivered)||row.delivered>at
         ||current.act!=='style'&&row.pages?.some(p=>p.text.length>4000&&Array.from(p.text).length>4000)
         ||row.observed>=order || row.through!==1+row.bubbles.length){
        row.unconfirmed=true;
        row.output_text=null;
        recent.length=recent.indexOf(row)+1;
        break;
      }
      at=row.arrived;order=row.event_order;
    }
    const quoted=bundle.inputs[0].reference?await focusQuote(c,task,bundle,scene,missedReply):null;
    if(!quoted&&scene)focusScene(scene,bundle,recent,missedReply);
    if(scene&&bundle.turn?.life&&(bundle.inputs[0].reference||bundle.turn.life.心事?.length>0))await pairSpokenMoves(c,task,bundle,scene);
    // An empty verified prefix is conclusive. A quote can supply missing
    // limits only when the earlier read had no scope at all.
    const activeLimits = scene?.limits || quoted?.limits || history?.limits;
    const postCaptureReply = !bundle.inputs.some(i=>i.reference||i.attachments?.length||i.voice||i.voiceUnavailable)
      ? await loadPostCaptureCommittedReply(c, task, bundle.inputs[0], activeLimits, history?.lines || [])
      : null;
    // Routing allocates transport. The participant's local state is not
    // disclosed to the classifier or reselected by its topic estimate.
    const participant=!postCaptureReply&&!missedReply&&beginParticipant(c,task,bundle,activeLimits);
    // Both halves must be identical to the original plan and completed
    // response. Keep the comparison local; only pass the three labels on.
    const signals=new Map();
    const last=recent[0];
    if(last&&!missedReply&&!postCaptureReply)registerOpening(last,moves.get(last.event_order));
    for(const r of routingRecent?.slice(0,3)??[]){
      const [plan,result]=moves.get(r.event_order)??[];
      if(!Array.isArray(plan)||plan.length!==4||plan[3]!==[r.input_text,...r.bubbles.map(b=>b[2])].join('\n').trim()
         ||result!==r.output_text&&result!==r.pages.map(p=>p.text).join('\n\n'))break;
      signals.set(r.event_order,plan.slice(0,3));
    }
    const [route]=await Promise.all([chooseProvider(c,task,bundle,routingRecent??routingPrefix(recent,quoted?.limits,bundle.inputs[0]),{postCaptureReply,
      exchangeReady:!postCaptureReply&&history?.exchangeReady,
      questionPending:!postCaptureReply&&history?.questionPending===true,
      moves:routingRecent&&!missedReply&&!postCaptureReply&&activeLimits?.suppressed instanceof Set
        &&bundle.inputs.every(i=>i.eventOrder>activeLimits.withhold&&!activeLimits.suppressed.has(i.eventOrder))
        ?signals:undefined}),participant]);
    if(!route)return null; // New inputs won the cursor before provider allocation.
    const effort=route.provider==='astra'
      ?(c.modelMode==='mixed'&&route.dynamicEffort ? route.dynamicEffort : await taskReasoningEffort(c,task,route.pinnedEffort))
      :null;
    let exploration;
    if(!missedReply&&!postCaptureReply&&route.provider==='astra'&&c.modelMode==='mixed')
      c.startReadings=()=>{exploration??=beginReadings(c,task,route);};
    try{
      const direct=await prepareDialogue(c,task,bundle,recent,{missedReply,waiting,route,effort,quoted,contactWindow,
        limits:activeLimits,dialogue:history?.lines,extended,background:history?.background,
        photos:history?.photos,recall:history?.recall,styleRows:history?.styleRows,browseSource:history?.browseSource,
        postCaptureReply});
      if(!direct)throw new RemoteError('conversation_scope_invalid');
      await exploration?.attach(direct);
      return direct;
    }finally{
      delete c.startReadings;
      exploration?.cancel();
    }
  }
  const effort = await taskReasoningEffort(c,task);
  const artifactIntent = c.env.ADMIN_ONLY === '1' && task.event_key.startsWith('c2c:') && bundle.inputs.length > 1
    ? privateFileIntent(bundle.inputs)
    : requestsFileWork(currentText) ? 'request' : cancelFileWork.test(currentText) ? 'cancel' : 'unchanged';
  // Keep the existing missed-delivery check. Do not attach a work index to
  // the actor's private material, even at a cold start.
  if (bundle.turn?.life) {
    if (missedReply || !lifeMode(task.mode) || artifactIntent === 'request') delete bundle.turn.life;
    else bootstrap = false;
  }
  if (allowDialogue && !afterCursor && artifactIntent === 'unchanged' && !needsExternalResearch(
    currentText.replace(/(?:我|你|咱们?)?今天(?=(?:心情|有点|感觉|觉得|过得|好累|累|开心|很难过|想你|不太好|挺好|好难过))/gu,''))) {
    const direct = await prepareDialogue(c, task, bundle, recent, { missedReply, waiting });
    if (direct) return direct;
  }
  const index = bootstrap ? await buildContextIndex(c, task) : null;
  return { files: [], requiresArtifacts: artifactIntent === 'request', artifactIntent,
    request: { model: MODEL, reasoning: { effort }, service_tier: QQ_SERVICE_TIER, input: [{ role: 'user', content: currentText }],
      tools: [...(task.mode === 'search' ? [{ type: 'web_search' }] : []),
        { type: 'shell', environment: { type: 'container_auto', skills: workspaceSkillReferences(c.env) } }] },
    context: { ...bundle,
      ...(bootstrap ? { bootstrap: recentBootstrap(index,recent.reverse()) } : {}),
      runtimeFacts: { identity: NIHILUX_NAME, conversationKind: task.event_key.startsWith('group:') ? 'group' : 'private',
        ...(missedReply ? { missedReply: true } : {}), ...(waiting ? { waited: true } : {}),
        ...(bundle.previousIntakeNotice ? { previousIntakeNotice:true } : {}),
        model: MODEL, reasoningEffort: effort, webSearch: task.mode === 'search',
        sharedChildModel: SHARED_MODEL, privateChildModel: MODEL, routineChildModel: NATIVE_ROUTINE_MODEL,
        routineChildEffort: 'low', routineChildTools: false, privateChildrenRequireIndividualApproval: true,
        applicationBudgetEnforced: budgetEnforced(c.env), platformBalanceKnown: false,
        date: new Date(c.now() + 8 * 3600_000).toISOString().slice(0, 10), timezone: 'Asia/Singapore' },
      ...(index ? { delta: { maintenance: index.maintenance } } : {}) } };
}

async function deferTask(c, task, code) {
  const now = c.now();
  await run(c, `UPDATE tasks SET next_run_at=CASE WHEN cancel_requested=1 THEN ? ELSE ? END,
    lease_until=0,error_code=?,updated_at=? WHERE id=? AND lease_token=?`,
  [now, now + (task.attempts >= 4 ? 300_000 : POLL_MS), code, now, task.id, task.lease_token]);
}

async function submit(c, task) {
  let body;
  let count;
  try {
    body = await requestSnapshot(c, task);
    const requestBytes = Buffer.byteLength(JSON.stringify(body));
    if (await compactHistory(c, task, 0, requestBytes)) return;
    if (requestBytes > MAX_REQUEST_BYTES) throw new RemoteError('input_token_limit');
    const countInput = input => modelFetch(c, `${OPENAI}/responses/input_tokens`, {
      method: 'POST', headers: openaiHeaders(c.env), body: JSON.stringify({ model: body.model,
        instructions: body.instructions, input, reasoning: body.reasoning, tools: body.tools,
        ...(body.tool_choice === undefined ? {} : { tool_choice: body.tool_choice }) }),
    });
    count = await countInput(body.input);
    if (Number.isSafeInteger(count.input_tokens) && count.input_tokens > MAX_INPUT_TOKENS && body.input.length > 1) {
      const currentCount = await countInput(body.input.slice(-1));
      if (!Number.isSafeInteger(currentCount.input_tokens) || currentCount.input_tokens > MAX_INPUT_TOKENS) {
        throw new RemoteError('input_token_limit');
      }
    }
    if (Number.isSafeInteger(count.input_tokens) && await compactHistory(c, task, count.input_tokens, requestBytes)) return;
  } catch (e) {
    if (['pump_deadline_exhausted', 'network_unknown', 'response_read_unknown', 'file_network_unavailable', 'file_source_pending', 'file_upload_pending'].includes(e.code)
      || e.status === 429 || e.status >= 500) return deferTask(c, task, e.code || 'input_preparation_pending');
    return finish(c, task, 'failed', null, e.code || 'token_count_failed', true);
  }
  if (!Number.isSafeInteger(count.input_tokens) || count.input_tokens < 0 || count.input_tokens > MAX_INPUT_TOKENS) {
    return finish(c, task, 'failed', null, 'input_token_limit', true);
  }
  // Freeze only the admitted, byte-bounded request; no partial per-turn text truncation.
  await run(c, 'UPDATE tasks SET request_json=? WHERE id=? AND lease_token=?',
    [JSON.stringify(body), task.id, task.lease_token]);
  const reserve = TOOL_RESERVE;
  const month = singaporeMonth(c.now());
  const reserved = await first(c, `UPDATE tasks SET state='submitting',budget_month=?,reserved_micros=?,
    budget_micros=?,input_tokens=?,updated_at=?
    WHERE id=? AND lease_token=? AND state='queued' AND cancel_requested=0
      AND EXISTS(SELECT 1 FROM sessions WHERE owner_openid=tasks.owner_openid AND epoch=tasks.epoch AND halted=0)
      AND (${admittedWorkSql('tasks')} OR (event_key NOT LIKE 'c2c:%' AND event_key NOT LIKE 'group:%') OR EXISTS(SELECT 1 FROM events e WHERE e.event_key=tasks.event_key AND e.owner_openid=tasks.owner_openid AND e.reply_deadline>?))
      AND (?=0 OR (${BUDGET_TOTAL_SQL}) + ? <= ?)
    RETURNING *`, [month, reserve, reserve, count.input_tokens, c.now(), task.id, task.lease_token, c.now(), budgetEnforced(c.env) ? 1 : 0, month, month, reserve, MONTHLY_LIMIT]);
  if (!reserved) {
    const current = await first(c, 'SELECT * FROM tasks WHERE id=? AND lease_token=?', [task.id, task.lease_token]);
    if (!current) return;
    if (!current.cancel_requested && await replyWindowExpired(c, current)) {
      return finish(c, current, 'failed', null, 'reply_window_expired', true);
    }
    return finish(c, current, current.cancel_requested ? 'cancelled' : 'budget_blocked', null,
      current.cancel_requested ? null : 'monthly_budget_or_session_changed', true);
  }
  task = reserved;
  // Once this POST starts, an unknown outcome is never automatically submitted again.
  let response;
  try {
    response = await modelFetch(c, `${OPENAI}/responses`, {
      method: 'POST', headers: openaiHeaders(c.env), body: JSON.stringify(body),
    });
  } catch (e) {
    const rejected = (e.status >= 400 && e.status < 500 && e.status !== 408) || e.code === 'pump_deadline_exhausted';
    return finish(c, task, rejected ? 'failed' : 'submission_unknown', null, e.code || 'submission_unknown', rejected);
  }
  if (typeof response.id !== 'string' || !/^resp_[A-Za-z0-9_-]+$/.test(response.id)) {
    return finish(c, task, 'submission_unknown', null, 'missing_response_id');
  }
  const saved = await first(c, `UPDATE tasks SET response_id=?,state='running',updated_at=?,error_code=NULL,
    next_run_at=CASE WHEN cancel_requested=1 THEN ? ELSE ? END
    WHERE id=? AND lease_token=? RETURNING *`, [response.id, c.now(), c.now(), c.now() + POLL_MS, task.id, task.lease_token]);
  if (saved && !['queued', 'in_progress'].includes(response.status)) await settleResponse(c, saved, response);
  else if (saved) await run(c, 'UPDATE tasks SET lease_until=0 WHERE id=? AND lease_token=?', [saved.id, saved.lease_token]);
}

async function settleResponse(c, task, body) {
  if (!['completed', 'failed', 'cancelled', 'incomplete'].includes(body.status)) return deferTask(c, task, 'invalid_response_status');
  if (body.status === 'failed') {
    const providerCode = typeof body.error?.code === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(body.error.code)
      ? body.error.code : 'unavailable';
    console.log(JSON.stringify({ code: 'model_terminal_error', provider_code: providerCode,
      ...(task.event_key.startsWith('acceptance-upgrade:') && typeof body.error?.message === 'string'
        ? { diagnostic: body.error.message.slice(0, 1600).replace(/(?:sk-[A-Za-z0-9_-]+|Bearer\s+\S+)/g, '[redacted]') } : {}) }));
  }
  if (await beginDelegation(c, task, body, delegationIO(c))) return;
  const code = body.status === 'incomplete' ? 'response_incomplete' : body.status === 'failed' ? 'response_failed' : null;
  await finish(c, task, body.status, body, code);
}

async function replyWindowExpired(c, task) {
  return /^(?:c2c|group):/.test(task.event_key) && !await first(c,
    `SELECT t.id FROM tasks t WHERE t.id=? AND (${admittedWorkSql('t')}
      OR EXISTS(SELECT 1 FROM events e WHERE e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.reply_deadline>?))`, [task.id, c.now()]);
}

async function processTask(c, task) {
  if (task.state === 'deciding' && task.active === 0) {
    const handled = await advanceProactive(c, task, { fetch: modelFetch, acceptSpokenInput, get headers() { return openaiHeaders(c.env); } });
    if (!handled) await run(c, `UPDATE tasks SET state='failed',active=0,settled=1,budget_micros=0,
      error_code='group_intake_invalid',lease_until=0,updated_at=? WHERE id=? AND lease_token=? AND lease_until>?`,
    [c.now(), task.id, task.lease_token, c.now()]);
    return; // A decision may promote this ID, but only a fresh main-queue claim may execute it.
  }
  // Pinned conversations cannot own hosted work, children, jobs or code.
  // Leave all older in-flight tasks on their original reconciliation path.
  if(c.modelMode && task.context_version===2 && task.active===1)
    return advanceWorkspaceTask(c, task, workspaceIO(c,task));
  // One routing read avoids visiting every legacy subsystem on every native
  // queue wake. Each selected handler still verifies its own scope and lease.
  const operations = await first(c, `SELECT
    EXISTS(SELECT 1 FROM math_render_runs WHERE task_id=?) AS math,
    EXISTS(SELECT 1 FROM memory_runs WHERE task_id=?) AS memory,
    EXISTS(SELECT 1 FROM delegation_runs WHERE task_id=?) AS delegation,
    EXISTS(SELECT 1 FROM workspace_task_runs WHERE task_id=?) AS workspace,
    (EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=? AND
      (p.state<>'decided' OR p.should_reply<>1 OR EXISTS(SELECT 1 FROM model_events e
        WHERE e.task_id=p.task_id AND e.response_id=p.response_id AND e.processed_at IS NULL)))
      OR EXISTS(SELECT 1 FROM events e WHERE e.event_key=? AND e.owner_openid=? AND e.proactive=1
        AND NOT EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=?))) AS proactive`,
  [task.id, task.id, task.id, task.id, task.id, task.event_key, task.owner_openid, task.id]);
  if (task.context_version === 2 && operations.delegation) {
    const children = await reconcileNativeDelegation(c, task, delegationIO(c));
    c.nativeChildUsage = children.childUsage;
    if (children.checkpoint) {
      c.resumeSoon = true;
      await run(c, `UPDATE tasks SET lease_until=0,next_run_at=?,error_code='workspace_checkpoint_pending'
        WHERE id=? AND lease_token=?`, [c.now() + 1000, task.id, task.lease_token]);
      return;
    }
  }
  if (operations.math && await advanceMathRender(c, task, mathRenderIO(c))) return;
  if (task.event_key === `acceptance-font-setup:${task.id}`) {
    let result;
    try { result = await registerWorkspaceFont(c, task, openaiHeaders(c.env)); }
    catch (error) { result = { state: 'failed', errorCode: error.code || 'font_setup_failed' }; }
    const pending = result.state === 'pending';
    await run(c, `UPDATE tasks SET state=?,active=?,settled=?,budget_micros=0,output_text=?,error_code=?,
      next_run_at=?,updated_at=?,lease_until=0 WHERE id=? AND lease_token=? AND lease_until>?`,
    [pending ? 'queued' : result.state === 'ready' ? 'completed' : result.state === 'upload_unknown' ? 'font_upload_unknown'
      : result.errorCode === 'font_setup_cancelled' ? 'cancelled' : 'failed',
      pending ? 1 : 0, pending ? 0 : 1, JSON.stringify(result), result.errorCode || null,
      c.now() + (pending ? POLL_MS : 0), c.now(), task.id, task.lease_token, c.now()]);
    return;
  }
  if (task.event_key === `acceptance-skill-setup:${task.id}`) {
    const session = await first(c, "SELECT owner_openid,epoch,halted FROM sessions WHERE id=1 AND kind='private'");
    if (task.request_json !== null || task.input_text !== 'Register reviewed QQbot native skills') {
      return finish(c, task, 'failed', null, 'skill_setup_request_invalid', true);
    }
    if (task.cancel_requested || session?.halted || session?.owner_openid !== task.owner_openid || session?.epoch !== task.epoch) {
      return finish(c, task, 'cancelled', null, null, true);
    }
    const result = await registerWorkspaceSkills(c, openaiHeaders(c.env));
    const pending = result.state === 'pending';
    await run(c, `UPDATE tasks SET state=?,active=?,settled=1,budget_micros=0,output_text=?,error_code=?,
      next_run_at=?,updated_at=?,lease_until=0 WHERE id=? AND lease_token=? AND lease_until>?`,
    [pending ? 'queued' : result.state === 'ready' ? 'completed' : 'failed', pending ? 1 : 0,
      JSON.stringify(result), result.errorCode || (pending ? 'skill_setup_pending' : null),
      c.now(), c.now(), task.id, task.lease_token, c.now()]);
    return;
  }
  if (operations.proactive && await advanceProactive(c, task, { fetch: modelFetch, get headers() { return openaiHeaders(c.env); } })) return;
  if (task.context_version === 2) {
    // A late child callback only reconciles its ledger, never reopens its parent.
    if (!task.active) {
      await run(c, 'UPDATE tasks SET lease_until=0 WHERE id=? AND lease_token=?', [task.id, task.lease_token]);
      return;
    }
    return advanceWorkspaceTask(c, task, workspaceIO(c, task));
  }
  if (operations.memory && await advanceMemoryRun(c, task, memoryIO(c))) return;
  if (operations.delegation && await advanceDelegation(c, task, delegationIO(c))) return;
  if (operations.workspace || await useWorkspace(c, task)) return advanceWorkspaceTask(c, task, workspaceIO(c, task));
  if (task.cancel_requested && (!c.completionEvent || !task.response_id)) {
    if (!task.response_id) return finish(c, task,
      task.state === 'queued' ? 'cancelled' : 'cancelled_unknown', null,
      task.state === 'queued' ? null : 'remote_cancellation_unconfirmed', task.state === 'queued');
    try {
      const result = await modelFetch(c, `${OPENAI}/responses/${encodeURIComponent(task.response_id)}/cancel`, {
        method: 'POST', headers: openaiHeaders(c.env),
      });
      return ['queued', 'in_progress'].includes(result.status)
        ? deferTask(c, task, 'cancel_pending') : await settleResponse(c, task, result);
    } catch (e) {
      // Cancellation can race completion. Read the original response instead of resubmitting work.
      try {
        const result = await modelFetch(c, `${OPENAI}/responses/${encodeURIComponent(task.response_id)}`, { headers: openaiHeaders(c.env) });
        if (!['queued', 'in_progress'].includes(result.status)) return await settleResponse(c, task, result);
        if (e.status >= 400 && e.status < 500 && e.status !== 429) {
          return finish(c, task, 'cancelled_unknown', null, e.code || 'remote_cancellation_unconfirmed');
        }
      } catch (readError) {
        if ([400, 401, 403, 404, 410].includes(readError.status)) {
          return finish(c, task, 'response_unknown', null, 'response_unavailable');
        }
      }
      if (task.attempts >= 3) return finish(c, task, 'cancelled_unknown', null, 'remote_cancellation_unconfirmed');
      return deferTask(c, task, e.code || 'cancel_failed');
    }
  }
  if (task.state === 'queued') {
    if (await replyWindowExpired(c, task)) return finish(c, task, 'failed', null, 'reply_window_expired', true);
    return submit(c, task);
  }
  if (task.state === 'submitting') return finish(c, task, 'submission_unknown', null, 'submission_interrupted');
  if (task.state === 'submission_unknown') {
    return run(c, 'UPDATE tasks SET lease_until=0,next_run_at=? WHERE id=? AND lease_token=?',
      [c.now() + 3600_000, task.id, task.lease_token]);
  }
  if (task.state !== 'running' || !task.response_id) return finish(c, task, 'failed', null, 'invalid_task_state');
  try {
    const result = await modelFetch(c, `${OPENAI}/responses/${encodeURIComponent(task.response_id)}`, { headers: openaiHeaders(c.env) });
    if (['queued', 'in_progress'].includes(result.status)) {
      // Polling is expected progress, not an error retry. No loop or sleep in this invocation.
      return run(c, `UPDATE tasks SET attempts=0,next_run_at=CASE WHEN cancel_requested=1 THEN ? ELSE ? END,
        lease_until=0,updated_at=?,error_code=NULL WHERE id=? AND lease_token=?`,
      [c.now(), c.now() + POLL_MS, c.now(), task.id, task.lease_token]);
    }
    return await settleResponse(c, task, result);
  } catch (e) {
    if ([400, 401, 403, 404, 410].includes(e.status)) return finish(c, task, 'response_unknown', null, 'response_unavailable');
    return deferTask(c, task, e.code || 'poll_failed');
  }
}

async function claimTask(c, targetTaskId, intakeOnly=false) {
  const now = c.now();
  // Queue wakes already name their task. For a general wake start with
  // the much smaller set of active/deciding tasks and pending callbacks.
  // A pending callback alone never authorizes a lease. The exact checks
  // below run against that task in the same atomic UPDATE. "deciding"
  // is transient even when ANALYZE saw only completed tasks at rest.
  const source = targetTaskId ? 'tasks WHERE id=?' : `(
      SELECT id AS candidate FROM tasks WHERE active=1
      UNION SELECT id FROM tasks WHERE unlikely(state='deciding')
      UNION SELECT task_id FROM workspace_events WHERE processed_at IS NULL
      UNION SELECT task_id FROM model_events WHERE processed_at IS NULL
    ) wake CROSS JOIN tasks WHERE tasks.id=wake.candidate`;
  const order = targetTaskId ? '' : 'ORDER BY cancel_requested DESC,next_run_at,id LIMIT 1';
  // A webhook can lend time only for pure local admission. A concurrent
  // promotion must never turn this short-lived wake into a speaker POST.
  const eligible = intakeOnly ? `(${contextIntakeAllowedSql('tasks')}
    AND tasks.id NOT GLOB 'qqasr-*' AND tasks.error_code IS NULL
    AND tasks.request_json IS NULL AND tasks.response_id IS NULL AND tasks.context_workset_id IS NULL
    AND EXISTS(SELECT 1 FROM context_inputs i JOIN sessions s ON s.id=1 AND s.kind='private'
        AND s.owner_openid=i.owner_openid AND s.epoch=i.epoch AND s.target_id=i.owner_openid
      JOIN events e ON e.event_key=i.event_key AND e.owner_openid=s.owner_openid
      JOIN qq_task_models_v1 m ON m.task_id=i.intake_task_id AND m.epoch=i.epoch AND m.owner_openid=i.owner_openid
      WHERE i.intake_task_id=tasks.id AND i.event_key=tasks.event_key AND i.state='captured'
        AND i.source_kind='qq' AND i.raw_attachments_json='[]' AND i.input_error IS NULL
        AND i.reference_json IS NULL AND e.reply_deadline>? AND m.provider IS NULL)
    AND NOT EXISTS(SELECT 1 FROM tasks a WHERE a.owner_openid=tasks.owner_openid AND a.active=1)
    AND NOT EXISTS(SELECT 1 FROM tasks a WHERE a.owner_openid=tasks.owner_openid
      AND a.epoch=tasks.epoch AND a.id<>tasks.id AND unlikely(a.state IN ('deciding','waiting','queued','running','submitting')))
    AND NOT EXISTS(SELECT 1 FROM workspace_task_runs w WHERE w.task_id=tasks.id)
    AND NOT EXISTS(SELECT 1 FROM proactive_runs p WHERE p.task_id=tasks.id))` : `(active=1 OR (state='deciding' AND active=0) OR EXISTS(SELECT 1 FROM workspace_events e JOIN workspace_task_runs w ON w.task_id=e.task_id
      WHERE e.task_id=tasks.id AND e.processed_at IS NULL AND w.state<>'finished')
    OR EXISTS(SELECT 1 FROM workspace_events e JOIN math_render_native_runs n ON n.task_id=e.task_id AND n.session_id=e.session_id
      WHERE e.task_id=tasks.id AND e.processed_at IS NULL AND n.owner_openid=tasks.owner_openid AND n.epoch=tasks.epoch)
    OR EXISTS(SELECT 1 FROM model_events m WHERE m.task_id=tasks.id AND m.processed_at IS NULL
    AND (tasks.state='running' OR EXISTS(SELECT 1 FROM memory_runs r WHERE r.task_id=tasks.id AND r.response_id=m.response_id)
      OR EXISTS(SELECT 1 FROM delegation_runs r WHERE r.task_id=tasks.id AND r.response_id=m.response_id)
      OR EXISTS(SELECT 1 FROM proactive_runs r WHERE r.task_id=tasks.id AND r.response_id=m.response_id)
      OR EXISTS(SELECT 1 FROM math_render_runs r WHERE r.task_id=tasks.id AND r.response_id=m.response_id))))`;
  return first(c, `UPDATE tasks SET lease_token=?,lease_until=?,attempts=attempts+1
    WHERE id=(SELECT tasks.id FROM ${source} AND next_run_at<=? AND lease_until<=?
      AND ${eligible} AND ${processingScope(c.env,'tasks')} ${order})
      AND lease_until<=? RETURNING *,${choiceSql(c.env,'tasks')} AS pinned_mode`,
  [c.uuid(), now + (intakeOnly ? 12_000 : LEASE_MS), ...(targetTaskId ? [targetTaskId] : []), now, now, ...(intakeOnly?[now]:[]), now]);
}

export async function runModelTask(taskId, env, options = {}) {
  if (maintenanceEnabled(env)) return { status: 'idle', taskId, state: 'maintenance' };
  if (!env.DB) throw new Error('database_unconfigured');
  const c = context(env, options);
  c.prepareInputFiles = options.prepareInputFiles || prepareInputFiles;
  c.collectOutputFiles = options.collectOutputFiles || collectOutputFiles;
  const preparingAt=c.now();
  const intakeOnly=options.intakeOnly===true;
  if(intakeOnly&&(!modelRouting(env)||!taskId))return {status:'idle',taskId,state:'disabled'};
  const task = await claimTask(c, taskId, intakeOnly);
  if (!task) {
    const current = await first(c, 'SELECT state FROM tasks WHERE id=?', [taskId]);
    return { status: 'idle', taskId, state: current?.state || 'not_found' };
  }
  c.modelMode = task.pinned_mode || null;
  c.dialogueTiming={preparingAt,leaseMs:c.now()-preparingAt};
  if(intakeOnly){
    if(!c.modelMode||task.state!=='deciding'||task.active)throw new RemoteError('invalid_admission');
    c.fetch=()=>{throw new RemoteError('local_admission_only')};
  }
  if (!c.modelMode || task.state==='deciding') c.deadline=Math.min(c.deadline,c.now()+24_000);
  const originalFetch=c.fetch;
  installInterpretation(c,originalFetch);
  c.fetch=(url,init={})=>{
    const target = new URL(url instanceof Request ? url.url : url);
    const deep = target.origin==='https://api.deepseek.com';
    const open = target.origin==='https://api.openai.com';
    // Enforce the chosen provider below voice, classification, file, child
    // and model adapters. A failed request never enables another provider.
    const deepSpeech=target.href==='https://api.deepseek.com/v1/tools/asr' && task.id.startsWith('qqasr-')
      && task.state==='deciding' && init.body instanceof FormData;
    const deepChat=target.href==='https://api.deepseek.com/chat/completions' && c.provider==='deepseek';
    const openSpeech=target.href==='https://api.openai.com/v1/audio/transcriptions' && task.id.startsWith('qqasr-')
      && task.state==='deciding' && c.modelMode==='astra' && init.body instanceof FormData;
    const openChat=target.href==='https://api.openai.com/v1/responses' && c.provider==='astra';
    const auth=new Headers(init.headers).get('Authorization');
    if ((open && c.modelMode && (c.modelMode==='deepseek' || !openSpeech&&!openChat || init.method!=='POST'
        || auth!=='Bearer '+c.env.OPENAI_API_KEY || !c.env.OPENAI_API_KEY || c.env.OPENAI_API_KEY===c.env.OPENAI_PUBLIC_API_KEY)) ||
      (deep && (!['mixed','deepseek'].includes(c.modelMode) || !deepChat&&!deepSpeech
        || !hasDeepSeek(c.env) || init.method!=='POST' || auth!=='Bearer '+c.env.DEEPSEEK_API_KEY)))
      throw new RemoteError('model_route_blocked');
    return originalFetch(url,init);
  };
  c.debugProviderErrors = task.event_key.startsWith('acceptance-');
  if (task.response_id != null && !c.completionEvent) c.completionEvent = !!await first(c,
    'SELECT webhook_id FROM model_events WHERE task_id=? AND response_id=? AND processed_at IS NULL LIMIT 1', [taskId, task.response_id]);
  await processTask(c, task);
  // Reuse the post-run state read. An isolated, fully checkpointed reading
  // can request a fresh speaking lease from the same Queue invocation. This
  // bit is only a scheduling hint; never send evidence across the binding.
  const reading=task.state==='queued' && c.modelMode==='mixed' && c.resumeSoon && (c.provider==='deepseek' || c.fallbackReserved);
  let current;
  if(reading||c.resumeSoon&&c.releasedRevision)try{
    current=c.releasedRevision?await revisionHint(c,task):await first(c, `SELECT t.state,EXISTS(
      SELECT 1 FROM qq_task_models_v1 m
      JOIN workspace_task_runs w ON w.task_id=m.task_id AND w.epoch=m.epoch AND w.owner_openid=m.owner_openid
      JOIN events e ON e.event_key=t.event_key AND e.owner_openid=m.owner_openid
      JOIN sessions s ON s.id=1 AND s.owner_openid=m.owner_openid AND s.epoch=m.epoch AND s.halted=0
      WHERE m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch
        AND m.mode='mixed'
        AND ((m.provider='astra' AND (m.reason='empty_handoff')=?) OR (m.provider='deepseek' AND m.reason='astra_fallback' AND ?=1))
        AND t.state='running' AND t.active=1 AND t.cancel_requested=0 AND t.error_code='workspace_checkpoint_pending'
        AND t.lease_token=? AND t.lease_until=0 AND t.next_run_at=t.updated_at AND t.next_run_at<=?
        AND w.state='preparing' AND w.admitted=0 AND w.workspace_id IS NULL AND w.submission_key IS NULL
        AND CASE WHEN m.reason IN ('empty_handoff','astra_fallback') THEN json_type(CASE WHEN json_valid(w.snapshot_json)
              THEN w.snapshot_json END,'$.earlierDialogueAttempts[0].error')='text'
            ELSE json_type(CASE WHEN json_valid(w.snapshot_json) THEN w.snapshot_json END,'$.observation')='object' END
        AND NOT EXISTS(SELECT 1 FROM events later NOT INDEXED WHERE later.rowid>e.rowid AND later.owner_openid=t.owner_openid)
        AND NOT EXISTS(SELECT 1 FROM workspace_events x WHERE x.task_id=t.id AND x.processed_at IS NULL)
        AND NOT EXISTS(SELECT 1 FROM model_events x WHERE x.task_id=t.id AND x.processed_at IS NULL)
    ) AS speaker_ready FROM tasks t WHERE t.id=?`,[Number(!!c.emptyReserved),Number(!!c.fallbackReserved),task.lease_token,c.now(),taskId]);
  }catch{
    // A failed scheduling hint must not strand a paid reading.
    console.log(JSON.stringify({code:'qq_speaker_hint_unavailable'}));
  }
  current??=await first(c, 'SELECT state FROM tasks WHERE id=?', [taskId]);
  return { status: 'processed', taskId, state: current?.state || 'not_found', ...(c.resumeSoon ? { resumeSoon: true } : {}),
    ...(current?.speaker_ready===1 ? (c.emptyReserved||c.fallbackReserved)?{handoffReady:true}:{speakerReady:true} : {}),
    ...(current?.revision_ready===1 ? { revisionReady:true } : {}) };
}

// A merge clears the provider and the obsolete observation. Only the
// batch this lease just merged may advance immediately. All other later
// events keep their own wake, including commands and unrelated messages.
// Use a bounded cursor lookup to avoid scanning the owner's history.
async function revisionHint(c,task){
  const {through,snapshot,proof}=c.releasedRevision, now=c.now();
  return first(c,`WITH released AS MATERIALIZED (
    SELECT t.id,t.owner_openid,t.epoch,e.rowid head,k.id work,k.created_input_id origin,k.accepted_cursor cursor
    FROM tasks t
    JOIN sessions s ON s.id=1 AND s.kind='private' AND s.owner_openid=t.owner_openid
      AND s.target_id=t.owner_openid AND s.epoch=t.epoch AND s.halted=0
    JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.owner_openid=t.owner_openid AND m.epoch=t.epoch
    JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    JOIN context_worksets k ON k.id=t.context_workset_id AND k.current_task_id=t.id AND k.owner_openid=t.owner_openid AND k.epoch=t.epoch
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
    WHERE t.id=? AND t.lease_token=? AND t.lease_until=0 AND t.next_run_at=t.updated_at AND t.next_run_at<=?
      AND (t.active=1 AND t.cancel_requested=0 AND t.state='running' AND t.error_code='workspace_checkpoint_pending')
      AND (t.context_version=2 AND w.admitted=0 AND w.workspace_id IS NULL AND w.state='preparing'
        AND w.submission_key IS NULL AND w.snapshot_json=? AND w.baseline_json=?)
      AND (m.mode='mixed' AND m.provider IS NULL AND m.reason IS NULL AND m.chosen_day IS NULL)
      AND (k.closed_at IS NULL AND k.next_task_id IS NULL AND k.submitted_cursor=0 AND k.consumed_cursor=0
        AND k.accepted_cursor BETWEEN 2 AND 32 AND k.accepted_cursor>?)
      AND (e.reply_deadline>? AND e.processed=1 AND e.proactive=0 AND e.conversation_kind='private'
        AND e.target_id=t.owner_openid AND e.actor_openid=t.owner_openid)
      AND NOT EXISTS(SELECT 1 FROM workspace_events x WHERE x.task_id=t.id AND x.processed_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM model_events x WHERE x.task_id=t.id AND x.processed_at IS NULL)
  ), merged AS MATERIALIZED (
    SELECT b.rowid seq FROM released p
    CROSS JOIN context_workset_inputs l ON l.workset_id=p.work AND l.accepted_by_input_id=p.origin
    CROSS JOIN context_inputs i ON i.id=l.input_id AND i.owner_openid=p.owner_openid AND i.epoch=p.epoch
    CROSS JOIN events b ON b.event_key=i.event_key AND b.owner_openid=p.owner_openid
    CROSS JOIN tasks f ON f.id=i.intake_task_id AND f.event_key=i.event_key AND f.owner_openid=p.owner_openid AND f.epoch=p.epoch
    CROSS JOIN qq_task_models_v1 q ON q.task_id=f.id AND q.owner_openid=p.owner_openid AND q.epoch=p.epoch
    WHERE l.cursor BETWEEN 2 AND p.cursor AND l.relation='add_to_task' AND i.state='classified'
      AND (f.context_workset_id=p.work AND f.state='merged' AND f.active=0 AND f.lease_until=0 AND f.cancel_requested=0)
      AND (q.mode='mixed' AND q.provider IS NULL AND b.rowid>p.head AND b.reply_deadline>? AND b.processed=1
        AND b.proactive=0 AND b.conversation_kind='private' AND b.actor_openid=p.owner_openid AND b.target_id=p.owner_openid)
  ) SELECT state,EXISTS(SELECT 1 FROM released p WHERE (SELECT COUNT(*) FROM merged)=p.cursor-1
      AND NOT EXISTS(SELECT 1 FROM events later NOT INDEXED WHERE later.rowid>p.head
        AND later.owner_openid=p.owner_openid AND later.rowid NOT IN (SELECT seq FROM merged))) AS revision_ready
    FROM tasks WHERE id=?`,[task.id,task.lease_token,now,snapshot,proof,through,now+95000,now+95000,task.id]);
}

export function installInterpretation(c,originalFetch){
  // One classifier. A legacy forecast comparison or, after private
  // authorization, up to two interpretations of that same text only.
  // Reuse the runtime's maintenance gate, request accounting and test transport.
  if (c.modelMode==='mixed') {
    let used=false,compared=false,paired=false;
    let matched=false;
    c.matchCondition=async(_,opts)=>{
      const joint=opts.system===jointMatchSystem;
      if(matched||!used||c.provider!=='astra'||(!joint&&opts.system!==matchSystem&&opts.system!==memoryMatchSystem)||!hasDeepSeek(c.env)
         ||typeof opts.user!=='string'||opts.user.length>(joint?5000:2500))throw new RemoteError('model_route_blocked');
      matched=true;
      const r=await originalFetch('https://api.deepseek.com/chat/completions',{
        method:'POST',redirect:'manual',signal:AbortSignal.timeout(1650),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.env.DEEPSEEK_API_KEY},
        body:JSON.stringify({model:DEEPSEEK_MODEL,thinking:{type:'disabled'},temperature:0,max_tokens:joint?144:84,stream:false,
          response_format:{type:'json_object'},messages:[{role:'system',content:opts.system},{role:'user',content:opts.user}]})});
      if(!r.ok)return null;
      const data=await r.json(),choice=data?.choices?.[0];
      if(choice?.finish_reason!=='stop'||choice.message?.tool_calls?.length)return null;
      return {content:choice.message.content};
    };
    c.plannerFetch=(url,init={})=>{
      if ((used&&(!paired||compared)) || c.provider || url!=='https://api.deepseek.com/chat/completions'
          || !hasDeepSeek(c.env) || init.method!=='POST' || init.redirect!=='manual'
          || new Headers(init.headers).get('Authorization')!=='Bearer '+c.env.DEEPSEEK_API_KEY
          || typeof init.body!=='string' || init.body.length>6000) throw new RemoteError('model_route_blocked');
      const b=JSON.parse(init.body);
      if (b.model!==DEEPSEEK_MODEL || b.thinking?.type!=='disabled' || b.stream!==false
          || b.temperature!==0 || !Number.isInteger(b.max_tokens) || b.max_tokens<1 || (b.max_tokens>160&&b.max_tokens!==384&&!isEventPlan(b))
          || b.response_format?.type!=='json_object' || Object.keys(b).length!==7
          || !Array.isArray(b.messages) || b.messages.length!==2
          || !b.messages.every((m,i)=>m.role===(i?'user':'system') && typeof m.content==='string' && Object.keys(m).length===2))
        throw new RemoteError('model_route_blocked');
      if(used){
        if(b.max_tokens!==112||b.messages[0].content!==describe)throw new RemoteError('model_route_blocked');
        compared=true;
      }else{
        paired=b.max_tokens===384&&b.messages[0].content.endsWith(discover);
        if(b.max_tokens>160&&!paired&&!isEventPlan(b))throw new RemoteError('model_route_blocked');
        if(!paired)armReadings(c,originalFetch,b);
        used=true;
      }
      return originalFetch(url,init);
    };
  }
}

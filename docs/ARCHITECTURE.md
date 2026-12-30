# 一条私聊消息怎样变成回复

## 1　请求与权限

[Pages](../pages/_worker.js) 原样把请求交给 `QQ_PROBE`，不解析或重新编码正文。入口 [worker.mjs](../src/worker.mjs) 公开的路由如下。

| 方法与路径 | 输入与判断 | 结果 |
| --- | --- | --- |
| `GET /health` | 检查 QQ AppID 和 AppSecret 是否配置 | 200 或 503，显式说明未查数据库 |
| `POST /qq-webhook` | 核对 AppID、签名时间戳、Ed25519 签名和原始字节。正文上限 256 KiB | `op=13` 返回挑战签名。`op=0` 处理事件，确认格式为 `{"op":12,"d":0}` |
| `POST /openai-webhook` | 入口检查签名头格式、时间，转发原始正文和签名头 | 引擎独立完成签名验证与回调去重 |
| 其他路径 | 无匹配公开入口 | 404，错误方法可返回 405 |

[路由](../src/state.mjs) 从官方私聊事件提取操作者与目标。群成员身份、显示名称、消息正文和模型输出均不能授予管理员权限。[运行时](../src/runtime.mjs) 在未绑定时只允许新鲜、无附件、无引用且口令匹配的官方单聊消息原子认领 `sessions.id=1`。口令不会进入正常上下文。管理员判定还存在于任务领取、投递和维护路径，见 [admin-scope.mjs](../src/admin-scope.mjs)。

## 2　持久化、排队与恢复

入口按消息标识去重，在 D1 写入事件、上下文、任务或出站回执。`enqueueMessageTasks` 和 `messageHandoffReady` 判断是否可将处理权交给队列。`pump` 推进就绪任务。收到 HTTP 200 可以表示事件已确认或已静默忽略，不能据此判断消息已发送。

队列消费者由入口独占，通过 `SG_RUNNER` 对自身 `fetch` 发起带签名的内部请求。队列唤醒会核对签名和时间，区分确认、延后和失败。每 20 分钟的计划任务也通过该绑定工作。后台维护更新活动、归档及费用索引。`/proactive` 的用户授权、消息资格和实际投递仍各自检查。

服务绑定 `AI_ENGINE` 连接 [engine.mjs](../src/engine.mjs)。`/model-status` 提供内部状态，`/admit` 与 `/run` 处理任务，`/subject-llm` 服务角色判断，`/completion` 处理受验证的模型回调。入口及引擎均不需要独立公网域名。

## 3　会话与角色

1. [context-inputs](../src/context-inputs.mjs)、[chat-context](../src/chat-context.mjs) 和 [qq-pacing](../src/qq-pacing.mjs) 处理连续消息、输入批次、引用和任务被新输入接替的情况。
2. [turn-frame](../src/turn-frame.mjs) 分析话题、指代和表达意图。[qq-models](../src/qq-models.mjs) 结合媒体、语境、预算和模式选择路线。通用词表可按项目需求在本地扩展。
3. [nihilux-person65](../src/nihilux-person65.mjs)、[nihilux-actor](../src/nihilux-actor.mjs) 和 [qq-life-wire](../src/qq-life-wire.mjs) 描述人物视角和回复格式。公开素材走 [canon-retrieve](../src/canon-retrieve.mjs)。个人记忆、历史证据与剧情资料分别管理。
4. [qq-dialogue](../src/qq-dialogue.mjs)、[model-runtime](../src/model-runtime.mjs) 组织调用。[qq-transcribe](../src/qq-transcribe.mjs) 处理对应格式的语音。[files](../src/files.mjs) 负责附件来源限制。未确认的上传、回调或发送均需按现有状态机核查。
5. [delivery](../src/delivery.mjs) 与 [runtime](../src/runtime.mjs) 结合出站状态及 QQ 送达标识保存回执。角色档案、意愿与记忆更新依赖可用的送达证据。兼容旧提示的摘要用于验证程序版本，无法用来恢复用户聊天。

## 4　数据分区

| 领域 | 主要对象 |
| --- | --- |
| 归属及偏好 | `sessions`、`chat_options`、`reasoning_options`、`qq_model_options_v2` |
| 输入与投递 | `events`、`tasks`、`outbox`、`outbox_delivery`、`model_events`、`chat_events`、`chat_deliveries` |
| 多轮上下文 | `context_inputs`、`context_worksets`、`context_memory_*`、`agent_context_*` |
| 人物与记忆 | `nihilux_memory_v2`、`nihilux_intents_v2`、`nihilux_intent_events`、`nihilux_subject_state_v1`、`nihilux_chapters65` |
| 公开资料 | `nihilux_archive13_47`、`nihilux_archive25_*`、`nihilux_public53` |
| 费用及运维 | `qq_d1_day24`、`qq_activity25`、`qq_spend25`、`qq_ai55` |
| 兼容附件及工作区 | `input_files`、`generated_files`、`workspace_*`、`math_render_*`、`delegation_*` |

完整约束、触发器、视图和索引在 [schema.sql](../db/schema.sql)。使用新命名空间的新库与既有部署不保证直接兼容。归档章节表也在首次写入路径按需创建，建库 SQL 预先建立该结构。不要在未做映射验证的旧库上直接运行。

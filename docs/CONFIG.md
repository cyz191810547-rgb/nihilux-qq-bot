# 配置与密钥

所有参数都以 [settings.example.json](../deploy/settings.example.json) 为起点。只改自己的 `deploy/settings.local.json`。配置生成器 [configure.mjs](../scripts/configure.mjs) 仅写本地文件，不创建云资源。真实 ID 即使属于普通变量也不要公开。

## 资源映射

下表用 `P` 表示自选前缀。

| 资源 | 名称 | 绑定与作用 |
| --- | --- | --- |
| Pages | `P-pages` | 生产分支 main，静态根仅 `pages/`，`QQ_PROBE` 服务绑定到 `P-gateway` |
| QQ 入口 Worker | `P-gateway` | `DB`、`AI`、`AI_TASKS`、`AI_ENGINE` 和 `SG_RUNNER`。`SG_RUNNER` 是此 Worker 自身的服务绑定 |
| 推理 Worker | `P-engine` | `DB`、`AI`、`AI_TASKS`。只通过内部请求访问 |
| D1 | `P-db` | 两端使用同一 UUID。表结构见 [schema.sql](../db/schema.sql) |
| Queues | `P-tasks` | 两端生产、入口消费。每批 1 条，等候 1 秒，最多 5 次重试，重试延时 60 秒，建议保留 86400 秒 |
| Cron | 入口 `*/20 * * * *` | UTC 每小时的 00、20、40 分触发。维护模式跳过常规运行 |

两个 Worker 使用 `nodejs_compat` 和相同兼容日期。均关闭 `workers_dev` 和 `preview_urls`。示例使用 `targeted` 部署位置，`aws:ap-southeast-1` 是位置提示，不创建 AWS 主机。服务绑定内的 `engine.internal`、`qq-queue.internal` 是逻辑请求地址，无需注册 DNS。参见 [Placement](https://developers.cloudflare.com/workers/configuration/placement/) 和 [Cron](https://developers.cloudflare.com/workers/configuration/cron-triggers/)。

## 本地参数

| 参数 | 写法和影响 |
| --- | --- |
| `prefix` | 4–39 位小写字母、数字和单连字符，字母开头、字母或数字结尾。提前核对全局 Pages 名和账号内资源名 |
| `databaseId` | 新 D1 的 UUID。数据库名按前缀推导 |
| `appId` | QQ 控制台数字 AppID，JSON 字符串，仅生成到入口 `QQ_APP_ID` |
| `openaiProject` | OpenAI 私有项目的 `proj_` 开头标识，两端使用同一 `OPENAI_PROJECT_ID` |
| `openaiOrg` | 组织路由需要时填 `org-` 或 `org_` 开头的标识，留空则不设 `OPENAI_ORG_ID` |
| `region` | 服务商和区域的组合。改动前核对目标区域支持及延时 |
| `model` | `mixed`、`astra` 或 `deepseek`，控制 `QQ_MODEL_DEFAULT`。会话中的显式选择可覆盖默认值 |
| `bindUntil` | 默认空。首次认领时填写未来 30 分钟内、以 Z 结尾的 UTC 时间。建议十分钟。生成器在维护模式下拒绝开放窗口 |
| `maintenance` | 首次部署为 `true`。对应 `MAINTENANCE_MODE`。引擎与入口都按同一值部署 |
| `budgetEnforcement` | `on` 为建议值。`off` 关闭部分应用预算拦截，相关统计和单独的路由限制仍可能运行 |
| `personaLog` | 默认 `false`，关闭 `QQ_PERSONA_LOG` 对应的事件写入。需要更完整的人格跟踪且接受额外持久化时可设 `true`。这不会消除聊天和上下文存储 |
| `workspace.fontFile` | 可选，兼容工作区自建字体文件 ID，属自己的模型项目。配置后使用 `droid-fallback-v1`。聊天模式可留空 |
| `workspace.skills` | 默认空数组。可选填 3 组不同的 `{ "type": "skill_reference", "skill_id": "…", "version": "1" }`，版本用正整数字符串。检查规则见 [workspace-skill-registry](../src/workspace-skill-registry.mjs) |

## 密钥只放在对应 Worker

| 所属 | 密钥名 | 获取或生成方式 | 缺失时 |
| --- | --- | --- | --- |
| 入口 | `QQ_APP_SECRET` | 同一个 QQ 机器人的 AppSecret | `/health` 未就绪，不能验签或取访问令牌 |
| 入口 | `QQ_DISPATCH_KEY` | 独立随机值，建议 32 随机字节编码为 64 位十六进制 | 自调用、队列与定时唤醒无法正常工作 |
| 入口 | `OWNER_BIND_TOKEN` | 专用一次性无空格随机值，建议 32 字节十六进制串。校验范围 24–256 字符 | 无法首次认领。绑定后撤销 |
| 引擎 | `OPENAI_API_KEY` | 私有模型项目的 API Key | Astra 和依赖该项目的功能不可用 |
| 引擎 | `DEEPSEEK_API_KEY` | 独立 DeepSeek API Key。混合与纯 DeepSeek 模式需要 | 不可假定会自动降级。切换时会检查引擎可用性 |
| 引擎 | `OPENAI_WEBHOOK_SECRET` | 本项目对应回调端点的 `whsec_` 签名密钥 | 需要模型完成回调的流程可能停滞 |
| 引擎 | `QQ_PROSPECT_KEY` | 单独生成 32 个随机字节，编码为恰好 64 个十六进制字符 | 需要受保护短期状态的路径不可用 |

不要重复使用上述值。可用密码管理器生成随机十六进制串，或在受信本地终端用标准随机数工具直接送入受保护存储。录屏和 Agent 日志中不得显示。Wrangler 的 `secret put` 与 `secret delete` 会发布版本，应核实目标。每个 Worker 独立管理密钥，`.dev.vars` 只供本地调试。

## 路由、费用与可选能力

- 生成器固定 `ADMIN_ONLY=1`、`CONTEXT_RUNTIME_VERSION=2`、`QQ_MODEL_ROUTING=1`、`QQ_LIFE=1`。引擎还设置 `QQ_DIALOGUE=1`、`QQ_DECISIONS=1`、`QQ_STANCE_MODE=0`、`WORKSPACE_BACKEND=agents`。主路径仅限绑定私聊。不要通过关闭管理员模式来排查部署。
- [模型策略](../src/qq-model-policy.mjs) 使用 `gpt-6.3-astra` 和 `deepseek-flash`。Astra 请求使用 Responses API，DeepSeek 聊天使用 Chat Completions。语音路径按配置使用 QQ 提供的转写、DeepSeek ASR 或 OpenAI `gpt-transcribe`。实际请求是否支持这些标识、工具和参数由目标账号决定。
- `AI` 为 Workers AI 绑定。代码引用 `@cf/baai/bge-m3`、`@cf/baai/bge-reranker-base` 和 `@cf/openai/gpt-oss-120b`，分别用于向量、重排和特定回看。调用受预算、开关、可用性等条件约束。`QQ_EXPLORE_MODE`、`QQ_MIXED_READING`、`QQ_ACTOR_ENGINE`、`QQ_TURN_PLANNER`、`QQ_PROSPECT_MODE`、`ASTRA_CACHE_MODE` 等高级开关保持源码默认分支，生成器不接受透传覆盖。
- `/额度` 管理混合模式的轮数。Astra 日费用策略还使用 3.50、4.50、6.00 美元三档估算阈值。D1 和 Workers AI 另有调用保护。它们都不能当作供应商账单上限。上线前另设供应商预算、警报和最低必要权限，检查 [state.mjs](../src/state.mjs)、[qq-model-policy.mjs](../src/qq-model-policy.mjs) 与 [nihilux-binding.mjs](../src/nihilux-binding.mjs)。
- 兼容代码保留共享项目和代理工作区。默认不开通共享项目。若另行开发共享路径，`OPENAI_PUBLIC_PROJECT_ID` 和 `OPENAI_PUBLIC_API_KEY` 必须独立，禁止复用私有项目凭据。工作区回调还识别 `agent.session.*` 事件，具体集合见 [workspace-runtime.mjs](../src/workspace-runtime.mjs) 和 [math-render-native.mjs](../src/math-render-native.mjs)。不要因为代码里存在兼容路径就授予生产账号额外权限。
- 如果目标账号需要打开诊断，优先短时、最小范围并只记录状态码。示例关闭 Workers Observability。部署后核查平台的实际日志、采样、保留设置及 Pages 访问策略。

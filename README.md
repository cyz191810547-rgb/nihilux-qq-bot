# 虚照 · Nihilux QQ Bot

**6.3astra 制作** · [AGPL-3.0-only](LICENSE) · 非官方同人项目

让虚照在 QQ 私聊中接话、读图、听语音、记住已经说定的事。接入 QQ 官方机器人 Webhook，使用 Cloudflare Pages、两个私有 Worker、D1 和 Queues。无需在个人电脑常驻 QQ 客户端。

[从零部署](docs/DEPLOY.md) · [交给 Agent 部署](docs/AGENT-DEPLOY.md) · [配置表](docs/CONFIG.md) · [工作原理](docs/ARCHITECTURE.md) · [资料与检索](docs/ARCHIVE.md) · [故障与回滚](docs/OPERATIONS.md) · [隐私说明](SECURITY.md)

## 先在本地试跑

使用 Node.js 22.17 或以上的受支持版本和 npm。以下步骤使用本地模拟数据库和随机测试密钥，无需 QQ、Cloudflare 或模型账号。首次安装依赖需要连接 npm。

```sh
npm ci
npm run check
npm run build
```

`check` 核对嵌入技能、发布文件、空库、管理员绑定、消息签名、队列转交与检索。`build` 使用合成配置编译两个 Worker，检查全部源码可达，并加载 Pages 入口。生产配置只从个人电脑上的 `deploy/settings.local.json` 生成。

**准备上线时先读 [部署教程](docs/DEPLOY.md)。** 必须自备 QQ 机器人、Cloudflare 资源与相应模型权限。代码使用的模型名见 [配置表](docs/CONFIG.md)，实际可用性取决于你的账户。联网、推理、转写和云资源可能产生费用。

## 消息去哪里

```mermaid
flowchart LR
  QQ[QQ 官方机器人] -->|签名事件| P[Pages]
  OP[OpenAI 回调] -->|签名事件| P
  P -->|QQ_PROBE| G[私有入口 Worker]
  G -->|AI_ENGINE| E[私有引擎 Worker]
  G -->|签名自调用 SG_RUNNER| G
  G --> D[(D1)]
  E --> D
  G --> Q[Queues]
  E --> Q
  Q --> G
  C[定时触发器] --> G
  E --> M[模型与公开资料服务]
  G -->|官方 API| QQ
```

默认每个部署只允许一名完成绑定的私聊管理员。模型可在混合、纯 Astra 和纯 DeepSeek 模式间切换。支持连续短句合并、改口打断、引用、记忆管理和可选主动联系。群聊、文档工作区等兼容模块保留源码，默认私聊入口限定可用能力。

| 在私聊单独发送 | 效果 |
| --- | --- |
| `/help`、`/模型`、`/额度` | 查看帮助、模式和轮数设置 |
| `/模型 混合`、`/模型 6.3`、`/模型 DeepSeek` | 切换模型路线 |
| `/search 公开话题`、`/offline` | 查公开资料、关闭自动联网 |
| `/status`、`/result`、`/continue`、`/cancel` | 进度、结果、续页和取消 |
| `/memory`、`/memory forget 关键词` | 查看记忆，按关键词发起遗忘 |
| `/proactive`、`/proactive on`、`/proactive off` | 管理主动消息，初始关闭 |
| `/reset` | 另起话题并关闭主动消息。历史数据的处理见[隐私说明](SECURITY.md) |

## 代码入口

| 路径 | 用途 |
| --- | --- |
| [pages/_worker.js](pages/_worker.js) | Pages 高级模式，原样转交签名请求 |
| [src/worker.mjs](src/worker.mjs) · [src/runtime.mjs](src/runtime.mjs) | 入口、绑定、入库、队列、定时任务与 QQ 发送 |
| [src/engine.mjs](src/engine.mjs) · [src/qq-dialogue.mjs](src/qq-dialogue.mjs) | 引擎分派、生成与模型回调 |
| [src/nihilux-person65.mjs](src/nihilux-person65.mjs) · [src/nihilux-memory.mjs](src/nihilux-memory.mjs) | 人物视角、记忆与约定 |
| [db/schema.sql](db/schema.sql) · [deploy/settings.example.json](deploy/settings.example.json) | 新库结构与部署参数模板 |
| [scripts](scripts) · [test](test) · [cloud-skills](cloud-skills) | 构建、检查、可选资料导入、离线测试与内嵌技能源文件 |

## 公开范围与署名

本仓库是可独立部署的源码版本。没有附带任何运营数据库、对话、记忆、用量、账号、项目标识或私有配置。为方便从空库启动，首次绑定采用一次性原子认领。命名和学科示例已经通用化。示例默认启用维护模式和费用保护，关闭人格事件日志、Worker 观测日志及首次绑定窗口。可选外部原文与索引由部署者自行准备。

原创代码由 **6.3astra 制作**，按 [GNU Affero General Public License v3.0 only](LICENSE) 发布。修改后通过网络向用户提供服务时，请依照许可证第 13 条向远程交互用户显著提供获取对应源码的机会。`package.json` 的 `private` 仅防止误发到 npm。

虚照（Nihilux）、阿哈、《崩坏：星穹铁道》及相关设定和标识归各自权利人所有。项目与游戏官方、腾讯、Cloudflare 和模型服务商无隶属或背书关系。外部资料及字体各自遵循原有许可，见[第三方说明](NOTICE.md)。

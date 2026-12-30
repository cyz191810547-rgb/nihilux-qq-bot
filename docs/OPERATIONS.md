# 验收、排障和回滚

## 验收记录

每项记录通过、失败或未执行。仅保留状态和必要的计数。平台测试请先取得授权，并避开真实用户内容。

| 项目 | 方法 | 成功证据 |
| --- | --- | --- |
| 源码与空库 | `npm run check` 和 `npm run build`，按部署教程本地导入 D1 | 测试通过，两份构建均成功，只有一条未绑定管理员记录 |
| 私有边界 | 检查 Worker 路由、预览设置及 Pages 绑定。通过 Pages 请求 `/run` 和 `/dispatch` | 两个 Worker 无公网路由，两个路径都为 404 |
| 转发 | 向生产 Pages 发送 `GET /health`、`GET /qq-webhook` | 已配 QQ 时为 200 和 405。维护标志符合预期 |
| QQ 校验 | 使用平台的官方地址校验功能。无签名测试仅在获准的环境执行 | 挑战应答通过。配置完备时无有效签名的 POST 返回 401 |
| 数据库 | 两端分别执行 `SELECT 1 AS alive`，再查下方结构计数 | 两端为同一库，结构与目标版本相符 |
| 绑定 | 管理员本人完成 `/bind`，验证 `/help`，关闭窗口、撤销口令 | 绑定席位计数为 1，只有该测试账号能操作 |
| 普通回复 | 仅在已授权时发送合成短句，观察一次回执和队列深度 | 没有重复回复。无持续积压、重复重试或长期未确认状态 |
| 连发及引用 | 两条无敏感内容的短句，之后引用同一条回复追问 | 观察合并、上下文承接与取消行为。记录真实观察，避免预设所有消息都要合并 |
| 媒体和联网 | 逐项测试无隐私的图片、短语音、公开资料检索 | 证明对应路径完成。平台转写、模型转写分别记录 |
| 定时与主动消息 | 检查 Cron 配置和执行状态，`/proactive` 查看开关 | 保持初始关闭。定时触发成功并不代表主动投递已授权 |
| 模型回调 | 在正确项目查看回调事件类型与 HTTP 状态 | 签名通过，目标任务状态按预期推进。同步回复不证明异步回调成功 |

```sh
npx wrangler d1 execute DB --remote -c .local/gateway.jsonc --command "SELECT type,count(*) AS n FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name NOT GLOB 'd1_*' GROUP BY type"
npx wrangler d1 execute DB --remote -c .local/engine.jsonc --command "SELECT 1 AS alive"
npx wrangler deployments list -c .local/gateway.jsonc
npx wrangler deployments list -c .local/engine.jsonc
npx wrangler queues list
```

初始 SQL 含 79 表、81 索引、17 触发器、1 视图。平台系统对象和后续按需创建的对象可能造成差异。先按对象名核查。不要用业务行数当作结构验证。

## 看到什么，先查哪里

| 现象 | 首先核对 |
| --- | --- |
| 404、Pages 只返回静态内容 | 当前生产分支和项目、`pages/_worker.js`、`pages_build_output_dir`、`QQ_PROBE` 和路径大小写。不要上传仓库根目录 |
| `503 unconfigured` | QQ 的两项参数是否同时在入口 Worker，新 secret 版本是否生效 |
| QQ 回调 401 或挑战失败 | 环境、AppID、AppSecret、原始正文和签名头。不要解析后再编码，不要关闭验签 |
| 200 但没有回复 | 管理员模式可能静默拒绝，检查绑定、维护、事件类型、QQ 消息时限、停用状态和测试成员资格 |
| 绑定失败 | 首先只读查 `bound`。未绑定再核对 UTC、短窗口、口令和消息新鲜度。须为单条普通私聊文本，无引用和附件 |
| `runner_unconfigured`、队列重试 | `SG_RUNNER` 自绑定、独立 `QQ_DISPATCH_KEY`、入口消费方、批量大小和同一账号。不要手工复制队列信封 |
| 模型不响应或 401、403、429 | 引擎项目、密钥作用域、模型名、配额和服务商可用性。检查 `/模型` 与 `/额度`。不自动重发未知状态的请求 |
| 回调 503 或无进度 | 维护开关、项目端点、引擎签名密钥、回调时间戳与 `AI_ENGINE` 绑定。任务是否本来就走同步路径 |
| 检索结果少、语音不可用 | 原文及向量索引、Workers AI 可用性、服务预算、QQ 是否给出受信音频或原生转写。检查对应供应商 ASR 权限 |
| D1 限额、CPU 或打包限制 | 核查所选套餐、实际读写量、压缩包大小和运行时间。保持费用与安全限制，不擅自升级套餐 |
| 发送结果未知 | 先核对 QQ 回执和队列状态。网络超时可能发生在服务器接受之后，禁止盲目重发 |

## 升级与恢复

1. 记录当前引擎、入口、Pages 的可用版本和绑定状态，同时记录 D1 恢复点、队列积压与兼容窗口，存放在个人受保护的位置。Cloudflare 操作记录、密钥清单和标识不进 Git。
2. 若需维护，先关闭绑定窗口，生成 `maintenance=true` 的配置。按实际授权在入口停下新任务，再处理引擎。维护模式仍可能接收请求、产生维护提示，并非断网隔离。需要阻断流量时在平台暂停对应回调和生产入口，核查在途任务。
3. 根据实际旧库结构审阅增量迁移。新库 SQL 不是旧库转换脚本。不要用 `IF NOT EXISTS` 掩盖缺列、旧约束或命名冲突。涉及用户数据时先在受控副本测试，制定恢复流程。
4. 恢复代码可使用下列命令，将例值替换为分别记录的真实版本。先确认目标、当前数据库兼容性与该版本绑定。回滚可能带回旧开关和绑定状态，保持流量隔离直到复核。

```sh
npx wrangler rollback ENGINE_VERSION -c .local/engine.jsonc
npx wrangler rollback GATEWAY_VERSION -c .local/gateway.jsonc
```

5. 在 Pages 控制台选择先前验证的生产部署进行回滚，核对服务绑定、域名和失败关闭策略。回滚 Worker 不会回滚 D1、已消费的消息或第三方状态。数据库恢复可能覆盖新写入，必须单独授权并核对恢复点和数据损失窗口。
6. 核查管理员归属、未打开绑定口令、队列无持续异常和签名验证完整，再按引擎、入口顺序解除维护。最小路径复测通过后才恢复全部流量。完成后清除自建测试材料，遵守数据保留要求。

平台说明见 [Worker 版本回滚](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)、[D1 恢复](https://developers.cloudflare.com/d1/reference/time-travel/) 和 [Pages 部署回滚](https://developers.cloudflare.com/pages/configuration/rollbacks/)。

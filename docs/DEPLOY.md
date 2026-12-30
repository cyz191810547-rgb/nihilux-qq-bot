# 从空账号部署 Nihilux

这条路线为单个 QQ 机器人创建独立资源。命令从仓库根目录运行。以下资源名前缀 `my-nihilux` 仅举例，全程替换成你自己的唯一前缀。不要把任何真实名称、ID、登录记录或回调地址写回仓库。

## 1　先核对前提

- 在 [QQ 开放平台](https://q.qq.com/) 创建机器人，确认测试成员范围、单聊事件订阅、被动回复与媒体能力。取得该机器人的 AppID 和 AppSecret。优先使用沙箱或最小测试范围。平台实际审批、域名、可达性与频控以你的控制台为准。
- 准备自己的 Cloudflare 账号，确认可用 Pages、Workers、D1、Queues、Workers AI、Cron 和服务绑定。核对请求、CPU、打包大小、并发、区域和可能的费用。部署账号须有对应资源的创建、编辑和读取权限。
- 准备独立的模型项目。混合模式使用 OpenAI、DeepSeek 和 Workers AI。先核对[模型名、服务路径和密钥](CONFIG.md)。若账号没有模型权限，暂停依赖它的验证。使用其他模型要同时复查接口、计费和测试。
- 使用 Node.js 22.17 或更高的受支持版本。运行 `npm ci`，只使用锁文件中的 Wrangler。通过 `npx wrangler --version` 查看版本。遇到 PowerShell 脚本策略限制，可直接用 `npm.cmd`、`npx.cmd`，无需修改系统策略。

## 2　离线建库和编译

```sh
npm ci
npm run check
npm run build
npx wrangler d1 execute DB --local --config .demo/gateway.jsonc --persist-to .demo/state --file db/schema.sql
npx wrangler d1 execute DB --local --config .demo/engine.jsonc --persist-to .demo/state --command "SELECT count(*) AS unclaimed FROM sessions WHERE id=1 AND owner_openid IS NULL"
```

检查测试全部通过，两个 Worker 的构建都显示 `--dry-run`，最后一条 SQL 返回 `unclaimed=1`。`.demo` 是可丢弃的模拟配置，重新构建会更换模拟库 UUID。不得给它加 `--remote`，也不要部署它。

## 3　创建自己的资源

先确认账号和已有资源。`whoami` 等命令可能显示账号信息，只在自己的受信终端查看。

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 list
npx wrangler queues list
npx wrangler pages project list
```

已通过最小权限令牌登录时跳过浏览器登录。也在控制台确认两个 Worker 名称未被占用。明确同意新建云资源和相关费用后再运行以下命令。

```sh
npx wrangler d1 create my-nihilux-db --location apac
npx wrangler queues create my-nihilux-tasks --message-retention-period-secs 86400
npx wrangler pages project create my-nihilux-pages --production-branch main
```

如 CLI 提示修改项目配置，选择跳过自动写入。使用下面的生成器来保持两端一致。D1 区域提示与 Worker 的运行区域分别配置。这里的 `apac` 是建议位置，按自己的合规及网络条件决定。记录创建结果，特别是新 D1 的 UUID。

## 4　生成本地配置

```sh
node -e "require('node:fs').copyFileSync('deploy/settings.example.json','deploy/settings.local.json',1)"
```

只编辑 `deploy/settings.local.json`。按 [配置表](CONFIG.md) 填入前缀、数据库 UUID、QQ AppID、OpenAI 项目 ID 等。初次保留 `maintenance=true`、`bindUntil=""`。这个文件不放令牌。

```sh
npm run configure
npx wrangler deploy --dry-run -c .local/engine.jsonc
npx wrangler deploy --dry-run -c .local/gateway.jsonc
```

核对 `.local/engine.jsonc`、`.local/gateway.jsonc` 和 `.local/pages/wrangler.jsonc`。真实配置的构建输出可能含 ID，请勿粘贴到公共渠道。每次改参数都先重新生成。

## 5　只初始化刚创建的空库

```sh
npx wrangler d1 execute DB --remote -c .local/gateway.jsonc --command "SELECT count(*) AS existing FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name NOT GLOB 'd1_*'"
```

核对资源名、UUID 和 `existing=0`。非空就停下，参照[升级与恢复](OPERATIONS.md)。收到导入确认提示时核验目标。

```sh
npx wrangler d1 execute DB --remote -c .local/gateway.jsonc --file db/schema.sql
npx wrangler d1 execute DB --remote -c .local/engine.jsonc --command "SELECT count(*) AS unclaimed FROM sessions WHERE id=1 AND kind='private' AND owner_openid IS NULL AND target_id IS NULL"
```

预期 `unclaimed=1`。库中只预置空的管理员席位和两条选项记录。可选[授权资料库](ARCHIVE.md)可以留至基础链路验证后再启用。

## 6　先部署私有端，再配置公网入口

```sh
npx wrangler deploy -c .local/engine.jsonc
npx wrangler deploy -c .local/gateway.jsonc
```

入口依赖引擎和自身。检查两个 Worker 都关闭 workers.dev、预览 URL 且没有公开路由。确认 `AI_ENGINE` 指向引擎、`SG_RUNNER` 指回入口自己。如果平台提示自绑定目标不存在，先在控制台创建空的私有入口 Worker，确认没有公开路由后再应用入口配置。不要拿公网转发替代服务绑定。

下列命令会分别生成并部署新的 Worker 版本。按每个提示分别输入密钥，避免终端录制、共享屏幕和命令历史。生成随机值时用密码管理器，详见[密钥表](CONFIG.md)。

```sh
npx wrangler secret put OPENAI_API_KEY -c .local/engine.jsonc
npx wrangler secret put DEEPSEEK_API_KEY -c .local/engine.jsonc
npx wrangler secret put QQ_PROSPECT_KEY -c .local/engine.jsonc
npx wrangler secret put QQ_APP_SECRET -c .local/gateway.jsonc
npx wrangler secret put QQ_DISPATCH_KEY -c .local/gateway.jsonc
npx wrangler secret put OWNER_BIND_TOKEN -c .local/gateway.jsonc
```

先保持绑定窗口关闭。当前向 QQ 发送的入口凭据与模型凭据分别位于不同 Worker。确认 Pages 项目生产分支为 main，运行以下命令。Pages 在自己的配置目录内读取 `pages_build_output_dir`，相对路径只指向仓库根的 `pages/`。

```sh
npx wrangler pages deploy --cwd .local/pages --project-name my-nihilux-pages --branch main
npx wrangler pages deployment list --project-name my-nihilux-pages --environment production
```

在 Pages 生产设置中复核 `QQ_PROBE` 绑定到入口 Worker，启用失败关闭策略。只用生产 HTTPS 域名或已验证的自有域名。预览部署也可能触及绑定资源，禁止用不受信分支部署到同一项目。

## 7　平台回调

1. 访问生产域名的 `GET /health`。预期为 HTTP 200、`status=ready`、`check=configuration_only`、`database=not_checked`。维护阶段还显示 `maintenance=true`。此时只证明 QQ 配置存在和转发通路可达。
2. 在 QQ 机器人控制台选择 Webhook 模式，将回调设为生产 HTTPS 域名加 `/qq-webhook`，订阅 `C2C_MESSAGE_CREATE`，按控制台完成验证。平台发送 `op=13`，入口验证 AppID 和签名再返回挑战响应。不要让 CDN、WAF、重定向或反代改写正文、拦截平台请求或删除签名头。
3. 在对应的 OpenAI 项目设置中，将回调目标设为相同域名加 `/openai-webhook`。核心响应事件为 `response.completed`、`response.failed`、`response.cancelled`、`response.incomplete`。若控制台支持额外工作区事件，只为已启用的兼容路径添加。取得该端点独立签名密钥后执行下一条命令。维护时业务回调可以返回 503，关闭维护后再验证真实事件。

```sh
npx wrangler secret put OPENAI_WEBHOOK_SECRET -c .local/engine.jsonc
npx wrangler secret list -c .local/engine.jsonc
npx wrangler secret list -c .local/gateway.jsonc
```

只核对密钥名。签名校验、模型权限和实际送达需要分别验证。不要把企业机器人、个人号协议或其他平台的 secret 混用。

## 8　短时开放首次绑定

先确保 QQ 测试名单只有本人。让管理员在受信设备上准备好独立的一次性口令。建议先将 `maintenance` 改成 `false`，保持 `bindUntil` 为空，生成配置并依次部署引擎和入口。确认服务正常后，在发送绑定指令前运行以下命令，将窗口设置在约十分钟后到期。

```sh
npm run configure
npx wrangler deploy -c .local/engine.jsonc
npx wrangler deploy -c .local/gateway.jsonc
node -e "const f=require('node:fs'),p='deploy/settings.local.json',s=JSON.parse(f.readFileSync(p));s.bindUntil=new Date(Date.now()+600000).toISOString();f.writeFileSync(p,JSON.stringify(s,null,2))"
npm run configure
npx wrangler deploy -c .local/gateway.jsonc
```

仅由管理员本人在该机器人 QQ 私聊发送一条纯文字 `/bind 一次性口令`，不要引用、附图、发到群聊或发给部署 Agent。QQ 平台会接收此消息，请使用专用短期随机值。等待绑定回执。若没收到，先查询状态，避免重复操作。

```sh
npx wrangler d1 execute DB --remote -c .local/gateway.jsonc --command "SELECT count(*) AS bound FROM sessions WHERE id=1 AND kind='private' AND length(owner_openid)>0 AND target_id=owner_openid"
```

`bound=1` 后由本人私聊发送 `/help` 复核身份。将 `bindUntil` 改回空字符串，重新配置入口，并撤销一次性口令。不要动 QQ AppSecret。

```sh
npm run configure
npx wrangler deploy -c .local/gateway.jsonc
npx wrangler secret delete OWNER_BIND_TOKEN -c .local/gateway.jsonc
```

若 `bound=0` 且窗口过期，重设新的独立口令和短窗口。若席位被其他人占用，立即关闭窗口并进入维护，停止后续测试。禁止直接清空已有归属。

## 9　验收

依次核对 `/help`、`/模型`、`/proactive`。经允许才发一条不含个人信息的普通测试消息，确认只收到预期回复并检查队列是否排空。图片、语音、联网、主动消息和真实回调分别验收。一次普通回复不能证明其他路径正常。不要用真实聊天作为验收材料。完整清单和失败处理见 [运维手册](OPERATIONS.md)。

## 平台参考

可按实际账号核对 [D1 命令](https://developers.cloudflare.com/d1/cli-commands/)、[Queues](https://developers.cloudflare.com/queues/configuration/configure-queues/)、[Pages 高级模式](https://developers.cloudflare.com/pages/functions/advanced-mode/)、[Pages 配置](https://developers.cloudflare.com/pages/functions/wrangler-configuration/)、[服务绑定](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/)、[Worker 密钥](https://developers.cloudflare.com/workers/configuration/secrets/) 和 [OpenAI Webhooks](https://developers.openai.com/api/docs/guides/webhooks)。

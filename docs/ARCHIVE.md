# 公开资料、可选原文库与向量检索

## 哪些内容已经随代码提供

- [nihilux-canon](../src/nihilux-canon.mjs)、[nihilux-cosmos-graph](../src/nihilux-cosmos-graph.mjs) 和 [nihilux-exegesis](../src/nihilux-exegesis.mjs) 提供事件摘要、关系和解释。[episodeIndex()](../src/canon-retrieve.mjs) 当前产生 437 个不同的事件键。
- [lore-deck](../src/lore-deck.mjs) 包含 337 张带来源字段的资料卡以及主题、阅读物和语音标题目录。这些集合的范围可能重叠，不宜合计为唯一事件数。
- [qq-official](../src/qq-official.mjs) 将公开文章编号与限定说明关联。示例出处包括 [幻月游戏赛季复盘](https://www.miyoushe.com/sr/article/79077739)、[阿哈的回答](https://www.miyoushe.com/sr/article/78540845)、[阿哈时刻](https://www.miyoushe.com/sr/article/78179682) 和 [命运的魔术](https://www.miyoushe.com/sr/article/79539083)。文中记录、人物说法、戏中戏和推断需要分开理解。社区整理可能有误，链接也可能失效。
- 公开设定材料与运行后生成的私有记忆分表。空库可以启动，未提供原文和向量时，对应的原文引文及语义召回会受限。不要用聊天记录填充这两类表。

## 自备有权处理的资料

以下步骤只操作新实例。导入器不抓取网络，不导出任何运营库，不调用付费模型。协作者应自行确认材料授权与访问范围。录入前删除姓名、平台账号、聊天、设备信息、来源跟踪参数和无法确认授权的条目。

1. 运行 `npm run configure`，在忽略目录 `.local/archive/` 新建 UTF-8 文本 `sources.jsonl`。一行一个对象。以下为合成格式示例。

```json
{"source_id":"11","medium":"阅读物","label":"灯塔手册","body":"守塔人每天清晨检查灯罩，换上擦干净的玻璃。"}
```

2. `source_id` 必须是字符串，使用 1–20 个十进制数字，可带前缀 `v`。不要让电子表格或 JavaScript Number 改写大整数。`medium` 支持对白、文本表、阅读物、技能、语音、语音文本。除文本表外需要非空标签。正文需非空，单条过大应切分后重新分配 ID。重复标识、未知字段、非法格式会报错。
3. 运行 `npm run archive`。脚本生成 `sources.sql` 和 `inputs.jsonl`，不覆盖已有输出。检查条数与原材料一致。在本地空库验证后，才把 `--local` 换成 `--remote` 并使用对应的真实配置。SQL 使用普通 INSERT，重复 ID 会失败，不覆盖现有资料。

```sh
npx wrangler d1 execute DB --local --persist-to .demo/state -c .demo/gateway.jsonc --file .local/archive/sources.sql
npx wrangler d1 execute DB --local --persist-to .demo/state -c .demo/gateway.jsonc --command "SELECT count(*) AS records FROM nihilux_archive13_47"
```

导入前先按[部署教程](DEPLOY.md)初始化同一个本地库。资料查询与归档维护采用 [lore-archive](../src/lore-archive.mjs)、[archive-index25](../src/archive-index25.mjs) 和 [storage25](../src/storage25.mjs)。索引生成前可用性与查找成本会有差异。

## 构造可选向量索引

1. `inputs.jsonl` 是待编码的公开文本列表。包含 `key`、`kind`、`id`、`offset` 和 `text`。正文按片段生成，事件摘要单独加入。只将 `text` 送入你已批准的编码服务，保持每条记录的 `key` 原样关联。外部编码会发送文本，可能计费。
2. 使用与运行时相同的 [Workers AI BGE-M3](https://developers.cloudflare.com/workers-ai/models/bge-m3/) 生成 1024 维向量。批次输入形如 `{ "text": ["第一段", "第二段"] }`。保持输入与响应的顺序和数量一致。将每个结果按 `{"key":"输入中的键","vector":[…]}` 写入 `.local/archive/vectors.jsonl`。浮点数必须有限、非全零。
3. 执行 `npm run archive -- --index`。程序根据原始输入重新计算键，检查完整性并生成 `index.sql`。编码器有变化时需要重建整套公开索引。
4. 先对空的本地索引表执行下列命令。`heads` 应为 2，`items` 应与 `inputs.jsonl` 行数一致。实际使用前抽查原文定位与代表性问题检索效果。

```sh
npx wrangler d1 execute DB --local --persist-to .demo/state -c .demo/gateway.jsonc --file .local/archive/index.sql
npx wrangler d1 execute DB --local --persist-to .demo/state -c .demo/gateway.jsonc --command "SELECT count(DISTINCT CASE WHEN bucket<0 THEN bucket END) AS heads, sum(CASE WHEN bucket<>-1 THEN items ELSE 0 END) AS items FROM nihilux_public53"
```

`bucket=-1` 存 144 个路由向量，`-2` 存事件，`0–143` 存原文片段。每个向量用 512 字节打包。构建脚本按输入顺序确定代表向量，运行时检索最接近的四个桶。小资料集可能存在空桶。该方法与 [实际读取器](../src/nihilux-vectors.mjs) 兼容，检索质量取决于材料、顺序和编码模型。

## 将已验证的资料装入新库

确认真实目标、备份和两张目标表均为空。先导入原文，只有构建了向量才执行第二条。核对远端条数和本地一致。如中断，先核实导入状态和键覆盖，避免重复写入。

```sh
npx wrangler d1 execute DB --remote -c .local/gateway.jsonc --file .local/archive/sources.sql
npx wrangler d1 execute DB --remote -c .local/gateway.jsonc --file .local/archive/index.sql
```

更新资料应在新库或隔离副本中导入并验证后再制定切换方案。不要为了导入而清空现有数据库。独立测试命令为 `node --test test/archive.test.mjs`，使用合成向量，检验导入、结构与读取路径。

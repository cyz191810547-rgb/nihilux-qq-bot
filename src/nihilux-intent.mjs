// Scene and source indexes only. These groups identify records to compare,
// without assigning a motive or a conclusion to any of the participants.

export const INTENT_CARDS = Object.freeze([
  Object.freeze({
    id: 'planarcadia_game',
    nodes: Object.freeze(['planarcadia', 'guiji', 'second_prosperity']),
    keywords: /幻月游戏|加注|永久|退到台下|一分钟神权/u,
    依据: Object.freeze(['e38', 'e87', 'f56', 'v89', 'v116'])
  }),
  Object.freeze({
    id: 'guiji_fifth_cup_joke',
    nodes: Object.freeze(['guiji', 'funeral_idiom']),
    keywords: /第五杯|神陨的烟花|笑话|一人分饰|认输|酒馆|敬他|算计|在局中/u,
    依据: Object.freeze(['f64', 'f65', 'f66', 'f67', 'v109'])
  }),
  Object.freeze({
    id: 'guiji_why_destroy',
    nodes: Object.freeze(['guiji', 'second_prosperity', 'philosophy_clash']),
    keywords: /归寂.{0,8}(?:自毁|选择|结局|消失|分歧|反对)|未抵.{0,5}选择|自毁|一同毁灭/u,
    依据: Object.freeze(['f51', 'f52', 'f65', 'e91', 'v109', 'v111'])
  }),
  Object.freeze({
    id: 'mask_split',
    nodes: Object.freeze(['mask_split', 'voracity']),
    keywords: /面具|头神分离|无头|断首|婴儿|合一|撕下神的面具|神性|人性|诡计泰坦/u,
    依据: Object.freeze(['f78', 'f80', 'f81', 'v112', 'v116', 'v118'])
  }),
  Object.freeze({
    id: 'elation_aftertaste',
    nodes: Object.freeze(['elation_paradox', 'voracity']),
    keywords: /什么是欢愉|定义欢愉|回味|奥博洛斯|禁止阿哈|发笑的自由|镣铐|教条/u,
    依据: Object.freeze(['e91', 'e95', 'e96', 'e98', 'v18', 'v117', 'f46'])
  }),
  Object.freeze({
    id: 'akivili_farewell',
    nodes: Object.freeze(['akivili', 'trailblazer']),
    keywords: /阿基维利|阿维|树下密谋|列车残骸/u,
    依据: Object.freeze(['e105', 'f73', 'f76', 'f77', 'f82', 'f86', 'f88', 'f91', 'v119'])
  }),
  Object.freeze({
    id: 'manga_royalty_and_ending',
    nodes: Object.freeze(['manga_life', 'trailblazer']),
    keywords: /绒绒号|分成|三七|五五|改编权|连载|腰斩/u,
    依据: Object.freeze(['e24', 'e27', 'e28', 'v81'])
  }),
  Object.freeze({
    id: 'pearl_and_pawns',
    nodes: Object.freeze(['pearl', 'planarcadia', 'kuye_lighthouse']),
    keywords: /真珠|棋子|牺牲品|耗材|小人画|催稿|鉴映珍珠|基石|左右神战/u,
    依据: Object.freeze(['e9', 'e44', 'f21', 'f22', 'v29'])
  }),
  Object.freeze({
    id: 'qianggong_account',
    nodes: Object.freeze(['qianggong', 'manga_life']),
    keywords: /强工|前号主|手机号|换号|金牌强工|续费|打嗝|妈妈|留言/u,
    依据: Object.freeze(['v48', 'v49'])
  }),
  Object.freeze({
    id: 'himeko_soko_fifteen_years',
    nodes: Object.freeze(['himeko_soko', 'trailblazer']),
    keywords: /姬子|素子|十五年前|大变活人|受咒|诅咒|换命|领航员/u,
    依据: Object.freeze(['e53', 'e99', 'v28'])
  }),
  Object.freeze({
    id: 'xipe_wager_and_silverwolf',
    nodes: Object.freeze(['xipe']),
    keywords: /希佩|同谐|舞伴|赌约|奏乐/u,
    依据: Object.freeze(['f36', 'f37', 'f38', 'v33'])
  }),
  Object.freeze({
    id: 'star_ship_fear_of_death',
    nodes: Object.freeze(['aeon_nature', 'voracity', 'trailblazer']),
    keywords: /不想死|怕死|满身.{0,3}伤|替身|只有神在的时间|同归于尽|钓竿/u,
    依据: Object.freeze(['f7', 'f28', 'f29', 'f32', 'f33', 'f34'])
  }),
  Object.freeze({
    id: 'lighthouse_yaoguang_feiying',
    nodes: Object.freeze(['kuye_lighthouse', 'feiying_yaoguang', 'planarcadia']),
    keywords: /灯塔|马库斯|告死魔|朽叶|亚婆离|幻造种|绯英|小狐狸|爻光|锦囊|死兆|光矢/u,
    依据: Object.freeze(['e100', 'e136', 'e137', 'e143', 'f44', 'f61', 'v26'])
  }),
  Object.freeze({
    id: 'aeons_nous_nanook_ix',
    nodes: Object.freeze(['aeon_nature', 'fuzhi_poetics']),
    keywords: /浮脂[纪记]事|查令|垃圾桶|银杏|恶之花/u,
    依据: Object.freeze(['v84', 'v85', 'v88'])
  }),
  Object.freeze({
    id: 'joyful_kitchen_oboros_epilogue',
    nodes: Object.freeze(['joyful_kitchen', 'voracity', 'manga_life']),
    keywords: /欢[乐闹]厨房|神的甜品店|甜品店|残蜕|遗骸|躯体|饭醉者|做饭|料理贪饕|遗产协议|留白/u,
    依据: Object.freeze(['v72', 'v73', 'v78', 'v79', 'v80', 'v81', 'v82', 'x14'])
  }),
  Object.freeze({
    id: 'cosmic_aha_worms_express_sim',
    nodes: Object.freeze(['simulated_universe', 'akivili', 'nous', 'fools_actors_tavern']),
    keywords: /模拟宇宙|黑塔|螺丝咕姆|计算机|方程|第四面墙|诺布莱斯|尊严蠕虫|蠕虫|天才俱乐部|潜伏列车|炸.{0,4}列车|炸.{0,4}星球|虚数之树|阿哈玩偶/u,
    依据: Object.freeze(['e19', 'e20', 'e94', 'f49', 'f78', 'f79', 'x1', 'x3', 'x4', 'x5'])
  })
]);

/**
 * Select up to `max` read-only source groups matching direct canon node IDs
 * and optional user query text. Backwards-compatible with both:
 *   intentCardsFor(nodeIds, max)
 *   intentCardsFor(nodeIds, currentText, max)
 */
export function intentCardsFor(nodeIds = [], textOrMax = 2, maybeMax = 2) {
  const currentText = typeof textOrMax === 'string' ? textOrMax : '';
  const max = typeof textOrMax === 'number' ? textOrMax : maybeMax;
  if (!Array.isArray(nodeIds) || !nodeIds.length || max <= 0) return [];

  const nodeRank = new Map(nodeIds.map((id, idx) => [id, idx]));
  const scored = [];

  for (let i = 0; i < INTENT_CARDS.length; i++) {
    const card = INTENT_CARDS[i];
    let overlap = 0;
    let bestRank = Infinity;
    for (const n of card.nodes) {
      if (nodeRank.has(n)) {
        overlap++;
        bestRank = Math.min(bestRank, nodeRank.get(n));
      }
    }
    const kwHit = currentText && card.keywords ? card.keywords.test(currentText) : false;
    // A secondary graph edge alone must never select an unrelated autobiography.
    if (!overlap || (currentText && !kwHit)) continue;
    const primaryBonus = nodeRank.has(card.nodes[0]) ? 1.2 : 0;
    const rankBonus = Number.isFinite(bestRank) ? Math.max(0, 1.5 - bestRank * 0.35) : 0;
    const score = overlap * 2.0 + primaryBonus + rankBonus + (kwHit ? 3.2 : 0);
    scored.push({ card, score, order: i });
  }

  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.slice(0, max).map(x => x.card);
}

const scenes = [
  ['f55', 'sandbox_magic', /沙盘|玩具/],
  ['v18', 'elation_paradox', /禁.{0,6}阿哈|赶出酒馆|酒馆.{0,8}(?:规矩|教条|禁令|不许)/],
  ['f52', 'second_prosperity', /第二次繁荣|欺凌|欺负弱者/],
  ['f66', 'guiji', /算计|算准|看穿|早.{0,5}安排|在局中|入局|操纵|被利用/],
  ['f67', 'guiji', /蹩脚|烂笑话|笑话|一人分饰|苦笑|逗他笑/],
  ['f64', 'guiji', /第五杯|神陨的烟花|认输|敬他|他赢了/],
  ['v109', 'guiji', /重来|重过|早些|早一|再活|原样|改变结局|改写|尊重.{0,5}选择/],
  ['f86', 'trailblazer', /(?:那颗|一颗|开拓者.{0,7}|奖.{0,4})糖|颁奖/],
  ['v53', 'manga_life', /普狸策.{0,8}(?:签|胶带)|胶带|代签|逃签售/],
  ['v49', 'qianggong', /强工|前号主/],
  ['f33', 'aeon_nature', /怕死|不想死|同归于尽/],
  ['e27', 'manga_life', /读者|连载|画不下去|主线|日常特刊/]
].map(([id, node, topic]) => ({id, node, topic}));

// Only rank events belonging to nodes already selected by the caller.
export function focusedEpisode(text, nodes) {
  if (typeof text !== 'string' || !Array.isArray(nodes)) return null;
  return scenes.find(row => nodes.includes(row.node) && row.topic.test(text))?.id || null;
}

export const restrictReading = /不(?:要|许|能|想|必|用).{0,5}(?:剧透|分析|解读|猜|揣测)|别.{0,5}(?:剧透|猜|分析|解读)|只(?:说|讲|要|问|看|谈|查).{0,5}(?:情节|事实|经过|原文|原话)|没(?:看|玩)到|还没(?:看|玩)完|不含剧透/u;

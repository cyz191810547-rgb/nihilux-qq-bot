// Local canon and public material retrieval with user-directed follow-up.
import { episodes } from './nihilux-canon.mjs';
import { localOfficialNotes } from './qq-official.mjs';
import { INTENT_CARDS, intentCardsFor, focusedEpisode, restrictReading } from './nihilux-intent.mjs';
import {
  expandLoreAliases, EXTENDED_EPISODES, EXTRA_NODES, NODE_EXTRA_EPS, EVENT_CHAINS, RELATIONS
} from './nihilux-cosmos-graph.mjs';
import { EXEGESIS_EPISODES, EXEGESIS_NODES, exegesisFor, workSourceIds, outsideWorkTitles } from './nihilux-exegesis.mjs';
import { analyzeTurnFrameLocal, loreAntecedent, publicQuestion } from './turn-frame.mjs';
import {boundAI} from './nihilux-binding.mjs';
import {publicPassages,blockArchive} from './lore-archive.mjs';

export { expandLoreAliases, exegesisFor };

export const CANON_PACK_NOTE = '这些是按出处整理的摘要。亲历的场合你是当事人，转述、演算和不同分支另计。人物的判断只代表当时的所知，后来的选择可能不同。';

const ALL_EPISODES = Object.freeze([...episodes, ...EXTENDED_EPISODES, ...EXEGESIS_EPISODES]);
const episodeMap = new Map(ALL_EPISODES.map(row => [row[0], row]));

// Public records only. Keep the source qualification in the indexed
// representation too; retrieving a legend does not turn it into an event.
export function episodeIndex(){
  return ALL_EPISODES.map(([id,source,title,body,limit])=>
    [id,[title,body,limit,source].filter(Boolean).join(' ')]);
}

// ~37-concept graph covering core characters, factions, artefacts, and philosophical motifs.
// Each node has: id, pat (unambiguous lore terms), optional ctxPat (polysemous everyday words
// evaluated ONLY when hasLoreContext is true for that window), episodes, officialTerms, hops, deep.
const NODES = [
  // Core philosophical / Path tensions (deep = true)
  { id: 'guiji', pat: /归寂|未抵(?!达|消|扣)|(?:领航员|星如|谁是)我见|[「『“]我见[」』”]|我见(?:是谁|和归寂|与未抵|的领航员|呢[？?]?$)|第九位?谒者|绝灭大君|归寂的骰|神陨的烟花|第五杯|一千个琥珀纪前|幻月游戏的胜者/u,
    eps: ['f64','f65','f66','f67','v109','v30','v103','e92'],
    off: ['归寂','未抵','我见','红心3','第12问','第13问'],
    hops: ['second_prosperity','funeral_idiom','voracity','mask_split','philosophy_clash'], deep: true },
  { id: 'funeral_idiom', pat: /悲悼伶人|点星船|惹哭阿哈|把阿哈惹哭|我也真的不想死|智者的葬礼/u,
    ctxPat: /葬礼|哭声|沉沦|挽歌|哀歌|糖霜|棉花糖/u,
    eps: ['f20','v3','f52','f65','f67'],
    off: ['第13问','红心3','红心5'],
    hops: ['guiji','second_prosperity','mask_split'], deep: true },
  { id: 'philosophy_clash', pat: /叔本华|尼采|阿伦特|存在主义|虚无主义|生命意志|痛苦与无聊|痛苦和无聊|悲观主义|永恒轮回|齐马蓝|平庸之恶/u,
    ctxPat: /超人|宿命|自由意志|人性的弱点/u,
    eps: ['f52','f65','v89','e91','e98','v111','v112'],
    off: ['第13问','红心3','红心5','红心6'],
    hops: ['guiji','second_prosperity','elation_paradox','mask_split'], deep: true },
  { id: 'second_prosperity', pat: /第二次繁荣|感官刺激|坐等刺激/u,
    ctxPat: /变质|腐化|堕落|戏弄|欺凌弱者|麻木|台下|观众|喝彩|广告牌/u,
    eps: ['f51','f52','v89','v111','v112'],
    off: ['红心5','红心6','第13问'],
    hops: ['voracity','guiji','elation_paradox'], deep: true },
  { id: 'voracity', pat: /奥博洛斯|贪饕|偷走回味|兽蜕|哲学的胎儿|黄昏战争|古兽/u,
    ctxPat: /回味|余韵|余味|自噬|裂解|反刍/u,
    eps: ['e95','e96','v112','v117','f24','f25','f65'],
    off: ['第3问','第5问','红心6'],
    hops: ['mask_split','second_prosperity','guiji'], deep: true },
  { id: 'elation_paradox', pat: /定义欢愉|什么是欢愉|何为(?:欢愉|开拓|命途)|什么样的.{0,6}欢愉|[真假]欢愉|(?:欢愉|开拓)(?:本身|的真谛|的实质)|什么(?:才)?(?:叫|算)(?:真正的)?欢愉|欢愉(?:到底|究竟)?(?:是什么|算什么|的本质|命途|的意义|星神|意味着什么)|(?:眼里|看来|对.{0,4}来说).{0,10}欢愉|(?:怎么|如何)(?:看|看待|理解)欢愉|禁止阿哈|发笑的自由|洁里珂|炸弹的最后一滴/u,
    ctxPat: /悖论|教条|戴上镣铐|酒馆/u,
    eps: ['e91','e98','v18','f56','f57','v89','e118','e119'],
    // Her stated limit on defining the Path, her own loss of freedom,
    // and her decision to wait for someone else's answer.
    basis: ['e91','e98','f57'],
    off: ['第13问','红心5','红心J'],
    hops: ['second_prosperity','mask_split','guiji'], deep: true },
  { id: 'mask_split', pat: /撕下神的面具|谁是阿哈|我才是阿哈|咬掉脑袋|咬下脑袋|头神分离|真死过|重铸面具|诡计泰坦|第一千零一夜/u,
    ctxPat: /面具|无头|神性|人性|婴儿|合一|神权|走马灯/u,
    basis: ['f81','f80','f79'],
    eps: ['f81','f78','f80','v118','v112','v116','v16','v89'],
    off: ['红心Q','红心6','红心10','红心3'],
    hops: ['voracity','elation_paradox','guiji'], deep: true },
  { id: 'akivili', pat: /阿基维利|阿维|开拓星神|何为开拓|什么是开拓|开拓(?:到底|究竟)?(?:是什么|算什么|本身|的意义|的本质)|树下密谋|列车残骸|世界尽头|银轨|无名客|彗星鱼/u,
    ctxPat: /欠条|扫帚/u,
    basis: ['f73','f76','f82','v119','e105'],
    eps: ['f73','f76','f77','f82','v119','v31','e105','v11'],
    off: ['第1问','第6问','红心K','红心A'],
    hops: ['trailblazer','elation_paradox'], deep: true },
  { id: 'trailblazer', pat: /开拓者|开拓令使|三回都没猜中|星神的一分钟|人类的一分钟|两个人的秘密|尽头的车厢|模拟宇宙|阿哈代理人/u,
    ctxPat: /一颗糖|那颗糖/u,
    eps: ['f77','f86','f88','f91','f92','f93','e94'],
    off: ['第6问','第7问','红心A','红心10'],
    hops: ['akivili','mask_split'], deep: false },
  { id: 'nanook', pat: /纳努克|毁灭星神|绝灭|第四终末|终末行者|末王|命运奴隶|无名域/u,
    ctxPat: /毁灭|伤疤|怒火|沙漏/u,
    eps: ['e90','e93','e104','v99','v108','v110','v113','f102'],
    off: ['第4问','第8问','第14问','红心2','红心4','红心7'],
    hops: ['guiji','elation_paradox'], deep: true },
  { id: 'xipe', pat: /希佩|同谐|星核|蝗灾|谐乐/u,
    ctxPat: /奏乐|舞伴/u,
    eps: ['f36','f37','f38','v33'],
    off: ['第7问','红心J'],
    hops: ['trailblazer','elation_paradox'], deep: true },
  { id: 'nous', pat: /博识尊|博识币|智识星神|游牧矿工/u,
    ctxPat: /智识|算力|既定|定数/u,
    eps: ['e6','e45','v132','v110'],
    off: ['红心4','红心J'],
    hops: ['nanook','elation_paradox'], deep: true },
  { id: 'aeon_nature', pat: /星神|神爱宇宙|神的好意|摆脱命途|命途合并|浮脂记事|查令|恶之花/u,
    ctxPat: /悲剧|陨落|不想死|满身.{0,3}伤|钓竿|银杏/u,
    basis: ['e97','e98','f32'],
    eps: ['f28','f32','f33','f34','f82','e97','e98','v85','v86','v88'],
    off: ['红心J','红心Q','红心6'],
    hops: ['mask_split','akivili','elation_paradox'], deep: true },

  // Characters & Arcs
  { id: 'silverwolf', pat: /银狼|朋克洛德|星核猎手|群星熄灭|假扮末王|小骇客/u,
    eps: ['v27','f43','f59','f26'],
    off: ['第9问'],
    hops: ['nanook'], deep: false },
  { id: 'pearl', pat: /真珠|珠星|鉴映珍珠|帕姆王|渡画泉隐|卡斯佩|假冒导游|无证导游|菲尔德/u,
    ctxPat: /催稿|小人画|基石/u,
    eps: ['v29','v136','f21','f22','e9','e44','v134'],
    off: [],
    hops: ['manga_life'], deep: false },
  { id: 'himeko_soko', pat: /姬子|素子|替她受咒|小狐狸|跃迁/u,
    ctxPat: /十五年前|大变活人|燃料/u,
    eps: ['e53','e99','v28','v115'],
    off: ['第16问','红心9'],
    hops: ['elation_paradox'], deep: true },
  { id: 'feiying_yaoguang', pat: /绯英|爻光|玄圃|死兆|巡猎|丰饶|慧骃|仙舟将军/u,
    ctxPat: /折枝|锦囊/u,
    eps: ['e39','e40','e55','e100','e143','e144','f15','f44','v26','v114','v123','v129'],
    off: ['第10问','红心8'],
    hops: ['nanook'], deep: false },
  { id: 'kuye_lighthouse', pat: /朽叶|幻造种|亚婆离|千星城|空声院|指针塔|宝乐思|梅丽|肯尼斯|伊安奇|摩多伽/u,
    ctxPat: /灯塔|培养皿|在田|翡翠/u,
    eps: ['e61','e62','e63','e66','e67','e71','e75','e82','e83','e132','e136','e137','v125'],
    off: [],
    hops: ['planarcadia'], deep: false },
  { id: 'planarcadia', pat: /二相乐园|幻月游戏|泊地站|倒悬餐厅|魔术助手|哈托彼亚/u,
    ctxPat: /幻月|入画/u,
    eps: ['e38','e61','e83','e87','f56','f7'],
    off: ['第5问','第2问'],
    hops: ['second_prosperity','guiji'], deep: true },
  { id: 'manga_life', pat: /模糊二维马|模糊老师|绒绒号|苍天航路|悲喜冤家|沉默的贪吃蛇|普狸策|幻太子|狸狸周刊|无梦咖啡|像素飞机|绷带猫|应星|按字(?:数)?计费|省点电费/u,
    ctxPat: /签售|自动售货机|透明胶带|狸猫|周刊|编辑部|蓬荜生辉|请扣1|同一根绳子上的蚂蚱|三七|五五|分成|改编权|稿费|休刊|腰斩/u,
    eps: ['e22','e24','e27','e28','v36','v53','v81','v133'],
    off: [],
    hops: ['pearl'], deep: false },
  { id: 'qianggong', pat: /(?<!加)强工(?!作|程)|前号主|狸猫打嗝/u,
    ctxPat: /换号|五星好评/u,
    eps: ['v48','v49'],
    off: [],
    hops: [], deep: false },
  { id: 'romance', pat: /桃乐丝/u,
    ctxPat: /恋爱|感情史|谈过恋爱|读心/u,
    eps: ['e88','e89'],
    off: ['第15问'],
    hops: [], deep: false },
  { id: 'sunday_express', pat: /星期日|七休日|瓦尔特|杨叔|三月七|丹恒|帕姆|星穹列车|列车组/u,
    eps: ['e5','e19','e20','e25','e26','e65','f16','v32'],
    off: ['红心6'],
    hops: ['akivili'], deep: false },
  { id: 'sandbox_magic', pat: /列车失重/u,
    ctxPat: /沙盘|玩具|魔术|硬币|纸牌|即兴表演|过山车/u,
    eps: ['f55','f13','v3','v6'],
    off: [],
    hops: ['elation_paradox'], deep: false },
  { id: 'sparkle_kara', pat: /花火|不死途|卡拉|钟珊|破晓战队|满愿/u,
    ctxPat: /灰烬/u,
    eps: ['e10','e16','e41','v7'],
    off: [],
    hops: ['fools_actors_tavern'], deep: false },
  ...EXTRA_NODES,
  ...EXEGESIS_NODES
].map(n => ({
  ...n,
  core: n.eps,
  eps: [...new Set([...n.eps, ...(NODE_EXTRA_EPS[n.id] || [])])]
}));

const NODE_BY_ID = new Map(NODES.map(n => [n.id, n]));
export const NODE_IDS = Object.freeze(NODES.map(n => n.id));
export const TOTAL_CANON_EPISODES = ALL_EPISODES.length;

// A graph edge makes an entry a candidate, never a reason to present it.
// Work from the speaker's actual topic, without counting generated aliases
// as independent requests for other characters or other parts of a timeline.
function directEntries(entries, matchedNodes, text, max) {
  if (!text || typeof text !== 'string' || max <= 0) return [];
  const active = new Set(Array.isArray(matchedNodes) ? matchedNodes : []);
  const specific = new Set([...active].filter(id => {
    const n = NODE_BY_ID.get(id);
    return n && directTerms(n, text).length;
  }));
  const untitled = outsideWorkTitles(text);
  const titles = text === untitled ? [] : [...text.matchAll(/[《【]([^《【》】]+)[》】]/gu)].map(m => m[1]);
  const candidates = [];
  for (const entry of entries) {
    const hit = entry.keywords.exec(untitled) ||
      titles.map(title => entry.keywords.exec(title)).find(m => m?.index === 0);
    if (!hit) continue;
    const overlap = entry.nodes.filter(id => active.has(id)).length;
    if (active.size && !overlap) continue;
    // A contextual cue may locate a scene without asking for a timeline.
    if (active.size && !entry.nodes.some(id => specific.has(id))) continue;
    candidates.push({entry, overlap, length:hit[0].length, at:hit.index});
  }
  candidates.sort((a,b) => b.overlap-a.overlap || b.length-a.length || a.at-b.at || a.entry.id.localeCompare(b.entry.id));
  return candidates.slice(0, max).map(({entry}) => entry);
}

export function chainsFor(matchedNodes = [], text = '', max = 2) {
  return directEntries(EVENT_CHAINS, matchedNodes, text, max)
    .map(({id, title, stages, epilogue}) => {
      if(epilogue&&!matchedNodes.includes(epilogue.node))return {id,脉络:title,经过:stages};
      return {id,脉络:title,经过:epilogue?stages+'→'+epilogue.text:stages};
    });
}

// A person's name identifies a relation. An editorial account of how she
// should feel about that person does not constitute a witnessed event.
export function relationsFor(matchedNodes = [], text = '', max = 3) {
  return directEntries(RELATIONS, matchedNodes, text, max)
    .flatMap(({id, 对象, 渊源与定位, nodes}) => {
      const source = EXEGESIS_NODES.find(n => n.id === nodes[0]);
      if (!source) return {id, 对象, 渊源与定位};
      const actor = source.pat.exec(text)?.[0];
      const event = actor && nodeEpisodes(source.id, source.eps.length).find(ep => ep.event.includes(actor));
      return event ? [{id, 对象, 渊源与定位:event.event}] : [];
    });
}

// Resolve only immutable game records, never planning text or conversation.
// Archive supplements remain available to direct lookup, but cannot be
// selected as the character's memories by the semantic planner.
const originalById = new Map(episodes.map(row => [row[0],row]));
const originalByEvent = new Map(episodes.map(row => [row[3],row]));
function evidenceRow([, 出处, 场合, 记载, 限定]) {
  return {出处, 场合, 记载, ...(限定 ? {限定} : {})};
}

export function getCanonEvidence(ids, candidates) {
  if (!Array.isArray(ids) || (candidates !== undefined && !Array.isArray(candidates))) return [];
  const allowed = candidates && new Set(candidates.map(c => c?.id));
  return [...new Set(ids)].filter(id => originalById.has(id) && (!allowed || allowed.has(id)))
    .map(id => evidenceRow(originalById.get(id)));
}

// No lookup, graph expansion or access to user history here. A source group
// must already be anchored in this turn's approved records and subject.
export function canonCandidates(canon) {
  if (!canon?.hasLoreContext || !Array.isArray(canon.pack?.剧情亲历) || !Array.isArray(canon.episodes)) return [];
  const direct = new Set();
  for (const fact of canon.episodes) {
    const row = originalByEvent.get(fact?.记载);
    if (row && row[1] === fact.出处 && row[2] === fact.场合
        && canon.pack.剧情亲历.some(e => e?.记载 === fact.记载)) direct.add(row[0]);
  }
  if (!direct.size) return [];
  const ids = new Set(direct);
  if (!canon.factsOnly) {
    const nodes = new Set(Array.isArray(canon.matchedNodes) ? canon.matchedNodes : []);
    for (const group of INTENT_CARDS) {
      if (!group.nodes.some(node => nodes.has(node))) continue;
      if (!canon.intentIds?.includes(group.id) &&
          !(nodes.has(group.nodes[0]) && group.依据.some(id => direct.has(id)))) continue;
      for (const id of group.依据) ids.add(id);
    }
    for (const node of nodes) {
      const data = NODE_BY_ID.get(node);
      if (data && data.eps.some(id => direct.has(id))) {
        for (const id of data.basis || data.core) ids.add(id);
      }
    }
  }
  const result = [];
  let used = 2;
  for (const id of ids) {
    const 场合 = originalById.get(id)?.[2];
    if (!场合) continue;
    const item = {id, 场合};
    used += JSON.stringify(item).length + 1;
    if (used > 1000) break;
    result.push(item);
  }
  return result;
}

// Use one public shortlist for the whole turn. A catalogue topic is
// distinct from a personal episode, even if the raw source IDs coincide.
export function evidenceChoices(frame,canon,archive) {
  if (!frame?.allowLore || frame.continuesLore || frame.referent==='live_scene'
      || canon?.factsOnly || archive?.genre || archive?.sourceOnly
      || !['hsr','philosophy'].includes(frame.domain)) return [];
  const options=frame.domain==='philosophy'||(canon?.isDeepLore&&canon?.intentIds?.length)
    ? canonCandidates(canon) : [];
  if(archive?.indirect&&!canon?.lexicalDirect){
    for(const [i,item] of archive.evidence.entries()){
      const choice={id:'topic_'+archive.ids[i],场合:item.载体+' · '+item.篇名};
      if(JSON.stringify([...options,choice]).length<=1200)options.push(choice);
    }
  }
  // A heading often names the subject but omits what actually happened.
  // Send complete public synopses where they fit. No user memory or live
  // web result can be used as a synopsis. Keep all candidate IDs available.
  let room=2400-JSON.stringify(options).length;
  for(const item of options) {
    const row=originalById.get(item.id);
    const index=archive?.ids?.findIndex(id=>'topic_'+id===item.id);
    const summary=row?.[3]??archive?.evidence?.[index]?.记载;
    if(!summary)continue;
    const cost=JSON.stringify({记载:summary}).length;
    if(cost<=room){item.记载=summary;room-=cost;}
  }
  return options;
}

// Ephemeral public material. Vector hits contain no trusted prose. Resolve
// against embedded records or the archive before showing the selector a
// synopsis. Only its IDs may come back; never consume a generated quotation.
const shelves=new WeakMap();
export const literalRequest=text=>/原文|原句|原话|逐字|一字不差/u.test(text);
export async function semanticShelf(c,text,plan,page,question=text){
  if(!page||!Array.isArray(page.episodes)||!Array.isArray(page.sources)||!text||blockArchive(text))return null;
  const entries=[];
  const sourceOnly=literalRequest(text);
  const limited=sourceOnly||restrictReading.test(text);
  if(!sourceOnly&&!['阅读物','技能','语音'].includes(plan?.genre)){
    for(const hit of page.episodes){
      const row=episodeMap.get(hit?.id);
      if(!row||!Number.isFinite(hit.score)||hit.score<=0||hit.score>1.001)continue;
      const [id,source,title,body,qualification]=row;
      if(limited&&!originalById.has(id))continue;
      const option={id,场合:source+' · '+title,记载:body+(qualification?'（'+qualification+'）':'')};
      entries.push({id,score:hit.score,option,row});
    }
  }
  let excerpts;
  try{excerpts=await publicPassages(c,page.sources,plan);}
  catch{return null}
  for(const [j,p] of excerpts.entries()){
    const {载体,定位,摘录}=p.record;
    const id='passage_'+(j+1);
    entries.push({id,score:p.score,option:{id,场合:载体+' · '+定位,记载:摘录},excerpt:p.record});
  }
  entries.sort((a,b)=>b.score-a.score);
  // A vector neighbourhood is deliberately wider than the material we
  // show. Compare each source with this exact question, before the
  // context cap. Never use a generated answer as retrieval evidence.
  const neighbors=[entries.filter(e=>e.row),entries.filter(e=>e.excerpt)];
  if(entries.length>10&&c.env?.AI?.run&&(!c.canSpend||c.canSpend({http:1,reserve:8}))){
    let timer;
    try{
      const contexts=entries.map(({option,row})=>({text:row
        ?(row[2]+' '+row[3]+(row[4]?' '+row[4]:'')).slice(0,220)
        :(option.场合+' '+option.记载).slice(0,280)}));
      // A synopsis heading can name a different participant than the
      // decisive action in its body. Compare both views for close events
      // in the same inference. Keep every original candidate and cap the
      // extra pairs to one quarter of the existing window.
      const source=entries.slice();
      const extra=Math.floor(entries.length/4);
      for(const [i,entry] of entries.entries()){
        if(source.length>=entries.length+extra)break;
        const row=entry.row;
        if(!row?.[2])continue;
        const body=contexts[i].text.slice(row[2].length+1);
        if(!body)continue;
        contexts.push({text:body});source.push(entry);
      }
      const top_k=10+source.length-entries.length;
      const {response}=await Promise.race([
        boundAI(c,'@cf/baai/bge-reranker-base',{query:question,contexts,top_k}),
        new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('ranking timeout')),1550)})]);
      if(Array.isArray(response)&&response.length>=10&&response.length<=top_k
        &&new Set(response.map(o=>o.id)).size===response.length
        &&response.every(o=>Number.isInteger(o.id)&&source[o.id]&&Number.isFinite(o.score))){
        const order=new Set(response.slice().sort((a,b)=>b.score-a.score).map(o=>source[o.id]));
        neighbors.unshift([...order].slice(0,10));
      }
    }catch{}finally{clearTimeout(timer)}
  }
  // Short utterances and event synopses have different cosine baselines.
  // Interleave the independent lists, preserving order within each.
  // This also avoids a source monopoly during a ranking outage.
  const merged=new Set();
  for(let i=0;i<entries.length;i++)
    for(const list of neighbors)if(list[i])merged.add(list[i]);
  const kept=new Map();
  let used=2;
  for(const entry of merged){
    const size=JSON.stringify(entry.option).length+1;
    if(kept.has(entry.id)||used+size>2300)continue;
    kept.set(entry.id,entry);
    used+=size;
    if(kept.size===10)break;
  }
  return {text,options:Array.from(kept.values(),v=>v.option),kept};
}

// Bind the shelf to the exact classifier result. An indirect, previously
// unrecognized public question can consult this one bounded library page,
// not turn on web tools, expose the chat history or grant ongoing access.
export function attachShelf(frame,shelf,indirect=false){
  if(!shelf||frame?.rawText!==shelf.text||frame.planner?.status!=='ok'
    ||frame.referent==='live_scene'||frame.continuesLore||blockArchive(frame.rawText))return false;
  const anchor=indirect?publicQuestion(frame,frame.rawText):null;
  if(indirect?!anchor:!frame.allowLore)return false;
  if(indirect){
    // No selector saw these candidates: choosing the first three would
    // promote similarity to authority. Keep the same bounded page as
    // unverified options for the speaker to compare with the question.
    const options=Array.from(shelf.kept.values(),({option,excerpt})=>
      excerpt?{文本片段:excerpt}:{场合:option.场合,摘要:option.记载});
    if(options.length>10||JSON.stringify(options).length>2560)return false;
    shelves.set(frame.planner,{text:shelf.text,indirect,decision:frame.decision,
      value:{semantic:true,options,events:[],topics:[],passages:[],count:0}});
    return true;
  }
  const ids=frame.evidenceIds??[];
  if(!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||!ids.every(id=>shelf.kept.has(id)))return false;
  const events=[],topics=[],passages=[];
  for(const id of ids){
    const {row,excerpt}=shelf.kept.get(id);
    if(excerpt)passages.push(excerpt);
    else if(originalById.has(id))events.push(evidenceRow(row));
    else topics.push({载体:row[1],篇名:row[2],记载:row[3],...(row[4]?{限定:row[4]}:{})});
  }
  shelves.set(frame.planner,{text:shelf.text,indirect,decision:frame.decision,
    value:{semantic:true,events,topics,passages,count:ids.length}});
  return true;
}
export function semanticEvidence(frame,text){
  const entry=shelves.get(frame?.planner);
  if(!entry||entry.text!==text||frame.rawText!==text||frame.decision!==entry.decision||
     frame.planner?.status!=='ok'||frame.continuesLore||frame.referent==='live_scene'||
     (entry.indirect?!publicQuestion(frame,text):!frame.allowLore))return;
  return entry.value;
}

export function selectedEvidence(frame,canon,archive) {
  const ids=frame?.evidenceIds;
  if(frame?.planner?.status!=='ok'||!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length)return null;
  const options=evidenceChoices(frame,canon,archive);
  if(!options.length||!ids.every(id=>options.some(c=>c.id===id)))return null;
  const topics=options.some(c=>c.id.startsWith('topic_'))
    ? archive.evidence.filter((_,i)=>ids.includes('topic_'+archive.ids[i])):null;
  const events=getCanonEvidence(ids,options);
  if(events.length+(topics?.length||0)!==ids.length)return null;
  return {topics,events,count:ids.length};
}

// Precompute lightweight inverted index over all verified episodes in nihilux-canon.mjs (<2ms once).
// Enables zero-blind-spot lexical fallback for niche proper nouns/titles not listed in NODES.
const LEX_STOP = new Set([
  '虚照','阿哈','开拓','开拓者','大家','自己','其实','什么','怎么','为什么','为啥','是不是','有没有',
  '知道','记得','记不','觉得','认为','时候','那个','这个','没有','就是','我们','你们','他们','她们',
  '可以','应该','真的','一下','一个','有点','感觉','这样','那样','东西','干嘛','居然','竟然','所以',
  '但是','不过','因为','如果','假如','那么','现在','以前','后来','最后','开始','继续','出来','回去',
  '一直','还是','已经','突然','终于','原来','其实','只是','虽然','哪怕','而且','然后','对方','别人',
  '事情','问题','故事','游戏','世界','大家','当时','那时','这里','那里','今天','昨天','明天','最近',
  '怎么看','怎么样','是不是','会不会','能不能','好不好','行不行','有没有','到底','究竟','漫画','喜欢',
  '说话','聊天','回答','回复','消息','朋友','时间','地方','生活','人类','大家','星神','欢愉','乐园',
  '保护','单元','系统','方向','振荡','方程','控制','模型','设计','电解','牛奶','早饭','棉花','广告','葬礼','甜品'
]);
function directTerms(node, text) {
  const re = node.pat;
  return (text.match(new RegExp(re, re.flags+'g')) || []).filter(term => !LEX_STOP.has(term));
}

const EP_INDEX = ALL_EPISODES.map(row => ({
  id: row[0],
  head: row[2] || '',
  body: row[3] || ''
}));
const BIGRAM_DF = new Map();
for (const ep of EP_INDEX) {
  const seen = new Set();
  const text = ep.head + ' ' + ep.body;
  for (const seg of text.match(/[\p{Script=Han}]{2,}/gu) || []) {
    for (let i = 0; i <= seg.length - 2; i++) {
      const bg = seg.slice(i, i + 2);
      if (!seen.has(bg)) {
        seen.add(bg);
        BIGRAM_DF.set(bg, (BIGRAM_DF.get(bg) || 0) + 1);
      }
    }
  }
}

const GENERIC_HAN = /[你我他她它咱的了着过在是不有就都也还要会说看去来想做给把被让从向对跟和与或及而却又再很太最更挺真好坏大小多少早晚前中后上下左右里外这那哪谁怎啥么呢吗吧啊呀哦啦哈嘛刚只才总别没能可该应话句事人]/u;

function lexicalFallbackEpisodes(currentText, maxHits = 4, { allowUnquoted = false } = {}) {
  if (typeof currentText !== 'string' || currentText.trim().length < 2) return [];
  const quoted = [...currentText.matchAll(/[《「『“]([^》」』”]{2,16})[》」』”]/gu)]
    .map(m => m[1].trim())
    .filter(q => q.length >= 2 && !LEX_STOP.has(q));

  // Extract distinctive rare 2-char bigrams & 3-char trigrams ONLY when lore context is confirmed.
  const rareBigrams = new Set();
  const rareTrigrams = new Set();
  if (allowUnquoted) {
    for (const seg of currentText.match(/[\p{Script=Han}]{2,}/gu) || []) {
      for (let i = 0; i <= seg.length - 2; i++) {
        const bg = seg.slice(i, i + 2);
        if (LEX_STOP.has(bg) || GENERIC_HAN.test(bg)) continue;
        const df = BIGRAM_DF.get(bg) || 0;
        if (df >= 1 && df <= 10) rareBigrams.add(bg);
      }
      for (let i = 0; i <= seg.length - 3; i++) {
        const tg = seg.slice(i, i + 3);
        if (LEX_STOP.has(tg) || LEX_STOP.has(tg.slice(0,2)) || LEX_STOP.has(tg.slice(1)) || GENERIC_HAN.test(tg)) continue;
        const df0 = BIGRAM_DF.get(tg.slice(0, 2)) || 0;
        const df1 = BIGRAM_DF.get(tg.slice(1, 3)) || 0;
        if ((df0 >= 1 && df0 <= 12) || (df1 >= 1 && df1 <= 12)) rareTrigrams.add(tg);
      }
    }
  }
  if (!quoted.length && !rareBigrams.size && !rareTrigrams.size) return [];

  const scored = [];
  for (const ep of EP_INDEX) {
    let score = 0;
    let matchedRare = 0;
    let strongAnchor = false;
    for (const q of quoted) {
      if (ep.head.includes(q)) { score += 6.0; strongAnchor = true; }
      else if (ep.body.includes(q)) { score += 4.5; strongAnchor = true; }
    }
    for (const tg of rareTrigrams) {
      if (ep.head.includes(tg)) { score += 4.8; strongAnchor = true; }
      else if (ep.body.includes(tg)) { score += 3.4; strongAnchor = true; }
    }
    for (const bg of rareBigrams) {
      const df = BIGRAM_DF.get(bg) || 15;
      const idf = df <= 2 ? 2.6 : df <= 5 ? 1.8 : 1.0;
      if (ep.head.includes(bg)) { score += idf * 1.5; matchedRare++; if (df <= 3) strongAnchor = true; }
      else if (ep.body.includes(bg)) { score += idf * 1.0; matchedRare++; }
    }
    if (strongAnchor && score >= 3.4 || (matchedRare >= 2 && score >= 3.6)) {
      scored.push({ id: ep.id, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxHits);
}

export function nodeEpisodes(nodeId, max = 6) {
  const node = NODE_BY_ID.get(nodeId);
  if (!node) return [];
  const out = [];
  for (const epId of node.eps.slice(0, max)) {
    const row = episodeMap.get(epId);
    if (row) out.push({ id: row[0], phase: row[1], heading: row[2], event: row[3], qual: row[4] || '' });
  }
  return out;
}

function emptyCanon() {
  return { episodes: [], official: [], intentIds: [], chainIds: [], relationIds: [], exegesisIds: [], matchedNodes: [], directHits: 0, deepDirectHits: 0, lexicalDirect: false, hasLoreContext:false, depthScore: 0, isDeepLore: false, stickyDeepLore: false, pack: null };
}

/**
 * Multi-hop local canon + official retrieval with user-directed follow-up.
 * @param {string} currentText - Current turn combined user text
 * @param {Array} recentLines - Recent dialogue entries ({ source, 对方?, 虚照? })
 * @param {Object} [opts] - { maxEpisodes=5, maxOfficial=4 }
 */
export function retrieveCanon(currentText, recentLines = [], { maxEpisodes = 5, maxOfficial = 4, slim = false, turnFrame = null } = {}) {
  const rawText = typeof currentText === 'string' ? currentText : '';
  const frame = turnFrame || analyzeTurnFrameLocal(rawText, recentLines);
  // No second lookup can override a denial, even via titles, aliases or previous turns.
  if (frame.allowLore !== true || frame.continuesLore && frame.decision?.continuity === 'new_topic') return emptyCanon();
  const topicRaw = frame.hasVocative ? frame.topicText : rawText;
  const factsOnly = restrictReading.test(topicRaw);
  // No safe spoiler boundary is known without a specific scene clock.
  if (factsOnly && /剧透|没(?:看|玩)到|还没(?:看|玩)完/u.test(topicRaw)) return emptyCanon();
  const text = expandLoreAliases(topicRaw);
  const windows = [{ text, context:outsideWorkTitles(topicRaw), weight: 1.0 }];
  const prior = frame.continuesLore ? loreAntecedent(topicRaw,recentLines) : '';
  if (frame.continuesLore && !prior) return emptyCanon();
  if (prior) windows.push({text:expandLoreAliases(prior),context:outsideWorkTitles(prior),weight:0.8});
  const evidenceText = prior ? topicRaw + '\n' + prior : topicRaw;
  const outsideTitles = outsideWorkTitles(evidenceText);

  const nodeScores = new Map();
  let directHits = 0;
  let deepDirectHits = 0;
  const directMatchedIds = new Set();
  const hitWin = new Set();

  for (const node of NODES) {
    let score = 0;
    for (const [idx, win] of windows.entries()) {
      if (node.pat.test(win.text)) {
        score += win.weight * (node.deep ? 1.35 : 1.0);
        hitWin.add(`${node.id}:${idx}`);
        if (idx === 0) {
          directHits++;
          directMatchedIds.add(node.id);
          if (node.deep) deepDirectHits++;
        }
      }
    }
    if (score > 0) nodeScores.set(node.id, score);
  }

  for (const node of NODES) {
    if (!node.ctxPat) continue;
    let extra = 0;
    for (const [idx, win] of windows.entries()) {
      if (hitWin.has(`${node.id}:${idx}`)) continue;
      if (node.ctxPat.test(win.context)) {
        extra += win.weight * (node.deep ? 1.35 : 1.0);
        if (idx === 0 && !directMatchedIds.has(node.id)) {
          directHits++;
          directMatchedIds.add(node.id);
          if (node.deep) deepDirectHits++;
        }
      }
    }
    if (extra > 0) nodeScores.set(node.id, (nodeScores.get(node.id) || 0) + extra);
  }

  const hasLoreContext = true;
  const lexicalHits = lexicalFallbackEpisodes(windows[0].context, 4, { allowUnquoted: hasLoreContext });
  const namedSources = workSourceIds(evidenceText);
  for (const id of namedSources) {
    if (!lexicalHits.some(hit => hit.id === id)) lexicalHits.unshift({id, score:6});
  }

  if (!nodeScores.size) {
    if (!lexicalHits.length) {
      return emptyCanon();
    }
    const isDeepFallback = hasLoreContext && lexicalHits[0].score >= 4.0 && (/[?？吗呢]|为什么|干嘛|怎么|记不记得|还记得/u.test(rawText) || rawText.length >= 12);
    const slimFallback = factsOnly || (slim && !isDeepFallback);
    const fallbackEpisodes = lexicalHits.slice(0, Math.min(maxEpisodes, slimFallback ? 2 : 4))
      .map(({id}) => evidenceRow(episodeMap.get(id)));
    const fallbackExRaw = slimFallback ? [] : exegesisFor([], evidenceText, 2);
    const fallbackExIds = fallbackExRaw.map(e => e.id);

    return {
      factsOnly,
      episodes: fallbackEpisodes,
      official: [],
      intentIds: [],
      chainIds: [],
      relationIds: [],
      exegesisIds: fallbackExIds,
      matchedNodes: [],
      directHits: 1,
      deepDirectHits: isDeepFallback ? 1 : 0,
      lexicalDirect: true,
      hasLoreContext: true,
      depthScore: Number(Math.min(2.0, lexicalHits[0].score * 0.25).toFixed(2)),
      isDeepLore: isDeepFallback,
      stickyDeepLore: false,
      pack: {
        剧情亲历: fallbackEpisodes,
        说明: CANON_PACK_NOTE
      }
    };
  }

  // Distinguish an event actually named by the speaker from an example
  // linked to the same subject. Only fall back to core material when no
  // individual episode is identifiable. Alias expansion can find a node,
  // but cannot name additional scenes on the user's behalf.
  const epScores = new Map();
  const evidenceByNode = [];
  const readings = exegesisFor([...nodeScores.keys()], evidenceText, 3);
  const readingSources = new Set(readings.flatMap(r => r.sources));
  const aliasOnly = !namedSources.size && !readingSources.size &&
    ![...nodeScores.keys()].some(id => NODE_BY_ID.get(id).pat.test(outsideTitles));
  for (const [id, score] of nodeScores) {
    const node = NODE_BY_ID.get(id);
    const primary = directTerms(node, outsideTitles);
    const context = node.ctxPat ? outsideTitles.match(new RegExp(node.ctxPat, node.ctxPat.flags+'g')) || [] : [];
    const cited = node.eps.filter(epId => {
      const row = episodeMap.get(epId);
      if (!row) return false;
      const mentions = a => row[2].includes(a) || row[3].includes(a);
      // A name in an incidental line is weaker than the episode dedicated
      // to that subject. Explicit details can still recover any original.
      return namedSources.has(epId) || ((node.basis||node.core).includes(epId) && primary.some(mentions))
        || (node.core.includes(epId) && context.some(mentions));
    });
    const linked = node.eps.filter(epId => readingSources.has(epId));
    const basis = node.basis || node.eps.slice(0, 2);
    const fallback = node.pat.test(outsideTitles) || context.length || aliasOnly ? basis : [];
    const evidence = cited.length ? cited : linked.length ? linked : fallback;
    if (evidence.length) evidenceByNode.push(evidence);
    for (const [idx, epId] of evidence.entries()) {
      if (!episodeMap.has(epId)) continue;
      const rankBoost = Math.max(0.55, 1 - idx * 0.08);
      epScores.set(epId, (epScores.get(epId) || 0) + score * rankBoost);
    }
  }

  // An edge may corroborate a shared event, never append a neighbour's
  // entire biography or introduce unrelated official Q&A as extra terms.
  if (!factsOnly) {
    for (const [id, score] of nodeScores) {
      for (const hop of NODE_BY_ID.get(id).hops || []) {
        for (const epId of NODE_BY_ID.get(hop)?.eps || []) {
          if (epScores.has(epId)) epScores.set(epId, epScores.get(epId) + score * 0.42);
        }
      }
    }
  }

  // Keep quoted works and rare details searchable outside the local graph.
  for (const hit of lexicalHits) {
    if (episodeMap.has(hit.id)) {
      epScores.set(hit.id, (epScores.get(hit.id) || 0) + Math.min(3.5, hit.score * 0.55));
    }
  }

  // Keep the exact event asked about ahead of a well-connected neighbour.
  const focus = focusedEpisode(topicRaw, [...nodeScores.keys()]);
  if (focus && episodeMap.has(focus)) epScores.set(focus, (epScores.get(focus) || 0) + 4);
  const brief = nodeScores.size === 1 && topicRaw.length <= 10 && frame.decision?.depth!=='deep'
    && !/为什么|为何|到底|分歧|动机|假如|如果|展开|分析|详细|细说/u.test(topicRaw);
  const slimMode = factsOnly || brief || (slim && deepDirectHits === 0);
  const epCap = slimMode ? Math.min(maxEpisodes, 2) : maxEpisodes;
  const offCap = slimMode ? Math.min(maxOfficial, 1) : maxOfficial;

  // Preserve both sides of a comparison. Repeated mentions of one subject
  // in related material must not crowd out a separately identified source.
  const ranked = [...epScores.keys()].sort((a,b) => epScores.get(b) - epScores.get(a) || a.localeCompare(b));
  const representatives = new Set(evidenceByNode.map(ids => ranked.find(id => ids.includes(id))));
  const priority = id => id === focus ? 3 : namedSources.has(id) ? 2 : representatives.has(id) ? 1 : 0;
  const topEpisodeIds = ranked
    .sort((a, b) => priority(b) - priority(a))
    .slice(0, epCap);

  const selectedEpisodes = topEpisodeIds.map(id => evidenceRow(episodeMap.get(id)));

  const selectedOfficial = offCap > 0 ? localOfficialNotes(outsideTitles, [], offCap) : [];

  const matchedNodes = [...nodeScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  const directIntentCards = factsOnly || brief ? [] : intentCardsFor(matchedNodes, topicRaw, 1);
  const intentIds = directIntentCards.map(c => c.id);
  // Keep matching metadata for audit and ranking. The speaker receives
  // only attributable events, never a composite narrative or motive.
  const chainIds = slimMode ? [] : chainsFor(matchedNodes, evidenceText, 2).map(c => c.id);
  const relationIds = slimMode ? [] : relationsFor(matchedNodes, evidenceText, 3).map(r => r.id);
  const exegesisIds = slimMode ? [] : readings.map(e => e.id);

  const depthScore = [...nodeScores.entries()].reduce((sum, [id, s]) => {
    const n = NODE_BY_ID.get(id);
    return sum + (n?.deep ? s : s * 0.35);
  }, 0);

  // The only inherited context is a user-directed follow-up.
  const isDeepLore = deepDirectHits >= 1 || (directHits >= 1 && depthScore >= 1.15);
  const stickyDeepLore = !isDeepLore && depthScore >= 0.7 && !!prior;

  const pack = (selectedEpisodes.length || selectedOfficial.length) ? {
    ...(selectedEpisodes.length ? { 剧情亲历: selectedEpisodes } : {}),
    ...(selectedOfficial.length ? { 官方问答与魔术牌: selectedOfficial } : {}),
    说明: CANON_PACK_NOTE
  } : null;

  return {
    factsOnly,
    episodes: selectedEpisodes,
    official: selectedOfficial,
    intentIds,
    chainIds,
    relationIds,
    exegesisIds,
    matchedNodes,
    directHits,
    deepDirectHits,
    lexicalDirect: lexicalHits.length > 0,
    hasLoreContext,
    depthScore: Number(depthScore.toFixed(2)),
    isDeepLore,
    stickyDeepLore,
    pack
  };
}

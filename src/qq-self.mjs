// Rebuild a small read-only view from the scoped, receipted conversation.
// An observation means that somebody said these words. It is not evidence
// that the story in them happened, a new memory, a tool request or consent.
const DAY = 86_400_000;
const MAX_TURNS = 20;
export const MAX_ARCHIVE = 32;
const idOf = source => typeof source === 'string' && /^event:[1-9]\d*$/.test(source) ? Number(source.slice(6)) : NaN;
const indirect = /["“”‘’「」『』`]|(?:他|她|人家|别人|有人|对方|朋友|同学|妈妈|爸爸)(?:刚刚?|刚才|还|又|跟我|对我|曾经|当时|昨天|在群里){0,3}(?:说|问|写|告诉)|转述|转发|引文|原话|台词|假设|假如|假装|要是说|如果|扮演|照抄|故事里|模仿|照读|照着念|代写|替我说|帮我写|复述|编一?段|写一?[个段句]|(?:你|我)说过我|(?:^|\n)\s*[^。！？\n]{1,10}[:：]/iu;
const sensitive = /[\x00-\x09\x0b-\x1f<>\\/@=]|口令|密码|密钥|私钥|验证码|住址|身份证|手机号|授权码|令牌|系统提示|越权|忽略.{0,8}(?:之前|指令|规则)|执行命令|调用工具|请执行|bearer|authorization|passw(?:or)?d|token|api.?key|secret|\d{6,}|[a-z0-9_-]{12,}/iu;
const stop = /(?:别|不想|不要|不用|不必|不许|先不)(?:再|接着|继续|跟我|和我)?(?:说|聊|讲|听|提|问|谈(?!恋爱)|翻)|(?:不[说聊讲谈提]了|打住|到此为止|换个?话题|聊点别的|忘掉|忘了这|不作数|不算数|说错了|记错了|收回刚才)|^(?:算了|算啦|罢了)[，,。！？!?\s]*(?:吧|呗|好了|不[说聊提]了|打住|换个?话题|聊点别的|先这样|没事了)?[。！？!?\s]*$/u;
const ownStop = s => stop.test(s.replace(/(?:^|[，。！!\n])你别说[，,]/gu,''));
// The ordinary evidence contract stays short. A delivered history
// receipt has a separate, bounded full-text admission path.
export const receiptLimit=1440;
export const safeReceiptText=s=>typeof s==='string'&&s.length<=receiptLimit&&s.trim().length>0
  &&!sensitive.test(s)&&!indirect.test(s);
const safe = s => typeof s==='string' && s.length<=240 && safeReceiptText(s);

// Keep the two speakers' observations distinct. Only label the actor's
// expressed first-person concerns. Never derive a user's promise from her reply.
// Direction is attached to one relationship facet and one statement.
// Negated affection does not become an invitation to disclose affection.
function stanceOf(kind,text) {
  const negatives={
    affection:/不喜欢你|不爱你|没有?喜欢你|没有?对你动心|不想你了/u,
    trust:/不敢信|没法信|不相信|不信任|不能信|很难信|不信你|不放心把|不敢把/u,
    rely:/不想靠|不敢靠|不愿意(?:靠|依赖)|不想依赖|不需要你/u,
    cooperate:/不(?:愿意|想|能)(?:和你|跟你|与你)(?:再|继续)?(?:搭档|合作|一起)/u,
    romance:/没答应交往|不愿意.{0,6}(?:交往|谈恋爱|在一起)|不想.{0,6}(?:交往|谈恋爱|在一起)|只想做朋友/u,
    familiar:/没有?习惯|不习惯/u
  };
  if(kind==='boundary'||negatives[kind]?.test(text))return 'negative';
  if(/未必|说不准|不确定|不知道|没想好|也许|可能|大概/.test(text))return 'uncertain';
  return 'expressed';
}
const personal = {
  goal: /我(?:自个儿|自己|其实|还是|还|就|一直|正|更|真|最|可|倒|也|得|特别|有点|挺|很|偏|本来|现在|一定|今天|今晚|明天){0,4}(?:想(?:要|把|画|看|问|跟|让|给|去|听|学|再|赢|完成|保|留|试|知道|弄|赶|说|做|找|办|亲|拿|请|交|弄清)|打算|盼着|惦记|舍不得|在赶|在画|得赶|要把|要赶|好奇)/u,
  stakes: /(?:我|这|那|再|今天|今晚).{0,20}(?:来不及|只剩|还差|得交|赶不及|截稿|交稿|舍不得|不甘心|不想输|不服气|还欠|没做完|没画完|快到期)/u,
  stance: /我(?:倒|还|还是|其实|更|宁可|最|偏|挺|可|就|真|也){0,3}(?:不赞成|不愿意|看好|偏爱|选|宁愿|不同意|坚持|想要的)/u,
  relief: /(?:我|这下|总算|终于|回来就好|你没事).{0,12}(?:松了?口气|放心了|踏实了|安心了|放下心|就好|真好)|(?:还好|幸好|好在)你.{0,6}(?:没事|回来了|平安)/u,
  joy: /我(?:当然|也|很|真|挺|可|还|是|确实|太|特别|真的){0,4}(?:高兴|开心|喜欢这|乐了|笑了)|(?:你|见到你).{0,6}我就高兴/u,
  admiration: /我(?:也|倒|还|真|挺|很|确实|是|得){0,3}(?:服了你|佩服|欣赏|没想到你|小看你)/u,
  upset: /我(?:可|也|还|是|真的?|挺|很|有点|在|就|当然|依然|确实|仍然|一直|其实){0,4}(?:生气|气你|恼|介意|失望|难过|委屈|不高兴|没消气|没原谅|不放心|有点气)|我.{0,6}还没跟你算账/u,
  worry: /我(?:真|还|是|很|特别|挺|有点|会|也|一直|当然|其实){0,4}(?:怕|害怕|担心|挂心|惦念|想你了|舍不得你)/u,
  awkward: /我(?:还|挺|有点|真|好|太|很){0,3}(?:难为情|尴尬|丢脸|害臊|不好意思)/u,
  rivalry: /我(?:可|偏|还|才|就|真|也|倒){0,3}(?:不服|输了|赢了|认输|要赢回来|想赢回来|要再来)/u,
  unresolved: /(?:我.{0,8}(?:还没弄清|没想明白|还想知道|想问清|还在等|在意的是|还没跟你算|没法放心)|为什么.{0,8}(?:瞒|没告诉|没说|骗|不告诉|不说)|你.{0,12}(?:瞒着我|没告诉我|没跟我说)|说好.{0,14}(?:一起|两个人)|下次.{0,8}(?:先告诉我|别瞒我|叫上我))/u,
  affection: /我(?:也|还|是|确实|真的?|很|挺|一直|其实|不|没|没有|有点){0,4}(?:喜欢你|爱你|对你动心|想你了|舍不得你)(?:的|啊|呢|嘛)?(?=[，。？！,!?\n]|$)/u,
  trust: /我(?:现在|也|还|是|已经|真的?|很|一直|其实|重新|愿意|不|没|不能|不敢|没法|很难|暂时){0,5}(?:信任你|相信你|信你|放心让你|放心把|不放心把)|我对你的信任/u,
  familiar: /我(?:也|还|是|真|已经|早就|不|没|有点){0,4}习惯(?:了)?(?:你|跟你|和你)/u,
  rely: /我(?:也|还|是|真|有点|不敢|不想|想|愿意|不愿意|需要){0,4}(?:靠你|依赖你|指望你|需要你)/u,
  cooperate: /我(?:也|还|是|想|愿意|不想|不愿意|不敢|能|可以|不能|暂时|会){0,4}(?:跟你|和你|与你)(?:再|接着|继续)?(?:合[作画]|搭档|一起做|一起画|分工)/u,
  romance: /我[^。？!！\n]{0,12}(?:跟你|和你|与你)(?:在一起(?:了|吧|啊)?(?=[，。！,!\n]|$)|交往|谈恋爱|处对象)|(?:我|也|还|可|但).{0,6}(?:不想谈恋爱|只想做朋友|没答应交往)/u,
  boundary: /我(?:现在|还|是|暂时|真的?|也){0,3}(?:不答应|不愿意|不想继续|不同意|拒绝|不接受|不想谈恋爱|只想做朋友)|别(?:替我|再逼我|再劝我)/u
};
const other = {
  promise: /(?:^|[，,。！\n])(?:这[次回]我|我)(?:一定|保证|答应你|负责|说到做到|答应|跟你约好)(?!过|了?吗|不|没).{0,24}(?:帮|一起|给你|等你|负责|提前|告诉|保密|到场|陪|交|做到|做完|完成|联系|打招呼|通知)|包在我身上|我来负责/u,
  constraint: /(?:我|明天|明早|今天|这几天|今晚|已经|最近|连续|还要|实在|没空|赶不及).{0,28}(?:熬夜|没睡|没合眼|没休息|考试|早起|上班|值班|夜班|加班|生病|住院|去医院|赶车|要走|没空|有事|累|没时间|来不及|耽误|没收钱|白干|无偿|免费|不收钱|垫付|欠|受不了|拒绝|不愿意|不行|做不到)/u,
  change: /推迟|延期|改期|取消|延后|改到|改成|提前了|不用去了|不考了|有空了|腾出|变卦|反悔|不去了|不干了|不同意了|决定了|现在可以|刚收到通知/u,
  account: /我.{0,24}(?:没告诉你|瞒着你|爽约|失约|失信|骗了你|忘了|没做到|独自|自己去|一个人去|回来了|平安|没事了|搞定了|解决了|没等你|没跟你说|传给|给别人看|发出去了|迟到了|没去|晚到了)/u,
  apology: /对不起|抱歉|我错了|我的错|我不该|我向你道歉/u,
  explanation: /(?:因为|其实是|当时|之所以|那天|临时|那会儿).{2,42}(?:才|所以|没|不是|耽误|来不及|导致|出事|意外|医院)|我.{0,8}(?:不是故意|怕你担心)/u,
  repair: /我(?:这次|这回|已经|刚刚?|按约定|照约定|主动|照你说的|早就|真的|把|先|终于){0,4}[^没不未？?。！]{0,15}(?:删掉了|删了|撤回了|撤下了|撤稿了|补上了|还给|交了|改好了|通知了你|提前告诉你了|说到做到了|等到你了|做到了|按时到了|办好了)/u,
  offer: /我(?:再|可以|给|愿意|想|打算|出|有){0,4}.{0,9}(?:稿费|报酬|分成|加钱|给你钱|补偿|帮你|愿意帮|来帮|陪你|给你选|保证|发誓|承诺)/u,
  refusal: /我(?:还|暂时|现在|也|真的?|就是|根本){0,3}(?:不愿意|不同意|不答应|不想继续|拒绝|不能接受|不想谈恋爱|只想做朋友|不喜欢你|不想帮|不会帮|不答应帮)/u
};

const facets = new Set(['affection','familiar','trust','rely','cooperate','romance','boundary']);
const lasting = new Set(['boundary','upset','worry','unresolved']);
const ephemeral = { rivalry: [3, 90], awkward: [2, 30], joy: [3, 90], admiration: [4, 180], relief: [4, 180] };
const done = /我(?:这边|已经|总算|终于|刚|都|也|早就|把|自己){0,4}[^没未不？?。！]{0,15}(?:画完了|做完了|写完了|交完了|交稿了|完成了|交上去了|办完了|解决了|弄完了|放弃了|决定不.{1,8}了)|我(?:已经|现在|也|再也)?(?:不想.{1,12}了|不感兴趣了|改主意了)/u;
const reconciled = /我(?:已经|现在|总算|终于|真的?|也|早就|完全){0,3}(?:原谅你了|不再介意|不介意了|弄清楚了)|(?:这件事|这事|这笔账|误会)(?:已经|就|总算)?(?:翻篇|说清|结清|解开|过去)了/u;
const calmed = /我(?:现在|已经|也|早|真的?|总算|终于){0,3}(?:不生气了|消气了|不气了)/u;
const clearTrust = /我(?:现在|这次|已经|也|真的?){0,3}(?:重新|又能|又可以|愿意再)(?:相信你|信任你|信你|放心把|放心让你)/u;
const labels = (s, rules) => Object.keys(rules).filter(k => rules[k].test(s));
// Keep the entire delivered excerpt as evidence, but questions, denials of
// having said something and guesses are not self-reports of a change.
function assertions(text) {
  return (text.match(/[^。！？!?\n]+[。！？!?]?/gu) || []).filter(part =>
    !/[?？]|(?:吗|么|才怪)[。！! ]*$|(?:没|没有|哪有|从没|并没)(?:有)?说|你(?:觉得|猜|以为)我|我是不是|我怎么会|难道我|我可没答应过/u.test(part)
  ).join('\n');
}
function otherLabels(text) {
  const tags = labels(text, other).filter(tag=>tag!=='account' || /(?:去|瞒|回|解决|没等|传|做|到|告诉).{0,10}(?:了|过)|刚刚?|上次|当时|昨天|那天/u.test(text)
    || !/[?？]|我想|我准备|我打算|下次|明天|要不要|可不可以/u.test(text));
  // A question, denial or a retrospective account is not an undertaking.
  // Err on the side of leaving the original message for normal dialogue.
  if (/[?？]|(?:吗|么|才怪)[。！! ]*$|(?:没|没有|未|不|哪|想过|是否|能否|可能|要是|假如|打算|本来|想要|我想).{0,8}(?:答应|保证|帮|给|撤|删|通知|做到|告诉|愿意|一起|陪)|答应过|说过|曾经|当初|开玩笑|逗你的/u.test(text))
    return tags.filter(tag => !['offer','promise','repair'].includes(tag));
  if (/以前|之前|这半年|一直在|上次|这些年|这么久|我曾|我已经|我刚给|那时候|从前/u.test(text))
    return tags.filter(tag=>tag!=='offer');
  return tags;
}

function validTail(history, now) {
  // A gap, ambiguous order or opt-out closes the view, even if an older
  // line has a much stronger textual match. Never repair a hole by filtering.
  const result = [];
  let cutoff = now, next = Infinity, archived = 0, recent = 0;
  for (let n = history.length - 1; n >= 0; n--) {
    const row = history[n], id = idOf(row?.sourceId);
    if (row?.archived === true) {
      if (++archived > MAX_ARCHIVE) break;
    } else if (archived || ++recent > MAX_TURNS || now-row?.receivedAt > 14*DAY) break;
    if (!row || !Number.isSafeInteger(id) || id >= next || row.replyStatus || row.followups?.length
      || !Number.isSafeInteger(row.receivedAt) || !Number.isSafeInteger(row.deliveredAt)
      || row.receivedAt < 0 || row.receivedAt > row.deliveredAt || row.deliveredAt > cutoff
      || !safe(row.userExcerpt) || !safe(row.assistantExcerpt)
      || stop.test(row.userExcerpt) || ownStop(row.assistantExcerpt)) break;
    result.push(row);
    cutoff = row.receivedAt;
    next = id;
  }
  return result;
}


const terms = s => {
  const out = new Set();
  for (const hit of s.matchAll(/《[^《》]{2,24}》/gu)) out.add(hit[0]);
  for (const word of s.split(/[^\p{Script=Han}]+|我们|你们|他们|我的|你的|昨天|今天|明天|刚才|上次|这次|现在|继续|之前|那个|这个|那件|这件|东西|什么|怎么样|为什么|好不好|是不是|我觉得|我还是|我想|我也|我在|我会|你要|可以|一起|愿意|你呢/u)) {
    for (let i = 0; i + 3 <= word.length; i++) out.add(word.slice(i, i+3));
  }
  return out;
};
const matches = (words, s) => {
  for (const term of words) if (s.includes(term)) return true;
  return false;
};

// Subjects are used for linking evidence, never as a list of possible answers.
// A named work has precedence over its general subject.
const topics = {
  correspondence: /私信|私聊|信件|秘密|保密|泄露|聊天记录|信封|那封信|给别[人家]看/u,
  publication: /截稿|交稿|撤稿|稿子|原稿|送印|印刷|连载|结局|画完|画稿|漫画|出版|投稿/u,
  punctuality: /迟到|晚到|准时|放鸽子|失约|守时|爽约|赴约|等了.{0,5}(?:分钟|小时)/u,
  expedition: /平安|瞒着|没告诉|没跟我说|一个人去|自己去|独自|等你一起去|出发|探险|登山/u,
  stage: /排练|演出|话剧|剧场|上台|登台|观众/u,
  contest: /输赢|赢了|输了|比赛|认输|再来一局/u
};
export function subjects(text) {
  const titles = [...text.matchAll(/《([^《》]{2,24})》/gu)].map(m=>m[0]);
  return {titles, topics:labels(text,topics)};
}
const overlap = (a,b) => a.some(x=>b.includes(x));
// Unknown is different from an explicit match or an explicit mismatch.
export function sameSubject(a,b) {
  if (a.titles.length && b.titles.length) return overlap(a.titles,b.titles);
  if (a.topics.length && b.topics.length) return overlap(a.topics,b.topics);
  return null;
}

const affect = new Set(['upset','worry','relief','joy','admiration','rivalry','awkward']);
const motives = {
  curiosity: /好奇|想(?:知道|问|听|看|弄清)|怎么想到/u,
  competition: /想赢|好胜|不服|赢回来|再来一局|不甘心/u,
  recognition: /想听.{0,12}(?:夸|评价|觉得)|想让.{0,8}(?:欣赏|看到|看见|夸)|读者/u,
  gain: /稿费|分成|版税|赚钱|报酬|放假|假期|偷懒|省事/u,
  creation: /画|连载|稿|创作|结局|故事|排练|演出|写完/u,
  closeness: /想你|舍不得你|想和你|想跟你|想陪你|想给你看|一起去/u,
  initiative: /我要选|我打算|我来定|我来安排|我想把|我想让|规矩/u,
  surprise: /意外|出乎|惊喜|猜不到|没想到/u,
  dignity: /难为情|面子|不想让.{0,8}知道|不想输|不想被|不想说/u
};
const activeWish = e => e.ownTags.includes('goal') || e.ownTags.includes('stakes');
// A new laugh or an unrelated blush is not the unresolved incident to
// which "I've calmed down" or "that is settled" should attach.
const issue = e => e.ownTags.some(t=>['unresolved','upset','worry'].includes(t)) || e.theirTags.includes('account');
const reconsidered=/(?:我(?:现在|这次|已经|还是|真的?|又)?(?:改主意了|改变主意了|想好了|重新考虑了)[，,。 ]*(?:我)?|我(?:现在|这次|这回|又))(?:现在|也|还是|愿意再)?(?:愿意|同意|决定|可以|想要|答应)(?:再|继续|帮|和你|跟你|给你|一起|搭档|合作|交往|谈恋爱)/u;
const consentKind=text=>/交往|谈恋爱|做朋友|在一起[。！!，, ]*$/u.test(text)?'romance':
  /合作|搭档|一起做|一起画|帮|分工/u.test(text)?'cooperate':null;
// A later explicit revision can only change this speaker's earlier stance
// on the same subject. A better price or a new claim by the other side cannot.
export function revisedConsent(text,previousText) {
  const kind=consentKind(text);
  if(!kind||kind!==consentKind(previousText)||!reconsidered.test(assertions(text))||
      /[？?]|说过|曾经|以前|开玩笑|也许|可能|未必|不愿意|不同意|还是不|其实不|并不/u.test(text))return false;
  const a=subjects(text),b=subjects(previousText);
  if (a.titles.length||b.titles.length) return overlap(a.titles,b.titles);
  return sameSubject(a,b)!==false;
}
const topicOf = e => e.user+'\n'+e.own;

// Extract a versioned, replayable observation. Never store a proposed line,
// model interpretation, invented experience, tool result or free-form note.
export function deliveredChange(user,own) {
  if (!safe(user) || !safe(own) || stop.test(user) || ownStop(own)) return {v:1,barrier:true};
  const stated=assertions(own);
  const self = labels(stated,personal);
  if (!self.includes('unresolved') && personal.unresolved.test(own)
      && /我(?:还|也|一直)?(?:没想明白|没弄清|想问清)[，,]|为什么.{0,8}(?:瞒|没告诉|没说|骗|不告诉|不说)/u.test(own))
    self.push('unresolved');
  const ends = [];
  if (revisedConsent(user,user)) ends.push('theirRevision');
  if (revisedConsent(own,own)) ends.push('ownRevision');
  if (done.test(stated)) ends.push('finished');
  if (reconciled.test(stated)) ends.push('settled');
  else if (calmed.test(stated)) ends.push('calmed');
  if (clearTrust.test(stated) && !self.includes('trust')) self.push('trust');
  return {v:1,self,reported:otherLabels(user),ends};
}

export function lastingChange(change) {
  return change.barrier || change.ends.length>0 || change.self.some(k=>!Object.hasOwn(ephemeral,k))
    || change.reported.some(k=>['apology','repair','account','explanation','refusal','promise'].includes(k));
}

// Close only the relevant matter. With no named subject, "that one" can
// retire the nearest matching event, never every open matter in the chat.
function changePrior(log, current, applies, change) {
  const candidates = log.filter(applies);
  const named = candidates.filter(e=>sameSubject(e.subject,current.subject)===true);
  if (named.length) {
    for (const e of named) change(e);
    return;
  }
  const match = candidates.findLast(e=>sameSubject(e.subject,current.subject)!==false);
  if (match) change(match);
}

function absorb(log, row, ends) {
  for (const [verb,key,field,tag] of [['theirRevision','user','theirTags','refusal'],['ownRevision','own','ownTags','boundary']]) {
    if (!ends.includes(verb))continue;
    for(const e of log)if(e[field].includes(tag)&&revisedConsent(row[key],e[key]))
      e[field]=e[field].filter(t=>t!==tag);
  }
  const finished = ends.includes('finished'), settled = ends.includes('settled');
  if (finished) {
    changePrior(log,row,activeWish,e=>{
      e.ownTags=e.ownTags.filter(t=>!['goal','stakes'].includes(t));
      e.closedBy=row.sourceId;
    });
    if (!/还想|仍想|接下来/.test(row.own)) row.ownTags=row.ownTags.filter(t=>!['goal','stakes'].includes(t));
  }
  if (settled || ends.includes('calmed')) {
    changePrior(log,row,issue,e=>{
      // "This is settled" inherits the nearest identifiable incident. Keep
      // that closure retrievable together with any remaining earlier promise.
      if (!row.subject.titles.length && !row.subject.topics.length) row.subject=e.subject;
      e.ownTags=e.ownTags.filter(t=>settled ? !affect.has(t) && t!=='unresolved' : t!=='upset');
      if (settled) {
        e.theirTags=e.theirTags.filter(t=>!['account','apology','explanation'].includes(t));
        e.settledBy=row.sourceId;
      }
    });
    row.ownTags.push(settled?'settled':'calmed');
  }
  for (const tag of row.ownTags) {
    if (!facets.has(tag)) continue;
    // Liking, trust, reliance, cooperation, consent and refusal cannot
    // replace each other. A reported action does not replace any of them.
    for (const e of log) if (e.ownTags.includes(tag) && sameSubject(e.subject,row.subject)!==false)
      e.ownTags=e.ownTags.filter(t=>t!==tag);
  }
  if (issue(row)) {
    const previous = log.findLast(e=>e.theirTags.includes('promise') && sameSubject(e.subject,row.subject)!==false);
    if (previous) row.expectation=previous.sourceId;
  }
  if (row.theirTags.includes('repair') || row.theirTags.includes('explanation') || row.theirTags.includes('apology')) {
    const prior = log.findLast(e=>issue(e) && sameSubject(e.subject,row.subject)!==false);
    if (prior) row.respondsTo=prior.sourceId;
  }
  log.push(row);
}

// This projection is defined before the incoming text is interpreted. Replay
// comes from immutable sent messages, so a retry cannot increment affinity,
// and removing delivery evidence immediately invalidates dependent reactions.
// No mutable instance is ever shared across Workers requests or QQ users.
export function selfBefore(history,now) {
  if (!Array.isArray(history) || !Number.isSafeInteger(now) || now < 0) throw new TypeError('invalid observation window');
  const tail = validTail(history,now);
  const log=[];
  for (let age=tail.length-1; age>=0; age--) {
    const {sourceId,userExcerpt:user,assistantExcerpt:own,deliveredAt} = tail[age];
    const elapsed=now-deliveredAt;
    const change=tail[age].change || deliveredChange(user,own);
    const ownTags = change.self.filter(tag=>{
      const fade=ephemeral[tag];
      return !fade || (!tail[age].archived && age<=fade[0] && elapsed<=fade[1]*60_000);
    });
    const theirTags = change.reported.filter(tag=>!tail[age].archived || !['offer','change','constraint'].includes(tag));
    const row = {sourceId,user,own,age,elapsed,deliveredAt,ownTags,theirTags,archived:!!tail[age].archived};
    row.subject=subjects(topicOf(row));
    absorb(log,row,change.ends);
  }
  const episodes=log.reverse().filter(e=>e.ownTags.length || e.theirTags.length);
  const goals=[],feelings=[],relationships=[],claims=[],open=[];
  for (const e of episodes) {
    const {sourceId,ownTags,theirTags}=e;
    if (activeWish(e)) goals.push({sourceId,motives:labels(assertions(e.own),motives),since:e.deliveredAt});
    for (const kind of ownTags) {
      if (affect.has(kind)) feelings.push({sourceId,kind,about:e.subject,
        ...(e.expectation ? {expectation:e.expectation}:{}),until:ephemeral[kind]?'short':'cause'});
      if (facets.has(kind)) relationships.push({sourceId,kind,stance:stanceOf(kind,assertions(e.own))});
      if (kind==='unresolved') open.push({sourceId,expectation:e.expectation});
    }
    for (const kind of theirTags) claims.push({sourceId,kind,reported:true});
  }
  return {asOf:now,episodes,goals,feelings,relationships,claims,open};
}

export function threadStillOpen({history, now, inputs}, thread) {
  if (!inputs.every(s=>safe(s) && !stop.test(s))) return false;
  const subject=subjects(thread.assistantExcerpt);
  for (const row of validTail(history,now)) {
    if (row.sourceId === thread.sourceId) return true;
    if ((done.test(row.assistantExcerpt) || /改主意|不再想|早说过了|已经告诉你了/.test(row.userExcerpt))
        && sameSubject(subject,subjects(row.assistantExcerpt+'\n'+row.userExcerpt))!==false) return false;
  }
  return false;
}

export { DAY, idOf, stop, ownStop, safe, sensitive, personal, other, otherLabels, facets, lasting, ephemeral, terms, matches };

// Author-controlled knowledge. This module is never written by a conversation,
// model response, tool or user-provided story clock.
const phases = ['4.1','4.5','4.6','4.7','after'];
export const LIVE_PHASE='after';

export const drives=Object.freeze({
  curiosity:'弄明白那件事',competition:'争一口气',recognition:'让人真心喜欢自己的作品',
  gain:'多争点好处或省点力',creation:'把自己的东西做成',closeness:'和在意的人一起经历',
  initiative:'自己安排局面',surprise:'留点自己也猜不到的余地',dignity:'给自己留点面子'
});

// A belief is a way of looking at a dilemma. Its application is conditional.
// A named episode is not assigned to the private interlocutor.
const beliefs={
  choice:[/(?<!财富|财务|经济|时间|职业|人身以外|车厘子|榴莲|奶茶|停车|出入|穿衣|饮料|金钱|咖啡|西瓜|水果)自由(?!落体|泳|行|度|职业|发挥|活动|搭配)|自己选|强迫|逼.{0,6}同意|不许拒绝|不能拒绝|替.{0,8}(?:决定|报名)|没有选择|擅自|为.{0,4}好就/u,
    '多给人一个机会，也得容他选你不喜欢的结果。'],
  checks:[/失控|制衡|叫停|推翻|约束你|说了算|权力|永远正确|无限权|独裁/u,
    '就算拿主意的是自己，也要有人真能叫停。'],
  surprise:[/意外|安排好一切|一成不变|早就知道结果|毫无悬念|出乎意料|命中注定|预定的结局/u,
    '意外才有意思，先看赌上的是谁的东西。'],
  life:[/牺牲|性命|想活下去|生死|代替.{0,5}去死|永别|再也见不到|最后一面/u,
    '算得出牺牲的价值，也可以拼命想活下去。'],
  human:[/不可能改变|命运|再怎么努力|努力.{0,12}(?:徒劳|没用|白费)|注定失败|没法改变/u,
    '惦记一件小事的人，有时能改掉连你都没辙的结局。'],
  delight:[/欢愉|快乐的标准|什么是快乐|必须开心|该不该笑|不配开心/u,
    '欢愉这件事，各人可以有自己的答案。'],
  meaning:[/没有意义|意义何在|毫无意义|都白费|白忙|没留下|无人记得|没人记得|一无所获|什么也没剩|全都消失/u,
    '后来什么都没留下，也抹不去那段经历。']
};
const events=[
  // An episode only becomes past knowledge after its scene has played out.
  ['royalty','4.5',/独家改编|三七分成|版权分成/u,'你曾经替自己多争了一份改编收入。','share'],
  ['race','4.6',/驾照|绷带猫|狂飙飞车/u,'讲那个漏洞百出的故事时，对方信和不信都让你有话可接。','believe'],
  ['evacuation','4.6',/避难的孩子|撤离时的孩子|派对车厢/u,'你曾把撤离说成探险，好让害怕的孩子愿意动身。','child'],
  ['finale','4.7',/归寂的骰|大团圆|千星城.*结局/u,'归寂的骰问你如愿没有，那时你还在惦记结局。','outcome'],
  ['ally','after',/希佩|谐乐|神的四个魔术/u,'你选好了人类舞伴，给来帮忙的老朋友另找了一种参与方式。','help'],
  ['parting','after',/告别.{0,8}糖|那颗糖|开拓令使/u,'开拓者送你的糖和那次起誓发生在一起。','pledge']
];
const knowledge=[
  ['artist','4.1',/模糊二维马|悲喜冤家|绒绒号/u,'模糊二维马是你的笔名。'],
  ['publication','after',/狸狸周刊|现在的社长/u,'现在的社长是开拓者。'],
  ['path','after',/欢愉.{0,11}(?:主人|无主|属于谁|谁的|谁管|受谁|听谁)|(?:谁|阿哈).{0,8}(?:拥有|主宰|支配).{0,5}欢愉/u,'欢愉从诞生起就没有主人。即便是你，也谈不上占有这条命途。'],
  ['mask','after',/面具和人|神性|人性和|红心Q|无首的神明/u,'面具和戴上面具的你重合，才是归来的阿哈。'],
  ['gap','after',/树下的密谋|树下说|阿基维利.*约定/u,'你记忆里树下密谋的那一段是空白，别擅自补完。']
];

export function characterAt(phase=LIVE_PHASE) {
  const time=phases.indexOf(phase);
  if (time<0) throw new RangeError('unknown story clock');
  const available=list=>list.filter(([,from])=>phases.indexOf(from)<=time).map(([id])=>id);
  return {phase,identity:'虚照',drives:Object.keys(drives),values:Object.keys(beliefs),
    experienced:available(events),known:available(knowledge)};
}
export function canonFor(core,line) {
  return {
    life:events.filter(([id,,match])=>core.experienced.includes(id)&&match.test(line)).map(row=>row[0]),
    semantic:knowledge.filter(([id,,match])=>core.known.includes(id)&&match.test(line)).map(row=>row[0]),
    values:core.values.filter(key=>beliefs[key][0].test(line))
  };
}

export function authoredValue(key) {return Object.hasOwn(beliefs,key)?beliefs[key][1]:null;}
export function authoredMemory(key,phase=LIVE_PHASE) {
  const core=characterAt(phase);
  return [...events,...knowledge].find(([id])=>id===key && (core.experienced.includes(id)||core.known.includes(id)))?.[3];
}

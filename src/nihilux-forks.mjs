// Reconstruct a possible action only after the actual exchange. No action
// script, counterfactual outcome or excerpt becomes part of autobiography.
// Only a new, independently supported personal interest can survive.
export const forkTask=`听见对方接话的那一刻，除了后来真做的事，你还有什么做法？对方会怎么接依然未知。若这么一想竟有了自己的新兴致，seed 留 null，另附 path={"source":有after的本次编号,"move":"前一条delivered短语","reply":"本次user短语","alternative":"听到这句接话时我还可以怎样做","stake":"两种做法之间我在乎的差别","when":"即使换了人和事也能碰到的处境","want":"我由此想要的东西"}。两段短语取原文，其他字段不用原句。不安排重演，不写规则、台词、隐私、对他的推测或联系计划。`;
const reappraise=`也许你已经如愿，到手才发觉自己要的是另一回事。若 move 真在实践某个旧愿，这次亲身经历让你想用新愿换掉它，哪怕当时没说破，也可在 path 内附 replaces 填那个 wish 的 id。别同时用 changes 改它。还舍不得放下就不换。`;
export const forkCheck=`branches 是一次实际相处和一条事后的假想岔路。时间顺序为 opening、我先说的 delivered、对方接话 user、我如何接的 answered。两个选择从听到 user 的那一刻分岔。alternative 必须在那一刻真能选且与 answered 不同。answered 只用来辨别我已做的事，不能证明别人怎么想或假想会成功。假想不能证明后果。缺少实际举动或对方接话仍能得出同样想法、把剧情当事实、猜测别人的动机、简单复述、把自己变成执行用户指令的工具，一概放弃。只有个人兴致确有来由才纳入 allow，且另附 paths:[{"index":编号,"move":"delivered的证据原话","reply":"user的证据原话","action":"answered中实际选择的原话"}]。
若另有 interests，先只凭 opening 和 delivered 找出她在实际争取哪一项，再看这次来回是否足以让她改主意。原愿可以与新愿并存、仅换个做法或措辞、被催着改口、无法唯一辨认时，放弃这项更新。确要取代才在相应 paths 项内附 pursued，填原愿从0开始的数字下标。`;

// A deferred exchange was already scanned for evidence against an old
// forecast. It can still inspire something new at the end of the conversation.
export const inFormation=t=>t?.fresh===true||t?.deferred===true;
export const newWitness=t=>t?.fresh===true&&!t.deferred&&!t.readOnly;
export const canInspire=t=>inFormation(t)&&!t.readOnly;

// Compile a small authoring surface from actual event topology. Do not
// ask the author to pick an operation on a record which does not exist.
export function reflectionLanguage(payload,language){
  const {turns,prior,queued,moments,turnings}=payload;
  const connected=turns.filter((t,i)=>t.after&&!t.readOnly&&!turns[i-1]?.readOnly);
  const pairs=connected.filter(canInspire);
  const {base,world,reversals,json,seed,self,after,across,weave,moment,origin,changes,trials,unless,responses,reconsider}=language;
  const selected=[base,world,turnings?.length&&reversals,json,queued?
    '这批还有下文。只能核对已有认识或留下一个 moment。seed 必须为 null，不新建或改写。':seed,
    !queued&&pairs.length&&forkTask,!queued&&pairs.some(newWitness)&&prior.some(p=>p.kind==='wish'&&p.expect==null)&&reappraise,
    !queued&&self,!queued&&pairs.length&&after,
    !queued&&pairs.some(b=>connected.some(a=>a.order<b.after))&&across,
    !queued&&prior.length>1&&weave,turns.some(newWitness)&&moment,!queued&&moments?.length&&origin,
    prior.length&&changes,prior.some(p=>p.selfTest)&&trials,prior.some(p=>p.unless)&&unless,prior.length&&responses,
    !queued&&prior.some(p=>p.kind==='wish')&&reconsider];
  return selected.filter(Boolean).join('\n');
}

const key=s=>s.normalize('NFKC').replace(/[\s\p{P}\p{Cf}]/gu,'');
const fields=['move','reply','alternative','stake','when','want'];
const echo=(text,q)=>text.includes(q)||q.includes(text);
export function bindFork(path,scene,ok,clean,literal){
  if(!scene||!path||typeof path!=='object'||!Object.hasOwn(path,'source')
    ||Object.keys(path).some(k=>k!=='source'&&k!=='replaces'&&!fields.includes(k))
    ||Object.hasOwn(path,'replaces')&&(typeof path.replaces!=='string'||!path.replaces)
    ||!fields.every(k=>typeof path[k]==='string'&&clean(path[k],64)===path[k]))return;
  const {action:a,reply:b,orders}=scene;
  if(!canInspire(b)||a.readOnly||path.replaces!=null&&!newWitness(b)
    ||orders.length>12||!literal(a.bot,path.move)||!literal(b.user,path.reply)
    ||a.bot.includes(path.reply)||b.user.includes(path.move)||!ok(path.move,a.order)||!ok(path.reply,b.order))return;
  const material=[a.user,a.bot,b.user,b.bot].map(key);
  const generated=[path.alternative,path.stake,path.when,path.want];
  if(new Set(generated.map(key)).size!==4||generated.some(s=>!orders.every(n=>ok(s,n))
    ||key(s).length<4||material.some(t=>t.includes(key(s)))
    ||[path.move,path.reply].some(x=>key(x).length>=4&&key(s).includes(key(x)))))return;
  return {kind:'wish',source:b.order,after:a.order,when:path.when,stake:path.stake,text:path.want};
}
export function reviewFork(item,index){
  return {index,branches:true,opening:item.after.user,delivered:item.after.bot,user:item.turn.user,
    answered:item.turn.bot,alternative:item.path.alternative,interest:item.seed.text,stake:item.seed.stake,when:item.seed.when,
    ...(item.interests?{interests:item.interests.map(({when,stake,text})=>({when,stake,text}))}:{}),
    ...(item.later?.length?{later:item.later}:{})};
}
export function backed(item,index,second,literal){
  const votes=Array.isArray(second.paths)?second.paths.filter(x=>x?.index===index):[];
  if(!second.allow.includes(index)||votes.length!==1)return false;
  const {move,reply,action,pursued}=votes[0];
  if(item.replaces?(!Number.isInteger(pursued)||item.interests[pursued]!==item.replaces):pursued!=null)return false;
  if(!literal(item.turn.bot,action)||item.turn.user.includes(action)||item.after.bot.includes(action))return false;
  return literal(item.after.bot,move)&&literal(item.turn.user,reply)&&!item.after.bot.includes(reply)
    &&!item.turn.user.includes(move)&&echo(move,item.path.move)&&echo(reply,item.path.reply);
}

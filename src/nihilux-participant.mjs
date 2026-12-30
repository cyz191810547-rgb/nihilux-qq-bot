// A participant changes through her own choices. A wish can be completed or
// abandoned, a prediction can be wrong and an outlook can survive both.
// No topic index, actuator, model authority or unobserved behaviour here.
import {createHash} from 'node:crypto';
import {clean,usable,distinctFrom} from './nihilux-experience.mjs';
import {inFormation} from './nihilux-forks.mjs';
import {personalExchange,contactLimit,reportedSpeech} from './qq-boundaries.mjs';
import {stop} from './qq-self.mjs';
const day=86400000,age=45*day;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu,'');
const exact=(s,keys)=>s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).length===keys.length&&keys.every(k=>Object.hasOwn(s,k));
const order=n=>Number.isSafeInteger(n)&&n>0;
const provenance=a=>Array.isArray(a)&&a.length>1&&a.length<=48&&a.every((v,i)=>order(v)&&(!i||v>a[i-1]));
const legible=s=>typeof s==='string'&&clean(s,70)===s&&norm(s).length>=7&&!personalExchange(s)&&!contactLimit(s)&&!reportedSpeech(s)&&!stop.test(s);
const distinct=(a,b)=>norm(a)!==norm(b);
const shape=['kind','version','orders','born','at','expires','care','open','proof'];
export function outlookOf(records,limits,now,before=Infinity,keys=[]){
  if(!Array.isArray(records)||!Number.isSafeInteger(limits?.withhold)||limits.withhold<0||!(limits.suppressed instanceof Set))return;
  const rows=records.filter(e=>e?.kind==='outlook');
  if(rows.length!==1)return;
  const e=rows[0];
  if(!exact(e,shape)||e.version!==32||!provenance(e.orders)||!order(e.born)||!order(e.at)
    ||e.at<e.born||e.at>now||e.expires!==e.born+age||e.expires<=now
    ||![e.care,e.open].every(legible)||!distinct(e.care,e.open)
    ||!e.orders.every(o=>o<before&&!limits.suppressed.has(o)&&usable(limits,o,e.care,e.open))
    ||keys.some(k=>[e.care,e.open].some(s=>s.toLowerCase().includes(k))))return;
  const {proof,...record}=e;
  if(proof===digest(record))return e;
}

// Read exposure is not endorsement. Only a subsequently delivered action can
// supply a witness, and a second, later exchange is needed to interpret it.
export function perspective(e){
  if(!e)return;
  return {key:e.proof,revision:digest([e.care,e.open]),fields:{近期的一点偏心:e.care}};
}
export const historyPrompt=`
一次谈话可能改变你此后自然而然会留意什么。若自己先前怎样参与、别人实际怎么接、自己后来又怎么做，三者放在一起真让你发现了这点变化，可另交 outlook={"source":有after的新一轮编号,"care":"即使换个场合我也开始在意的东西","open":"我自己对它还没想定的地方"}。两项各写一句短话，脱离原事也成立。它与具体目标各自独立。不要写事情、对方、办法、道理、指令或性格标签。眼光没变就省略。已有 outlook 标记时也能写新想法或用 {"source":编号,"retire":true} 放下。seen 只表示当时能看到原想法，不说明真的采纳了。`;
export const examinePrompt=`
带有 outlook 的项单独用 outlook 表决，不进 allow。uncertainLink 表示两轮虽相邻，未必互相回应，先独立确认这一点。先读 opening、我发的 move、对方接的 reply、我实际做的 next。三处都不可少且能看出我自己选择发生变化吗？简单顺从或复述、投射别人、旧梗、可照做的手段或指令、未发生的后果、与原想法没有实质差别、后来澄清推翻均拒绝。previous 只能给这项做比较，不得用它替别项作证或推断联络许可。核对后若确实形成了能带入别处的个人关切和还没想清的地方，或确实放下原想法，才附 outlook={"move":"move原话","reply":"reply原话","next":"next原话"}，按说话人和先后各摘关键原话。短句可全引，即使双方用了相同的词，也要看实际选择有何不同。否则省略。`;

// Remove even indirect routes from private comparisons to an action.
// In particular the author of a new wish never receives the old wording.
export function independentOf(outlook,s){
  if(!outlook||typeof s!=='string'||norm(s).length<7)return true;
  return distinctFrom([s],[outlook.care,outlook.open]);
}
export function excludedSources(payload,raw){
  const strings=value=>typeof value==='string'?[value]:
    value&&typeof value==='object'?Object.values(value).flatMap(strings):[];
  return [payload.moments,payload.turnings,payload.prior,payload.delivered_stances,payload.unresolved,raw.path?.alternative]
    .flatMap(strings).filter(s=>norm(s).length>=4);
}

// No raw line, quote, evidence id or alternate outcome enters the speaker.
// The review consumes complete pairs. Include later corrections and reject
// circular “independent” reviews sharing a prospective blind comparison.
export function proposeOutlook(raw,turns,previous,now,ok,excluded=[]){
  const retire=raw?.retire===true;
  if(!exact(raw,retire?['source','retire']:['source','care','open'])||retire&&!previous)return;
  const j=turns.findIndex(t=>t.order===raw.source);
  const a=turns[j-1],b=turns[j];
  if(!a||!inFormation(b)||!b.follows||b.before?.order!==a.order||b.before.delivered!==a.bot
    ||!a.complete||!b.complete||!(a.delivered<b.at&&b.at<=b.delivered&&b.delivered<=now)
    ||a.orders.at(-1)!==b.order-1||!order(a.at)||a.at>a.delivered||!order(b.at))return;
  // A clarification may undo what just happened even if it refers to
  // the very last witness. Reuse cannot substantiate another positive update.
  if(previous&&(!(b.at>previous.at)||b.order<=previous.orders.at(-1)
      ||!retire&&(!(a.at>previous.at)||a.order<=previous.orders.at(-1))))return;
  const orders=[...(previous?.orders||[]),...a.orders,...b.orders];
  if(!retire&&!provenance(orders))return;
  const later=turns.slice(j+1).map(t=>({user:t.user,delivered:t.bot}));
  const lines=[a.user,a.bot,b.user,b.bot,...later.flatMap(t=>[t.user,t.delivered])];
  if(!retire){
    const {care,open}=raw;
    if(!legible(care)||!legible(open)||!distinct(care,open)
        ||previous&&!distinct(care,previous.care)&&!distinct(open,previous.open))return;
    for(const s of [care,open]){
      if(!orders.every(n=>ok(s,n)))return;
      if(!distinctFrom([s],[...lines,...excluded]))return;
    }
  }
  const record=retire?null:{kind:'outlook',version:32,orders,born:previous?.born||now,at:now,
    expires:(previous?.born||now)+age,care:raw.care,open:raw.open};
  return {record,review:{outlook:retire?'retire':{care:raw.care,open:raw.open},
    ...(previous?{previous:{care:previous.care,open:previous.open}}:{}),
    opening:a.user,move:a.bot,reply:b.user,next:b.bot,...(later.length?{later}:{})}};
}
// Speaker and position already come from ordered receipts. A phrase in
// another person's reply cannot invalidate a citation in its own field.
// Only a complete utterance can support a one-character answer. Keep
// fragments unique within their source, including QQ page boundaries.
function cited(line,quote){
  if(typeof line!=='string'||typeof quote!=='string'||quote.length>140||!line.includes(quote))return false;
  const whole=line===quote;
  const content=quote.replace(/[\s\p{P}\p{Cf}]/gu,'');
  if(!content||!whole&&([...content].length<2||line.indexOf(quote)!==line.lastIndexOf(quote)))return false;
  return quote.split('\n').every(s=>!s||clean(s,140)||whole&&/^[\p{L}\p{N}]$/u.test(s));
}
export function reviewedOutlook(previous,draft,vote){
  if(!draft||!exact(vote,['move','reply','next']))return previous;
  const {record,review}=draft;
  if(!Object.entries(vote).every(([k,s])=>cited(review[k],s)))return previous;
  // Neither quoting different parts of a repeated answer nor quoting a
  // shared phrase alone establishes a change. Keep citations transient.
  if([review,vote].some(x=>!distinct(x.move,x.next)||!distinct(x.reply,x.next)))return previous;
  return record?{...record,proof:digest(record)}:null;
}

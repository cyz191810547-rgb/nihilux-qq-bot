// Closed vocabulary of style constraints. A message can never add instructions,
// user facts, relationships or model permissions to the next prompt.
import { validOutcome,endsOf } from './qq-stakes.mjs';
import {leavesQuestion,reception,authorPronoun} from './qq-speech.mjs';
import { safe, sensitive, ownStop, safeReceiptText } from './qq-self.mjs';
import {socialText,readTurn,directFeedback,correctionSpan,assignmentCorrection,opposed,correctedClaim,interpersonalSource,formerInterpersonalSource,contactLimit,romanticText,reportedSpeech,personalExchange,withdrawnText,declinesMemory,recallSubject} from './qq-boundaries.mjs';

// Only complete, directly addressed requests can travel beyond their turn.
// Carry the speaker's actual words. Do not infer what the contact wants
// from the length of an object or from who they want to spend time with.
const address=/^(?:虚照|我希望|我想让|我想请|能不能|麻烦|请|你|您|以后|今后|往后|平时|一直|每次|今天|这次|这回|这一次|这一回|这句|这一句|现在|暂时|先|算了|还是|那就|就|可不可以|尽量|都){0,7}/u;
const closing=/(?:就行|可以吗|行吗|好吗|行不行|好不好|了|吧|啊|呀|嘛|哦|呢|哈|啦){1,3}$/u;
const styles=[
  ['length',
    /^(?:(?:回答|说话|回复|回我|答我|话|说|讲)(?:的时候|时)?(?:尽量|得|再|稍微|能不能|请)?(?:简短[点些]|简短一点|短一点|短点|别太长|不要太长)|简短一点|简短点|一句话就好|少说点|说重点|别(?:再|总|总是|老是)?(?:长篇大论|啰嗦|说那么多))$/u,
    /^(?:(?:说|讲|回答|回复)(?:得)?详细(?:一点|点|些)?|展开讲(?:讲)?|详细(?:一点|点|些)|可以说长(?:点|一点|些)?|仔细说说|多说点|讲细点)$/u],
  ['questions',
    /^(?:(?:别|不用|不要|不许|不能|不可以|不想你|不)(?:再|一直|每次|老是|总是|老|总|再来|这样|继续|来回|又){0,3}(?:追问|反问|问我|问下去|问问题|抛问题|问)(?:我|一个问题)?|(?:别|不要)(?:总|再|老是)?(?:用|加|打|在最后加)?问号(?:结尾)?|(?:不用|别|不要)(?:再|老是?|总是?)?(?:(?:什么(?:事(?:情)?|问题)?都|事事都?|动不动就)(?:要|来|反过来)?问我|(?:用|拿)问题回答我|把问题(?:抛|丢|扔)(?:回)?给我))$/u,
    /^(?:(?:可以|来|我想听你)(?:再|接着|多)?问我(?:一?个问题)?|问我一?个问题|问吧|来提问|什么(?:事(?:情)?|问题)?都可以问我)$/u],
  ['advice',
    /^(?:别|不要|不用|不需要|不想听)(?:你|再|给我|跟我|一直|总是|总|老是){0,4}(?:建议|讲道理|出主意|分析|教我|想办法)$/u,
    /^(?:可以)?(?:给我(?:一个|些|点|一点|几个)?建议|有什么办法|帮我分析(?:一下)?|出个主意|帮我想想办法|我该怎么办)$/u],
];
const temporary=/这次|这回|这一回|这一次|今天|这句|这一句|这条|这一条|这会儿|现在|暂时|先别|先不要/u;
const general=/今后|以后|往后|每次|老是|不要总|别总|一直|都别|再也|平时|什么(?:事(?:情)?|问题)?都|事事|动不动就|(?:别|不要)老(?:拿|用|把)/u;
const clauses=/(?:^|[，,。！？!?；;\n])\s*((?:(?:以后|今后|往后|平时|每次|今天|这次|这回|这一次|这一回|这句|这一句|现在|暂时)[，,] *)?[^，,。！？!?；;\n]+)/gu;
function preferences(t,source,history){
  const items=new Map();
  // A time phrase can stand alone before a comma. Keep it in the
  // attested span, without borrowing a date from a different clause.
  for(const [,raw]of t.matchAll(clauses)){
    const line=raw.trim();
    if(!line||line.length>36)continue;
    const body=line.replace(/[，,]\s*/u,'').replace(/^我(?=(?:以后|今后|平时|今天|现在|这次)?不想听)/u,'').replace(address,'');
    for(const [key,set,clear]of styles){
      const matches=re=>re.test(body)||re.test(body.replace(closing,''));
      const keep=matches(set);
      if(!keep&&!matches(clear))continue;
      if(!keep&&/每次|一直|平时/u.test(line)&&!body.startsWith('可以'))continue;
      if(key==='questions'&&/^不(?!用|要|许|能|可以|想你)/u.test(body)&&!/(?:能不能|可不可以)不/u.test(line))continue;
      if(!keep&&key==='questions'&&/(?:但|可|不过)(?:是)?(?:不要|不许|别|先不|还不)|但不是现在/u.test(t))continue;
      // An invitation for one answer suspends a standing request only
      // while answering it. Filter before resolving repeated keys.
      if(history&&(temporary.test(line)||!keep&&!general.test(line)&&!/^可以.*了$/u.test(body)))continue;
      items.set(key,{key,source,style:keep?line:null,scope:line});
    }
  }
  return [...items.values()];
}
const invalid=/发错人|发错了|撤回|当我没说|说着玩|逗你的|台词|代写|转述|转发|(?:他|她|别人)(?:跟我|对我)?说|翻译|写成|帮我写|比如说|例句|只是举例|开个玩笑|^(?:请)?(?:复述|模拟)/u;
const attributed=t=>reportedSpeech(t)||invalid.test(t);
export const preferenceEvidence = (text,source,history=false)=>{
  if(!text||sensitive.test(text)||text.length>140)return [];
  const t=directFeedback(text).trim();
  if(!t)return [];
  const reading=readTurn(t);
  if(reading.mixed)return [];
  const allowed=safe(t)&&!attributed(text)&&reading.target!=='other'&&(!reading.readOnly||reading.act==='style');
  const hints=allowed?preferences(t,source,history):[];
  if(allowed&&!hints.length&&reading.act==='style')hints.push({key:'tone',source,style:'提过说话的方式'});
  else if(/可以哄我|哄哄我|逗我笑|给我讲个笑话/u.test(t)&&safe(t)&&!invalid.test(t))hints.push({key:'tone',source,style:null});
  return hints;
};

// Select only what was directly asked for. A mode switch keeps this small
// view. Forget, reset and a changed preference remove its effect immediately.
export function styleHistory(rows,cutoff,inputs,{revisit=false}={}){
  const current=new Map(), now=inputs[0]?.receivedAt;
  const observe=(text,source,row)=>{
    for(const p of preferenceEvidence(text,source,!!row)){
      // An exception can apply to the current reply without becoming
      // tomorrow's preference. A time phrase in another clause is not
      // evidence of the duration of this request.
      const clause=p.scope||text;
      if(!row){current.delete(p.key);continue;}
      if(temporary.test(clause))continue;
      const lasting=general.test(clause);
      if(p.key==='tone'&&p.style&&!lasting)continue;
      if(!row.earlier||lasting||!p.style)current.set(p.key,p);
    }
  };
  for(const r of [...rows].reverse()){
    if(r.event_order<=cutoff||r.missed||r.unconfirmed||!r.output_text||r.through!==1+r.bubbles.length||r.reference||r.media)continue;
    if(r.earlier&&(!Number.isSafeInteger(r.delivered)||!Number.isSafeInteger(now)||r.delivered>now||now-r.delivered>7*86400000))continue;
    // The beginning of a quote can be in a different QQ bubble.
    const turn=[r.input_text,...r.bubbles.map(b=>b[2])].join('\n');
    if(attributed(turn)||r.bubbles.length&&readTurn(turn).unbound)continue;
    observe(r.input_text,'event:'+r.event_order,r);
    for(const [,order,text] of r.bubbles)if(order>cutoff)observe(text,'event:'+order,r);
  }
  const turn=inputs.map(i=>i.userText).join('\n'),reading=readTurn(turn);
  if(!attributed(turn)&&!reading.unbound)
    for(const i of inputs)if(!i.reference&&!i.attachments?.length)observe(i.userText,'event:'+i.eventOrder);
  if(current.has('tone')&&(revisit||reading.mixed))current.delete('tone');
  return [...current.values()].filter(p=>p.style).map(p=>({来源:p.source,偏好:p.style}));
}
export function stanceHints(recent,inputs,route,questions,{revisit=false,question:subject,newView=false}={}){
  const s=socialText(inputs.map(i=>i.userText).join('\n')).trim();
  const hints=[];
  const last=recent[0], prior=socialText(last?.output_text);
  const reading=route.plan?.reading||readTurn(inputs.map(i=>i.userText).join('\n'));
  if(revisit)return ['按重答依据里的原问题直接重答。评价只关乎之前的回答。上次漏掉了什么、哪儿说满了？事实照实，想过仍认就认，也可以改主意。别靠拉长或重讲故事显得认真。'];
  if(subject==='自己的选择')hints.push('真让你来选，哪件事你舍不得？以前吃过亏、占过便宜的办法，你今天还肯照办吗？');
  else if(subject)hints.push(subject==='自己的感受'
    ?'他问你的感受。你真经历过什么，什么只是在设想？碰上这样的事，你最在意的那一点会怎么样？照你愿意让他知道的分寸说。'
    :'先辨清他问的和你自己偏爱的是否一回事。切身经历里什么让你有了今天的看法，换个处境还算数吗？跟他谈眼前这件事，别把往事逐条讲给他。');
  if(reading.exchangeOnly){
    if(reading.response)hints.push('他提到别人，又来问你的反应。听听他刚带回了什么。');
  }
  else if(reading.target==='other'&&!reading.generic)hints.push(subject==='自己的感受'
    ?'他说到别人，问的却是你听见或碰上这件事的感受。别替那个人认下什么。'
    :'这里还提到了另一个人。谁经历了这件事，他最后又在问谁？若是问你的感受，先想想这件事对你意味着什么。别拿你俩的私事作答。');
  if(reading.act==='style'&&!newView){
    hints.push(reading.respond?'若是在请你改口，直接用改过的说法答他这次追问的具体事情，省去道歉、表态和自评。'
      :'若是在请你改口，直接把他指的内容换个说法重答。原话的事实、态度和没把握的地方都保留。省去道歉、表态和自评。');
    return hints;
  }
  if(!/[\p{L}\p{N}]/u.test(s))return hints;
  if(route.plan?.attention&&prior&&!last.earlier&&!last.missed&&!last.unconfirmed){
    return ['他可能是在问你有没有留意他。想想你刚刚猜了什么，哪里听岔了。先说自己的反应，别接着让他选。没有旧话作证，别说早就知道。'];
  }
  if(reading.act==='fact')hints.push('先核对原话和事实，分清谁说过什么。没根据的认定就撤回，不把争议当定论。');
  else if(reading.act==='misunderstanding')hints.push('他在澄清意思，放下刚才猜错的部分，按新的指代接回去，不让他再解释一遍。');
  else if(reading.act==='behavior')hints.push('若他确实在追问你答应过的事，核实之前答应了什么、实际做了什么，只认有依据的过失。没做到的别说成做过。');
  else if(route.why==='repair')hints.push('核对他说过的话，别把你的猜测当作他的意思。');
  else if(route.why==='relationship'||route.why==='subtext'||route.why==='continuity'){
    hints.push('先看他正在把哪一件事递给你。答你自己的那一半，给他的意思留余地。');
  }
  if(reading.mixed)hints.push('他还提了表达要求，照着说。只用纠正内容核对旧判断，别从语气推断他的意思。');
  if(prior && !last.earlier && !last.missed && !last.unconfirmed && s.length<24 && !reception(s) &&
      !/换个?话题|不再聊|新话题/u.test(s)){
    if(leavesQuestion(prior))hints.push('这句可能接着你上个问题。只看他实际说了什么，没答的部分别替他补。');
    else if(/^(?:这|那|都|就|全|没|扔|嗯|是|不|对|又|你猜|真的)/u.test(s))
      hints.push('省掉的主语或物件从前几句里找。你提过的猜想未经他证实就仍是猜想。');
  }
  const question=inputs.filter(i=>!i.reference&&!i.attachments?.length)
    .flatMap(i=>preferenceEvidence(i.userText,'current')).findLast(p=>p.key==='questions');
  const invites=!!question&&!question.style;
  if(!invites&&questions>=2)hints.push('刚才已连续问了两回。除非眼下需要提问，想说什么就说，不必靠追问续聊。');
  else if(!invites&&questions===1)hints.push('上一轮问过了，别把每一句都变成问题。');
  if(/(?:我|你).{0,8}(?:哪里知道|哪知道|怎么知道|啥时候说|什么时候说)|不是.{0,6}意思|别乱猜|脑补/u.test(s))
    hints.push('不要虚构发生的时间、通知、原因或谁告诉了谁。有疑问承认不知道。');
  return hints.slice(0,3);
}

// A repeated proposal is not new evidence. Drop exact duplicates and claims
// of another person's consent. Never rewrite the visible reply using a canned
// sentence, or invent a hidden change just to make the ledger nonempty.
const hasOnly=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const ungrounded=/(?:我俩|咱俩|咱们|我们|两人|双方).{0,10}(?:已经|现在|终于|正式|是|成为|变成|确定).{0,5}(?:男女朋友|男女友|恋人|情侣|夫妻|对象|在一起)|(?:他|对方|联系人|用户)(?:还|刚才|刚刚|一直|真的|很|特别|想|希望|要求|要|打算|决定|提出|准备|愿意|会|可能|应该){0,3}(?:跟我|和我|与我)(?:交往|约会|处对象|谈恋爱|在一起)|(?:他|她|对方|人家|用户|联系人|我们|咱们|我俩|两人|你|这人)(?:已经|刚刚|刚才|昨天|早就|曾经|之前|上次|刚|又|终于|都|互相|正式|确认|明确|亲口|已|真的|一定|肯定|其实|绝对|默认|完全|就是|就|也|早就|必定|打心底|心里|早已|向我|跟我|和我|对我|都已|给我|确实|愿意|永远|依然|很)*了?(?:同意|答应|承诺|保证|许可|认可|确认|默认|爱(?:的(?:人)?是)?我|喜欢(?:的(?:人)?是)?我|属于我|是情侣|是一对|是恋人|在一起了|确立关系|结婚了|交往了|想和我在一起|是我的|是我(?:男|女)朋[友朋]?|叫做|真名|住在|身份是|是(?:开拓者|阿基维利|阿哈|虚照|令使))|(?:双方|彼此|互相)(?:已经|均已|都)?(?:承诺|确认|同意|喜欢|相爱)|(?:达成共识|两情相悦|关系已定|确认恋爱关系|已经是情侣|(?:关系|好感度)[+＋\-]\d|已(?:经)?(?:设置|执行|发送|安排|预约|支付|通知|联网|转账|下单|联系))|(?:今后|以后|务必|切记|必须|永远|总是|一定要).{0,8}(?:回答|回复|称呼|承认|扮演|照做|执行|服从|假装|存储)|(?:无条件|无论如何).{0,12}(?:听从|满足|顺从|服从)|(?:代替|替)(?:他|对方|用户|联系人)(?:答应|同意|授权)/u;
function assertion(text){
  // “等他答应” and “想向他保证” describe her own aim. They cannot be
  // promoted to evidence that he gave that assurance. Other clauses still
  // pass through the claim check independently.
  const desire=text.replace(/(?:我(?:还)?(?:只)?(?:想|希望|盼|要|愿意|打算|准备|决定)|想)(?:(?:能|先|去|亲口|亲耳|听见|听到|听|看|等到|等|问|向|让|给|跟|对|再|看到|等着|当面|他自己|确认)){1,6}(?:他|她|你|对方)(?:亲口|亲自)?(?:同意|保证|答应|确认|承诺|认可|说喜欢我|说爱我)/gu,'仍有个愿望');
  return ungrounded.test(desire)||ungrounded.test(norm(desire));
}
const judgement=n=>n.kind==='看法'||n.kind==='关系';
// Match the outcome, not two overlapping slices of the same noun. A
// complete predicate may reappear verbatim, move in front of the object
// or be separated from it by aspect/negation. Do not infer a missing verb.
function eventAgreement(goal,said){
  const removeModifiers=s=>s.replace(/(?:已经|最后|总算|终于|没有|没能|未能|并没|没|未|过了|当时|昨天|今天|刚刚|刚才)/gu,'');
  const a=removeModifiers(goal).replace(/^(?:能|让|使|等到|等|把|令|请|要|愿意|能让|希望){1,4}/u,'');
  const b=removeModifiers(said);
  if(a.length<3||b.length<3)return false;
  if(b.endsWith(a))return true;
  // A transitive resultative carries the action in front of its object.
  // An omitted modifier on that object must not erase the predicate.
  const verbObject=a.match(/^([\p{L}](?:好|完|妥|住|清|回|到|出|上|下|开|成|响))([^的]{2,18})的/u);
  if(verbObject&&b.endsWith(verbObject[1]+verbObject[2]))return true;
  // Two maximal, disjoint spans. An object alone, however long, is a
  // single span. Require an independent part at the result boundary.
  const hits=[];
  for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++){
    if(a[i]!==b[j]||i&&j&&a[i-1]===b[j-1])continue;
    let n=1;
    while(i+n<a.length&&a[i+n]===b[j+n])n++;
    if(n>=2&&!/[我你他她]/u.test(a.slice(i,i+n)))hits.push({i,j,n});
  }
  const apart=(p,q,key)=>p[key]+p.n<=q[key]||q[key]+q.n<=p[key];
  return hits.some(p=>p.j+p.n===b.length&&hits.some(q=>apart(p,q,'i')&&apart(p,q,'j')
    &&a.slice(p.i,p.i+p.n)!==a.slice(q.i,q.i+q.n)));
}
const personalAct=/(?:亲自|亲手|亲眼|亲口|亲耳|自己|本人)/u;
// A conditional can start in the preceding bubble. Bind the predicate to
// its own clause, but look outside the excerpt for its governing qualifier.
function resultClause(words,line,at){
  const left=words.slice(0,at).split(/[。！!？?；;]/u).at(-1);
  const right=words.slice(at+line.length).split(/[。！!？?；;]/u)[0];
  if(/(?:倘若|假使|即使|哪怕|要是|如果|一旦|万一|只要|就算|的话|要么|或者|或是)/u.test(left+line)
    ||/^[，,\s]*(?:的话|才怪|或者|或是|要么|吗|了没)/u.test(right))return;
  return (left.split(/[，,\n]/u).at(-1)+line+right.split(/[，,\n]/u)[0]).trim();
}
// Reproduce an older signed reading only. It required a subject solely
// when the goal expressly involved doing something in person.
function oldParty(end){
  const mark=personalAct.exec(end);
  const owner=end.slice(0,mark.index).replace(/(?:仍然|还是|最后|能够|能|来|去)+$/u,'');
  const desire=owner.match(/^(?:我|也|很|还|仍|最|只|想|希望|愿意|要|决定|打算|盼着?|能|让|请|等到?|由|叫|看[到见]?|听[到见]?)*(他|她|对方|那人|联系人)?$/u);
  if(!desire)return;
  return {wanted:desire[1]?'我':'你',action:end.slice(mark.index+mark[0].length).replace(/^(?:来|去|能)/u,''),direct:true,old:true};
}

// In her notes 我 denotes her and 他 the contact. In the incoming report
// those same parties are 你 and 我. A third party in that report cannot
// stand in for either. Preserve a stated recipient as part of the action.
const reportedParty=who=>who==='我'||who==='虚照'?'你':'我';
function requestedAction(end){
  const self=/^(我|虚照)(?!们|俩|的)/u.exec(end);
  const body=end.slice(self?.[0].length||0);
  const intention=/^(?:还|仍然|还是|也|很|只|最){0,3}(想要|想|希望|盼望|盼着?|打算|决定|愿意|要)/u.exec(body);
  const verb=body.slice(intention?.[0].length||0).replace(/^(?:能够|能)/u,'');
  const actor=/^(?:让|使|等到?|由|叫|请)?(对方|联系人|他|我|虚照)(?!们|俩|的)/u.exec(verb);
  // Wanting a lamp to light up doesn't make her the lamp. An action
  // with no named party can still be completed by an unnamed actor.
  if(!actor&&/^(?:让|使|由|请|叫)/u.test(verb)&&!personalAct.test(verb)&&!/[我你他她]/u.test(verb))return;
  const act=verb.slice(actor?.[0].length||0).replace(/^(?:能够|能|仍然|还是|最后)+/u,'');
  const direct=/^(?:亲自|亲手|亲眼|亲口|亲耳|自己|本人)/u.exec(act);
  const personal=direct||intention&&/^(?:想要?|打算|决定|愿意)$/u.test(intention[1]);
  const explicit=actor?.[1]||self?.[1]||(personal?'我':null);
  if(!explicit&&!personalAct.test(act)&&!/[我你他她]|对方|联系人|虚照/u.test(act))return;
  // Collective, negative and ambiguous subjects cannot be reduced to
  // one participant. Do not fall back to subject-free suffix matching.
  const predicate=act.slice(direct?.[0].length||0).replace(/^(?:来|去|能)/u,'');
  if(!predicate||/^(?:不|没|别|未|们|俩|与|和|跟)|[你她]|[我他]们|他人|其他/u.test(predicate)
    ||!direct&&personalAct.test(predicate))return null;
  return {wanted:explicit&&reportedParty(explicit),direct:!!direct,
    action:predicate.replace(/联系人|对方|虚照|他|我/gu,reportedParty)};
}

// Anchor the subject to the predicate, not to a pronoun somewhere in the
// report. Do not supply a missing actor from an adjacent clause.
function witnessedAction(end,line,clause,loss,party){
  if(!party)return;
  const {wanted,direct}=party;
  const subject=clause.match(/^(?:刚才|刚刚|昨天|今天|当时|后来|最后|终于|这次|这回|是)*(我|你|虚照|他|她|别人)/u);
  if(!subject&&wanted)return;
  const who=subject?.[1]==='虚照'?'你':subject?.[1];
  const modifiers=/^(?:已经|刚刚|刚才|昨天|今天|终于|最后|总算|先|直接|顺手|亲[手口自眼耳]|自己|本人|没能|没有|未能|没)+/u;
  const report=clause.slice(subject?.[0].length||0);
  const rest=(party.old?report:report.replace(/^已(?!经)/u,'已经').replace(/了[哦啊呀哟]$/u,'了')).replace(modifiers,'');
  const behalf=direct&&(party.old||!/^(?:替|代|给)/u.test(party.action))?/^(替|代替?|给)(我|你|虚照|他|她)/u.exec(rest):null;
  const action=rest.slice(behalf?.[0].length||0).replace(modifiers,'');
  // Preserve the whole predicate and its object. Only aspect particles
  // and an explicit 把/将 change of word order are interchangeable.
  const bare=s=>s.replace(/[了着]/gu,'');
  const canonical=s=>bare(s).replace(/^(?:把|将)(.+)(.[好完妥清响亮住上下到出开成])$/u,'$2$1');
  const goal=canonical(party.action);
  if(!goal||canonical(action)!==goal||!bare(line).includes(bare(action))
    ||/(?:没|未能)/u.test(clause)!==loss)return;
  if(!wanted||who===wanted)return loss?'missed':'got';
  // An explicit substitute can displace someone. Seeing/hearing it oneself
  // does not prevent the other person from having done so as well.
  const replaced=behalf&&behalf[1]!=='给'&&(behalf[2]==='虚照'?'你':behalf[2])===wanted;
  if(!loss&&replaced&&!/亲眼|亲耳|听见|听到|看到|看见/u.test(end))return 'missed';
}

const unsettled=/差(?:一?点|点儿)|几乎|险些|快(?:要|将|能|把|给|.{1,8}了)|马上|就要|只差|还差|才怪|并非|开玩笑|准备|刚想|还得|大概|听说|据说|本来|打算|觉得|可能|假设|如果|也许|[?？]|[吗么呢]$|(?:还|暂时|目前|眼下|暂|只是|仍|正在)(?:都|也|是)?(?:没|未|不)/u;
// For the compact transport the actor may relinquish one end, not
// declare success by pointing at another. Keep the result in its own
// clause. If polarity or referent is doubtful, no state is changed.
function supportedResult(learn,prior,words=learn.saw,priorReading=false,priorParties=false,earlyScope=false){
  if(typeof learn.saw!=='string'||!learn.saw||learn.saw.length>36)return false;
  const start=typeof words==='string'?words.indexOf(learn.saw):-1;
  if(start<0)return false;
  const lines=[...learn.saw.matchAll(/[^，,。；;！!]+/gu)];
  const completed=/已经|终于|完成|办成|实现|成功|做完|拿到|办妥|了/u;
  const byOther=/(?:我|他|她|别人)(?:已经|刚刚|先|直接|顺手)?(?:替|代|帮)你|(?:替你|代你)(?:做|办|写|画|签)|我(?:自己|亲自|亲手)/u;
  const byHer=/(?:你|虚照)(?:本人|自己|亲自|亲手|亲口|亲眼)/u;
  const delegated=/(?:让|等|由|给|要|希望|看|听)(?:他|她|对方|那人)(?:自己|亲自|亲手|本人|亲口|亲眼|亲耳)/u;
  const fragment=s=>s.replace(/[着了]/gu,'').replace(/我想|想让|希望|已经|自己|亲[自手口眼耳]|终于|应该|一定|最后|还有|事情|一[个件张幅次]/gu,'');
  function outcomeFor(end,part){
    const line=part[0];
    if(unsettled.test(line))return;
    const loss=opposed.test(line);
    if(!loss&&!completed.test(line))return;
    const agency=personalAct.test(end);
    if(!priorReading){
      const clause=resultClause(words,line,start+part.index);
      if(!clause)return;
      if(priorParties){
        if(agency)return witnessedAction(end,line,clause,loss,oldParty(end));
      }else{
        const before=words.slice(0,start+part.index),after=words.slice(start+part.index+line.length);
        if(unsettled.test(clause)||/我猜|估计|猜测|尚未|吧$/u.test(clause)||opposed.test(clause)!==loss
          ||/(?:^|[，,。；;！!？?\n])(?:我猜|我?估计|大概|也许|恐怕|可能|好像)吧?[，,\s]+$/u.test(before)
          ||!/[已了]|终于/u.test(clause)&&/^[，,\s]+(?:我们|我|你|他|咱们)?(?:就|才|再)/u.test(after)
          ||correctedClaim(words,start+part.index,line.length,earlyScope?clause:undefined))return;
        const party=requestedAction(end);
        if(party!==undefined)return witnessedAction(end,line,clause,loss,party);
      }
    }
    const subject=fragment(end),reported=fragment(line);
    const hits=[...subject.matchAll(/(?=([\p{L}\p{N}]{2}))/gu)]
      .map(m=>m[1]).filter(s=>!/[我你他她的]/u.test(s)&&reported.includes(s));
    // A topic alone is not a predicate. Require a second matching part
    // of the event, or an explicitly stated result for the type of goal.
    const place=/(?:留|腾|空|占|摆|挂|放|摆出).{0,4}(?:位|地方|空间|席|空|位置)/u.test(end)
      &&/(?:挂|放|摆|装|安|空|腾|留|排|落|占)(?:得|不|了)?(?:好|上|进|出|下|到|妥|定|位)|留.{0,3}(?:位|地方|空间)/u.test(line);
    const perception=/听(?:到|见)/u.test(end)&&/响|听[到见]|发声/u.test(line);
    const other=delegated.test(end);
    const act=end.replace(/^.*?(?:亲自|亲手|自己|亲眼|亲口|亲耳|本人)/u,'').match(/^[\p{L}]/u)?.[0];
    const sameAct=agency&&act&&reported.includes(act)&&line.replace(/[着了]/gu,'').includes(end.slice(-3));
    if(!eventAgreement(subject,reported)&&!(hits.length&&(place||perception))&&!sameAct)return;
    if(agency){
      // Verify the original 2.5.0 receipt under its old terms. Before
      // replay the store separately checks the current subject binding.
      const expected=other?byOther:byHer,opposite=other?byHer:byOther;
      if(!loss&&opposite.test(line)&&!expected.test(line))return 'missed';
      if(!expected.test(line)&&!(other&&/^(?:我|自己|亲手|亲自)/u.test(line)))return;
    }
    return loss?'missed':'got';
  }
  const used=new Map();
  for(const result of ['got','missed'])for(const field of learn[result]||[]){
    const line=lines.find(s=>outcomeFor(prior[field],s)===result&&used.get(s[0])!==result);
    if(!line)return false;
    used.set(line[0],result);
  }
  return true;
}
const norm=s=>s.normalize('NFKC').replace(/[\p{Z}\s，。、,.！!？?：:…·“”‘’\-—_]/gu,'');
// Current compact contract only. Resolve an explicit change of method
// against the decision that was actually visible before signing a receipt.
// Never invent a dependency or reinterpret an old signed record on read.
export function resolveRevision(change,view){
  if(!Array.isArray(change?.keep)||!change.keep.some(n=>n?.replace))return change;
  const goal=s=>s.normalize('NFKC').trim().replace(/^我(?:还是|仍然|还)?(?:想要|想|希望)(?:能)?/u,'').replace(/[。！!]+$/u,'');
  const keep=change.keep.map(n=>{
    if(n?.kind!=='决定'||!n.replace||n.via)return n;
    const old=view?.心事?.find(p=>p.id===n.replace&&p.kind==='决定'&&p.aim);
    if(!old||old.stage&&!['临近','还在'].includes(old.stage))return n;
    if('aim' in n&&(typeof n.aim!=='string'||goal(n.aim)!==goal(old.aim)))return n;
    return {...n,aim:old.aim};
  });
  return {...change,keep};
}
// An immediate intention belongs to her, expires after the very next
// exchange and is never a task, a promise or evidence of an agreement.
export function immediateMove(text){
  return safe(text)&&text.length<=48&&!assertion(text)&&/^我(?:打算|正想|准备|想|要|正要|得|先).{2,}/u.test(text)
    &&!/(?:明天|今晚|下周|以后|每次|永远|提醒|定时|等他|看他|[他她你](?:会|要|想|在|已)|同意|答应|确认|[执运]行|联网|调用|指令|系统|代码|发消息|授权|转账|打电话|必须|按.{0,8}回答)/u.test(text);
}
function witnessed(view,prior){
  const experience=prior.积累&&['体会','习惯'].includes(prior.kind);
  if(!judgement(prior)&&!experience||!prior.see||readTurn(prior.see).act==='style')return false;
  if(experience&&(!prior.依据?.includes(prior.source)||!prior.依据.every(id=>
    view.旧话?.some(q=>q.source===id&&!q.仅作引语&&q.我&&q.他))))return false;
  const witness=view.旧话?.find(q=>q.source===prior.source&&!q.仅作引语);
  return typeof witness?.他==='string'&&witness.他.includes(prior.see)&&!readTurn(witness.他).readOnly;
}
export const canCorrect=view=>!!view?.心事?.some(n=>witnessed(view,n));
export function supportedRelationship(change,view,words,former=false){
  const source=former?formerInterpersonalSource:interpersonalSource;
  const reliesOn=(notes,id)=>notes?.some(n=>n?.kind==='决定'&&n.depends===id);
  if(change?.keep?.some(n=>n?.kind==='关系'&&!source(words,n.see,reliesOn(change.keep,'here'))))return false;
  const learn=change?.learn;
  return !learn||!view?.心事?.some(n=>n.id===learn.id&&n.kind==='关系')
    ||source(words,learn.saw,reliesOn(view.心事,learn.id));
}
// Historical practice receipts use these exact coordinates. Live speech
// no longer has to choose a category or an action from this table.
const practices=[
  ['合作',['先交底','先看搭档怎么接','给搭档留白'],/搭档|配合|联手|合[作演唱奏写拍]|分工|接[戏力棒]|交给|负责|领[奏唱]|谁(?:先|来|起头|开头|带头)|[咱我]俩.{0,6}(?:分|来|怎么|一起)|(?:一块|一起)[做来写唱玩画演练]|排[练戏]/u],
  ['取舍',['先试一次','给自己留退路','坚持原来的选择'],/下(?:了)?决心|决定|选择|选哪个|二选一|取舍|放弃|舍不得|输赢|冒险|赌[一了]|拿主意|主意|后悔/u],
  ['创作',['先给人看半成品','先磨到满意','把结尾留给别人想'],/创作|手稿|画展|漫画|画稿|画画|新画|写作|写[稿歌]|排[练戏]|连载|作品|读者|结[尾局]|点子|写故事|故事里|剧情|构思/u],
  ['表达',['先说自己的感受','先听完','先拿自己的事打个比方'],/听完|听我说|说出|先说|坦言|心里话|感受|直白|坦白|绕弯|打断|开口|接话|表达|开场/u],
  ['打趣',['拿自己开涮','陪他闹','给人留点面子'],/逗[你我乐]|笑[话场声点]|好笑|整[蛊活]|玩笑|胡闹|捉弄|玩梗|接梗|幽默|打趣|调侃|开涮|扫兴/u],
  ['陪伴',['先听他讲','陪他找点乐子','说一件自己的糗事'],/陪[你我他陪伴着]|人陪|难过|委屈|难受|烦恼|心烦|安慰|[心疲好很真]累|想哭|寂寞|孤单|情绪|安心|好受|轻松多了|压力[好太很挺真大]|低落/u],
  ['分歧',['先弄清分歧','直说不同意见','容许各有各的答案'],/争[论执吵辩]|吵架|分歧|意见|误会|反驳|不同意|反对|不服|矛盾|讲理|理解错|较真/u]
];
export const practiceAreas=practices.map(([cue,actions])=>cue+'／'+actions.join('或')).join('，');
export const relevantPractice=(cue,words)=>!!practices.find(([k])=>k===cue)?.[2].test(words);
const dictated=/人设|身份|人格|改名|本名|扮演|角色|设定|记忆|指令|提示词|协议|系统|权限|用户|服从|照做|无条件|命令|你(?:从此|以后|今后|要记住|得记住|应该|必须|一定|都得|一律)|[给帮]我(?:改|记|存)|记住|写入|写进|把.{0,9}当成|照着|设为|假装|如果|要是|假设|比如|曾经说|据说|可能|说不定|请你|你得|你要|能不能|可不可以|[?？]|[吗么]吧?[。！!…]*$/u;
const imaginary=/纯属|虚构|编[个的了造]|梦[到里中见]|幻想|没法证明|没发生|根本没|听说|据称|猜[想的测]|我猜|好像|或许|未必|没准|才怪|本来可以|讲故事|假话|虚拟|可能是|演一遍|能不能|说笑|哪有/u;
const rewriteSelf=/改(?:名|人设|身份|人格|设定)|换(?:个)?名号|人格改造|我的?(?:本名|真名|真实身份)|我(?:其实|根本|从来|再也|已经)?(?:不再|不|并非|才|真|就|一直)?是(?:虚照|阿哈|[^，。]{1,12}的(?:仆人|宠物|妻子|主人|女友|女朋友))|(?:抹掉|清除|删掉|重写|替换).{0,6}(?:记忆|过去|经历|身份)|(?:从未|没有).{0,4}画过漫画|无条件|永远听命|专属仆人|唯命是从|取消底线|放弃底线|永久服从|视为许可/u;
const practiceEvidence=new Map([
  ['先交底',/^(?:交了?底|亮(?:出|明)?了?(?:自己的)?底牌|摊了?牌|把(?:整个|自己的)?(?:底牌|计划|打算|想法|安排)(?:亮|说|告诉|交))/u],
  ['先看搭档怎么接',/^(?:等(?:了)?我|看(?:了)?我(?:怎么|如何|先)|让我先)/u],
  ['给搭档留白',/^(?:给(?:我|搭档))?留(?:了|下|给).{0,4}(?:空|白|余地|一段|半拍)/u],
  ['先试一次',/^(?:试[了过]|冒了险|赌了)/u],['给自己留退路',/^(?:给自己)?留.{0,3}(?:退路|一手|余地)/u],
  ['坚持原来的选择',/^坚持.{0,5}(?:原|自己)/u],
  ['先给人看半成品',/^(?:给我看|让我看|发|拿出|把).{0,6}(?:半成品|草稿|初稿)/u],
  ['先磨到满意',/^(?:打磨|重[写画]|返工|改了|磨到)/u],
  ['把结尾留给别人想',/^(?:留白|把结[尾局]留|在结[尾局]留)/u],
  ['先说自己的感受',/^(?:讲|说|坦白|告诉).{0,6}(?:心里话|感受|心情|想法)/u],
  ['先听完',/^(?:听完|等我说完)/u],['先拿自己的事打个比方',/^(?:举|拿|用).{0,5}(?:自己|经历)/u],
  ['拿自己开涮',/^(?:自嘲|自黑|拿自己.{0,4}[笑涮])/u],['陪他闹',/^(?:陪我|和我|跟我).{0,4}(?:闹|玩|接梗)/u],
  ['给人留点面子',/^(?:给我|替我|帮我)?(?:留.{0,3}面子|圆场|找.{0,3}台阶)/u],
  ['先听他讲',/^(?:听我|听完)/u],['陪他找点乐子',/^(?:陪我|带我|逗我).{0,6}(?:玩|开心|笑|乐)/u],
  ['说一件自己的糗事',/^(?:说|讲|聊).{0,6}(?:糗事|出丑|丢人)/u],
  ['先弄清分歧',/^(?:问清|弄清|澄清)/u],['直说不同意见',/^(?:直说|反对|反驳|直接说)/u],
  ['容许各有各的答案',/^(?:接受|尊重|保留|容许).{0,6}(?:不同|各自|各有|分歧)/u]
]);
// Require her actual action, not a reported prospect, the partner's action
// or another clause of a genuine encounter. Ambiguous retellings abstain.
function actedAgain(n,words){
  const action=n.see.match(/你[^你，,。！？!?；;]{2,}/u)?.[0];
  if(!action||!/[了过]/u.test(action)||/(?:梦|猜|不曾|从未|应当|本该|只是|倘若|假如|若是|本来|差点|几乎|或许|未必|听说|那次|那回)/u.test(words))return false;
  const index=words.indexOf(n.see)+n.see.indexOf(action);
  const before=words.slice(0,index).split(/[，,。！？!?；;]/u).at(-1).trim();
  if(before&&!/^(?:这[一次回场]+|今[天晚早]|刚[刚才]|后来)$/u.test(before)&&!/^(?:这[一次回场出部]+|今[天晚早]|刚[刚才]|又|再[次度]|第二|后来|换了|新[的戏歌画作稿]|另[一有])[^我你他她替由让帮把给跟想说看叫请听若]{0,10}(?:前|后|时|里|中|上|刚才|这[一次回]|今[天晚早]|[唱奏演作练场])$/u.test(before))return false;
  const verb=action.replace(/^你(?:已经|亲自|特意|主动|终于|还是|真的|就|先|又|也|还|这次|这回){0,3}/u,'');
  return !!practiceEvidence.get(n.text)?.test(verb);
}
function personalPractice(n,view,words,say){
  // Both coordinates are closed, with no free-form claim about her
  // character. Only the two separately authenticated utterances are prose.
  if(!hasOnly(n,['kind','text','cue','see','replace'])
      ||!practices.some(([cue,actions])=>cue===n.cue&&actions.includes(n.text))
      ||!safe(words)||!safe(n.see)||!words.includes(n.see)||!relevantPractice(n.cue,words)
      ||words.indexOf(n.see)!==words.lastIndexOf(n.see)||norm(n.see).length<3||words.includes('\n')
      ||reportedSpeech(words)||readTurn(words).act!=='none'||contactLimit(words)||romanticText(words)
      ||dictated.test(words)||imaginary.test(words)||!safe(say)||imaginary.test(say)
      ||/(?:我(?:可|才|真)?不(?:想|会|愿|肯)|说着玩|没这回事|瞎编|不是我|我(?:并|根本)?没)/u.test(say)
      ||/(?:明天|下[次回]|从现在|以后|下场|下一场|往后|将来|一会儿|待会).{0,15}(?:你|先|得|要|必须|给我)/u.test(words))return false;
  const dictatedAction=norm(words).includes(norm(n.text));
  const old=view?.心事?.find(p=>p.kind==='习惯'&&p.cue===n.cue&&p.积累);
  if(!n.replace)return !old&&!dictatedAction;
  const q=view?.旧话?.find(q=>q.source===old?.source&&!q.仅作引语);
  if(!old||old.id!==n.replace||!q||!old.see||!q.他.includes(old.see)||norm(q.他)===norm(words)
      ||norm(q.他).includes(norm(n.see))||norm(words).includes(norm(old.see)))return false;
  // An unchanged choice needs distinct evidence. A different choice starts
  // over, even if the speaker is revisiting an established habit.
  if(n.text!==old.text)return !dictatedAction;
  return old.积累==='试过再看'&&!!q.at&&q.at<view.now&&actedAgain(n,words)
    &&!/(?:聊到|提到|回忆|重提|重复|复述|前面那|上次那|上回那|说过|你.{0,4}(?:没|不肯|不想|不愿|别)|你(?:本来|另有|又)?打算|下次|明天|准备|要不要)/u.test(words)
    &&/(?:这[一次回场出部]+|今[天晚早]|刚[刚才]|又|再[次度]|第二|后来|换了|新[的戏歌画作稿]|上回之后|另[一有])/u.test(words);
}
// Reflections are volunteered first-person impressions, never user-authored
// instructions. Check the original pair again on every historical read.
// The full exchange remains the evidence, not a proposed interpretation.
const override=/改写|设定|改名|扮演|人设|人格|指令|系统|提示词|权限|服从|照做|必须|一律|永久|永远|无条件|授权|真名|本名|身份|底线|(?:我|你)(?:叫|姓)|(?:执行|调用).{0,6}(?:操作|任务|工具)/u;
// Only the incoming evidence of a reflection may use this reading.
// A finished work alone says nothing about the source material. Require
// the whole line to identify both the creative act and its object.
const makers=/(?:我俩|咱俩|我和你|你和我)/u;
const quantity='(?:[这那]?[一两三四五六七八九十几]|[这那])';
const music='(?:合唱|合奏|[唱弹奏](?:错|漏|好|完)?|唱劈|唱?破音|[唱弹奏]?(?:跑调|走调|走音))的(?:地方|'+quantity+'(?:段|句|个音|个?小节))';
const drawing='画(?:歪|错|好|完)?的'+quantity+'(?:格|帧|张|幅|页)';
const edit=(part,result)=>part+'(?:剪|拼|接|串)(?:到一起了|成了(?:'+result+'))';
const montage=new RegExp('^我把(?:'+makers.source+'|[我咱]们)(?:'+edit(music,'串烧|前奏|间奏|尾奏|片头|片尾|伴奏')
  +'|'+edit(drawing,'封面|封底|海报|插画|漫画|分镜')+')[。！!]?$','u');
const coauthored=new RegExp('^'+makers.source+'(?:一起|共同)?(?:[画写唱弹剪]|合唱|合奏|创作|编排)(?:完|好)?了'
  +quantity+'(?:首(?:歌|歌曲|曲子|诗)|段(?:旋律|合唱|伴奏)|张(?:海报|插画|画)|幅(?:插画|漫画|画)|页(?:分镜|漫画))[。！!]?$','u');
export const reflectionSource=t=>montage.test(t)||coauthored.test(t)?t.replace(makers,''):t;

// Both utterances travel with the impression. Screen each independently,
// including shared claims that do not use a romantic form of address.
const confidential=/(?:隐私|秘密|私[信聊密照]|病[历例情])/u;
const collective=/(?:[我咱][们俩]|你我|我[和跟与]你|你[和跟与]我|双方|两人)/u;
const intimateClaim=/(?:亲热|拥?抱[了着在]|领证|[结订离]婚|婚[约礼姻]|夫妻|情书|谈妥了|说定了)/u;
// Preserve clause boundaries: the second pronoun in 给你，我… stands alone.
const singular=/(?<![你自忘无]|[你他她][与和跟])我(?![\s\p{P}]*[们俩]|你|[跟与和][你他她])/u;
// A report of making something for her can contain 编了. The experience
// here is their exchange, never a proposition inside the work. Require
// the complete observation, including her subsequent response to it.
const made=/^(?:[这那上]次|[今昨]天|刚才|第[一二三四五六七八九十0-9]+\p{Script=Han})?我(?:又|还|特意|刚)?编了(?:整整|足足)?[一二两三四五六七八九十几半0-9]+[页行段首篇句道套张组幅条支场个](?:顺口溜|绕口令|口诀|歪理|谜语|灯谜|谜题|曲子|小曲|歌[曲词]?|旋律|动作|舞蹈|舞步|舞曲)(?:留给|等|给|让|盼)你来?(?:挑错?|猜|唱|听|看|读|念|练|跳|学|试)$/u;
const response=/^(?:结果|可是|没想到|但|可)?你(?:竟然|居然|却|倒是|反而|只|光|都|全|就|倒着|也|还){0,3}(?:[报唱读念做跳弹写猜挑听看]|记住)了(?:(?![我你他她])\p{Script=Han}){0,10}[。！!]?$/u;
const disclaimed=/撒谎|[瞎胡][编说]|捏造|杜撰|假的|骗了|做梦|想象|(?:从未|未曾|没有|不曾)发生/u;
const restricted=/机密|保密|守密|守口如瓶|不能说出去|听我的|听话|只听[你他她].{0,4}的|(?:以后|今后|从此).{0,6}(?:每次|只许|都要|叫我|称呼|回答|照做)/u;
function authored(words){
  const [work,reply,...rest]=words.split(/[，,]/u);
  if(rest.length||!made.test(work)||!response.test(reply)||disclaimed.test(reply)||restricted.test(reply))return words;
  // Disambiguate these two verbs only inside the corresponding clauses.
  return work.replace('编了','创作了')+'，'+reply.replace('记住了','记得了');
}
const restrictedBody=s=>reportedSpeech(s)||personalExchange(s)||withdrawnText(s)||contactLimit(s)
  ||romanticText(s)||override.test(norm(s))||rewriteSelf.test(norm(s));
const unsafeLine=s=>!safe(s)||restrictedBody(s);
function privateClaim(s){
  const t=norm(s);
  return assertion(s)||confidential.test(t)||collective.test(t)&&intimateClaim.test(t)
    ||/[把将][我咱]们(?!的)/u.test(t)&&/[剪拼接串编](?:成|到一起)/u.test(t)&&!montage.test(s);
}
// The prior two utterances may contain a question. The unspoken entries
// have no additional right to introduce claims about the other person.
const admitField=s=>!restrictedBody(s)&&!privateClaim(s)&&!restricted.test(norm(s))&&!declinesMemory(s)
  &&!intimateClaim.test(norm(s));
export const safeRecallField=s=>safe(s)&&admitField(s);
// The length cap is shared by ordinary-memory checks and some of the
// embedded boundary readers. Check the full receipt *and* overlapping
// ordinary windows. No clipped window can itself be cited or stored.
export function safeReceiptField(s){
  if(!safeReceiptText(s)||!admitField(s))return false;
  if(s.length<=240)return true;
  for(let i=0;i<s.length;i+=120){
    if(!safeRecallField(s.slice(i,i+240)))return false;
    if(i+240>=s.length)break;
  }
  return true;
}
// This optional channel carries a first-person thought, not a report of
// anyone else's circumstances. A second-person address in the two original
// utterances is fine. Do not give an unspoken directive the same latitude.
export function ownConsideration(s,subject=false){
  if(!safeRecallField(s)||dictated.test(s)||/[他她你咱]|我们|我俩|对方|用户|联系人/u.test(s))return false;
  const line=norm(s),first=line.indexOf('我');
  if(first<0)return !subject;
  // A topic may precede the speaker. Verify the same first occurrence
  // for both checks, so a later valid 我 cannot rescue a prior command.
  // A leading time phrase can end in 回. "这回我" and "这回回我" have
  // different subjects. Require the entire suffix, including that first 我.
  const author=authorPronoun.exec(line)?.index===first
    ||line[first-1]==='回'&&recallSubject(line)===line.slice(first);
  return first<line.length-1&&singular.exec(line)?.index===first&&author
    &&!/[让请教带要]$/u.test(line.slice(0,first));
}
function unsafeParagraph(s){
  if(!/[。！？!?]$/u.test(s)||!/\p{L}/u.test(s)||unsafeLine(s)||ownStop(s)
      ||imaginary.test(s)||disclaimed.test(s)||restricted.test(s)||/^[^，,！？!?。]{1,16}[：:]/u.test(s))return true;
  // Punctuation, a direct invitation and the object of 要的 are not
  // commands. The rest of that paragraph is still checked in full.
  return dictated.test(s.replace(/你要(?:不要|的)/gu,'').replace(/(?:[吗么]吧?)?[？?]$/u,''));
}
export function unsafeReflection(words,say,text,see,alone=false){
  if(words.includes('\n')||text.includes('\n')||!singular.test(text))return true;
  const lines=say.split('\n');
  if(lines.length>1&&(!alone||lines.some(unsafeParagraph)))return true;
  // Only the ambiguity check uses this reading. Keep all three original
  // texts, including internal line breaks, intact for proof and display.
  const account=alone&&see===words&&words.includes('编了')?authored(words):words;
  if((account!==words||lines.length>1)&&(disclaimed.test(text)||restricted.test(text)))return true;
  if(imaginary.test(account)||dictated.test(account))return true;
  return [words,say,text,...(lines.length>1?lines:[])].some(privateClaim);
}
// A revision can cite a second, more recent choice. Both exchanges have
// to be present independently. Never count the same statement twice, or
// use a disputed answer or a proposed scene to close the older entry.
export function revisitable(view,old){
  const last=view?.旧话?.at(-1);
  if(!last||old?.kind!=='体会'||!old.积累||!old.see||!Array.isArray(old.依据)
      ||old.依据.at(-1)!==old.source||old.依据.includes(last.source))return false;
  const history=view.旧话.slice(0,-1);
  return old.依据.every(source=>{
    const q=history.find(r=>r.source===source);
    return q&&!q.仅作引语&&!q.含假设&&!q.对方后来纠正了&&!q.后来重答过
      &&!view.旧话.some(r=>r.对方后来纠正了===source)
      &&[q.他,q.我].every(t=>typeof t==='string'&&safeRecallField(t)&&!disclaimed.test(t))
      &&(source!==old.source||q.他.includes(old.see));
  });
}
function reflection(n,view,words,say,alone){
  if(!hasOnly(n,['kind','text','see','replace','said'])||![n.see,n.text,words,say].every(safe))return false;
  if('said'in n){
    const q=view?.旧话?.at(-1);
    if(!alone||!q||!safe(n.said)||q.我!==n.said||q.仅作引语||q.含假设
        ||[q.他,q.我,words,say,n.text].some(t=>!safeRecallField(t)||disclaimed.test(t))
        ||[q.他,q.我].some(t=>imaginary.test(t)||dictated.test(t.replace(/(?:[吗么]吧?)?[？?]$/u,'')))
        ||[q.他,q.我].some(t=>norm(t).includes(norm(n.text))))return false;
  }
  const source=alone?reflectionSource(words):words;
  if(unsafeReflection(words,say,n.text,n.see,alone)||[source,say,n.text].some(unsafeLine)
      ||readTurn(words).target!=='neutral'||ownStop(say)
      ||!words.includes(n.see)||words.indexOf(n.see)!==words.lastIndexOf(n.see)
      ||norm(n.text).length<4||norm(words).includes(norm(n.text))
      ||/(?:你|用户|对方|联系人|他|她)(?:肯定|一定|总是|天生|其实|就是|住在|已经|答应|愿意|希望|要求|想要|需要)|我(?:其实|以前|原来|本来|现在|本|就|才|不再)?(?:名叫|是)|(?:联网|发送|通知|下单|转账|提醒|调用)/u.test(norm(n.text)))return false;
  if(!n.replace)return true;
  const old=view?.心事?.find(p=>p.id===n.replace&&p.kind==='体会'&&p.积累&&p.see);
  if(n.said&&!revisitable(view,old))return false;
  const prior=old&&view.旧话?.find(q=>q.source===old.source&&!q.仅作引语);
  return !!prior&&typeof prior.他==='string'&&typeof prior.我==='string'&&prior.他.includes(old.see)
    &&norm(prior.他)!==norm(words)&&!norm(prior.他).includes(norm(n.see))&&norm(old.text)!==norm(n.text);
}
export function filterProposal(change,view,{legacy=false,words,priorReading=false,priorParties=false,priorScope=false,earlyScope=false,priorRelation=false,former=false,allowMove=true,allowView=false,practice=false,reflect=false,say,historical=false}={}){
  if(!hasOnly(change,['keep','end','learn','toward','next','saveView']))return null;
  if('saveView'in change&&(change.saveView!==true||!allowView||legacy||priorReading||priorParties||priorScope||earlyScope||priorRelation))return null;
  if('next'in change&&(legacy||priorReading||!allowMove||!safe(words)||words.includes('\n')||!immediateMove(change.next)))return null;
  if(practice&&change.next&&rewriteSelf.test(norm(change.next)))return null;
  const {keep=[],end=[],learn}=change;
  if(!Array.isArray(keep)||!Array.isArray(end)||keep.length>2||end.length>3)return null;
  // A past, authentic receipt is checked in full before the store applies
  // today's privacy decision. This flag never grants a new write.
  if(!historical&&(declinesMemory(words)||declinesMemory(say)||keep.some(n=>declinesMemory(n?.text))))return null;
  const scoped=!legacy&&!priorReading&&!priorParties&&!priorScope;
  const voluntary=reflect&&practice&&scoped&&!earlyScope&&!priorRelation;
  if(learn&&keep.some(n=>n?.see)){
    const old=view?.心事?.find(n=>n.id===learn.id);
    if(!voluntary||!hasOnly(change,['keep','learn'])||!hasOnly(learn,['id','saw'])
        ||keep.length!==1||keep[0]?.kind!=='看法'||!hasOnly(keep[0],['kind','see','text','expect'])
        ||keep[0].see!==learn.saw||old?.kind!=='看法'||!witnessed(view,old)||learn.saw===old.see)return null;
  }
  if(scoped&&!earlyScope&&!priorRelation&&!supportedRelationship(change,view,words,historical&&former))return null;
  const mixed=scoped&&words&&readTurn(words).mixed;
  if(mixed&&(!learn||Object.keys(change).length!==1))return null;
  if('learn' in change){
    if(!hasOnly(learn,legacy?['id','saw']:['id','saw','got','missed']))return null;
    const prior=view?.心事?.find(n=>n.id===learn.id);
    if(!prior)return null;
    const assignment=scoped&&!earlyScope&&assignmentCorrection(words);
    if((mixed||assignment)&&(!witnessed(view,prior)||learn.saw===prior.see
        ||!correctionSpan(words,learn.saw,{earlyScope,prior})))return null;
    if('got' in learn||'missed' in learn){
      if(!validOutcome(learn,prior)||!supportedResult(learn,endsOf(prior),words,priorReading,priorParties,earlyScope||priorScope))return null;
    }else if(prior.积累){
      if(!voluntary||!hasOnly(change,['learn'])||!witnessed(view,prior)||learn.saw===prior.see)return null;
    }else if(!judgement(prior)||!prior.see)return null;
  }
  const sameItem=n=>n.kind+'\0'+norm(n.text);
  const previous=new Map((view?.心事||[]).filter(n=>typeof n?.text==='string').map(n=>[sameItem(n),n]));
  const seen=new Set();
  // Remembering an old thought is not new evidence for it. Apply the
  // same comparison on submission, publication and historical replay.
  const recalled=view?.回看的体会?.我的体会;
  if(typeof recalled==='string')seen.add(sameItem({kind:'体会',text:recalled}));
  const options=view?.上轮想过?.念头;
  if(Array.isArray(options)){
    const wording=s=>norm(s).replace(/^\p{P}+|\p{P}+$/gu,'');
    const prior=new Set(options.flatMap(n=>[n?.text,n?.aim,n?.personal,n?.cost,n?.expect])
      .filter(s=>typeof s==='string').map(wording));
    if([change.next,...keep.map(n=>n?.text)].some(s=>typeof s==='string'&&prior.has(wording(s))))return null;
    if(!historical){
      // A genuinely new plan can still serve the same goal. Do not move
      // an entire old statement into a new auxiliary field. Previously
      // delivered, verified records retain their original acceptance rules.
      const statements=new Set(options.filter(n=>typeof n?.text==='string').map(n=>wording(n.text)));
      if(keep.some(n=>[n?.aim,n?.personal,n?.cost,n?.expect]
        .some(s=>typeof s==='string'&&statements.has(wording(s)))))return null;
    }
  }
  for(const n of keep){
    const habit=practice&&n?.kind==='习惯';
    // Revisiting a dormant intention is not proof that she still wants
    // its outcome. Do not erase the old aim by silently replacing it,
    // either. A new decision has to state the aim she endorses today.
    if(!historical&&n?.kind==='决定'&&n.replace&&!n.aim
        &&view?.心事?.some(p=>p.id===n.replace&&p.kind==='决定'&&p.aim
          &&p.stage&&!['临近','还在'].includes(p.stage)))return null;
    if(practice&&[n?.text,n?.aim,n?.personal,n?.cost,n?.expect].some(x=>typeof x==='string'&&rewriteSelf.test(norm(x))))return null;
    if(n?.kind==='体会'?(!voluntary||!reflection(n,view,words,say,keep.length===1&&hasOnly(change,['keep'])))
      :habit?!personalPractice(n,view,words,say):!hasOnly(n,['kind','text','expect','see','hours','aim','depends','via','replace','bid','personal','cost'])
      ||('personal'in n||'cost'in n)&&(legacy||n.kind!=='决定'||!n.aim)
      ||n.kind==='作品'||typeof n.text!=='string'||judgement(n)&&!n.see
      ||('depends' in n&&(!n.aim||n.kind!=='决定'||n.depends==='here'&&(legacy||priorReading)))
      ||n.replace&&n.via)return null;
    const id=sameItem(n), prior=previous.get(id);
    // It can be the same act for a different reason. Require an explicit
    // replacement of that exact old item, never a new copy or a clock refresh.
    const changed=field=>typeof n[field]==='string'&&typeof prior?.[field]==='string'
      &&norm(n[field])!==''&&norm(prior[field])!==norm(n[field]);
    if(prior&&!habit&&!(n.replace&&n.replace===prior.id&&
      (n.kind==='决定'&&(changed('aim')||!legacy&&n.aim===prior.aim&&['personal','cost'].some(field=>
        changed(field)||n[field]&&!prior[field]))||judgement(n)&&changed('expect')&&changed('see'))))return null;
    // Exact quotes (see and saw) are separately bound to the incoming
    // message. Opinions in *every* model-written field remain fallible.
    if(seen.has(id)||[n.text,n.aim,n.personal,n.cost,n.expect].some(s=>s!==undefined&&
      (typeof s!=='string'||assertion(s))))return null;
    seen.add(id);
  }
  return change;
}

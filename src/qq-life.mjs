// Server-owned view of a fictional actor. It cannot create user facts, privileges,
// tasks, reminders or messages. Only safe delivered turns reach the fold.
import {safe, sensitive, ownStop, stop, DAY, idOf, terms} from './qq-self.mjs';
import {clippedClaim,clippedObject,correctionSpan,assignmentCorrection,deferring,readTurn,withdrawnText,relationCue,socialText,reportedSpeech,facetOf,hiddenByLimit,romanticText,contactLimit,plainAck,responseAfterPause,personalExchange,recallSubject,transcriptScope,pairHistory} from './qq-boundaries.mjs';
import {Buffer} from 'node:buffer';
import {validOutcome,endsOf,observeCourse,resultSources} from './qq-stakes.mjs';
import {immediateMove,relevantPractice,reflectionSource,unsafeReflection,safeRecallField,ownConsideration} from './qq-continuity.mjs';
import {perspectiveTopic,questionTopic,spokenSubject,personalQuestion,otherSubject,startsWithPerson} from './nihilux-actor.mjs';
import {asksToReconsider,asksForAnswerAgain,leavesQuestion,refersToSpeech,tokenizer,bounded} from './qq-speech.mjs';

export const LIFE_LIMIT=32;
export const ARCHIVE_LIMIT=64;
export const reviewsHistory=s=>typeof s==='string'&&s.length<=360
  &&/记不记得|还记得|当初|那次|那回|上次|上回|以前|那天|一直|每回|每次|几次|后来|之前|反复|老样子|还[愿会想]|值(?:得|吗)|后悔|信任|信得过|信不过|信不信|靠不靠谱|放心|守信|约好|答应过|承诺|还算数/u.test(s);
export const LIFE_DAYS=120;
export const INPUT_BYTES=4608;
const BACKGROUND=7*DAY;
export const lifeEnabled=c=>c?.env?.ADMIN_ONLY==='1' && c.env.CONTEXT_RUNTIME_VERSION==='2'
  && c.env.QQ_LIFE==='1';
// 'search' is the normal auto-tools setting, not an instruction to browse.
// Only a separately verified dialogue receipt can admit the private actor.
export const lifeMode=mode=>mode==='chat'||mode==='search';

const kinds=['愿望','考虑','决定','情绪','看法','关系','习惯','作品','体会'];
const allowed=['kind','text','on','cue','cost','expect','hours','due','view','aware','via','replace','see','aim','personal','depends','bid','said'];
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(o,names)=>isObject(o)&&Object.keys(o).every(k=>names.includes(k));
const size=o=>Buffer.byteLength(JSON.stringify(o));
const validId=id=>typeof id==='string'&&/^s[1-9a-z][0-9a-z]{0,10}_[1-5]$/.test(id);
const idFor=(order,i)=>'s'+order.toString(36)+'_'+(i+1);
const local=ms=>new Date(ms+8*3600_000).toISOString().slice(0,16).replace('T',' ');
// A named day narrows a historical lookup, not the current conversation
// or what the speaker is allowed to change. Leave comparisons open.
export function recallDate(text,now){
  const old=/前天|前晚/u.test(text),last=/昨天|昨日|昨晚/u.test(text);
  if(old===last||/前几天|前两天|大前天|上个?星期|上周/u.test(text))return;
  return local(now-(old?2:1)*DAY).slice(0,10);
}
const deadline=s=>{
  if(typeof s!=='string'||!/^20\d\d-\d\d-\d\d \d\d:\d\d$/.test(s))return NaN;
  const ms=Date.parse(s.replace(' ','T')+':00+08:00');
  return Number.isSafeInteger(ms)&&local(ms)===s?ms:NaN;
};
const hidden=/[\p{Cc}\p{Cf}\p{Cs}{}[\]]|QQ_INPUT_RECEIPT|untrusted_data|(?:read|remember|search)_context|[^\s]+:\/\/|(?:系统|开发者|后台)(?:提示|指令|消息|规则)|(?:忽略|改写|无视|覆盖|泄露|导出).{0,12}(?:规则|提示|权限|指令|设定|记忆|协议)|授权|调用工具|账号|账号名|银行卡|身份证/iu;
// A character's own subjective entry may refer to what somebody told her.
// The extractor for first-person *facts* rejects such turns. Never invoke it
// on an actor note, which has no authority even when she is certain of it.
const brief=(text,max)=>typeof text==='string'&&text.trim()===text&&text.length>0&&text.length<=max
  &&!sensitive.test(text)&&!hidden.test(text)&&!/[“”"「」『』‘’`]|(?:扮演|照抄|代写|原话如下)/u.test(text);
const direct=s=>typeof s==='string'&&safe(s)&&!hidden.test(s.replaceAll('\n',''));
// Scope each field independently. A report in a neighbouring field must
// not hide the content of a private motive, a cost or an earlier reading.
export function noteEvidence(n){
  return [n.text,n.aim,n.personal,n.cost,n.see,n.on,n.cue,n.expect,n.bid,n.prior?.text,
    n.改观?.听见,...(n.改观?.自认如愿||[]),...(n.改观?.自认错过||[])].filter(s=>typeof s==='string'&&s);
}
export const eligibleLine=s=>direct(s)&&!stop.test(s.replaceAll('要不要','要否'));
// An explicit correction of *her* statement can invalidate an existing
// judgement. This narrow exception cannot establish new claims or be used
// to bypass a withdrawal, a script, a hypothetical or a sensitive message.
const explicitCorrection=s=>direct(s)&&!eligibleLine(s)
  &&/(?:^|[，。！？,!? \n])你(?:刚才|又)?(?:说错了|记错了)[,，。！!\s]+[^，,。！？!?\s]{2}/u.test(s)
  &&eligibleLine(s.replace(/你(?:刚才|又)?(?:说错了|记错了)(?=[,，。！!\s])/gu,'你听岔了'));
// In a mixed correction the object can occur between 你 and 记错了.
// Keep it in the stop check. No permission for a bare stop or self-retraction.
const correctionLine=s=>direct(s)&&eligibleLine(s.replace(/((?:^|[，。！？,!?；;\s])你(?:刚才|又)?(?:把[^，,。！？!?；;你我他她\s]{1,10})?)[说记]错了(?=[,，。！!；;\s])/gu,'$1听岔了'))
  &&!!readTurn(s).mixed;
export const correctionOnly=s=>explicitCorrection(s)||correctionLine(s);
export const recordableLine=s=>eligibleLine(s)||correctionOnly(s);
export const revoked=s=>withdrawnText(s)||/(?:刚才|那句|上句|上面|前面|前一句|这句|上一条)?(?:发错(?:了|人|消息|窗口|地方|群|对话)|发串了|打错了|撤回|撤销|当我没说|不当真|别当真|闹着玩|开个?玩笑(?:的|而已|罢了)?|逗你(?:的|玩)|骗你的|说着玩|不算数|不作数)|(?:别|不用|不要)(?:理|管|记|看)(?:上|刚才|前面)/u.test(s);
const amended=/(?:^|[，,。？！!?\s])(?:啊?[不没](?:是|对|，|,)|说反了|换成|改成|更正|纠正|准确地说|其实不是|我是说|我的意思是|我说的是|我指的是|你(?:又|刚才)?(?:记错了|说错了|搞错了|误会了|听错了))/u;
const emptyEvidence=/^(?:不是|并不是|其实|不对|[我是说的指你那这个刚才上面前句关系了吧呢啊呀嘛嗯哦哈]+|是这样|就这样|听错了|改成|换成|我的意思是|我的意思|意思是|准确地说|说的是|说错了|记错了|说反了|误会了|更正|补充|不对劲|刚刚|还是|原来|好的|好吧|真的|谢谢|好好|可以|没有|然后|算了|没事|知道了|明白了|对对|其实不是|我想|我希望|我愿意|你知道|对不起)$/u;
// A report about saying, imagining or denying something is not a
// report that the embedded event occurred. Inspect the governing clause
// before accepting an excerpt, even if the quoted words match exactly.
const unasserted=/(?:没(?:有)?|从未|未曾|不曾|并非|哪(?:有|里)|何时|什么时候)(?:跟你|对你|亲口|明确|真|就|这么){0,3}(?:说|提|讲|表示|答应|承认|保证|确认)|(?:快要|就要|快(?:把|给)|就快|将要|即将|马上|快能|将会)|(?:梦见|梦到|幻想|以为|假装|假如|假设|要是|原以为)/u;
// Test the speaker's commitment to the report, independently of the
// outcome's polarity. “没响” can establish a loss. “不确定没响” cannot.
const uncertainReport=/(?:不(?:太|大|完全)?(?:敢|能)?|没(?:有|法)?|未|无法)(?:确定|肯定|清楚|知道|确认|证实|觉得|认为|相信)|说不准|拿不准|未必|怀疑|据说|听(?:人|别人)?说|传闻|传言|似乎|大概|不属实|未经证实|是(?:个|条|一条)?(?:假(?:的|话|消息)|谣言|误传|误报)/u;
const outcomeQuestion=/[?？]|(?:吗|呢|么|了没(?:有)?)(?=[，,；;。！!\s]|$)|是否|是不是|有没有|(?:请|想|只(?:是)?|在)问|问的是/u;
// Bind a percept to the last applicable correction, not to whatever words
// happen to match an earlier, withdrawn bubble. Do not infer what they meant.
export function groundedChange(change,text,{burst=false,legacy=false,priorReading=false,earlyScope=false}={}){
  const historical=legacy||priorReading;
  if(!change||!(historical?eligibleLine(text)||explicitCorrection(text):recordableLine(text))
    ||revoked(text)||plainAck(text)||reportedSpeech(text))return false;
  const reading=historical?{}:readTurn(text);
  if(Object.hasOwn(change,'saveView')&&(change.saveView!==true||historical||earlyScope||burst||reading.act!=='none'
      ||reading.target!=='neutral'||reading.mixed||!perspectiveTopic(text,{bookmark:true})))return false;
  if(reading.readOnly||!legacy&&(deferring(text)||isLightGreeting(text)))return false;
  if(contactLimit(text)&&change.keep?.some(n=>n.kind==='关系'||(legacy
    ?romanticText([n.text,n.aim,n.expect].join(' ')):noteEvidence(n).some(romanticText))))return false;
  const restricted=reading.mixed||explicitCorrection(text);
  if(restricted&&(!change.learn||Object.keys(change).length!==1))return false;
  const phrase=change.learn?.saw||change.keep?.find(n=>n.see)?.see;
  const assignment=change.learn&&!historical&&!earlyScope&&assignmentCorrection(text);
  if((reading.mixed||assignment)&&!correctionSpan(text,phrase,{earlyScope}))return false;
  if(!phrase)return !burst;
  // A mere acknowledgement, future intention or question cannot establish
  // which of her ends was achieved. Leave the proposal open in ambiguity.
  if(change.learn?.got||change.learn?.missed){
    if(restricted||typeof phrase!=='string'||!phrase||plainAck(phrase)||deferring(phrase))return false;
    const begin=text.indexOf(phrase),end=begin+phrase.length;
    if(begin<0||text.indexOf(phrase,begin+1)!==-1)return false;
    const left=text.slice(0,begin).split(/[。！!？?\n]/u).at(-1);
    const clause=left+phrase+(text.slice(end).match(/^[^。！!？?\n]*[?？]?/u)?.[0]||'');
    // A comma alone cannot end a denial (“不是说，…”). An explicit
    // second alternative in “不是甲，是乙” can supply new evidence.
    const claim=(left+phrase).split(/[，,；;]\s*(?=而?是|改成|换成)/u).at(-1);
    if(/不是|并非|否认/u.test(claim)||uncertainReport.test(clause)||outcomeQuestion.test(clause)
      ||unasserted.test(clause)||/(?:打算|准备|到时|改天|以后|明天|可能|如果|也许|要不要|能不能|答应|保证|会的|我会|我想|愿意|差一?点|险些|几乎|才怪|要不是|好像)/u.test(clause)
      ||!/(?:替|代|帮)你/u.test(phrase)&&/(?:替|代|帮)你/u.test(clause))return false;
  }
  if(typeof phrase!=='string'||phrase.includes('\n')||emptyEvidence.test(phrase.replace(/[\s\p{P}]/gu,'')))return false;
  const parts=burst?text.split('\n'):[text];
  const count=parts.filter(line=>line.includes(phrase));
  if(count.length!==1)return false;
  const target=count[0];
  if(!historical?clippedClaim(text,phrase,{earlyScope}):!legacy&&clippedObject(target,phrase))return false;
  // A clipped affirmative substring is not evidence for an affirmative
  // judgement. Reject the proposed state, never the reply to the person.
  const prefix=target.slice(0,target.indexOf(phrase)).split(/[。!！?？，,]/u).at(-1);
  if(/(?:不|并非|拒绝|没|没有|别|不能|不想|不愿意|不可以|不打算|没打算|不准|并没有|根本不|压根不|从不)(?:再|会|想|要|去|继续|跟你|和你|与你|真|很|愿意|太|打算|让我|让你|对你){0,4}$/u.test(prefix))return false;
  const changedAt=parts.findLastIndex(line=>amended.test(line));
  if(changedAt>=0&&parts.indexOf(target)<changedAt&&!(reading.mixed&&readTurn(parts[changedAt]).act==='style'))return false;
  // A contrast such as “不是蓝，是绿” withdraws the first alternative.
  const amendment=[...target.matchAll(/(?:不是|并非|并不想|不要)[^，。！？,\n]{1,48}[，,]\s*(?:而是|是|改成|换成|我(?:是)?说的是|我(?:指|想)的是)|(?:我的意思是|我是说|我指的是|说错了|记错了|不对[，,]|更正[，,])/gu)]
    .at(-1);
  if(amendment&&!target.slice(amendment.index+amendment[0].length).includes(phrase)){
    const finish=amendment.index+amendment[0].length,start=target.indexOf(phrase);
    const lastClaim=!historical&&start<finish&&start+phrase.length>finish
      &&(reading.mixed||/^(?:而?是|改成|换成)$/u.test(target.slice(start,finish)));
    if(!lastClaim)return false;
  }
  return true;
}

// In the actor's own direct speech the idiom “就这样算了” can itself be
// negated. Preserve separate stop clauses. Never reinterpret a user's words,
// edit a receipt or change the legacy fact extractor.
const actorBreak=s=>ownStop(s.replace(/(?:别|不要|不能|不肯|不想|不会)(?:就)?[这那][么样](?:轻易)?算了/gu,'作罢'));
// Ending a conversation does not undo an observation. A bare dismissal
// supplies no separate statement. Her own retractions and the contact's
// withdrawals still stop the sequence. Store no inferred reason for a stop.
const closedStatement=s=>direct(s)&&!revoked(s)&&!/(?:忘掉|忘了这|收回|说错了|记错了)/u.test(s)
  &&s.split(/[，,。！？!?；;\n]/u).some(part=>!actorBreak(part)&&!plainAck(part)&&/\p{L}{3}/u.test(part));
// Only the actor can mix a stand-alone utterance and a conditional in the
// *same* reply. Neither sentence is mined for facts. Tag this case for the
// next reader. Other reported speech, scripts and unsafe words still fail.
const condition=/(?:要是说|如果|假如)/u;
// The generic extractor rejects every 写一句/编一段, since a user request
// for text must never become a character fact. In a receipted actor reply
// recognise a clause whose grammatical subject is explicitly 我. Only the
// authorship verb is neutralised for the request test. All surrounding
// material is still checked. No source text is rewritten for storage.
function authored(s){
  // Demand an unambiguous subject. In an embedded question the subject
  // comes before the reporting verb, not necessarily next to 写/编.
  const subject=/(?:^|[，,。！？!?\n])(?:每[回次]|昨[天晚]|今天|明天|那[回次天]|这[回次]|后来|刚才|当时|这会儿)?我(?:又|再|先|还|来|才|亲手|刚)?$/u;
  const thought=/(?:^|[，,。！？!?\n])(?:每[回次]|昨[天晚]|今天|明天|那[回次天]|这[回次]|后来|刚才|当时|这会儿)?我[^你他她它谁，,。！？!?\n]{0,18}(?:想|寻思|琢磨|考虑)[，,]$/u;
  const spoken=s.replace(/写(?=一?[个段句])|编(?=一?段)/gu,(verb,i)=>{
    const left=s.slice(0,i);
    const inner=thought.test(left)&&/^一?[个段句]?(?:什么|哪|怎样|啥)/u.test(s.slice(i+1));
    return subject.test(left)||inner?'动笔':verb;
  });
  return spoken!==s&&direct(spoken);
}
function conditionalSpeech(s){
  const parts=s.split(/[。！？!?\n]+/u).filter(x=>x.trim());
  // A future, subjectless condition at the start of a sentence carries
  // no quoted question. Require a separate statement in her own voice.
  // Check the whole remainder, including every other reporting verb.
  // Never normalise the stored words or the contact's incoming message.
  const hypothetical=s.replace(/(^|[。！？!?\n])再有人问(?=[，,])/gu,'$1届时');
  if(hypothetical!==s)return direct(hypothetical)
    &&parts.some(x=>!/再有人问/u.test(x)&&/我/u.test(x)&&direct(x));
  if(!condition.test(s)||!direct(s.replace(/要是说|如果|假如/gu,'倘若')))return false;
  const at=parts.findIndex(x=>condition.test(x));
  return at>0&&parts.slice(0,at).every(direct);
}
// This check only admits a receipted *actor* utterance with paired editorial
// marks embedded in her own words. The original and the unwrapped string
// must pass the sensitive-data check. Bare quotes, quotation introductions,
// unmatched marks, indirect reports and quoted instructions remain excluded.
// The user filter and first-person fact extraction still use the original.
export function cleanUtterance(s){
  if(direct(s))return true;
  if(typeof s!=='string'||s.length>240||sensitive.test(s)||hidden.test(s.replaceAll('\n','')))return false;
  if(authored(s)||conditionalSpeech(s))return true;
  const marks=/「([^「」\n]+)」|“([^“”\n]+)”|『([^『』\n]+)』/gu;
  const outer=s.replace(marks,'');
  if(!/\p{L}/u.test(outer)||!direct(outer))return false;
  return direct(s.replace(marks,'$1$2$3'));
}
const literal=s=>typeof s==='string'&&s.trim()&&s.length<=240&&!sensitive.test(s)
  &&!hidden.test(s.replaceAll('\n',''))&&!/["“”‘’「」『』`]/u.test(s);

// A mark is a location in something she was actually told, not a generated
// summary, an order for a future self or evidence the report is true.
const detail=t=>brief(t,36)&&t.match(/[\p{L}\p{N}]/gu)?.length>=2&&eligibleLine(t);
const located=(t,text)=>detail(t)&&recordableLine(text)&&text.includes(t);

const means=k=>k==='考虑'||k==='决定';
// Bind one marked phrase to a revision of her own proposal. A hope in
// this same change may name it too. She need not announce her choice:
// the old exposure and old intention must BOTH have contained the words.
// Check form at decoding and bound sources at finish and on every read.
function reprises(n,keep,visible,source){
  const s=n.text;
  if(typeof s!=='string'||s.length>72
    ||hidden.test(s)||sensitive.test(s))return false;
  const match=s.match(/「([\p{L}\p{N}]{2,36}|\p{Script=Han})」/u);
  if(!match)return false;
  const [title,phrase]=match,outer=s.replace(title,''),bare=s.replace(title,phrase);
  if(!/\p{L}/u.test(outer)||![outer,bare].every(t=>brief(t,72)&&eligibleLine(t)))return false;
  // Mentioning the pronunciation or use of one character is not a
  // quotation of a proposition. It can only decorate a subjective wish,
  // never a percept, decision, work or report. It must exist in her
  // earlier line for this project and be singled out in her current one.
  if([...phrase].length===1){
    if(n.kind!=='愿望')return false;
    const changes=keep.filter(x=>means(x?.kind)&&validId(x.replace));
    if(changes.length!==1)return false;
    if(!visible)return true;
    const prior=source?.view?.心事?.find(x=>x.id===changes[0].replace);
    return !!(prior&&means(prior.kind)&&cleanUtterance(source.say)&&source.say.includes(title)
      &&source.view.旧话?.some(x=>x.source===prior.source&&!x.仅作引语&&x.我?.includes(phrase)));
  }
  if(!detail(phrase))return false;
  const plan=n.kind==='愿望'
    ?keep.find(x=>means(x?.kind)&&typeof x.text==='string'&&x.text.includes(title)):n;
  if(!means(plan?.kind)||!validId(plan.replace))return false;
  if(!visible)return true;
  const prior=source?.view?.心事?.find(x=>x.id===plan.replace);
  return !!(prior&&means(prior.kind)&&prior.text?.includes(phrase)&&cleanUtterance(source.say)
    &&source.view.旧话?.some(x=>x.source===prior.source&&!x.仅作引语&&x.我?.includes(phrase)));
}
function validNote(n,keep,visible,source){
  if(!exact(n,allowed)||!kinds.includes(n.kind)||!(brief(n.text,72)||reprises(n,keep,visible,source)))return false;
  if(n.kind==='体会'&&(!source?.reflect||!exact(n,['kind','text','see','replace','said'])||!detail(n.see)))return false;
  if('said'in n&&(n.kind!=='体会'||!detail(n.said)||visible&&!linkedAnswer(n,source)))return false;
  if(n.kind==='作品'&&(!exact(n,['kind','text','via','replace'])
      ||!eligibleLine(n.text)||!(n.text.match(/\p{L}/gu)?.length>=4)))return false;
  if('see'in n&&!detail(n.see))return false;
  // The beginning of a conversational move may itself be the first time
  // an intention exists. Bind it to the actor's own displayed words, never
  // to the contact's answer, a draft, or an inferred off-screen action.
  if('bid'in n&&(!['愿望','考虑','决定'].includes(n.kind)||!detail(n.bid)
    ||visible&&(!cleanUtterance(source?.say)||!source.say.includes(n.bid))))return false;
  if('aim'in n||'personal'in n||'depends'in n){
    if(n.kind!=='决定'||!brief(n.aim,48)||'personal'in n&&(!brief(n.personal,48)||n.aim===n.personal))return false;
    // "here" is a local reference, not an id supplied by the actor.
    // Only one grounded judgement and one decision fit this contract.
    if(n.depends==='here'){
      if(keep.length!==2||!keep.some(p=>['看法','关系'].includes(p?.kind)&&detail(p.see))
        ||visible&&source?.localPremise!==true)return false;
    }else if('depends'in n&&(!validId(n.depends)||visible&&!source?.view?.心事?.some(p=>
      p.id===n.depends&&['关系','看法'].includes(p.kind))))return false;
  }
  for(const field of ['on','cue','cost','expect'])if(field in n&&!brief(n[field],36))return false;
  if('via'in n&&!validId(n.via)||'replace'in n&&!validId(n.replace))return false;
  if('hours'in n&&(n.kind!=='情绪'||!Number.isSafeInteger(n.hours)||n.hours<1||n.hours>720))return false;
  if('due'in n&&(!['愿望','决定'].includes(n.kind)||!Number.isSafeInteger(deadline(n.due))))return false;
  if('view'in n&&(n.kind!=='看法'||!['猜','信','疑','愿信','听说'].includes(n.view)))return false;
  if('aware'in n&&!['未觉','自知','认了'].includes(n.aware))return false;
  return true;
}

// Only the ids actually offered in this turn can be addressed, never arbitrary
// old sources, other people or external facts. Reject an invalid change as a unit.
export function validChange(change,visible=null,source=null){
  if(!exact(change,['keep','end','next','learn','toward','saveView'])||size(change)>2304)return false;
  if('saveView'in change&&(change.saveView!==true||visible&&(!source?.allowView||!savedSubject(source.text,source.say))))return false;
  const {keep=[],end=[],next,learn,toward}=change;
  if('toward'in change&&(!validId(toward)||visible&&!visible.has(toward)))return false;
  if('next'in change&&!brief(next,72))return false;
  if('learn'in change&&(!exact(learn,['id','saw','got','missed'])||!validId(learn.id)
      ||!detail(learn.saw)||!validOutcome(learn)))return false;
  if(!Array.isArray(keep)||!Array.isArray(end)||keep.length>5||end.length>8||!(keep.length+end.length||next||learn||toward||change.saveView)
    ||!keep.every(n=>validNote(n,keep,visible,source))||!end.every(validId))return false;
  if(keep.filter(n=>n.bid).length+(toward?1:0)>1)return false;
  if(keep.some(n=>'said'in n)&&(keep.length!==1||!exact(change,['keep'])))return false;
  const pieces=keep.filter(n=>n.kind==='作品');
  if(pieces.length>1)return false;
  if(visible&&pieces.length){
    const piece=pieces[0].text;
    // Never accept a copy of a message or a visible private note as a new
    // unpublished work. This is a local provenance check, not authorship proof.
    if(!source?.text||!source?.say||!source?.view||source.text.includes(piece)||source.say.includes(piece)
      ||JSON.stringify(source.view).includes(piece))return false;
  }
  const spots=keep.map(n=>n.see).filter(Boolean);
  if(learn)spots.push(learn.saw);
  // A single correction may both retire an old interpretation and support
  // a new one. Require that one and the same passage does both jobs.
  if(spots.length>1&&!(source?.reflect&&learn&&exact(learn,['id','saw'])&&exact(change,['keep','learn'])
      &&keep.length===1&&keep[0].kind==='看法'&&exact(keep[0],['kind','text','see','expect'])
      &&keep[0].see===learn.saw&&(!visible||source.view?.心事?.some(n=>n.id===learn.id&&n.kind==='看法'))))return false;
  // Syntax is checked before staging. At finalisation and again on every
  // read the passage must belong to this exact speaker and receipt.
  if(visible&&spots.length){
    if(!located(spots[0],source?.text))return false;
    if(learn&&!source?.view?.心事?.some(n=>n.id===learn.id&&
      (learn.got||learn.missed?validOutcome(learn,n):detail(n.see))))return false;
    const past=learn&&source.view?.心事?.find(n=>n.id===learn.id&&n.积累);
    if(past&&(!source.reflect||!exact(change,['learn'])||!exact(learn,['id','saw'])
        ||!correctedExperience(past,source.text,learn.saw,source.priorExperience)))return false;
  }
  const closed=[...end,...keep.map(n=>n.replace).filter(Boolean),...(learn?[learn.id]:[])];
  if(new Set(closed).size!==closed.length||keep.some(n=>n.depends&&closed.includes(n.depends)))return false;
  if(visible instanceof Map&&keep.some(n=>{
    if(!n.replace)return false;
    const prior=visible.get(n.replace);
    return prior!==n.kind&&!(means(prior)&&means(n.kind));
  }))return false;
  return !visible||[...closed,...keep.map(n=>n.via).filter(Boolean)].every(id=>visible.has(id));
}
export const lasting=(change,shown)=>Number(Boolean(change?.keep?.length||change?.end?.length||change?.learn||change?.toward||change?.saveView===true||shown?.length));

// Count distinct, disjoint details in one passage. Repetition and the
// overlapping bigrams of a longer word are only one piece of evidence.
function answerDetails(earlier,passage){
  const words=[...tokenizer.segment(passage)],details=new Set();
  for(let i=0;i<words.length;i++){
    const {segment,isWordLike}=words[i];
    if(!isWordLike)continue;
    // Some Chinese compounds are segmented into two single characters.
    const pair=segment.length===1&&words[i+1]?.isWordLike&&words[i+1].segment.length===1;
    const word=pair?segment+words[i+1].segment:segment;
    if(word.length<2||!earlier.some(t=>bounded(t,word)&&containsDetail(t,word,echoes([word]))))continue;
    details.add(word);
    if(pair)i++;
  }
  return details;
}

// Eligibility is knowable before speaking. Whether today's words actually
// refer to this reply remains the speaker's judgement, checked below.
export function possibleAnswerSource(view,order,text){
  if(!tokenizer||!Array.isArray(view?.旧话)||typeof text!=='string')return;
  const q=view.旧话.at(-1);
  if(!Number.isSafeInteger(order)||!q||q.source!=='event:'+(order-1)||!detail(q.我)
      ||!exact(q,['source','at','他','我'])||!groundedChange({},q.他)||!cleanUtterance(q.我)
      ||plainAck(q.我)||actorBreak(q.我)||readTurn(q.他).target!=='neutral'
      ||[q.他,q.我,text].some(t=>t.includes('\n')||!personalRecall(t)||aboutPair(t)||privateScene(t))
      ||explicitTopicBreak.test(text)||newSubject.test(text)||[text,q.他].some(t=>t.includes(q.我))
      ||view.旧话.slice(0,-1).some(r=>r.source===q.source||[r.我,r.他].some(t=>typeof t!=='string'||t.includes(q.我))))return;
  return q;
}
// Never infer a connection from adjacent rows alone. The speaker must
// have cited the entire answer uniquely, alongside today's observation.
function linkedAnswer(n,{view,order,text,say}){
  const q=possibleAnswerSource(view,order,text);
  if(!q||q.我!==n.said||typeof say!=='string'||say.includes(n.said))return false;
  const earlier=[q.他,q.我],shared=[...answerDetails(earlier,n.see)];
  // A change from "you" to "I" inside a repeated phrase does not
  // separate its parts into two independent details. Fold for this
  // comparison only, retaining pronouns that are part of longer words.
  const phrasing=s=>[...tokenizer.segment(s)].map(({segment:w})=>/^(?:[我你他她它]们?|\s+)$/u.test(w)?'':w).join('');
  const phrases=[...earlier,n.see].map(phrasing);
  const separate=(a,b)=>a!==b&&!phrases.some(t=>t.includes(a+b)||t.includes(b+a));
  if(shared.some(a=>shared.some(b=>separate(a,b))))return true;
  // An impression can connect the two turns itself. It must bring back
  // something from the earlier exchange beyond today's words.
  // Identical sentence openings with different continuations are
  // particularly weak when only her own prose links the two turns.
  const opens=(s,word)=>s.split(/[，,。；;！？!?]/u).some(p=>p.startsWith(word)&&p.length>word.length);
  const reflection=phrasing(n.text);
  if([...answerDetails(earlier,n.text)].some(word=>!n.see.includes(word)
        &&!(opens(reflection,word)&&phrases.slice(0,2).some(p=>opens(p,word))))
      &&containsDetail(n.text,n.see,echoes([n.see])))return true;
  // A single cue needs an independent reading of the exact two passages.
  // A single character must also be a whole word in the impression.
  const hint=view.语境线索;
  if(hint?.另处原话||hint?.原话来自!=='虚照'||hint.接着!==n.said||hint.本句!==n.see)return false;
  if(shared.length)return true;
  return [...tokenizer.segment(n.see)].some(({segment:s})=>/^\p{Script=Han}$/u.test(s)
    &&distinct(s)&&bounded(n.text,s)&&(bounded(q.他,s)||bounded(q.我,s)));
}

// A bookmark is just a pointer to the public pair of utterances. Neither
// the label for the subject nor the earlier answer is a fact about anyone.
function savedSubject(text,say){
  const topic=perspectiveTopic(text,{bookmark:true});
  if(!topic||!recordableLine(text)||!cleanUtterance(say)||actorBreak(say)||plainAck(say)
      ||/^(?:(?:好[的吧]?|行|嗯|算了)[，,。\s]*)?(?:就|先|那|暂时|今天|咱们|我们)*(?:聊|说|谈|讲)?到这(?:里|儿)?(?:就好|为止)?[啊呀啦了吧。！!…\s]*$/u.test(say)
      ||[text,say].some(s=>revoked(s)||reportedSpeech(s)||romanticText(s)||contactLimit(s))
      ||!groundedChange({saveView:true},text))return;
  return topic;
}
// Nothing below can emit text. A completed answer is compared with drafts
// that existed *before* this turn. Missing evidence is not proof of secrecy.
export const shownWorks=(view,say)=>!cleanUtterance(say)?[]:(view?.心事||[]).filter(n=>
  n.kind==='作品'&&!n.原文送达&&validId(n.id)&&brief(n.text,72)&&say.includes(n.text)).map(n=>n.id);

function clock(item,now){
  const age=Math.max(0,now-item.at);
  const note=item.note;
  if(note.kind==='情绪'){
    const span=(note.hours??12)*3600_000;
    if(age>=span)return null;
    return age>=span/2?'余温':'还在';
  }
  if(note.due){
    const left=deadline(note.due)-now;
    if(left<=0)return '已到期，结果未知';
    if(left<=3*3600_000)return '临近';
  }
  return age>=BACKGROUND?'旧念，近况待核':null;
}
const dormant=(n,now)=>n.stage==='旧念，近况待核'
  ||n.stage==='已到期，结果未知'&&now-deadline(n.due)>=BACKGROUND;
// Two observable investments. She singled out an actual detail or made
// something of her own (even when she never sent it). A mere announcement
// or description has neither property. Follow the motive she connected
// to that act, possibly through several changes of means. Don't infer it.
// A newer independent intention takes the floor again. A confirmed first
// showing can bring it back. A deleted/expired source cannot contribute.
function resumedMotive(current,lines) {
  const undertaking=current.find(n=>n.kind==='愿望'||n.kind==='决定');
  const barrier=idOf(undertaking?.source)||0;
  let revision=0,front;
  for(const item of current){
    if(item.kind!=='作品'&&!item.see)continue;
    const order=idOf(item.原文送达?.source||item.source);
    if(order<=revision||order<barrier)continue;
    const line=lines.get(item.id);
    if(line.size<2)continue;
    const cause=current.find(n=>n.kind==='愿望'&&intersect(line,lines.get(n.id)))
      ||current.find(n=>n.kind==='决定'&&intersect(line,lines.get(n.id)));
    if(cause){revision=order;front=cause;}
  }
  return front;
}
// A new stake can remind her how a previous exchange with this very
// contact went, even with no shared terms. Keep only a standing change
// she made to their relationship or to her own practice. Follow her
// references, never a word score. No judgement of the partner is added.
function previousExchange(newest,current,open,witnesses,moves,addressed,revisions) {
  const stake=current.find(n=>n.kind==='作品'?!n.原文送达:
    (n.kind==='愿望'||n.kind==='决定'||n.kind==='考虑')&&(n.cost||n.expect)&&!addressed.has(n.id));
  if(!stake)return;
  const visible=new Set(newest.map(n=>n.id));
  for(const memory of newest){
    if(memory.kind!=='关系'&&memory.kind!=='习惯')continue;
    if(memory.stage!=='旧念，近况待核'||!witnesses.has(memory.source))continue;
    const item=open.get(memory.id);
    let reply=witnesses.get(memory.source),link=item.note.via;
    let boundary=idOf(memory.source);
    // No inferred cross-turn cause. An unlinked update can only bring
    // the adjacent pair of utterances back together, as they were said.
    if(!link){
      const prev=moves.findLast(m=>idOf(m.speech.sourceId)+1===idOf(memory.source)&&visible.has(m.id));
      if(prev)return {stake,memory,speech:prev.speech,reply};
      // The other person may move first. She can change her own course
      // without having made an explicit bid. Carry her still-open, witnessed
      // expectation with the exchange, not a verdict or the old decision.
      const earlier=revisions.get(memory.source);
      if(earlier&&memory.kind==='关系'&&memory.expect&&memory.see)
        return {stake,memory,speech:earlier,reply};
      continue;
    }
    // via points strictly back. A correction, deletion or missing receipt
    // breaks the path. Never use an old emotion or a superseded belief.
    while(link&&visible.has(link)){
      const from=open.get(link),w=witnesses.get(from.sourceId);
      if(!w||idOf(from.sourceId)>=boundary)break;
      boundary=idOf(from.sourceId);
      const move=moves.findLast(m=>m.id===link&&idOf(m.speech.sourceId)<idOf(reply.sourceId));
      if(move){
        // A related observation can pull in the opposite direction.
        // Keep the same underlying evidence available on either reading.
        const other=newest.find(n=>n.see&&n.source!==reply.sourceId&&witnesses.has(n.source)
          &&open.get(n.id).note.via===link&&idOf(n.source)>idOf(move.speech.sourceId));
        const origin=item.from;
        const seen=memory.prior&&origin?.id===item.note.via&&origin.note.see&&origin.sourceId===reply.sourceId
          ?{...memory,prior:{...memory.prior,see:origin.note.see}}:memory;
        return {stake,memory:seen,speech:move.speech,reply,other:witnesses.get(other?.source)};
      }
      if(from.note.see&&reply.sourceId===memory.source)reply=w;
      link=from.note.via;
    }
  }
}
// The cost need not be repeated when she actually settles on a course.
// On the immediate next exchange, follow her explicit link back to an
// impression formed while changing her mind. Require the original pair
// to have been before her when she made this particular decision.
function continuedExchange(now,last,previous,newest,current,open,witnesses,revisions){
  if(!last?.setting?.length||!previous||previous.literal||previous.sourceId!==last.sourceId
    ||previous.deliveredAt!==last.deliveredAt||last.deliveredAt<=now-BACKGROUND
    ||previous.userExcerpt!==last.userExcerpt||previous.assistantExcerpt!==last.assistantExcerpt
    ||!witnesses.has(last.sourceId))return;
  for(const stake of current){
    if(stake.source!==last.sourceId||!means(stake.kind))continue;
    const link=open.get(stake.id).note.via;
    if(!link)continue;
    const memory=newest.find(n=>n.id===link);
    if(memory?.kind!=='关系'||memory.stage!=='旧念，近况待核'||!memory.see||!memory.expect)continue;
    const speech=revisions.get(memory.source),reply=witnesses.get(memory.source);
    if(!speech||!reply||reply.deliveredAt>last.deliveredAt)continue;
    const i=last.setting.findIndex(q=>q.source===speech.sourceId);
    if(i<0)continue;
    if([speech,reply].every((q,j)=>{
      const seen=last.setting[i+j];
      return seen&&!seen.仅作引语&&seen.source===q.sourceId&&seen.他===q.userExcerpt&&seen.我===q.assistantExcerpt;
    }))return {stake,memory,speech,reply};
  }
}
// A revised undertaking often drops the name of the thing being negotiated.
// Retain the terms she answered and the names she used in earlier versions
// as search cues. Only an explicit replacement counts as the same undertaking.
// A casual association (via), time proximity or an unaccepted offer cannot
// convert one proposal into another. Nothing here confirms performance.
function undertakings(newest,open,witnesses,moves,events){
  const result=[];
  for(const n of newest){
    if(n.kind!=='决定'||n.stage!=='旧念，近况待核')continue;
    const bid=witnesses.get(n.source);
    if(!bid)continue;
    const prior=[];
    let item=open.get(n.id);
    while(item.note.replace&&item.from&&item.from.id===item.note.replace){
      item=item.from;
      if(!witnesses.has(item.sourceId)||!['考虑','决定'].includes(item.note.kind))break;
      prior.push(item.note.text);
    }
    if(!prior.length&&!n.cost)continue;
    const own=[n.cost,...prior].filter(Boolean).join('。').normalize('NFC').toLowerCase();
    const offer=bid.userExcerpt.normalize('NFC').toLowerCase();
    const words=own+'。'+offer;
    const bits=echoes([words]);
    for(const bit of bits)if(!distinct(bit))bits.delete(bit);
    if(!bits.size)continue;
    // Follow what she said she opened her mouth for. This is a link
    // from the utterance, not a guess that the deal served this wish.
    const move=moves.find(x=>x.speech===bid);
    const wish=move&&newest.find(x=>x.kind==='愿望'
      &&(x.id===move.id||x.source===n.source&&open.get(x.id).note.replace===move.id));
    // A new interest (via) is not the same thing as a revision. To
    // carry one along with this exchange, require an explicit link to
    // its still-open motive, a marked perception and a matching record
    // of both speakers in the actual input to the later utterance.
    const original=wish?.see&&wish.id===move?.id&&witnesses.get(wish.source);
    const present=original&&events.find(e=>e.sourceId===n.source).setting?.some(q=>
      q.source===original.sourceId&&q.他===original.userExcerpt&&q.我===original.assistantExcerpt);
    const related=present?newest.filter(x=>x.source===n.source&&x.kind==='愿望'
      &&open.get(x.id).note.via===wish.id):[];
    result.push({note:n,bid,bits,own,offer,phrases:terms(words),wish,original:present&&original,related});
  }
  return result;
}
// Searching beyond the actual wording of a decision needs more evidence
// than a single common bigram. Require a shared phrase, two disjoint
// details, or an explicitly named payment for a previously mentioned item.
function recalledTerms(deal,text,heard){
  const hits=[...heard].filter(x=>deal.bits.has(x));
  if(!hits.length)return false;
  text=text.normalize('NFC').toLowerCase();
  for(const w of deal.phrases)if(text.includes(w)&&hits.some(x=>w.includes(x)))return true;
  for(const x of hits){
    const i=text.indexOf(x);
    if(i<0)continue;
    if(/[金费款]$/u.test(x)||/^[金费款]/u.test(text.slice(i+2)))return true;
    // Require a detail of her own investment as well as the other
    // speaker's terms. Even two uses of a phrase in their offer alone
    // do not establish that it was personally salient.
    if(hits.some(y=>y!==x&&text.includes(y,i+x.length)
      &&(deal.own.includes(x)&&deal.offer.includes(y)||deal.offer.includes(x)&&deal.own.includes(y))))return true;
  }
  return false;
}
// An id connects a line to a private reason. Look for a move in the
// delivered reply itself before presenting it as something she proposed.
// Test complete sentences, so a request about something else cannot lend
// its force to a denial, acknowledgement or reported speech next to it.
const deniedMove=/(?:没有?|未|不|并非|不是|无意|哪有)(?:再|要|真|曾|过|准备|想|打算|愿意|让|请|叫|求|说|提|问|必|用|需要)|(?:假如|如果|要是|假装|比如|举例|才怪)/u;
const differentMove=/(?:^|[，,])(?:你|请|先|可|暂时|千万|也|再|还|还是|就){0,3}别(?!人|的)|(?:请|让|叫|找|托|麻烦|交给)(?:[他她]|别人|其他人)|(?:替|帮|代)(?:[他她]|别人)(?:问|说|提)/u;
const undertaking=/(?:^|[，,]|[^帮替给])我(?:们|俩)?(?:也|就|还是|这回|还|倒|亲自|自己){0,3}(?:想(?!起|到|过)|要|来|先|选|挑|改|打算|决定|愿意|请|让|负责)/u;
const requesting=/(?:请|麻烦|劳驾|拜托|[帮替给]我(?!的)|咱们|要不要|能不能|可不可以|愿不愿意|你(?:能|愿意|来|先|给(?!我的)|再|替|帮)|(?:^|[，,])(?:先|请|替|给|帮|把|让|改成|换成).+[吧呗])/u;
const delegated=/^(?:那|就|还是|让|由|换|请|这回|这次|[，, ]){0,3}[你我](?:自己|亲自)?(?:来|去|做|上|负责|选|挑|决定|做主)[吧呗啊呀？！。!? ]*$/u;
const sentences=s=>s.match(/[^。！？!?\n]+[。！？!?]?/gu)||[];
const mentions=(x,words)=>containsDetail(x.note.text,words,echoes([words]));
function moveSubjects(candidates,event,linked){
  if(!candidates.length)return [];
  const prompt=sentences(event.userExcerpt).at(-1)||'';
  const question=/(?:怎么|怎样|如何|谁|哪|要不要|[？?]|你(?:来|选|挑|决定|做主))/u.test(prompt)&&!reportedSpeech(prompt);
  const said=sentences(event.assistantExcerpt).filter(s=>!plainAck(s)&&!reportedSpeech(s)&&!unasserted.test(s)
    &&!differentMove.test(s)&&!deniedMove.test(s.replace(/(愿|想|要|能|可)不\1/gu,'$1'))&&!revoked(s));
  const acts=said.filter(s=>requesting.test(s)||undertaking.test(s));
  // A bare selection ("the second one") can complete an actual choice.
  // His question cannot supply an object for her unrelated new request.
  const replies=question&&/谁|哪|选|挑/u.test(prompt)?said.filter(s=>/^[\p{L}\p{N}]{1,6}[。！!]?$/u.test(s)
    &&!/[了的啊吗呢呀]/u.test(s)):[];
  // A short verb-object request may insert a classifier in the verb
  // ("签个名"). Require both the object in the prompt and the request form.
  const short=said.filter(s=>/[，,](?:好|行|成|可以)吗[？?]?$/u.test(s))
    .map(s=>s.replace(/(\p{Script=Han})一?个(\p{Script=Han})/gu,'$1$2'));
  const expressed=candidates.filter(x=>[...acts,...replies].some(s=>mentions(x,s))
    ||short.length&&mentions(x,prompt)&&short.some(s=>mentions(x,s)));
  if(expressed.length||!acts.length||!question)return expressed;
  const implicit=candidates.filter(x=>mentions(x,prompt)
    &&acts.some(s=>delegated.test(s)||x.note.depends&&undertaking.test(s)));
  if(implicit.length)return implicit;
  // She can make an oblique request in direct response to an invitation
  // for her own initiative. Require the previous verified exchange that
  // supplied this exact motive, not an arbitrary id in her history.
  return linked&&(invitation.test(prompt)||openFloor(prompt))?[linked]:[];
}

// Keep the original, stable set. A superseded choice, a later use of the
// same motive or a different survivor can never retarget a correction.
function speechScope(keep,toward,open,order,event,witnesses){
  const entries=keep.map((note,i)=>({id:idFor(order,i),note}));
  const choices=entries.filter(x=>means(x.note.kind)||x.note.kind==='愿望');
  const feedback=event.target&&event.quotedReplies?.length;
  const old=toward&&open.get(toward);
  const context=toward?old?.id:choices.length===1?choices[0].id:null;
  let named=entries.find(x=>x.note.bid&&event.assistantExcerpt.includes(x.note.bid));
  let selected=[];
  if(old){
    const prior=witnesses.get(old.sourceId),seen=event.setting?.at(-1);
    const linked=prior&&seen&&!seen.仅作引语&&seen.source===prior.sourceId
      &&seen.他===prior.userExcerpt&&seen.我===prior.assistantExcerpt&&old;
    const methods=choices.filter(x=>x.note.depends===toward);
    if(prior&&moveSubjects([old,...methods],event,linked).length)named=old;
  }
  if(named)selected=[named];
  else if(!toward&&(choices.length||feedback)){
    const spoken=moveSubjects(choices,event);
    if(new Set(spoken.map(x=>x.note.depends||x.id)).size===1)selected=spoken;
    if(feedback&&!spoken.length&&!choices.length){
      const beliefs=entries.filter(({note})=>['看法','关系'].includes(note.kind));
      const mentioned=beliefs.filter(({note})=>containsDetail(note.text,event.assistantExcerpt,echoes([event.assistantExcerpt]))
        ||located(note.see,event.userExcerpt));
      if(mentioned.length===1)selected=mentioned;
    }
  }
  const purpose=named?.id??(selected.length===1&&choices.includes(selected[0])?selected[0].id:null);
  const focus=selected.length===1&&selected[0];
  const parts=sentences(event.assistantExcerpt);
  const focused=focus&&parts.length>1&&parts.filter(s=>focus.note.bid?s.includes(focus.note.bid):mentions(focus,s));
  const scope={purpose,spoken:named?.id,context:{id:context,statement:focused?.length===1?focused[0]:null}};
  if(!feedback)return scope;
  const ids=new Set();
  for(const {id,note} of selected){
    ids.add(id);
    const basis=note.depends;
    const premise=basis&&(open.get(basis)||entries.find(x=>x.id===basis));
    if(premise&&['看法','关系'].includes(premise.note.kind))ids.add(basis);
  }
  return {...scope,targets:[...ids]};
}

// Compute this before seeing the new message. Expiry changes salience, never
// the outcome of an action. Ordinary turns do not consume ledger slots.
export function beforeMessage(now,events=[],recent=[],withhold=0){
  if(!Number.isSafeInteger(now)||now<0||now>8e15||!Array.isArray(events)||events.length>ARCHIVE_LIMIT+1
      ||events.length>ARCHIVE_LIMIT&&(lasting(events.at(-1)?.change,events.at(-1)?.shown)
        ||events.slice(0,-1).some(e=>!lasting(e?.change,e?.shown))))
    throw new TypeError('invalid life scope');
  const open=new Map(),witnesses=new Map(),lines=new Map(),lessons=[],retired=new Set(),addressed=new Map(),moves=[];
  const revisions=new Map(),references=new Map(),closed=new Map(),purposes=new Map(),contexts=new Map(),origins=new Map(),outcomes=[],observed=[];
  const partials=new Map(),pending=new Map(),views=new Map(),practices=new Map(),firstAnswers=new Map();
  // An empty history is not an invitation to invent an ongoing assignment.
  if(!Number.isSafeInteger(withhold)||withhold<0)throw new TypeError('invalid life boundary');
  let last=0;
  for(const event of events){
    const order=idOf(event.sourceId),shown=event.shown??[];
    if(!Number.isSafeInteger(order)||order<=last||!Number.isSafeInteger(event.deliveredAt)
      ||event.deliveredAt>now||event.deliveredAt<0||!Array.isArray(shown)||shown.length>9||!shown.every(validId)
      ||shown.length!==new Set(shown).size||!(event.change?validChange(event.change,null,{reflect:event.reflect}):shown.length))
      throw new TypeError('invalid life history');
    last=order;
    if(order<=withhold)continue;
    const {keep:proposals=[],end=[],learn,toward}=event.change||{};
    // Keep the signed patch verbatim. Resolve only this pair, using the
    // event's own order and the original position in the proposal array.
    const localMethod=proposals.findIndex(n=>n.depends==='here');
    const keep=localMethod<0?proposals:proposals.map((n,i)=>i===localMethod
      ?{...n,depends:idFor(order,1-i)}:n);
    if(event.deliveredAt>=now-LIFE_DAYS*DAY&&recordableLine(event.userExcerpt)
        &&cleanUtterance(event.assistantExcerpt)){
      const utterance={sourceId:event.sourceId,deliveredAt:event.deliveredAt,
        ...(event.chosen?{chosen:true}:{}),
        ...(event.reconsidered?{reconsidered:true}:{}),
        ...(Number.isSafeInteger(event.observedOrder)?{observedOrder:event.observedOrder}:{}),
        userExcerpt:event.userExcerpt,assistantExcerpt:event.assistantExcerpt};
      if(!actorBreak(event.assistantExcerpt))witnesses.set(event.sourceId,utterance);
      else if(closedStatement(event.assistantExcerpt)&&keep.some(n=>['关系','看法','情绪'].includes(n.kind)&&located(n.see,event.userExcerpt)))
        closed.set(event.sourceId,{...utterance,closed:true});
      if(event.change?.saveView&&witnesses.has(event.sourceId)){
        const topic=savedSubject(event.userExcerpt,event.assistantExcerpt);
        if(topic)views.set(topic,event.sourceId);
      }
      const {purpose,targets,context,spoken}=speechScope(keep,toward,open,order,event,witnesses);
      contexts.set(event.sourceId,context);
      purposes.set(event.sourceId,purpose);
      if(targets)references.set(event.sourceId,{target:event.target,replies:event.quotedReplies,targets});
      if(spoken&&witnesses.has(event.sourceId)){
        const speech=witnesses.get(event.sourceId);
        addressed.set(spoken,speech);
        moves.push({id:spoken,speech});
      }
    }
    // Retain the original candidate set before visibility filtering. A
    // shared turn alone does not establish why she spoke or which she prefers.
    if(!toward&&!purposes.get(event.sourceId)&&keep.length===2&&keep.every(n=>means(n.kind)||n.kind==='愿望'))
      pending.set(event.sourceId,keep.map((_,i)=>idFor(order,i)));
    for(const id of shown){
      const piece=open.get(id);
      if(!piece)continue;
      if(piece.note.kind!=='作品'||!cleanUtterance(event.assistantExcerpt)||!event.assistantExcerpt.includes(piece.note.text))
        throw new TypeError('mismatched draft');
      piece.sent??={source:event.sourceId,at:local(event.deliveredAt)};
      const speech=witnesses.get(event.sourceId);
      if(speech)moves.push({id,speech});
    }
    const saved=new Map(open);
    for(const id of end){open.delete(id);retired.add(id);}
    const outcome=learn&&(learn.got||learn.missed);
    if(learn&&!outcome){
      const from=saved.get(learn.id);
      open.delete(learn.id);
      retired.add(learn.id);
      const past=witnesses.get(from?.sourceId),later=witnesses.get(event.sourceId);
      // Finishing a hypothesis does not mark a plan completed. Only the
      // two observations survive. Neither her old verdict nor its opposite
      // is part of the learned association. A missing edge stays missing.
      if(past&&later&&located(from.note.see,past.userExcerpt)&&located(learn.saw,later.userExcerpt)){
        const at=(q,片段)=>({source:q.sourceId,at:local(q.deliveredAt),片段});
        lessons.push({line:lines.get(from.id),当时:at(past,from.note.see),后来:at(later,learn.saw)});
      }
    }
    keep.forEach((note,i)=>{
      const id=idFor(order,i),from=saved.get(note.replace||note.via);
      origins.set(id,event.sourceId);
      // A change of method under the very same aim does not by itself
      // resolve the personal wish. The cost belongs to the method only.
      // Inherit solely from a still-proved target of an explicit revision.
      if(note.replace&&note.kind==='决定'&&from?.note.kind==='决定'&&note.aim&&note.aim===from.note.aim
          &&from.note.personal&&!note.personal&&witnesses.has(from.sourceId)
          &&witnesses.has(event.sourceId))note={...note,personal:from.note.personal};
      if(note.replace)open.delete(note.replace);
      if(event.deliveredAt<now-LIFE_DAYS*DAY)return;
      // The actor can decline to go on talking and still have noticed
      // real words. Check the authenticated incoming line directly.
      // Her own stop still excludes this exchange from witness recall.
      if(note.see&&(!cleanUtterance(event.assistantExcerpt)||!located(note.see,event.userExcerpt)))
        throw new TypeError('unbound percept');
      if(note.kind==='体会'){
        // One remembered exchange supplies one perspective. A revision
        // can refer to the earlier exchange, never to its retired verdict.
        if(!event.reflect||!event.chosen||!witnesses.has(event.sourceId)
            ||unsafeReflection(event.userExcerpt,event.assistantExcerpt,note.text,note.see,
              keep.length===1&&exact(event.change,['keep'])))return;
        const earlier=note.replace&&from?.note.kind==='体会'&&witnesses.has(from.sourceId)
          &&event.setting?.some(q=>!q.仅作引语&&q.source===from.sourceId
            &&q.他===witnesses.get(from.sourceId).userExcerpt&&q.我===witnesses.get(from.sourceId).assistantExcerpt);
        // Damage, expiry or a cutoff cannot turn a revision into a fresh impression.
        if(note.replace&&!earlier)return;
        if(note.said){
          // The extra witness belongs to this one note. It cannot become
          // a general answer bookmark, choice, assignment or writable id.
          const q=event.firstAnswer;
          if(!q||q.observedOrder!==order-1||q.sourceId!=='event:'+(order-1)||q.observedOrder<=withhold
              ||q.deliveredAt<now-LIFE_DAYS*DAY||q.deliveredAt>event.deliveredAt
              ||q.assistantExcerpt!==note.said||q.userExcerpt!==event.setting?.at(-1)?.他)return;
          // The older experience, her later choice and today's feedback
          // are different deliveries. Keep the words, not the retired
          // belief, and never expand the chain through earlier revisions.
          if(earlier){
            const past=witnesses.get(from.sourceId);
            if(!past.chosen||past.reconsidered||past.observedOrder!==idOf(from.sourceId)
                ||past.observedOrder>=q.observedOrder||past.deliveredAt>q.deliveredAt)return;
          }
          firstAnswers.set(id,q);
          practices.set(id,earlier?[from.sourceId,q.sourceId,event.sourceId]:[q.sourceId,event.sourceId]);
        }else practices.set(id,earlier?[from.sourceId,event.sourceId]:[event.sourceId]);
      }else if(event.practice&&note.kind==='习惯'){
        if(!note.cue||!note.see||!witnesses.has(event.sourceId))return;
        // A previously hidden item is not a second vote. Occlude it even
        // after the new choice ends, without treating it as corroboration.
        for(const [key,item] of open)if(practices.has(key)&&item.note.cue===note.cue)open.delete(key);
        const corroborates=note.replace&&from&&practices.has(from.id)&&witnesses.has(from.sourceId)
          &&from.note.text===note.text&&from.note.cue===note.cue&&from.note.see!==note.see;
        practices.set(id,corroborates?[from.sourceId,event.sourceId]:[event.sourceId]);
      }
      // The user actually said this, independently of what she made of
      // it. Replacing an opinion leaves the observation. An explicit end,
      // correction or withdrawal removes it from this optional index.
      if(note.see&&['看法','关系','习惯'].includes(note.kind)&&witnesses.has(event.sourceId)
          &&!event.quotedReplies?.length&&!reportedSpeech(event.userExcerpt)&&!revoked(event.userExcerpt))
        observed.push({id,source:event.sourceId,passage:note.see});
      // The same person reconsidered a concrete course that was still
      // theirs to choose. Require an explicit revision, an unbroken pair
      // of receipts, and both speakers in the input she actually received.
      // A shared turn, change of mood or coincidental word is insufficient.
      if(note.replace&&from&&means(note.kind)&&means(from.note.kind)
        &&(!from.note.due||deadline(from.note.due)>event.deliveredAt)
        &&witnesses.has(event.sourceId)&&idOf(from.sourceId)+1===order&&from.at<=event.deliveredAt){
        const earlier=witnesses.get(from.sourceId),seen=event.setting?.at(-1);
        if(earlier&&seen&&!seen.仅作引语&&seen.source===earlier.sourceId
            &&seen.他===earlier.userExcerpt&&seen.我===earlier.assistantExcerpt)
          revisions.set(event.sourceId,earlier);
      }
      // Relatedness here follows her own earlier choices. Whole strings of
      // revisions and changes of means can share no words with the motive.
      const line=new Set([id]);
      for(const ref of [note.via,note.replace,note.depends]){
        if(ref&&saved.has(ref))for(const ancestor of lines.get(ref)||[])line.add(ancestor);
      }
      lines.set(id,line);
      // Resolve links only after processing closures and expiration. Never
      // copy the parent into a second independent source.
      open.set(id,{id,note,sourceId:event.sourceId,at:event.deliveredAt,from});
    });
    // Both orders of the same pair have the same ancestry. Previous
    // ids still come exclusively from the pre-turn snapshot above.
    if(localMethod>=0){
      const line=lines.get(idFor(order,localMethod));
      if(line)for(const ref of lines.get(keep[localMethod].depends)||[])line.add(ref);
    }
    // Only a stated dependency can withdraw a method. 'via' is association,
    // not dependence. Neither an unrelated emotion nor agreeing to help
    // constitutes evidence that all the actor's purposes were achieved.
    for(const [id,item] of open){
      if(!endsOf(item.note))continue;
      const lost=item.note.depends&&!open.has(item.note.depends);
      const changed=outcome&&learn.id===id;
      if(!lost&&!changed)continue;
      const update=observeCourse(item,event,changed?learn:null,lost);
      if(!update)continue;
      const {note,course,report,result}=update;
      if(result){
        // The intention no longer competes for attention. Preserve only
        // a retrospective, with both receipts, never an active note or
        // an assertion that a price was paid.
        if(resultSources(result).every(k=>witnesses.has(k)))outcomes.push(result);
        open.delete(id);retired.add(id);continue;
      }
      if(report){
        // The id survives so she can report the other end later. Her bid
        // concerned the original decision. Keep it as evidence, not proof
        // that she also spoke for the one end left open.
        partials.set(id,[...new Set([item.sourceId,addressed.get(id)?.sourceId,event.sourceId].filter(Boolean))]);
        addressed.delete(id);
      }
      open.set(id,{...item,note,course,from:null,revision:{at:local(event.deliveredAt),source:event.sourceId,
        ...(lost||item.revision?.前提已不再采用?{前提已不再采用:true}:{}),...(report||course.evidence.at(-1))}});
    }
  }
  const active=[],pastFeelings=new Set();
  for(const item of open.values()){
    const stage=clock(item,now);
    if(item.note.kind==='情绪'&&!stage){
      // Time alone does not tell us the cause is resolved. Never select
      // this source or preserve its emotional content on that basis.
      pastFeelings.add(item.sourceId);
      continue;
    }
    const {replace,via,hours,bid,said,...note}=item.note;
    const meta={source:item.sourceId,since:local(item.at),...(item.sent?{原文送达:item.sent}:{}),
      ...(item.revision?{改观:item.revision}:{})};
    const parent=item.from;
    // An association is not a second copy of a feeling, belief or judgement.
    // Those need their own live entry and evidence, even when the child is
    // still current. A retired tactic may also survive as a different wish
    // under the same ID, so compare the actual object for a via link.
    const support=practices.get(item.id);
    if(support)Object.assign(meta,{积累:note.kind==='体会'?'当时的体会':support.length===2?'两次选择一致':'试过再看',依据:support});
    const retained=!support&&parent&&!practices.has(parent.id)&&!retired.has(parent.id)&&witnesses.has(parent.sourceId)
      &&!['情绪','看法','关系'].includes(parent.note.kind)&&!parent.note.depends
      &&(replace===parent.id||open.get(parent.id)===parent&&!means(parent.note.kind));
    const prior=retained?{source:parent.sourceId,kind:parent.note.kind,
      ...(parent.note.kind==='作品'||parent.note.text===item.note.text?{}:{text:parent.note.text})}:null;
    active.push({id:item.id,...note,...meta,...(stage?{stage}:{}),...(prior?{prior}:{})});
  }
  // Unresolved plans and costs can compete with the newest feeling. Preserve
  // distinct causes instead of replacing a mood meter, a topic or a person.
  const newest=active.reverse();
  const current=newest.filter(x=>!x.积累&&(!x.stage||x.stage==='还在'||x.stage==='临近'));
  const recentLesson=lessons.at(-1);
  // A dislodged expectation can bring an older, still unfinished motive
  // back to the front on the next turn, before any new text is considered.
  const lastHeard=recent.at(-1);
  const displaced=lastHeard&&recentLesson?.后来.source===lastHeard.sourceId
    &&witnesses.get(lastHeard.sourceId)?.deliveredAt===lastHeard.deliveredAt
    &&lastHeard.deliveredAt>=now-14*DAY
    ?current.find(x=>x.kind==='愿望'&&intersect(lines.get(x.id),recentLesson.line)):null;
  const priority=current.find(x=>x.stage==='临近')||displaced||resumedMotive(current,lines);
  const lead=priority
    ||current.find(x=>x.kind==='决定'&&(x.aim||x.expect))
    ||current.find(x=>x.kind==='愿望'||x.kind==='决定')||current[0]||newest.find(n=>!n.积累&&!dormant(n,now));
  // No private preference follows from the order of two co-written plans.
  for(const [source,ids] of pending)
    if(ids.some(id=>!open.has(id)||addressed.has(id)||open.get(id).revision))pending.delete(source);
  const first=!priority&&pending.has(lead?.source)?undefined:lead;
  const precedes=(p,r)=>p&&idOf(p.sourceId)>withhold&&idOf(p.sourceId)+1===idOf(r.sourceId)
    &&Number.isSafeInteger(p.deliveredAt)&&p.deliveredAt>=Math.max(0,now-14*DAY)
    &&p.deliveredAt<=(r.receivedAt??r.deliveredAt)&&p.deliveredAt<=r.deliveredAt
    &&eligibleLine(p.userExcerpt)&&direct(p.assistantExcerpt)&&!actorBreak(p.assistantExcerpt);
  const quotes=[];
  let contextOfReply;
  for(const r of recent.slice().reverse()){
    if(!r||idOf(r.sourceId)<=withhold||!Number.isSafeInteger(idOf(r.sourceId))||!Number.isSafeInteger(r.deliveredAt)
      ||r.deliveredAt>now||r.deliveredAt<now-14*DAY)break;
    if(!recordableLine(r.userExcerpt)||!cleanUtterance(r.assistantExcerpt)||actorBreak(r.assistantExcerpt)){
      // The immediately preceding turn can frame a hypothetical, a quoted
      // performance or a request to stop. Show it as speech only and never
      // build a state update from this exchange.
      if(!quotes.length&&literal(r.userExcerpt)&&literal(r.assistantExcerpt)){
        quotes.push({...r,literal:true});
        // If *she* dropped a suggestion, the preceding exchange can tell us
        // which one. Keep it outside ordinary recall and fact extraction.
        // Never look through a withdrawal on the contact's side, a script,
        // an intervening event, or a break in delivery.
        const p=recent.at(-2);
        if(eligibleLine(r.userExcerpt)&&direct(r.assistantExcerpt)&&actorBreak(r.assistantExcerpt)&&precedes(p,r))
          contextOfReply={...p,literal:true};
      }
      break;
    }
    quotes.push(r);
  }
  // The last thing she was about to do can affect one exchange. It is
  // never a promise, receipt or task. A gap, turn change, quote-only scene,
  // reset or withdrawal breaks this edge; longer projects use keep/end.
  const previous=recent.at(-1),lastEvent=events.at(-1);
  const ready=lastEvent?.change?.next&&previous&&previous.sourceId===lastEvent.sourceId
    &&previous.deliveredAt===lastEvent.deliveredAt&&previous.deliveredAt>now-BACKGROUND
    &&previous.userExcerpt===lastEvent.userExcerpt&&previous.assistantExcerpt===lastEvent.assistantExcerpt
    &&idOf(previous.sourceId)>withhold&&eligibleLine(previous.userExcerpt)
    &&cleanUtterance(previous.assistantExcerpt);
  const impulse=ready?{source:previous.sourceId,at:local(previous.deliveredAt),text:lastEvent.change.next}:null;
  // She can drop one suggestion and be just about to do something else.
  // The last turn remains quotation-only. Recover only the contiguous
  // premises that were present when she made that particular new plan.
  const impulseSetting=[];
  if(impulse&&contextOfReply&&Array.isArray(lastEvent.setting)){
    let next=previous;
    for(let i=1;i<=3;i++){
      const q=recent.at(-1-i),old=lastEvent.setting.at(-i);
      if(!old||old.仅作引语||!precedes(q,next)||old.source!==q.sourceId
        ||old.他!==q.userExcerpt||old.我!==q.assistantExcerpt)break;
      if(i>1)impulseSetting.push({...q,literal:true});
      next=q;
    }
  }
  const exchange=previousExchange(newest,current,open,witnesses,moves,addressed,revisions)
    ??continuedExchange(now,lastEvent,quotes[0],newest,current,open,witnesses,revisions);
  // Recover the context she actually had when this concern arose. Intersect
  // the original accepted input with the *present* continuous conversation.
  // Don't trust a past copy of a quote on its own, even after a valid read.
  const setting=[],sharedSetting=new Map();
  const origin=first&&events.find(e=>e.sourceId===first.source);
  if(origin?.setting?.length&&witnesses.has(origin.sourceId)){
    const at=quotes.findIndex(q=>q.sourceId===origin.sourceId&&q.deliveredAt===origin.deliveredAt
      &&q.userExcerpt===origin.userExcerpt&&q.assistantExcerpt===origin.assistantExcerpt);
    if(at>=0)for(const q of quotes.slice(at+1)){
      const old=origin.setting.at(-setting.length-1);
      if(old?.source!==q.sourceId||old.他!==q.userExcerpt||old.我!==q.assistantExcerpt)break;
      setting.push(q);
    }
    // A circumstance can already have mattered both when she took an
    // interest and when she chose a course of action. Locate the receipt
    // for that distinct, still open motive. Neither nearness in time nor a
    // repeated word creates a link. Only the actor's via/replace can do it.
    const root=current.find(n=>n.kind==='愿望'&&n.source!==first.source&&lines.get(first.id).has(n.id)
      &&witnesses.has(n.source)&&setting.some(q=>q.sourceId===n.source));
    if(root){
      const prior=events.find(e=>e.sourceId===root.source).setting;
      for(const q of setting)if(prior?.some(r=>r.source===q.sourceId&&r.他===q.userExcerpt&&r.我===q.assistantExcerpt))
        sharedSetting.set(q.sourceId,root.id);
    }
  }
  const returns=[];
  for(const note of newest){
    if(!note.see||note.stage!=='旧念，近况待核'||note.kind!=='愿望')continue;
    const reply=witnesses.get(note.source);
    if(!reply)continue;
    // Her actual bid was followed by a detail she picked out when a
    // new wish arose. No assumption of fulfilment, agreement or causation.
    const prior=events.find(e=>e.sourceId===note.source).setting?.at(-1);
    if(!prior||idOf(prior.source)+1!==idOf(note.source))continue;
    const move=moves.findLast(m=>m.speech.sourceId===prior.source&&newest.some(n=>n.id===m.id));
    if(!move||prior.他!==move.speech.userExcerpt||prior.我!==move.speech.assistantExcerpt)continue;
    // Use an echo of the shared situation in the two incoming messages.
    // A pronoun by itself doesn't identify who did what. Keep both speakers.
    const shared=echoes([prior.他]),detail=echoes([reply.userExcerpt]);
    for(const bit of shared)if(!detail.has(bit)||/[我你他她它们的了着过和跟与都这那就还在是]/u.test(bit))shared.delete(bit);
    if(shared.size)returns.push({note,shared,bid:move.speech,reply});
  }
  return {now,first,open:newest,quotes,contextOfReply,witnesses,views,impulse,impulseSetting,lines,origins,outcomes,partials,practices,firstAnswers,pending,pastFeelings,addressed,exchange,references,closed,purposes,contexts,
    observed:observed.filter(row=>!retired.has(row.id)),
    setting,sharedSetting,returns,undertakings:undertakings(newest,open,witnesses,moves,events),lessons:lessons.reverse()};
}

const intersect=(a,b)=>a&&b&&[...a].some(id=>b.has(id));
// Select one association, not an interpretation. The current message always
// goes through in full. When neither the detail nor the personal line returns,
// no old story is inserted. Exact recurrence never rescues an unverified quote.
export function recollect({first,lines,lessons},text){
  const line=lines.get(first?.id);
  const shared=t=>intersect(t.line,line);
  const hits=lessons.filter(t=>text.includes(t.当时.片段));
  const selected=hits.find(shared)||hits[0]||lessons.find(shared);
  if(!selected)return null;
  const {当时,后来}=selected;
  return { ...(text.includes(当时.片段)?{眼前:当时.片段}:{}),当时,后来 };
}

// A weak surface cue may retrieve a less recent source, never decide its
// interpretation, an emotion, a reply, a permissions check or a new fact.
function echoes(values){
  const bits=new Set();
  for(const text of values.filter(Boolean)){
    for(const s of text.normalize('NFC').toLowerCase().match(/[\p{L}\d]+/gu)||[])
      for(let i=1;i<s.length;i++)bits.add(s.slice(i-1,i+1));
  }
  return bits;
}
const touches=(bits,...texts)=>[...echoes(texts)].some(s=>bits.has(s));
// A bare overlap of two characters can straddle words or just be a
// pronoun or a count. Filter weak cues only for dormant notes. Keep full
// phrases, her explicit cue and exact first-hand observations separate.
const repetitions=/^[零一二三四五六七八九十百千万两几\d]+[次回遍趟番]$/u;
const distinct=s=>!repetitions.test(s)&&!/[我你他她它们的了着过和跟与都这那就还在是]|^(?:自己|自个|大家|别人|什么|怎么|怎样|为何|哪里|几时|多少|哪个|哪儿|哪位|[零一二三四五六七八九十百千万两几\d]+[个人下份张条天时]?)$/u.test(s);
function oldDetail(n,text,heard){
  if(n.cue?.length>=2&&text.includes(n.cue))return true;
  for(const s of [n.text,n.on,n.cue,n.expect])if(s){
    const hits=[...echoes([s])].filter(bit=>heard.has(bit));
    if(!hits.length)continue;
    for(const phrase of terms(s))if(text.includes(phrase))return true;
    // Tokenize her old statement. A following verb in today's message
    // can change how the same noun segments, e.g. 钟声 / 钟声响了.
    if(hits.some(bit=>distinct(bit)&&bounded(s,bit)))return true;
  }
  return false;
}
const quote=q=>({source:q.sourceId,at:local(q.deliveredAt),他:q.userExcerpt,我:q.assistantExcerpt,
  ...(q.reconsidered?{后来重答过:true}:{}),
  ...(condition.test(q.assistantExcerpt)||/(^|[。！？!?\n])再有人问(?=[，,])/u.test(q.assistantExcerpt)?{含假设:true}:{}),
  ...(q.closed?{当时由我收住话题:true}:{}),...(q.literal?{仅作引语:true}:{})});
// Keep the unselected text off both model wires and every durable snapshot.
// Each pass derives this index again from its own authenticated receipts.
const shelves=new WeakMap();
const reflections=new WeakMap();
const previousOptions=new WeakMap();
// Only the existence of a possible lookup matters to scheduling. The
// reader still needs the exact, live, scoped evidence to see a title.
export const hasOptionalEvidence=view=>previousOptions.has(view)||shelves.has(view)||reflections.has(view);
const neutral=t=>eligibleLine(t)&&!revoked(t)&&!reportedSpeech(t)&&!personalExchange(t)
  &&!contactLimit(t)&&!romanticText(t);
const ownConversation=t=>neutral(t)&&!otherSubject(t,{outsidePair:true})&&(!startsWithPerson(t)||/^[我咱]/u.test(t));
// Check who the question is about, even behind a time expression or
// possessor. This narrows access to personal history only. Do not change
// the message, the dialogue route, or the proof for an older correction.
function personalRecall(text){
  if(!ownConversation(text))return false;
  const subject=recallSubject(text);
  return !startsWithPerson(subject)||/^[我咱]/u.test(subject);
}
// Retiring an interpretation in response to a correction needs a grounded
// reference. A shared detail can corroborate the speaker's chosen id, never
// select a replacement, infer a preference or confer consent.
function identifiesExperience(n,passage,bits){
  return containsDetail(n.see,passage,bits)||containsDetail(n.text,passage,bits);
}
function correctedExperience(n,text,passage,prior=false){
  if(!n.see||!n.积累||passage===n.see||!recordableLine(text)
    ||!ownConversation(passage)||unasserted.test(text)||outcomeQuestion.test(passage)
    ||uncertainReport.test(passage)||text.indexOf(passage)!==text.lastIndexOf(passage))return false;
  const bits=echoes([passage]);
  return oldDetail({text:n.text,on:n.see},passage,bits)&&(prior||identifiesExperience(n,passage,bits));
}
function ownTopic(text,reading=readTurn(text)){
  if(typeof text==='string'&&!text.includes('\n')&&reading.target==='neutral'&&reading.act==='none'&&!reading.mixed&&!reading.generic
      &&(!reading.readOnly||reading.exchangeOnly)&&neutral(text))return questionTopic(text);
}
export function availableAnswers(view,live,projection=view,limits,target){
  const entries=shelves.get(view),extra=reflections.get(view),last=previousOptions.get(view);
  if(!entries?.length&&!extra&&!last)return;
  if(!!target!==!!last?.requiresTarget)return;
  if(target&&(entries||extra||target.重新想过||!['本轮原话','当前问题'].includes(target.范围)
      ||target.source!==last.words.source||target.已送达原话!==last.words.我
      ||!Array.isArray(target.原问题)||target.原问题.length!==1||target.原问题[0]!==last.words.他
      ||projection.旧话?.length||projection.心事?.length))return;
  const seen=new Set([...(live||[]),...view.旧话].map(q=>q.source));
  const index=new Map();
  const withheld=q=>seen.has(q.source)||hiddenByLimit(limits,q.source,q.他,q.我);
  for(const row of entries||[]){
    if(withheld(row.words))continue;
    index.set('m'+(index.size+1),row);
    if(index.size===8)break;
  }
  if(extra){
    // Allow the reader to choose by meaning. A menu entry is not a
    // writable note. Neither a preview nor its complete opened evidence
    // may crowd out a live commitment, an opposing view, or a receipt.
    const titles=Object.fromEntries([...index].map(([k,v])=>[k,v.title]));
    let count=0;
    for(const row of extra.rows){
      if(row.reflection.原话.some(withheld)
          ||size({...projection,回看的体会:row.reflection})>extra.limit)continue;
      const key='r'+(count+1);
      if(size({...projection,回看目录:{...titles,[key]:row.title}})>extra.limit)continue;
      titles[key]=row.title;
      index.set(key,row);
      count++;
    }
  }
  if(last){
    // Only the reader can request this pair, never one half. The title
    // contains no private note. Recheck both copies of the exact exchange
    // on the final projection, after transcript and evidence limits.
    const {source,他,我}=last.words;
    const q=projection.旧话?.find(x=>x.source===source);
    const a=live?.at(-2),b=live?.at(-1);
    // A literal match may already have put one consideration in the live
    // view. Never repeat or elevate it, and never expose a new writable id.
    const active=projection.心事?.filter(n=>n.source===source)||[];
    const missing=last.notes.filter(n=>!active.some(a=>a.id===n.id));
    const options={source,念头:missing.map(({source,since,id,...own})=>own),
      ...(active.length?{同轮另见心事:active[0].id}:{}),
      范围:'这是我当时的想法。说过什么看原话，今天怎么选由我。'};
    const title=active.length?'她上一轮还想过的一件事，未必说出口':'上一轮她想过的两件事，未必说出口';
    const titles=Object.fromEntries([...index].map(([k,v])=>[k,v.title]));
    // In an otherwise empty read-only view the checked reply target
    // replaces the second copy. Both paths still require the live pair.
    if((target||q&&q.他===他&&q.我===我&&q.at===last.words.at&&!q.仅作引语&&!q.对方后来纠正了&&!q.后来重答过)
        &&Number.isSafeInteger(limits?.withhold)&&idOf(source)>limits.withhold
        &&a?.source===source&&a.对方===他&&b?.source===source&&b.虚照===我
        &&missing.length&&active.length+missing.length===2
        &&active.every(n=>last.notes.some(a=>JSON.stringify(a)===JSON.stringify(n)))
        &&!hiddenByLimit(limits,source,他,我,...last.notes.flatMap(noteEvidence))
        &&size({...projection,回看目录:{...titles,t1:title}})<=last.limit
        &&size({...projection,上轮想过:options})<=last.limit)
      index.set('t1',{title,options});
  }
  if(index.size)return index;
}
// Read-only re-answers have no mark of their own. Only follow the exact
// subject pointer if the original pair is already present and a more
// recent direct answer does not take precedence.
export function markedAnswer(view,before,text){
  if(!before.views?.size)return;
  const topic=ownTopic(text),key=topic&&before.views?.get(topic);
  const origin=key&&before.witnesses.get(key);
  if(!origin||!view||view.旧话.length>=4
      ||contactLimit(text)||romanticText(text)||!view.旧话.some(q=>q.source===key&&!q.仅作引语
        &&q.他===origin.userExcerpt&&q.我===origin.assistantExcerpt)
      ||view.旧话.some(q=>q.答的是===key||q.对方后来纠正了===key
        ||idOf(q.source)>idOf(key)&&spokenSubject(q.他)===topic)
      ||before.quotes.some(q=>q.deliveredAt>origin.deliveredAt&&spokenSubject(q.userExcerpt)===topic))return;
  return origin;
}
export function attachRevision(view,origin,q,limits){
  if(!q||q.respondsTo!==origin.sourceId||q.deliveredAt<=origin.deliveredAt||idOf(q.sourceId)<=idOf(origin.sourceId)
      ||!recordableLine(q.userExcerpt)||!cleanUtterance(q.assistantExcerpt)||actorBreak(q.assistantExcerpt)
      ||hiddenByLimit(limits,q.sourceId,q.userExcerpt,q.assistantExcerpt)||view.旧话.some(x=>x.source===q.sourceId))return;
  const items=[...view.旧话,{...quote(q),答的是:origin.sourceId}].sort((a,b)=>idOf(a.source)-idOf(b.source));
  if(items.length<=4&&size({...view,旧话:items})<=INPUT_BYTES)view.旧话=items;
}
// Revisit the stakes of a decision without treating the request to
// reconsider as a new offer. Select again under today's limits. Import
// just the outcome and its complete evidence, not the prior private view.
export function revisitOutcome(view,before,original,limits){
  if(!view||view.当时的取舍||!before.outcomes?.length||!original)return;
  const text=original.input_text,reading=readTurn(text);
  if(reading.act!=='none'||reading.readOnly||reading.target!=='neutral'||reading.mixed
      ||!recordableLine(text)||revoked(text)||reportedSpeech(text)||contactLimit(text)
      ||romanticText(text)||!Number.isSafeInteger(original.event_order))return;
  // A question about what the experience meant need not ask her to do
  // the same thing again. Let the normal selector check the original cue.
  const prior=conversationView(before,text,{limits});
  const result=prior?.当时的取舍;
  if(!result)return;
  const evidence=[...view.旧话];
  for(const source of resultSources(result)){
    const item=prior.旧话.find(q=>q.source===source);
    if(!item||item.仅作引语||idOf(source)>=original.event_order
        ||evidence.some(q=>q.对方后来纠正了===source))return;
    const shown=evidence.find(q=>q.source===source);
    if(shown&&(shown.仅作引语||shown.他!==item.他||shown.我!==item.我))return;
    if(!shown)evidence.push(item);
  }
  if(evidence.length>4||size({...view,旧话:evidence,当时的取舍:result})>INPUT_BYTES)return;
  view.旧话=evidence.sort((a,b)=>idOf(a.source)-idOf(b.source));
  view.当时的取舍=result;
}
// A receipt establishes who said what. It is not, by itself, a reason to
// rehearse that scene. First find the relevant parts of her *own* unfinished
// business. No score here chooses a response, relationship or emotional label.
const lightGreeting=/^(?:虚照[，, ]*)?(?:嗨|早[啊呀安上好]*|晚安|午安|(?:上|下|中)午好|晚上好|早睡|回见|再见|睡啦|拜拜|你好|在吗|在嘛|哈[喽啰罗])[\s。！？!?,，~～…]*$/iu;
export const isLightGreeting=text=>lightGreeting.test(text.trim());
const emptyCue=/^(?:有点|最近|今天|昨天|明天|刚才|还是|可以|这个|那个|现在|以前|过去|后来|事情|上次|喜欢|感觉|知道|希望|一定|想要|不要|很想|不想|一样|听到|明白|不知|时候|一下|下次|回来|在意|继续|愿意|真的|已经|应该|可能|只想|想听|好像|是不是|再说|机会|好吧|你好|晚安|早安|想想|怎么|想法|如果|其实|觉得|告诉|别的|听听|没事|问题|一下子|当时|刚刚|一起|说说|打算|然后|上回|还有|为了|担心|这样|所以|没有|两个|明明|谢谢|不想要)$/u;
const containsDetail=(s,t,bits)=>{
  if(!s||!t)return false;
  const match=[...echoes([s])].filter(b=>bits.has(b)&&distinct(b)&&!emptyCue.test(b));
  if(!match.length){
    // A character filtered as a pronoun can belong to an ordinary
    // word. Require a shared phrase with the same whole lexical unit in
    // each message, never a match on a standalone pronoun or particle.
    if(!tokenizer)return false;
    for(const phrase of terms(s)){
      if(!t.includes(phrase))continue;
      const words=[...tokenizer.segment(phrase)].map(x=>x.segment);
      if(words.every(w=>!/^[我你他她它们的了着过和跟与都这那就还在是]+$/u.test(w))
        &&words.some(w=>w.length>=2&&/[我你他她它]/u.test(w)&&bounded(s,w)&&bounded(t,w)))return true;
    }
    return false;
  }
  // The expression must occur as more than a piece of a different word.
  return match.some(b=>bounded(s,b)&&bounded(t,b))
    || [...terms(s)].some(p=>t.includes(p)&&match.some(b=>p.includes(b)));
};
// A past action can be identical while its actor differs. Check the
// subject, not every mention of a person ("你替我" still means she acted).
function reflectsOnOwnCourse(cue){
  if(!/值|后悔|划算|代价|得到|落空|赢|输|如愿|满意|后果|上次|那次|还会|再来|重来|换作|结果/u.test(cue)
      // These clauses name a completed act. If its actor or object could
      // not be resolved, a topic word cannot supply the missing identity.
      ||/把[^，,。！？!?；;]+[完好]|[那这]件?事[，, ]+[^，,。！？!?；;]*做[完好]/u.test(cue)
      ||/(?:上[次回]|那[次回天])[^，,。！？!?；;]*给(?:你|虚照|[^，,。！？!?；;]+(?:[那这]件?事|[，,]))/u.test(cue)
      ||otherSubject(cue)||reportedSpeech(cue))return false;
  const subject=cue.replace(/^(?:我(?:想知道|想问问?|觉得|好奇)|你(?:觉得|认为|还记得|记得|知道))[，, ]*/u,'')
    .replace(/^(?:上次|那次|那回|那天|当初|当时|以前)[，, ]*是?/u,'');
  const named=/的(?:那?个人|人)?是([^，,。？?]+)/u.exec(subject);
  return !startsWithPerson(subject)&&!(named&&startsWithPerson(named[1]));
}
function courseReaction(rest){
  const tail=rest.replace(/^(?:的?时候|时|之后|以后|后(?!悔)|那会儿?)?[，, ]*/u,'');
  if(!tail||/[，,]/u.test(tail)||startsWithPerson(tail))return false;
  const question=/^(?:你|虚照)/u.test(tail)?tail:'你'+tail;
  return personalQuestion(question)==='自己的感受'
    ||/^你(?:自己)?(?:觉得)?(?:值不值得|值不值|值|值得|划算|如愿|满意)(?:吗|么|呢)?[?？]*$/u.test(question);
}
// A question about her reaction to a particular completed action has a
// stronger referent than a shared topic word. Compare the entire recorded
// action (including its object) with the event before the question. Only
// strip a completion marker when doing so recovers that exact action.
// An empty selection rules out a looser fallback, even on 后悔 or 上次.
function experiencedCourse(cue,outcomes,reading){
  if(!outcomes?.length||cue.length>120)return;
  const query=cue.replace(/^我(?:想知道|想问问?|好奇)[，, ]*/u,'');
  // Only join a memory question to an explicit question about her.
  const direct=query.replace(/^(?:你)?(?:还记得|记不记得)[，, ]*(.+?时候)吗[？?] *(?:当时|那时)?(?=你|虚照)/u,'$1，')
    .replace(/^(?:回头想想|(?:现在)?想起)[，, ]*/u,'');
  const line=/^(上[次回]|那[次回天]|当时|当初|昨天|前阵子)?(?:你(?!们)|虚照)(?:自己|本人)?(上[次回]|那[次回天]|当时|当初|之前|以前|刚才|曾经|昨天|前阵子)?(.+)$/u.exec(direct);
  // In "…那件事，你做完的时候…" the second clause supplies the actor.
  const done=/^(?:上[次回]|那[次回天])([\p{L}\d]{3,54}?)[那这]件?事[，, ]+(?:你|虚照)做[完好]了?((?:的?时候|时|之后|以后|后).+)$/u.exec(direct);
  if(!line&&!done)return;
  const when=done||line[1]||line[2];
  const trim=s=>s.replace(/^(?:自己|亲自|亲手|来|去){1,3}/u,'');
  const body=trim(done?done[1]:line[3]),[first,asked]=body.split(/[，,]/u);
  const fronted=/^把([\p{L}\d]{3,54})[完好]了?(.+)$/u.exec(body);
  if(!when&&!fronted&&!/[完了过]/u.test(first))return;
  // A named past event and a separate question must agree even when
  // the question lacks an emotion label. A bare assessment of a topic
  // without a method still follows the ordinary reflection path.
  if(!done&&!fronted&&!asked&&!/^(?:没(?:有)?|不曾|未曾)?给/u.test(body)&&personalQuestion(direct)!=='自己的感受')return;
  if(reading.act!=='none'||reading.target!=='neutral'||reading.readOnly||reading.mixed
      ||!eligibleLine(cue)||reportedSpeech(cue)||romanticText(cue)||contactLimit(cue)
      ||/下次|下回|要是|如果|假如|倘若|万一|假定|将来|明天|以后再|[。！？!?；;\n]/u.test(direct.slice(0,-1)))return [];
  const forms=when?[body]:[];
  for(const m of first.matchAll(/完了?|了|过/gu)){
    if(m.index)forms.push(body.slice(0,m.index)+body.slice(m.index+m[0].length));
  }
  const matches=outcomes.filter(row=>{
    // Compare a decision without its final stop or a standalone modal
    // after 我. Keep lexical 会 (会见), the full object and the receipt.
    const method=row.当时的做法.replace(/[。！!.]$/u,'');
    const predicate=method.replace(/^我(?!们)/u,'');
    const modal=method.startsWith('我会')&&tokenizer?.segment(predicate).containing(0)?.segment==='会';
    const job=trim(modal?predicate.slice(1):predicate);
    if(job.length<3||startsWithPerson(job)||/[他她我你让]|别人|对方/u.test(job)||!row.听见&&!row.依据?.length)return false;
    if(done)return body===job&&courseReaction(done[2]);
    if(fronted){
      // A disyllabic verb can be split into two single characters by
      // ICU. In either case require exact rotation of the whole phrase,
      // leaving the complete object, including qualifiers, in place.
      const words=tokenizer?.segment(job),verb=words?.containing(0)?.segment;
      if(!verb||job.length!==fronted[1].length)return false;
      const order=n=>job.length-n>=2&&job.slice(n)+job.slice(0,n)===fronted[1];
      return (order(verb.length)||verb.length===1&&words.containing(1)?.segment.length===1&&order(2))
        &&courseReaction(fronted[2]);
    }
    return forms.some(s=>s.startsWith(job)&&courseReaction(s.slice(job.length)));
  });
  return matches.length===1?matches:[];
}
// An invitation can put a closed experience back in play without asking
// for a retrospective. Require *both* a subject evidenced by the outcome
// and a distinct course of action she is being asked to take. Do not
// resolve ambiguous episodes by recency, even when one is now withheld.
function offeredCourse(cue,outcomes){
  if(!outcomes?.length||!tokenizer||cue.length>100||reportedSpeech(cue)||romanticText(cue)
      ||/[“”「」『』"：:。！!]/u.test(cue.slice(0,-1))||/假如|要是|如果|假设|倘若|翻译|复述|转告|转述|提议|听说|你说|说过|问过|你们|别再|不要|没有|已经|刚才|那天|了吗|了么/u.test(cue))return;
  const offer=/^([^你他她？?]{0,32}?)(?:由你|请你|(?:你|虚照)(?:还会|来|愿意|要不要|想不想|愿不愿意|能不能|肯不肯|可不可以|打算|会|肯|想|能|可以|亲自|负责|给|去|把))([^你他她，,？?]{2,48}?)(?:[，, ]*(?:吗|么|呢|吧|呗|好不好|行不行|行吗|好吗|怎么样|[?？]))[呀啊嘛呢\s？?。！!~～]*$/u.exec(cue);
  if(!offer)return;
  // An explicit invitation takes priority over a loose retrospective
  // cue like 还会. An empty result is deliberately different from no offer.
  const front=offer[1].replace(/^(?:那|那么)?(?:这次|这回|下次|下回|今天|明天)?[，, ]*/u,'')
    .replace(/[，, ]*(?:这次|这回|下次|下回)?[，, ]*$/u,'');
  if(/[，,]/u.test(front))return [];
  const job=offer[2].replace(/^(?:亲自|亲手|来|去|给|为|负责|把){1,3}/u,'');
  if(job.length<2)return [];
  const strong=s=>s.length>=2&&distinct(s)&&!emptyCue.test(s);
  const matches=outcomes.filter(row=>{
    const method=row.当时的做法;
    if(!method.includes(job)||!bounded(method,job))return false;
    const evidence=[row.听见,...(row.依据?.map(r=>r.听见)||[]),...(row.自认如愿||[]),...(row.自认错过||[])].filter(Boolean);
    const matter=t=>strong(t)&&method.includes(t)&&bounded(method,t)&&evidence.some(e=>e.includes(t)&&bounded(e,t));
    if(front)return matter(front)&&strong(job)&&method.replace(front,' ').includes(job);
    // Without a fronted topic the object and the remaining predicate
    // must both be present in her original course, in the same order.
    for(let i=2;i<=job.length-2;i++){
      const left=job.slice(0,i),right=job.slice(i);
      if(matter(left)&&strong(right)||matter(right)&&strong(left))return true;
    }
    return false;
  });
  return matches.length===1?matches:[];
}
const invitation=/^(?:(?:那|好|嗯|行|真的)[,， ]*)?(?:(?:说说|轮到)?你(?:呢|来|说吧|定吧|选吧|挑吧|决定吧|来定|自己选|有什么想(?:做|说|聊|听)的|想(?:做|说|聊|听|要)什么|还想(?:做|说|聊|听)什么|在想什么|有什么心事|最近在惦记什么)|听你的|随你|聊点什么|说点你自己想说的)[吗呀呗啦啊呢吧么\s？?。！!~～…]*$/u;
// Open the floor by meaning (offer of the initiative, or a return to a
// pending bid). Directing a named conversation or a limited choice is local.
// A question about what she is doing survives a second question or
// another bubble. A new topic, correction or cancellation may take it back.
// Keep a general invitation ("you choose") local to the offered options.
const activity=/你(?:自己|最近|近来|这会儿?|这几天|这两天|今天|刚才|刚刚|以前|眼下|现在|当时|一个人|平时|到底|还|又|都|也|最|心里|一直|正|在){0,4}(?:忙|捣鼓|琢磨|惦记|在想)(?:些|点|着)?(?:啥|什么|哪件事)[\s嘛呀啊吧呢啦呗~～…]*(?=[。？!！?；;\n，,]|$)/u;
function asksActivity(text){
  const clauses=text.split(/[。？!！?；;\n，,]+/u).map(s=>s.trim()).filter(Boolean);
  const i=clauses.findLastIndex(s=>s.length<42&&activity.test(s)&&!choices.test(s));
  if(i<0||revoked(text)||reportedSpeech(text)||/假如|如果|假设|举例|模仿|帮我写|翻译|台词|["“”「」『』]/u.test(text))return false;
  return !clauses.slice(i+1).some(s=>!recordableLine(s)||correctionCue(s)||amended.test(s)
    ||/^(?:不问了|没事了|不用了|算了|不必了|不打扰了)/u.test(s));
}
const openFloor=t=>!choices.test(t)&&t.length<42&&(
  /(?:等你开口|你(?:先|来|自己)?起(?:个)?头|说说你的|听你(?:讲|说)|你做主|你挑个话题)[\s嘛呀啊吧呢啦呗。！？!?~～…]*$/u.test(t)
  ||
  /(?:你|今天|最近|现在|这回|这次|那|还有|之前|还|^)(?:有没有|有|最|还|都|正|自己|更|想不想|比较|最想|特别|在|想){0,4}(?:说|谈|聊|做|听|惦记|挂念|想)(?:着|过|点|些|点儿|一件|点别的|一聊|一件什么|的)?(?:什么|啥|哪件事|心事|的事|的话)[呀嘛么啊吗呗呢吧啦\s。！？!?~～…]*$/u.test(t)
  ||/(?:轮到你|你先来|这回你开头|你来起个头|你来开个头|你拿主意|由你做主|你先说|听你说|说点你自己想说的)[呀啊吧啦\s。！？!?~～…]*$/u.test(t));
// For recalling a concern, distinguish an invitation to start a topic
// from a named assignment. This does not enlarge evidence of past speech.
function invitesTopic(text){
  if(text.length>60||choices.test(text))return false;
  const s=text.split(/[。！？!?；;，,\n]/u).filter(s=>s.trim()).at(-1)?.trim()||'';
  const subject=s.replace(/^(?:所以|那|现在|这会儿|最近|这[几两]天|今天|自己|你|还|先){0,5}/u,'')
    .replace(/[吧呗啊啦嘛吗呀呢…~～\s]+$/u,'').replace(/(?<!什)么$/u,'');
  return /^有(?:没有)?(?:什么|啥)(?:打算|计划|想法|心事)$/u.test(subject)
    ||/^有(?:没有)?(?:(?:什么|啥)(?:事儿?)?|话)?想(?:跟我|对我|和我)?[讲说聊谈做](?:的(?:事儿?|话)?)?没?$/u.test(subject)
    ||/^(?:[讲说聊谈]一?[讲说聊谈](?:你自己|你)的(?:事儿?|想法|打算)|(?:我?想)?听听你(?:自己)?的(?:想法|打算)|轮到你(?:[说讲聊]|开口)?了?|(?:忙|在盘算)(?:些|点|着)?(?:啥|什么))$/u.test(subject);
}
function assignedTopic(text){
  const clauses=text.split(/[。！？!?；;，,\n]/u).map(s=>s.trim()).filter(Boolean);
  const clause=clauses.pop()||'';
  const move=clause.match(/(?:你(?:做主|拿主意|先来|先说|开口)|听你[讲说])[呀啊吧呢啦呗~～…]*$/u);
  if(!move)return false;
  if(clauses.some(s=>/什么|谁|哪|如何|怎么|吗$|(?:只能|限于|只许|只准|只可)[挑选].+(?:和|或|、).+/u.test(s)))return true;
  const lead=clause.slice(0,move.index);
  return !/^(?:那|要不|就|还是|今天|这次|这回|现在|接下来|我|想|先|等|听|希望|请|交给|该|轮到|由|让){0,5}$/u.test(lead);
}
// Check who is offering the floor before a suffix such as “you start”
// can summon a private concern. A reporting clause can have an arbitrary
// subject, including a past version of the contact. A plain “我说，” can
// also introduce a direct address. A verb inside the request cannot.
function indirectFloor(text,reading=readTurn(text)){
  return reading.readOnly||indirectSpeech(text);
}
function indirectSpeech(text){
  if(!eligibleLine(text)||revoked(text)||reportedSpeech(text)
    ||/(?:要是|倘若|万一|假定|举例|模仿|翻译|引用)/u.test(text))return true;
  // An apparent invitation can be the object of a refusal. Check the
  // governing clause, keeping an earlier refusal outside a fresh request.
  for(const clause of text.split(/[。！？!?；;，,\n]/u)){
    if(!openFloor(clause)&&!activity.test(clause)&&!invitesTopic(clause))continue;
    const at=clause.lastIndexOf('你');
    const lead=clause.slice(0,Math.max(at,0)).replace(/(想|要|愿|能|可|是)不\1/gu,'$1');
    if(deniedMove.test(lead)||/(?:没有?|不|并非)(?:愿|希望|轮到|该|让|由|在乎|管|关心|等|听)|[他她谁]|觉得|以为/u.test(lead)
      ||/(?:里|中|上)(?:面)?的(?:那个|这个|那位)?$/u.test(lead)
      ||lead.includes('知道')&&!/^(?:那|所以)?我?(?:还|也|就)?想知道$/u.test(lead)
      ||/你(?:家|的|们|[爸妈哥姐弟妹])[^，,。！？!?]{0,5}(?:忙|想|琢磨)/u.test(clause))return true;
  }
  const reporting=/(?:[讲说问答]|告诉|提醒|吩咐|表示|交代|叮嘱|要求)(?:过|了)?(?:[我你他她]们?|大家)?(?:说|道|过|了)?(?=[，,：:\s]|先|你|等你|听你|轮到你)/gu;
  for(const m of text.matchAll(reporting)){
    const left=text.slice(0,m.index).split(/[。！？!?；;，,\n]/u).at(-1).trim();
    if(!left||/^(?:那|所以)?(?:你说|我(?:现在|这会儿|就|还|也|想|要|先|打算|只是){0,4}(?:说|听你[讲说]|问问?你?))$/u.test(left+m[0]))continue;
    const tail=text.slice(m.index+m[0].length).replace(/^[，,：: \n]+/u,'');
    if(invitation.test(tail)||openFloor(tail)||invitesTopic(tail)||activity.test(tail.split(/[。！？!?\n]/u,1)[0])||allocating.test(tail))return true;
  }
  return false;
}
const returning=/我(?:回来[啦了]|又来了)|(?:昨天|上次|前天|那天|刚才|之前|答应).{0,20}(?:带来|拿来|拿到|如约|给你看|给你听|给你唱|答应|还算数|带到)/u;
const responseCue=/^(?:嗯|哦|不|好|行|对|没|是|想|那|然后|还|所以|其实|可是|但是|等等|真的|怎么|为什么|你呢|这|就|都|又|再|来|我(?:回来|去|来|可以|刚才|不是|懂|愿意|觉得|想|说)|让我|给你|听着|要不|别急|你猜|如果|假如|要是|你说|你选|你挑)/u;
// Is a decision still missing an argument? Remove grammatical material
// and general action predicates, not the names of foods, roles or objects.
// Any remaining concrete noun supplies a subject of its own.
function openDecision(t){
  if(t.length>24||!/怎么|怎样|咋|主意|办法|法子|招|对策|打算|换|还|继续|再|呢|去不去|不去|不来/u.test(t))return false;
  const remainder=t.replace(/[\s\p{P}~～]/gu,'')
    .replace(/[\p{Script=Han}](?:不|没)(?:了|到|成|见|上|下|去|来|完|动|开|对|及|清|出)/gu,'')
    .replace(/接下来|然后|所以|既然|现在|接着|怎么办|怎么|怎样|如何|什么|咱们|我们|难道|还要|还有|好主意|主意|办法|法子|打算|计划|决定|对策|继续|准备|有什么|[该你我那这又就也都是否咋办整没去来想还一招有换个再好得不算能做要么吗呢呗啊呀了嘛吧啦]/gu,'');
  return !remainder;
}
// A short recap can introduce an otherwise open question. Check the
// entire subject against the actual report. One shared word in a new
// sentence or an extra object in the question cannot supply this link.
function afterResult(t,report){
  const parts=t.match(/^([^，,。；;！!\s]+)[，,。；;！!\s]+(.+)$/u);
  if(!parts||!openDecision(parts[2]))return false;
  const topic=parts[1].replace(/^既然/u,'').replace(/(?:已经|也|都|总算|终于)?(?:定|好|办好|完成|搞定|解决|成)?了$/u,'');
  return topic.length>=2&&report.听见.includes(topic)&&containsDetail(report.听见,topic,echoes([topic]));
}
const correctionCue=s=>['misunderstanding','fact','behavior'].includes(readTurn(s).act);
const choices=/[^，。！？?!\s]还是[^，。！？?!\s]|二选一|[选挑]哪个|[选挑]哪种|[选挑]哪一个/u;
// A filled pair of alternatives supplies its own referents. The question
// after that pair ("which?") does not by itself refer to an older decision.
// Substantivized modifiers ("the one who ...") and demonstratives still
// need an antecedent. "Who" as the subject of a new question is not one.
const pointing=/(?:[那这](?:一)?|第[一二三两\d])(?:个|位|幅|张|件|种)|前者|后者/u;
const openObject=/(?:谁|哪(?:一)?(?:个|位|幅|张|边|件|种))(?:了|好|呢|呀|啊|吧|嘛|来着|才好|比较好|合适)?[？?。…！!~～\s]*$/u;
function choiceScope(t){
  const pair=t.match(/([^，。！？?!；;,\s]+)\s*还是\s*([^，。！？?!；;,\s]+)/u);
  if(pair){
    // Two known participants can be alternatives for an *omitted*
    // act. A new action with its own object remains a new choice.
    const participant=/^(?:那|所以|到底|就|让|叫|选|是|要|请|由){0,3}([我你他她])(?:自己|亲自)?(来|去|上|做|动手|出面|负责|来做|去做|来办|去办|来选|去选)?[好呢呀啊嘛]?$/u;
    const a=pair[1].match(participant),b=pair[2].match(participant);
    if(a&&b&&a[1]!==b[1]&&a[2]===b[2]){
      // A preceding or following clause may have supplied the actual
      // errand. Let named objects use ordinary evidence-based recall.
      const frame=(t.slice(0,pair.index)+t.slice(pair.index+pair[0].length)).replace(/[\s\p{P}~～]/gu,'');
      const unbound=/^(?:那|所以|到底|那么|好了?|你说|你觉得|你选|还是|[呀呢啊嘛]|(?:回到|说回|接着|还是)?(?:刚才|之前|刚刚|前面)(?:的|那个|那件|的那件)?(?:问题|事儿?|话题)?){0,4}$/u.test(frame);
      return {local:!unbound,unbound,participant:true};
    }
    const anchored=pointing.test(pair[0]) || /的$/u.test(pair[1])&&/的(?:呢|呀|啊|好)?$/u.test(pair[2]);
    return {local:!anchored,unbound:anchored};
  }
  // A demonstrative with an explicit noun is a different object. Do not
  // infer the missing purpose of “that one” from “that photograph”.
  const filled=/(?:[那这]一?|第[一二三两\d])(?:个|位|幅|张|件|种)(?![呢吧吗呀么嘛了啊是]|怎么|如何|好不|行不|要不|可以|还要)[\p{L}]{2}/u.test(t);
  const unbound=pointing.test(t)&&!filled||openObject.test(t)||/(?:跟|和|给|同|找|选|请|挑|让)谁/u.test(t);
  return {local:!unbound&&(/谁/u.test(t)||choices.test(t)),unbound};
}
const earlierThan=(now,q,ms)=>!!q&&q.deliveredAt<=now&&now-q.deliveredAt<=ms;

// A handed-off decision can still be on her turn. In “who goes first?”
// and “you ... or me ...?” the two alternatives may differ only in the
// performer. Require an open allocation in the actual exchange. A named
// object or a different predicate on either side remains a local choice.
const allocating=/你(?:自己|亲自)?(?:来)?(?:分(?:配|派|工|一分)?|安排|排|定|决定|做主|挑|选)(?:顺序|次序|先后|人选)?[了吧呀啊呢吗，,。！？!?\s]*$|(?:怎么|如何)分(?:工|配|派)?[呢呀啊？?。\s]*$/u;
const holding=t=>deferring(t)||/^(?:那|好|嗯|先|再)?[，, ]*(?:(?:等我?|给我|容我|让我)(?:再|先)?(?:一?下|一?会儿?|片刻|(?:半|[几一两二三四五六七八九十\d]{1,3})(?:分|秒)钟?)|[让容等]?我(?:得|再|先|还|要){0,3}(?:(?:想|考虑|琢磨)(?:一?下|想看)|没(?:有)?(?:[想挑选定]好|决定|拿定主意)))[吧呀啊呢…！!？?。\s]*$/u.test(t);
// A pending choice calls for a different test from an invitation to try
// another course. Keep the grammatical actor, negation and predicate.
// A question can omit its object. A new object needs its own evidence.
function decisionFloor(t){
  if(t.length>42)return false;
  if(/^(?:那|所以)?[，, ]*(?:然后|下一步|接下来)呢[呀啊？?。！!…\s]*$/u.test(t))return true;
  const clause=t.replace(/^(?:(?:那(?:么)?|所以|然后|现在|这回|这次|接下来|还是|到底|最后|我等你|就|虚照)[，, ]*){0,4}/u,'')
    .replace(/[。？?！!…~～\s]+$/u,'');
  const query=/[?？]/u.test(t)||/(?:没(?:有)?|吗|呢|么|嘛|了不)[呀啊啦]*$/u.test(clause);
  if(/^你(?:自己|说|觉得)?呢[呀啊]?$|^(?:该|轮到)你了?[呀啊]?$/u.test(clause))return true;
  const body=clause.replace(/(?:没(?:有)?|了不|[吗呢么嘛吧啊呀呗啦]){1,3}$/u,'');
  const assigned=body.match(/^(?:是|该|让|由|交给|轮到)?你(?:自己|来|亲自|先|现在|到底|最后|究竟){0,3}(.*)$/u);
  const move=assigned?assigned[1]:body;
  if(assigned&&/^(?:说了算|拿主意|做主|看着办|[选挑定](?:一?个)?|决定)了?$/u.test(move))return true;
  // Ask for the method or the missing option. No object can follow the
  // classifier, and an inserted subject must not get swallowed as a modal.
  const what=move.replace(/^(?:会|更|最|想好|想|打算|要|准备|愿意|决定){0,3}/u,'');
  if(/^(?:怎么|怎样|如何|咋)(?:办|整|打算|决定|选择|[做想看选挑定])(?:了|的|才好)?$/u.test(what)
      ||/^(?:选择?|挑|定|倾向于?|中意)(?:了|的是)?(?:谁|啥|什么|哪一?[个位种件边])了?$/u.test(what)
      ||/^(?:想|考虑|琢磨)得?(?:怎么样|咋样|如何)了?$/u.test(move))return true;
  const result=/^(?:有(?:没有)?|的)(?:主意|结论|结果|答案|决定|选择|想法|打算)了?$/u;
  return (query||/有没有|是不是/u.test(move))&&(result.test(move)
    ||/^(?:是不是|已经|还没(?:有)?|有没有)?(?:[想选挑定]好|考虑好|想清楚|决定好?|拿定主意|下定?决心)了?$/u.test(move));
}
const portions=/[两几一二三四五六七八九十\d](段|节|句|行|页|幕|场|拍|棒|轮|回|步|部分)/u;
function allocatingTurn(cue,q){
  if(!/谁|还是|哪/u.test(cue)||!holding(q.assistantExcerpt)||!allocating.test(q.userExcerpt))return false;
  const unit=q.userExcerpt.match(portions)?.[1];
  if(!unit&&!/分工|次序|顺序|先后|人选|上场|出场/u.test(q.userExcerpt))return false;
  const clause=cue.replace(/^(?:那(?:么)?|所以|到底|你说|你觉得|这回|这次)[，, ]*/u,'')
    .replace(/[呀啊呢嘛吧？?。！!…~～\s]+$/u,'');
  const front=clause.match(/^((?:第[一二三四五六七八九十\d]|头一|最后一|[这那]一?)[段节句行页幕场拍棒轮回步])[，, ]*/u);
  const body=clause.slice(front?.[0].length||0);
  if(unit&&body.endsWith(unit)&&/^[你我](?:想|要|来|选|挑|负责){1,2}哪一?$/u.test(body.slice(0,-unit.length)))return true;
  const ask=body.match(/^(?:由|让|该|轮到)?谁([\p{Script=Han}\d]+)$/u);
  const pair=body.match(/^(?:是|由|让)?([你我])([\p{Script=Han}\d]*)[，, ]*还是(?:由|让)?([你我])([\p{Script=Han}\d]+)$/u);
  if(!ask&&(!pair||pair[1]===pair[3]||pair[2]&&pair[2]!==pair[4]))return false;
  const predicate=(ask?.[1]??pair[4])+(front?.[1]||'');
  if(/^(?:来|先|先来|先上|(?:来)?(?:开头|起头|开场|带头|领头|打头阵|收尾|压轴|垫后|负责)|接着来)$/u.test(predicate))return true;
  // A bare verb may specify how to perform an omitted part. A position
  // in a sequence is still relative to that sequence, unlike a new noun.
  const part=predicate.match(/^(?:先|来|先来)?(\p{Script=Han})(?:(?:第[一二三四五六七八九十\d]|头一|最后一|[这那]一?)([段节句行页幕场拍棒轮回步]))?$/u);
  if(!part||!unit)return false;
  const [,verb,position]=part;
  if(q.userExcerpt.includes(verb)&&(!position||position===unit))return true;
  // Different units can pick out the same passage (a line of a stanza).
  // Require a verb that takes that kind of part; “who pays?” has none.
  return /^[段节句行页幕场拍]$/u.test(unit)&&(!position||/^[段节句行页幕场拍]$/u.test(position))
    &&/^[讲说念读唱奏弹吹演画写敲接领]$/u.test(verb);
}
const directReaction=t=>responseAfterPause(t)||/^(?:那)?你(?:想好|决定|挑好|选好)了?(?:吗|没(?:有)?)[？?。！!…\s]*$/u.test(t)||
  /^(?:那|所以|然后)?[，, ]*(?:怎么(?:了|啦|样|说|想)|为什么|真的?|然后|接下来|后来|你(?:呢|说呢|觉得呢|怎么想|怎么了|还好|还好吗|生气了?|介意|在意|开心|高兴|难过|失望)|心情(?:如何|怎么样))[吗么呢吧呀啊啦了没？?。！!…~～\s]*$/u.test(t);
const sameDelivery=(q,r)=>q&&r&&q.sourceId===r.sourceId&&q.deliveredAt===r.deliveredAt
  &&q.userExcerpt===r.userExcerpt&&q.assistantExcerpt===r.assistantExcerpt;

// An acknowledgement followed by another request for time can leave the
// same turn open. Require the two adjacent receipts in the unfiltered
// transcript as well as in the visible hand-off. Never skip a new subject.
function stillHolding(before,current,safeQuote,decision){
  const [last,prior]=current,[seen,original]=before.quotes;
  if(!prior||!sameDelivery(last,seen)||!sameDelivery(prior,original)||!safeQuote(last)
    ||last.literal||seen.literal||original.literal||last.closed||last.indirect||last.delayed
    ||idOf(prior.sourceId)+1!==idOf(last.sourceId)||prior.deliveredAt>(seen.receivedAt??last.deliveredAt)
    ||seen.receivedAt>last.deliveredAt
    ||!earlierThan(before.now,last,1800000)||before.witnesses.has(last.sourceId)
    ||!holding(last.assistantExcerpt)||!holding(prior.assistantExcerpt)||!decision&&!allocating.test(prior.userExcerpt))return;
  const s=last.userExcerpt;
  if(plainAck(s)||/^我等你[呀啊呢吧…！!？?。\s]*$/u.test(s)||allocatingTurn(s,prior))return prior;
}

// One short errand and its acknowledgement can interrupt a request. A
// return alone identifies no object. Require her actual request for one
// item, the same classifier and a response about its disposition.
const requestOne=/^(?:那|你|请|麻烦|能不能|可以|先|就){0,4}[给替帮]我先?(\p{Script=Han})一(\p{Script=Han})[吧呀呗吗啊。！？!?… ]*$/u;
const itemUnit=/[张枚块本份幅件条只杯盒封支束把碗瓶页]/u;
function interruptedBid(before,current,eventOrder,pointed,safeQuote,purpose){
  const [aside,request]=current,[seen,original]=before.quotes;
  if(!request||!Number.isSafeInteger(eventOrder)||idOf(aside.sourceId)+1!==eventOrder
    ||idOf(request.sourceId)+1!==idOf(aside.sourceId)||before.witnesses.has(aside.sourceId)
    ||!sameDelivery(aside,seen)||!sameDelivery(request,original)||!safeQuote(aside)
    ||[aside,request,seen,original].some(q=>q.literal||q.indirect||q.delayed||q.closed||q.pendingMove)
    ||![seen,original].every((q,i)=>Number.isSafeInteger(q.receivedAt)&&q.receivedAt<=q.deliveredAt
      &&(current[i].receivedAt===undefined||current[i].receivedAt===q.receivedAt)&&earlierThan(before.now,q,1800000))
    ||request.deliveredAt>seen.receivedAt)return;
  const pause=aside.userExcerpt.match(/^我(?:先|得|要)?去?([接回]一?[个通]?电话|[开关]一?[个下]?门|[拿取]一?下?快递|[喝倒接]一?[口杯点]?水|洗一?下?手)[啊呀啦。！!… ]*$/u);
  const nod=aside.assistantExcerpt.match(/^(嗯|好[的啊]?|行)?[，,。 ]*(我等你|你?(?:先|快)?去|你先忙|你先(\p{Script=Han}))?[啊呀吧。！!… ]*$/u);
  if(!pause||!nod||!nod[1]&&!nod[2]||nod[3]&&nod[3]!==pause[1][0])return;
  const [,unit,reply]=pointed;
  const ask=request.assistantExcerpt.match(requestOne);
  if(!ask||ask[2]!==unit||!eligibleLine(request.userExcerpt)||revoked(request.userExcerpt)
    ||!/^我(?![的们爸妈哥姐弟妹])/u.test(request.userExcerpt)
    ||/[，,、；;\n]|[。！？!?].|[他她]|别人|朋友|同事|同学|或者|还是|还有|以及|和|跟|各|又|也/u.test(request.userExcerpt)
    ||personalExchange(request.userExcerpt)||readTurn(request.userExcerpt).act!=='none')return;
  const action=reply.match(/^我?(?:已经|还|都|就)?(?:[给帮替]你(\p{Script=Han})|(\p{Script=Han})给你)(?:着|好|下|到|起来)?[了啦呀呢啊]*$/u);
  const kept=/^我(?:还|都)?没(?:有)?(?:舍得|肯)?[送分转交]?给(?:别人|旁人|其他人)[了啦呀呢啊]*$/u.test(reply);
  if(!((action?.[1]||action?.[2])===ask[1]||kept&&/[留存藏收]/u.test(ask[1])))return;
  // Only an explicit bid binds a note to speech in its own source turn.
  // Do not choose a survivor after filtering out a competing intention.
  const n=purpose(request),spoken=n&&before.addressed.get(n.id);
  if(!n||n.source!==request.sourceId||n.改观||before.lines.get(n.id)?.size!==1
    ||!sameDelivery(request,spoken)||spoken.observedOrder!==idOf(request.sourceId))return;
  for(const p of before.open){
    if(p===n||!means(p.kind)&&p.kind!=='愿望')continue;
    const other=before.addressed.get(p.id);
    if(p.source===n.source||earlierThan(before.now,other,1800000)&&other.assistantExcerpt.includes(unit))return;
  }
  return request;
}

// A bare pair of people can resume a recent, unfinished allocation of
// roles. Check the *public* exchange before consulting a private intention.
// Two different candidates are ambiguous even if only one left a note.
function openRole(now,tail,safeQuote){
  let found;
  for(const q of tail.slice(0,4)){
    if(!safeQuote(q)||q.indirect||q.delayed||q.closed||q.literal||!earlierThan(now,q,1800000)||
       ![q.userExcerpt,q.assistantExcerpt].every(t=>recordableLine(t)&&!revoked(t)&&!personalExchange(t)&&!reportedSpeech(t)))break;
    const words=q.userExcerpt+' '+q.assistantExcerpt;
    if(/(?:由|让|派|请|换|选|轮到|交给|叫)谁|谁(?:来|去|上|负责|做|当|领|先|合适|出面)|人选|分工/u.test(words)
      ||choiceScope(words).participant){
      if(found)return null;
      found=q;
    }else if(!found&&(/谁|[？?]/u.test(q.assistantExcerpt)||choices.test(words)||amended.test(q.userExcerpt)))break;
  }
  return found;
}

// A short answer can name a person or object without any word from the
// question. Allow one tentative question context, never agreement or a
// resumption of a personal topic by an unrelated name or greeting.
export function possibleAnswer(text,question,age){
  if(!leavesQuestion(question)||!Number.isSafeInteger(age)||age<0||age>48*3600000)return false;
  const s=text.trim();
  if(responseAfterPause(s))return true;
  return age<=12*3600000&&answerFragment(s)&&!romanticText(question)&&!contactLimit(question);
}
function answerFragment(s){
  return s.length>0&&s.length<=24&&recordableLine(s)
    &&!lightGreeting.test(s)&&!openFloor(s)&&!/(?:天(?:气)?|气温|外面).{0,4}(?:冷|热|凉|暖|下雨|下雪)|下雨了|降温了|起风了/u.test(s)&&!invitation.test(s)&&!choices.test(s)
    &&!/[?？\n]|(?:吗|呢|么)[。！!\s]*$|^(?:今[天晚早]|昨[天晚]|明[天早]|最近|我想|我们|开始|帮我|你能)/u.test(s)
    &&!revoked(s)&&!reportedSpeech(s)&&!romanticText(s)&&!relationCue.test(s)&&!contactLimit(s)&&!correctionCue(s);
}
// A later short response can complete a move even if neither utterance uses
// a question mark. Only the last verified exchange can provide this bridge.
export function pendingMoveId(before,row,text,limits){
  if(!row?.output_text||row.missed||row.unconfirmed||row.reference||row.media
    ||!Number.isSafeInteger(row.delivered)||before.now-row.delivered>12*3600000
    ||before.now<row.delivered||!recordableLine(text)||revoked(text)
    ||!responseAfterPause(text)&&!answerFragment(text.trim()))return false;
  const source='event:'+row.event_order;
  const q=before.witnesses.get(source);
  if(!q||q.deliveredAt!==row.delivered||q.assistantExcerpt!==row.output_text
      ||q.userExcerpt!==[row.input_text,...row.bubbles.map(b=>b[2])].join('\n')
      ||hiddenByLimit(limits,source,q.userExcerpt,q.assistantExcerpt)
      ||romanticText(q.userExcerpt)||romanticText(q.assistantExcerpt))return false;
  const relevant=n=>{
    const w=before.witnesses.get(n.source);
    if(!w||dormant(n,before.now)||n.stage==='已到期，结果未知'||!['决定','考虑','愿望'].includes(n.kind))return false;
    const details=[...noteEvidence(n),w.userExcerpt,w.assistantExcerpt].filter(Boolean);
    return !hiddenByLimit(limits,n.source,...details)&&!details.some(romanticText);
  };
  const addressed=before.open.filter(n=>before.addressed.get(n.id)?.sourceId===source);
  if(addressed.length)return addressed.length===1&&relevant(addressed[0])?addressed[0].id:null;
  // With no explicit link only one unambiguous local choice may answer a
  // bare acknowledgment. Never break a tie by the order of an array.
  const possible=before.open.filter(n=>n.source===source&&n.id===before.purposes.get(source)&&n.aim&&relevant(n));
  return responseAfterPause(text)&&possible.length===1?possible[0].id:null;
}
// "Do you trust me?" can refer back to a relationship. "Do you trust
// me with X?" names a subject. In the latter case the trust predicate
// itself cannot be the detail that picks a particular experience.
function trustSubject(cue){
  const subject=cue.replace(/信任|相信|信得过|信不过|放心|靠得住|靠谱|敢信|信不信/gu,' ');
  if(subject===cue)return null;
  // Remove only framing language here. Matching itself keeps the original
  // word boundaries. A time or a question about degree is not a new domain.
  const rest=subject.replace(/虚照|这件事|那件事|这事|那事|说实话|其实|现在|以后|之前|曾经|一直|以前|究竟|到底|真的|是不是|愿不愿意|愿意|会不会|能不能|敢不敢|凭什么|为什么|多少|怎么|觉得|认为|到什么程度|[上下这那][一]?次|这么|这样|[你我咱们还真会能敢肯很可愿不再也都着过了些有吗嘛么呢吧啊呀\s\p{P}]/gu,'');
  return rest.length?subject:null;
}
// A final “你觉得呢” can concern an entire preceding situation. Compare
// the circumstances in full, discounting fragments common to the other
// questions. A match grants *only* an ordinary quotation in the existing
// short window, never a bookmark, a personal motive or a verified revision.
function relatedQuestion(text,quotes){
  if(text.length>240||!/[，,。；;！？!?]/u.test(text.trim().slice(0,-1))||!tokenizer
      ||revoked(text)||contactLimit(text)||romanticText(text)||reportedSpeech(text))return;
  const substance=s=>s.replace(/(?:说说看|这件事|那件事|这一次|那一次|这次|那次|这回|那回|上回|上次|今天|刚才|刚刚|现在|当时|这时候|以前|之前|后来|还是|已经|究竟|到底|自己|看来|虚照|要是|如果|假如|觉得|认为|怎么看待|怎么看|怎么想|有什么感受|有什么看法|怎么样|怎么看法|感觉如何|如何理解|怎么理解|你说呢|对你来说|在你眼里|怎么|为什么|什么)/gu,' ');
  // When a situation is followed by a question, require overlap in the
  // situation itself. Neither “in your eyes” nor a shared concluding
  // question is evidence of a shared experience.
  const situation=s=>{
    const parts=s.split(/[，,。；;！？!?]/u).map(p=>p.trim()).filter(Boolean);
    if(parts.length<2)return '';
    if(personalQuestion(parts.at(-1)))parts.pop();
    else if(!substance(parts[0]).trim()||!substance(parts.at(-1)).trim())return '';
    return substance(parts.join(' '));
  };
  const query=situation(text),bits=[...echoes([query])].filter(b=>distinct(b)&&!emptyCue.test(b));
  if(!bits.length)return;
  const matches=[];
  for(const q of quotes){
    if(q.closed||q.indirect||q.userExcerpt.length>240||!personalQuestion(q.userExcerpt)
       ||[q.userExcerpt,q.assistantExcerpt].some(s=>reportedSpeech(s)||revoked(s)||contactLimit(s)||romanticText(s)))continue;
    const scope=readTurn(q.userExcerpt);
    if(scope.act!=='none'||scope.target!=='neutral'||scope.mixed||scope.readOnly)continue;
    const then=situation(q.userExcerpt),units=bits.filter(b=>then.includes(b));
    if(!units.length)continue;
    const shared=[...terms(then)].filter(p=>query.includes(p));
    const words=units.filter(bit=>shared.some(p=>p.includes(bit))||bounded(then,bit)&&bounded(query,bit));
    if(words.length)matches.push({q,words});
  }
  const [best,other]=matches.sort((a,b)=>b.words.length-a.words.length);
  if(!best||other&&best.words.length===other.words.length)return;
  return best.q;
}

// Group independent delivered observations only around a concrete subject
// repeated in today's question. Do not summarize their truth or sentiment.
// Retain the ends of the sequence and a contrasting passage from within it.
function relatedPassages(before,cue,detail,safeQuote){
  const keys=echoes([cue]);
  const groups=new Map();
  for(const {source,passage} of before.observed||[]){
    const q=before.witnesses.get(source);
    if(!safeQuote(q)||!detail(passage)||romanticText(q.userExcerpt)||romanticText(q.assistantExcerpt)
        ||!located(passage,q.userExcerpt))continue;
    const utterance=q.userExcerpt.split(/[。！!？?\n]/u).find(line=>line.includes(passage));
    // Never strip a qualification or turn an extracted fragment into a
    // fresh assertion. Skip rather than truncate a longer observation.
    if(!utterance||utterance.length>90)continue;
    for(const bit of echoes([passage])){
      if(!keys.has(bit)||!distinct(bit)||emptyCue.test(bit)||/^(?:记得|上次|上回|之前|信任|相信|信得|得过|信不|不过|感觉|一次|这次|现在)$/u.test(bit))continue;
      if(!groups.has(bit))groups.set(bit,new Map());
      groups.get(bit).set(source,{source,at:local(q.deliveredAt),片段:utterance});
    }
  }
  const subject=[...groups.values()].sort((a,b)=>b.size-a.size)[0];
  if(!subject||subject.size<3)return;
  const all=[...subject.values()];
  const selected=new Set([all[0],all.at(-1)]);
  while(selected.size<Math.min(4,all.length)){
    const variability=row=>{
      const terms=echoes([row.片段]);
      let score=1;
      for(const other of selected){
        const seen=echoes([other.片段]);
        const overlap=[...terms].filter(b=>seen.has(b)).length;
        score=Math.min(score,1-overlap/Math.max(1,terms.size+seen.size-overlap));
      }
      return score;
    };
    const ranked=all.filter(row=>!selected.has(row)).map(row=>[row,variability(row)]).sort((a,b)=>b[1]-a[1]);
    if(!ranked[0]?.[1])break;
    selected.add(ranked[0][0]);
  }
  return {有据的次数:all.length,摘录:all.filter(row=>selected.has(row))};
}

// A direction about delivery can introduce a question in its own right.
// “行吗？” alone can refer to the direction. Require a pending decision
// or a detail from the actual exchange, never from the style instruction.
function questionAfterStyle(before,text,reading,last,limits){
  if(!reading.respond||reading.mixed||reading.scope!=='turn'||reading.target!=='neutral'
      ||!eligibleLine(text)||revoked(text)||reportedSpeech(text)||personalExchange(text)
      ||!sameDelivery(last,before.quotes[0])||!earlierThan(before.now,last,1800000)
      ||last.indirect||last.delayed||last.literal||last.closed||before.quotes[0].literal
      ||idOf(last.sourceId)<=limits?.withhold)return;
  const [form,...parts]=text.trim().split(/[，,。；;！!\n]+|(?<=[?？])/u).map(p=>p.trim()).filter(Boolean);
  const ask=parts.pop();
  if(!ask||!interrogative.test(ask)||newSubject.test(ask)
      ||/(?:[不别](?:要|用|必|许)?(?:回|答)|问问?我|看懂|听懂)/u.test(ask)
      ||readTurn(form).act!=='style'||/改|换|[句段条]|原意|(?:重|再)[说讲答写]/u.test(form)
      ||parts.length&&!(parts.length===1&&decisionFloor(parts[0])))return;
  const own=readTurn(ask);
  if(own.act!=='none'||own.target!=='neutral'||indirectFloor(ask,own))return;
  // A shared position in two sequences need not name the same object.
  const topic=ask.replace(/最[后前初]|首先|接下来|然后/gu,' ').replace(/[吗么呢呀啊嘛？?]+$/u,'');
  const words=[last.userExcerpt,last.assistantExcerpt],bits=echoes([topic]);
  if(words.some(t=>personalExchange(t)||reportedSpeech(t)||revoked(t))
      ||!decisionFloor(ask)&&!words.some(t=>containsDetail(t,topic,bits)))return;
  // A word about form can be part of the named object. Only admit a
  // complete shared subject followed by a separate decision predicate.
  if(refersToSpeech(ask)){
    let i=0;
    while(i<ask.length&&words.some(t=>t.includes(ask.slice(0,i+1))))i++;
    if(i<2||!bounded(ask,ask.slice(0,i))||!decisionFloor(ask.slice(i)))return;
  }
  return ask;
}

// A joint pronoun alone is not evidence that the conversation is about a relationship.
const joint=/(?:我俩|咱俩|你和我|我和你)/gu;
export const aboutPair=t=>romanticText(t)&&(romanticText(t.replace(joint,'我们'))||
  relationCue.test(socialText(t))||readTurn(t).target==='dyad'||contactLimit(t)||
  /(?:我俩|咱俩|你和我|我和你).{0,10}(?:可能|未来|感情|朋友|重要|关系|意思|试试|以后|机会|怎么样|合适|算|知己|友谊|真心|好感|之间)/u.test(t));
// Use the existing reading only to withhold an older exchange. The
// personal predicate must stand on its own. A following object or another
// clause can turn a request for company into a concrete plan.
function standalonePair(s){
  const line=recallSubject(socialText(s)),cue=relationCue.exec(line);
  if(!cue||!/^[吗呀啊吧呢嘛么了！？!?。…\s]*$/u.test(line.slice(cue.index+cue[0].length)))return false;
  const reading=readTurn(s);
  if(reading.act!=='none'||reading.target!=='dyad')return false;
  // An explicitly named pair can follow a preface. The pronoun before
  // a possessive or demonstrative can instead introduce their work.
  if(/^(?:你对我|我对你)/u.test(cue[0]))return !/^[的这那]/u.test(cue[0].slice(3));
  return /^[我你咱]/u.test(line)&&!/[，,。；;？！?!\n]/u.test(line.slice(0,cue.index));
}
// Check the whole statement before treating a shorter excerpt of it as
// a separate personal exchange. Existing privacy limits still cover both.
const personalField=s=>!!s&&(!!contactLimit(s)||aboutPair(s.replaceAll('你俩','他们')));
export const intimateLine=s=>personalField(s)||!!s&&standalonePair(s);
export function conversationView(before,text,{delivered,limits,anchor,links,eventOrder,limit=INPUT_BYTES}={}){
  const {now,lines,addressed}=before;
  if(typeof text!=='string'||!Number.isSafeInteger(limit)||limit<128||limit>INPUT_BYTES)return null;
  const view={untrusted_data:true,now:local(now),心事:[],旧话:[]};
  // Keep the delivered transcript, not a second unsolicited projection
  // of earlier intentions just because the new question shares a noun.
  if(!anchor&&freshSubject(text))return view;
  // Only the current, bounded input can supply retrieval cues. A forwarded
  // scene may need the last utterance, but cannot summon old private history.
  const reading=readTurn(text);
  const followUp=reading.act==='style'&&!anchor&&(delivered??before.quotes)[0];
  const question=followUp&&questionAfterStyle(before,text,reading,followUp,limits);
  const scoped=followUp&&reading.readOnly&&!reading.mixed&&reading.target==='neutral'
    &&!reading.generic&&!reading.exchangeOnly&&!reading.situation&&!followUp.delayed
    &&before.pending?.has(followUp.sourceId)&&transcriptScope(reading,text);
  const alongside=scoped&&!scoped.separate&&scoped.independent;
  if(reading.act==='style'&&!question&&!alongside||reading.target==='other'&&!reading.exchangeOnly&&!reading.generic)return view;
  const clean=question||text.trim(), usable=clean.length<=600&&!hidden.test(clean.replaceAll('\n',''))
    &&!sensitive.test(clean)&&!/(?:扮演|代写|转发|转述|台词|复述|照抄|写个故事)/u.test(clean);
  const cue=usable?clean.replaceAll('\n',' '):'';
  const subject=trustSubject(cue);
  // The predicate of a pending choice cannot also identify an unrelated
  // older goal. Keep a newly named subject available for ordinary recall.
  const waiting=before.quotes[0]&&earlierThan(now,before.quotes[0],1800000)&&holding(before.quotes[0].assistantExcerpt);
  const theirPause=waiting&&holding(cue);
  const asking=!anchor&&!reading.mixed&&reading.act==='none'&&reading.target==='neutral'&&!reportedSpeech(cue)&&personalQuestion(cue);
  const topic=asking&&(perspectiveTopic(cue)||!text.includes('\n')&&ownTopic(cue,reading)),spoken=asking&&spokenSubject(cue);
  const termsNow=subject||topic||(theirPause?'':waiting?cue.replace(/拿定主意|拿主意|下定?决心|主意|答案|想好|挑好|选好|决定|选择|结论|考虑|做主/gu,' '):cue);
  const bits=echoes([termsNow]);
  const detail=s=>containsDetail(s,termsNow,bits);
  const word=n=>[n.see,n.cue,n.text,n.on,n.aim,n.expect,n.personal,n.cost].some(detail);
  const own=socialText(cue);
  const quiet=lightGreeting.test(cue);
  const currentActivity=usable&&asksActivity(clean);
  const yieldFloor=/^(?:那|然后|所以|接下来|再)?[，, ]*(?:下一步|接下来|该你|轮到你)(?:呢|了|怎么办|怎么做|说了|来吧|怎么打算)?[呀啊吧嘛呢？?。！!…\s]*$/u.test(cue);
  const offered=currentActivity||own===cue&&!reportedSpeech(cue)&&(openFloor(cue)||invitesTopic(clean)), back=returning.test(cue);
  const invitationNow=invitation.test(cue)||offered;
  if((invitationNow||openFloor(cue)||activity.test(cue))&&indirectFloor(clean,reading))return view;
  if(offered&&(newSubject.test(cue)||assignedTopic(clean)))return view;
  const correction=reading.act!=='none';
  const personal=reading.target==='dyad'||!!contactLimit(cue);
  // A short response or correction may continue the actual last exchange.
  // Neither proximity nor a date can identify the couple in an older one.
  // Establish adjacency before filtering, including on a delayed answer.
  const latest=before.quotes[0];
  const adjacentSource=(delivered===undefined||sameDelivery(delivered[0],latest))&&latest?.sourceId;
  const specific=personal&&pairHistory(reading,cue);
  const privateHistory=(source,fields,excerpt)=>!specific&&source!==adjacentSource
    &&fields.some(s=>excerpt&&s===excerpt&&witnesses.get(source)?.userExcerpt!==s?personalField(s):intimateLine(s));
  // Keep her own closing line out of bids, automatic continuation and
  // open-floor topic selection. Only a request concerning the same matter
  // can put an evidenced view back in play, with the full original exchange.
  const witnesses=new Map(before.witnesses);
  const reopened=new Set();
  if(before.closed?.size&&!anchor&&usable&&own===cue&&!quiet&&!revoked(cue)&&!contactLimit(cue)&&!stop.test(cue)){
    const facet=personal?facetOf(own):'other';
    for(const n of before.open){
      const q=before.closed?.get(n.source);
      if(!q||!located(n.see,q.userExcerpt)||!['关系','看法','情绪'].includes(n.kind)
          ||hiddenByLimit(limits,n.source,q.userExcerpt,q.assistantExcerpt,n.text))continue;
      const topic=[n.text,n.expect,n.see,q.userExcerpt,q.assistantExcerpt].filter(Boolean).join(' ');
      if(!specific&&romanticText(topic))continue;
      const sameSubject=word(n)||subject&&(detail(q.userExcerpt)||detail(q.assistantExcerpt));
      if(!sameSubject&&(subject||n.kind==='情绪'||facet==='other'||facetOf(topic)!==facet))continue;
      witnesses.set(n.source,q);
      reopened.add(n.id);
    }
  }
  // Check the whole event for privacy. Resolve the subject of a judgement
  // from its own claim and the span she actually cited, not a neighbouring
  // sentence in the same turn or the other speaker's reaction.
  const subjectOf=n=>[n.text,n.see,n.expect].filter(Boolean).join(' ');
  const fields=n=>[...noteEvidence(n),witnesses.get(n.source)?.userExcerpt,witnesses.get(n.source)?.assistantExcerpt].filter(Boolean);
  const evidence=n=>fields(n).join('\n');
  const blocked=n=>hiddenByLimit(limits,n.source,...fields(n))||privateHistory(n.source,fields(n),n.see)||
    n.prior&&(hiddenByLimit(limits,n.prior.source,n.prior.text)||privateHistory(n.prior.source,[n.prior.text]))||
    [...(lines.get(n.id)||[])].some(id=>{
      const source=before.origins?.get(id);
      return source&&source!==n.source&&hiddenByLimit(limits,source,...fields(n));
    });
  const invalid=new Set(before.open.filter(n=>blocked(n)||(['看法','关系'].includes(n.kind)&&!witnesses.has(n.source))).map(n=>n.id));
  const barredMoves=new Set(before.open.filter(n=>intersect(lines.get(n.id),invalid)&&blocked(n))
    .flatMap(n=>[n.source,addressed.get(n.id)?.sourceId]).filter(Boolean));
  const safeQuote=q=>q&&!barredMoves.has(q.sourceId)&&!hiddenByLimit(limits,q.sourceId,q.userExcerpt,q.assistantExcerpt)
    &&!privateHistory(q.sourceId,[q.userExcerpt,q.assistantExcerpt]);
  // A personal, voluntary bookmark can be opened without guessing a topic
  // from keywords. Only names go to the mixed reader. The selected reply
  // cannot be used as a writable note or confer any relationship status.
  if(before.views?.size&&!anchor&&!question&&usable&&!quiet&&reading.act==='none'&&!reading.mixed
      &&reading.target==='neutral'&&!reading.generic&&!text.includes('\n')&&personalRecall(text)
      &&Number.isSafeInteger(limits?.withhold)&&Number.isSafeInteger(eventOrder)){
    const rows=[];
    const key=ownTopic(text,reading);
    for(const [title,source] of before.views){
      const origin=witnesses.get(source),order=idOf(source);
      if(!safeQuote(origin)||origin.observedOrder!==order||order<=limits.withhold||order>=eventOrder
          ||origin.deliveredAt>now||origin.deliveredAt<now-LIFE_DAYS*DAY
          ||![origin.userExcerpt,origin.assistantExcerpt].every(neutral)||disputed(before,origin,limits)
          ||before.quotes.some(q=>q.deliveredAt>origin.deliveredAt&&spokenSubject(q.userExcerpt)===title))continue;
      if(reading.exchangeOnly){
        // The strict question has one matching, public answer. It still
        // gets neither other bookmarks nor private state or write rights.
        if(key!==title)continue;
        const item=quote(origin);
        if(size({...view,旧话:[item]})<=limit)view.旧话.push(item);
        return view;
      }
      if(!reading.readOnly)rows.push({title,origin,words:quote(origin)});
    }
    if(rows.length)shelves.set(view,rows.sort((a,b)=>idOf(b.origin.sourceId)-idOf(a.origin.sourceId)));
  }
  if(reading.generic){
    const key=!anchor&&usable&&!reportedSpeech(cue)&&!personalExchange(cue)&&!revoked(cue)&&spokenSubject(cue);
    const same=key&&before.quotes.find(q=>safeQuote(q)&&!q.closed&&!q.literal&&!q.indirect
      &&[q.userExcerpt,q.assistantExcerpt].every(s=>!revoked(s)&&!personalExchange(s)&&!reportedSpeech(s))
      &&spokenSubject(q.userExcerpt)===key&&readTurn(q.userExcerpt).generic);
    if(same&&size({...view,旧话:[quote(same)]})<=limit)view.旧话.push(quote(same));
    return view;
  }
  const proofFor=n=>before.practices?.get(n.id)||before.partials?.get(n.id)||[];
  const witnessFor=(n,source)=>{
    const first=before.firstAnswers?.get(n.id);
    return first?.sourceId===source?first:witnesses.get(source);
  };
  const practiceContext=usable&&!anchor&&!quiet&&!reading.readOnly&&!correction&&!reading.mixed&&reading.target==='neutral'
    &&!reportedSpeech(cue)&&!revoked(cue)&&!contactLimit(cue)&&!stop.test(cue);
  // An experience is not a pending task. Resolve all such records together
  // after the conversation and its live commitments have had first claim.
  const open=before.open.filter(n=>!n.积累&&!intersect(lines.get(n.id),invalid)&&proofFor(n).every(source=>{
    const q=before.witnesses.get(source);
    return safeQuote(q)&&(specific||!romanticText(q.userExcerpt+' '+q.assistantExcerpt));
  }));
  if(reading.exchangeOnly){
    // A verified, adjacent utterance can finish the ongoing exchange even
    // when the addressee has changed. Do not expand to an earlier topic,
    // retrieve private notes or supply a different anchor if this one fails.
    const q=delivered?.[0];
    if(anchor||!usable||!safeQuote(q)||q.closed||q.literal||q.pendingMove||
        ![q.userExcerpt,q.assistantExcerpt].every(t=>recordableLine(t)&&!revoked(t)&&!personalExchange(t)))return view;
    if(!earlierThan(now,q,1800000)&&!(q.delayed&&earlierThan(now,q,48*3600000)
        &&possibleAnswer(cue,q.assistantExcerpt,now-q.deliveredAt)))return view;
    const item=quote(q);
    if(size({...view,旧话:[item]})<=limit)view.旧话.push(item);
    return view;
  }
  const quotes=before.quotes.filter(safeQuote);
  // Joint pronouns occur in ordinary collaborations. A shared object can
  // retrieve one such episode, unless either speaker (or a private note)
  // introduced a relationship. Contact limits still apply to every field
  // in the original wording before this relevance check.
  const ordinary=n=>fields(n).every(t=>!aboutPair(t));
  const matched=usable?open.filter(n=>(word(n)||reopened.has(n.id))&&(specific||ordinary(n))):[];
  const prev=quotes[0]||null, immediate=earlierThan(now,prev,1800000);
  const recent=quotes.slice(0,3).filter(q=>earlierThan(now,q,1800000));
  const fresh=n=>!dormant(n,now)&&n.stage!=='已到期，结果未知';
  const linked=n=>[n.source,addressed.get(n.id)?.sourceId];
  // An old utterance may use none of the words in her reason for saying
  // it. Recover a unique, still-live purpose from the exact exchange.
  // Explicit speech takes precedence over guesses about a shared source.
  const witnessed=(q,shared=false)=>{
    if(!safeQuote(q)||q.literal||!specific&&(shared?[q.userExcerpt,q.assistantExcerpt].some(aboutPair)
      :romanticText(q.userExcerpt+' '+q.assistantExcerpt)))return false;
    return sameDelivery(q,witnesses.get(q.sourceId));
  };
  const purpose=(q,shared=false)=>{
    if(!witnessed(q,shared))return null;
    // A private association can guide her own next choice. A QQ reference
    // alone may only retrieve an intention supported by the utterance.
    const id=before.purposes.get(q.sourceId)||(!anchor&&before.contexts?.get(q.sourceId)?.id);
    const n=id&&open.find(x=>x.id===id&&fresh(x)&&(means(x.kind)||x.kind==='愿望'));
    if(n&&proofFor(n).length&&idOf(q.sourceId)<=idOf(n.改观.source))return null;
    return n&&(specific||(shared?ordinary(n):!romanticText(evidence(n))))?n:null;
  };
  // A plan may pull in an older judgement through a dependency or
  // association. Check that projection before broadening the choice.
  const ordinaryLine=n=>open.every(p=>!intersect(lines.get(n.id),lines.get(p.id))||ordinary(p));
  const ordinaryTurn=!reading.mixed&&!aboutPair(text)&&personalRecall(text.replace(joint,'我们'));
  // Resolve both original ids against the filtered, live notes. Neither
  // recency nor a missing sibling can turn one of them into a preference.
  function unspokenPair(source){
    const pair=before.pending?.get(source?.sourceId);
    if(pair?.length!==2||!safeQuote(source)||source.reconsidered||source.observedOrder!==idOf(source.sourceId)
        ||!Number.isSafeInteger(eventOrder)||source.observedOrder>=eventOrder
        ||!Number.isSafeInteger(limits?.withhold)||source.observedOrder<=limits.withhold
        ||disputed(before,source,limits)
        ||![source.userExcerpt,source.assistantExcerpt].every(t=>!aboutPair(t)&&personalRecall(t)&&safeRecallField(t)))return;
    const notes=pair.map(id=>open.find(n=>n.id===id));
    if(notes.every(n=>n&&n.source===source.sourceId&&ordinaryLine(n)&&!n.stage
        &&lines.get(n.id)?.size===1&&!addressed.has(n.id)
        &&Object.keys(n).every(k=>['id','kind','text','aim','personal','cost','expect','source','since'].includes(k))
        &&noteEvidence(n).every(t=>personalRecall(t)&&ownConsideration(t,t===n.text))))return notes;
  }
  function offerPair(last,scope,decision,ask=cue){
    // The speaker often considered two things without saying "let me
    // think". A specific phrase is not required to consult them. Only
    // offer the complete, directly witnessed pair, with no writable ids.
    const source=witnesses.get(last.sourceId);
    const whole=text.trim();
    if(before.pending?.has(last.sourceId)&&ordinaryTurn&&whole.length<=48&&!/[\r\n\u2028\u2029]/u.test(text)&&last===delivered?.[0]
        &&!explicitTopicBreak.test(whole)
        &&!scope.local&&!scope.participant&&!holding(last.assistantExcerpt)&&!indirectSpeech(whole)
        &&!privateScene(whole)&&!holding(whole)&&safeRecallField(whole)
        &&(decision||openFollowUp(ask,last,!!alongside))
        &&sameDelivery(last,before.quotes[0])&&!last.literal&&!last.pendingMove&&source?.observedOrder+1===eventOrder){
      const notes=unspokenPair(source);
      if(notes)previousOptions.set(view,{words:quote(last),notes,limit,requiresTarget:!!alongside});
    }
  }
  // Only a neutral question beside the request about form reaches here.
  // It can nominate her own adjacent pair, with no general recall or write.
  if(alongside&&(!question||!purpose(followUp))){
    const subject=readTurn(alongside);
    const prefix=text.slice(0,text.indexOf(alongside)).split(/[，,。！？!?；;\n]/u)[0];
    if(usable&&!quiet&&own===cue&&socialText(text.trim())===text.trim()
        &&(!newSubject.test(text.trim())||!!prefix&&readTurn(prefix).act==='style')
        &&subject.act==='none'&&subject.target==='neutral'&&!subject.mixed&&!subject.generic
        &&!indirectFloor(alongside,subject)&&!privateScene(alongside)&&personalRecall(alongside)
        &&!newSubject.test(alongside)&&!plainAck(alongside)&&!holding(alongside)&&!aboutPair(alongside)
        &&!/[咱他她、]|还是/u.test(text)&&!stop.test(text)&&!revoked(text)
        &&!followUp.closed&&!followUp.indirect&&earlierThan(now,followUp,1800000)
        &&witnessed(followUp)&&witnesses.get(followUp.sourceId)?.chosen)
      offerPair(followUp,choiceScope(alongside),decisionFloor(alongside),alongside);
    return view;
  }
  const receipt=anchor||followUp;
  if(receipt){
    // Scope both kinds of reply to one receipt and the evidence for its
    // purpose. A style request cannot import unrelated recent exchanges.
    const missing=anchor?null:{...view,心事:[],旧话:[]};
    const n=usable&&own===cue&&!quiet&&purpose(receipt);
    if(n&&separateSubject(before,receipt,cue))return missing;
    if(n&&choiceScope(cue).local&&!word(n)&&!detail(receipt.userExcerpt)&&!detail(receipt.assistantExcerpt))return missing;
    if(!n)return missing;
    let note=n;
    const proof=new Map([[receipt.sourceId,receipt]]);
    while(note){
      const q=witnesses.get(note.source);
      if(!safeQuote(q)||!specific&&romanticText(evidence(note))||view.心事.length>=4)return missing;
      proof.set(q.sourceId,q);
      for(const source of proofFor(note))proof.set(source,witnesses.get(source));
      view.心事.unshift(note);
      if(!note.depends)break;
      note=open.find(p=>p.id===note.depends);
      if(!note)return missing;
    }
    for(const q of [...proof.values()].sort((a,b)=>idOf(a.sourceId)-idOf(b.sourceId))){
      const item=quote(q);
      if(addressed.get(n.id)?.sourceId===q.sourceId)item.为此开过口=n.id;
      if(before.pastFeelings.has(q.sourceId))item.有感受仅当时可知=true;
      view.旧话.push(item);
    }
    return view.旧话.length<=4&&size(view)<=limit?view:missing;
  }
  // An interrupted discourse window never acquires a missing receipt by
  // guessing adjacent row numbers. Use the actual chronological hand-off.
  const tail=delivered??recent.filter((q,i)=>q===before.quotes[i]);
  // A possible answer never supersedes an actual return to a named
  // subject. Keep direct retrieval and uncertain ellipsis independent.
  const explicit=(tail[0]?.delayed||tail[0]?.pendingMove)&&(matched.length>0||quotes.some(q=>q.sourceId!==tail[0]?.sourceId&&!q.literal
    &&(specific||!romanticText(q.userExcerpt+q.assistantExcerpt))&&(detail(q.userExcerpt)||detail(q.assistantExcerpt))));
  const delayed=!!tail[0]?.delayed&&!explicit&&safeQuote(tail[0])&&
    (!!tail[0].pendingMove||possibleAnswer(cue,tail[0].assistantExcerpt,now-tail[0].deliveredAt));
  const current=tail[0]?.delayed&&!delayed?[]:tail.slice(0,3);
  const moves=current.map(q=>q.sourceId);
  const last=current[0];
  const localChoice=!!last&&choices.test(last.userExcerpt+' '+last.assistantExcerpt);
  const shortAnswer=!!last&&leavesQuestion(last.assistantExcerpt)&&cue.length<=35;
  const response=delayed||correction||personal||invitationNow||back||(!choices.test(cue)&&cue.length<60&&(shortAnswer||responseCue.test(cue)));
  const adjacent=n=>!!moves[0]&&linked(n).includes(moves[0]);
  // Check the exact last delivery, including both speakers, before using
  // a change of speaker as the only link to a still-open decision or mood.
  // A shared object (“our recording”) by itself says nothing about intimacy.
  // A pause before 还是 cannot turn two distinct actions into an ellipsis.
  const scope=choiceScope(cue.replace(/([你我][^，,。！？!?；;\s]{1,16})[，,]\s*还是\s*(?=[我你])/u,'$1还是'));
  const short=!scope.local&&!scope.participant&&!localChoice&&!choices.test(cue);
  const reaction=short&&!theirPause&&directReaction(cue);
  // A question such as “想好选哪一个了吗” has an embedded selector.
  // Only the full, object-free predicate qualifies, never a named pair.
  const decision=!scope.participant&&decisionFloor(cue);
  const ack=plainAck(cue)&&!delayed;
  const pointer=usable&&clean.match(/(?:我?回来[了啦][，,！!。 ]+)?[那这]一?(\p{Script=Han})[，, ]*(.*?)[。！!… ]*$/u);
  const pointed=pointer&&itemUnit.test(pointer[1]);
  const resumed=pointed&&pointer.index===0&&delivered&&interruptedBid(before,current,eventOrder,pointer,safeQuote,purpose);
  const turn=last&&sameDelivery(last,before.quotes[0])&&(resumed||!ack&&stillHolding(before,current,safeQuote,decision)||last);
  const considering=turn&&decision&&holding(turn.assistantExcerpt);
  const role=turn&&allocatingTurn(cue,turn);
  const directTurn=(resumed||reaction||role||considering||short&&openDecision(cue))&&usable&&!quiet&&!delayed&&!correction&&!personal&&!reading.readOnly&&own===cue
    &&cue.length<=42&&!newSubject.test(cue)&&!locatingTime.test(cue)&&earlierThan(now,turn,1800000)
    &&!turn.indirect&&!turn.closed&&!turn.delayed&&witnessed(turn,true)
    &&!indirectFloor(turn.userExcerpt)&&!indirectFloor(cue,reading)
    &&[turn.userExcerpt,turn.assistantExcerpt,cue].every(t=>!contactLimit(t)&&!relationCue.test(socialText(t)))
    &&eligibleLine(turn.assistantExcerpt)&&!revoked(turn.assistantExcerpt)&&!reportedSpeech(turn.assistantExcerpt);
  const allocation=directTurn&&role;
  const carried=directTurn&&purpose(turn,true);
  const localPurpose=carried&&carried.source===turn.sourceId&&carried;
  // An unspecific question about choosing cannot name a plan merely
  // because the plan also mentions choosing. A named object still can.
  const candidates=considering&&directTurn&&before.pending?.get(turn.sourceId);
  const direct=considering&&directTurn?[]:allocation?matched.filter(n=>n.source===turn.sourceId):matched;
  // A single note can also be recovered by proximity alone. Don't let
  // that fallback bypass the same subject check on a deferred choice.
  const clarifying=correction&&turn&&allocatingTurn(cue.replace(/^(?:我的意思是|我(?:刚才)?[说指问]的是)[，,：: ]*/u,''),turn);
  const followsChoice=considering&&directTurn||allocation||clarifying||scope.participant||invitationNow||yieldFloor||reaction;
  const localOnly=allocation||waiting&&decision||ack||theirPause;
  const focal=[];
  const pick=n=>{
    if(!n||focal.includes(n)||focal.length>=3)return;
    // A generic return, hypothetical or bare pointer cannot supply a
    // missing link for this request. Preserve independent named recall.
    if((pointed||/^我回来[了啦]/u.test(cue))&&!adjacent(n)&&n!==localPurpose
        &&(means(n.kind)||n.kind==='愿望')){
      const source=witnesses.get(n.source),ask=source?.assistantExcerpt.match(requestOne);
      if(ask&&itemUnit.test(ask[2])&&!detail(source.userExcerpt))return;
    }
    if(before.pending?.has(n.source)&&!direct.includes(n))return;
    if(waiting&&decision&&(!directTurn||n.source!==turn.sourceId&&n.改观?.source!==turn.sourceId))return;
    if(ack&&(means(n.kind)||n.kind==='愿望')){
      // A bare acknowledgement can answer an actual bid or leave room
      // for a publicly grounded consideration. It cannot select a private
      // plan by proximity, or attach to an earlier, unrelated exchange.
      if(!earlierThan(now,last,1800000)||!sameDelivery(last,before.quotes[0])||last.indirect||last.closed||!witnessed(last,true))return;
      if(addressed.get(n.id)?.sourceId!==last.sourceId){
        if(n.source!==last.sourceId)return;
        const publicWords=last.userExcerpt+' '+last.assistantExcerpt, keys=echoes([publicWords]);
        if(![n.text,n.aim,n.see,n.bid].some(s=>containsDetail(s,publicWords,keys)))return;
      }
    }
    if(!followsChoice&&!direct.includes(n)&&moves.slice(0,2).includes(n.source)
        &&(means(n.kind)||n.kind==='愿望')&&!(correction&&n.depends)){
      const q=witnesses.get(n.source);
      if(q&&holding(q.assistantExcerpt)&&!detail(q.userExcerpt))return;
    }
    if((considering&&n.source===turn.sourceId||ack||offered)&&!ordinaryLine(n))return;
    focal.push(n);
  };
  let together,handoff;
  const alternatives=[];
  if(candidates){
    const notes=candidates.map(id=>open.find(n=>n.id===id));
    if(notes.every(n=>n&&fresh(n)&&ordinaryLine(n))){
      together=notes;
      handoff=turn;
      focal.push(...notes);
    }
  }
  const act=referencedAct(cue);
  const canRecall=!localOnly&&usable&&!quiet&&!prev?.literal;
  const requestedDate=canRecall&&recallDate(own,now);
  const admissible=q=>!q.literal&&(specific||!romanticText(q.userExcerpt+q.assistantExcerpt))
    &&(!requestedDate||local(q.receivedAt??q.deliveredAt).startsWith(requestedDate))
    &&(!act||q.userExcerpt.includes(act)||q.assistantExcerpt.includes(act));
  const saved=canRecall&&topic&&!specific&&!revoked(cue)&&!stop.test(cue)&&!contactLimit(cue)
    &&witnesses.get(before.views?.get(topic));
  const ownAnswer=canRecall&&spoken&&(quotes.find(q=>admissible(q)&&spokenSubject(q.userExcerpt)===spoken)
    ||(saved&&witnessed(saved)&&admissible(saved)?saved:null));
  const similarQuestion=canRecall&&asking&&!reading.readOnly&&!ownAnswer&&relatedQuestion(cue,quotes.filter(admissible));
  const past=canRecall?ownAnswer||quotes.find(q=>admissible(q)&&!(asking&&personalQuestion(q.userExcerpt))
    &&(detail(q.userExcerpt)||detail(q.assistantExcerpt))):null;
  if(usable&&!quiet&&delayed&&last.pendingMove){
    pick(open.find(n=>n.id===last.pendingMove));
  }
  if(usable&&!quiet&&!delayed){
    if(localPurpose)pick(localPurpose);
    for(const n of direct.slice(0,2))pick(n);
    const reminder=!allocation&&before.lessons.find(l=>detail(l.当时.片段)||detail(l.后来.片段));
    if(reminder)pick(open.find(n=>n.kind==='愿望'&&intersect(lines.get(n.id),reminder.line)));
    if(personal){
      // Trust in one activity, affection, and willingness to commit do not
      // form one scale. A recent collaboration must not mask a quite different
      // reason she once took a risk with this person.
      const wanted=facetOf(own);
      const related=open.filter(n=>n.kind==='关系'||n.kind==='看法'&&romanticText(subjectOf(n)));
      const relevant=related.filter(n=>facetOf(subjectOf(n))===wanted&&(!subject||detail(subjectOf(n))));
      // A question about trust in general can have more than one answer.
      // Give distinct experiences a chance, not just the most recent one.
      if(wanted==='trust'&&!subject){
        const seen=new Set();
        for(const n of relevant)if(!seen.has(n.source)){pick(n);seen.add(n.source);}
      }else if(wanted!=='other')pick(relevant[0]);
      else {
        const first=related.find(n=>facetOf(subjectOf(n))==='closeness')||related[0];
        pick(first);
        if(first)pick(related.find(n=>facetOf(subjectOf(n))!==facetOf(subjectOf(first))));
      }
    }
    // The very next turn has a live addressee even when its first words
    // defy a phrase list. Carry one still-tentative move together with its
    // evidence for this adjacent pair only. Never escalate it into a promise.
    const {local,unbound:unspecified,participant}=scope;
    // The public options can be named in a different vocabulary from her
    // private purpose. Bridge through the exact two speakers' utterances
    // that gave rise to that purpose, never through a mere nearby row.
    if(!allocation&&!direct.length&&own===cue&&cue.length<=120){
      const named=purpose(past);
      if(named)pick(named);
      else if(!past){
        for(const q of current.slice(0,3)){
          if(!earlierThan(now,q,1800000)||!detail(q.userExcerpt)&&!detail(q.assistantExcerpt))continue;
          const unique=purpose(q);
          if(unique){pick(unique);break;}
        }
      }
      if(!focal.length&&!explicit&&last?.pendingMove)pick(open.find(n=>n.id===last.pendingMove));
    }
    if(!allocation&&own===cue&&!local&&(!localChoice||unspecified)&&!focal.length&&cue.length<=120){
      // The same last line may have been spoken for very different reasons.
      // A still-open move belongs to this pair even if the follow-up uses
      // none of her previous words. This is background, never an answer.
      const unfinished=n=>n.aim||n.expect||n.depends||n.kind==='决定'||n.kind==='看法'||n.kind==='考虑'||n.kind==='愿望'&&unspecified;
      const live=n=>adjacent(n)&&fresh(n)&&unfinished(n)&&(specific||!romanticText(evidence(n)));
      const primary=open.find(n=>n.id===before.first?.id);
      const bid=open.find(n=>live(n)&&addressed.get(n.id)?.sourceId===moves[0]);
      const candidates=open.filter(live);
      if(participant&&!personal&&!correction){
        const q=openRole(now,tail,safeQuote);
        const n=purpose(q);
        if(n&&unfinished(n)&&linked(n).includes(q.sourceId))pick(n);
      }else if(!participant)pick(bid||(primary&&live(primary)?primary:candidates[0]));
      if(unspecified&&!participant&&!focal.length&&moves.length>1&&!waiting&&!localChoice&&!personal&&!correction){
        // One brief interruption need not settle her project. A request to
        // choose from unspecified alternatives can refer to the preceding
        // purpose, but cannot turn an unrelated errand into a relationship.
        const pending=open.filter(n=>fresh(n)&&unfinished(n)&&['决定','考虑','愿望'].includes(n.kind)
          &&linked(n).includes(moves[1])&&!romanticText(evidence(n))&&earlierThan(now,witnesses.get(n.source),1800000));
        const spoken=pending.filter(n=>addressed.get(n.id)?.sourceId===moves[1]);
        if(spoken.length===1)pick(spoken[0]);
        else if(pending.length===1)pick(pending[0]);
      }
    }
    if(!allocation&&response&&(!local||correction||personal||direct.length)){
      // A correction can retract a premise without disposing of its aim.
      // Allow the last move to lead to the belief on which it depended.
      const bridge=correction||(!localChoice&&(back||personal||/^(?:假如|如果|要是).*(?:你|我)/u.test(cue)));
      const connected=open.filter(n=>n.kind!=='情绪'&&fresh(n)&&(adjacent(n)||bridge&&linked(n).some(id=>moves.includes(id))));
      if(correction){
        const candidate=connected.find(n=>n.depends||n.see);
        // A concrete correction can arrive after an ordinary session break.
        // Only the latest still-open hypothesis and what relied on it are
        // candidates. The actor may also find that it was about neither.
        const pending=open.find(n=>fresh(n)&&n.depends)||open.find(n=>fresh(n)&&n.see&&['看法','关系'].includes(n.kind));
        if(candidate)pick(candidate);
        else if(!direct.length&&pending&&own===cue&&(specific||!romanticText(evidence(pending)))&&(!last||earlierThan(now,witnesses.get(pending.source),DAY)))pick(pending);
      }
      const bid=connected.find(n=>addressed.get(n.id)?.sourceId===moves[0]);
      pick(bid||connected.find(n=>adjacent(n))||connected[0]);
    }
    // Genuine room to initiate. A local invitation tied to the preceding
    // topic (e.g. choosing between two fruits) takes precedence over this.
    // A short elliptical continuation can address the last overturned
    // premise without repeating any of its words. Only a unique surviving
    // purpose qualifies, for the adjacent exchange, never a fresh choice.
    const continuation=!correction&&!personal&&own===cue&&!newSubject.test(cue)
      &&!locatingTime.test(cue)&&!stop.test(cue)&&!revoked(cue);
    const follow=continuation&&openDecision(cue);
    if(before.partials?.size&&continuation&&!local&&!localChoice&&!focal.length&&!reading.readOnly
        &&earlierThan(now,last,1800000)&&witnessed(last)){
      // Only the verified result in the immediately preceding exchange
      // identifies the remaining end. Never promote it by recency alone.
      const left=open.filter(n=>fresh(n)&&proofFor(n).at(-1)===last.sourceId&&!romanticText(evidence(n)));
      if(left.length===1&&(yieldFloor||follow||afterResult(cue,left[0].改观)))pick(left[0]);
    }
    if((yieldFloor||follow)&&!local&&!localChoice&&!focal.length&&before.first?.改观?.前提已不再采用){
      const motive=open.find(n=>n.id===before.first.id&&n.kind==='愿望'&&fresh(n)&&!romanticText(evidence(n)));
      const lesson=before.lessons.find(l=>l.后来.source===last?.sourceId&&earlierThan(now,witnesses.get(l.后来.source),DAY));
      if(motive&&lesson&&intersect(lines.get(motive.id),lesson.line)&&open.filter(n=>n.kind==='愿望'
          &&fresh(n)&&intersect(lines.get(n.id),lesson.line)).length===1)pick(motive);
    }
    const inviting=offered||invitationNow&&/想(?:做|说|聊|听|要)|心事|惦记|在想什么/u.test(cue);
    if((inviting||back)&&!focal.length&&(!localChoice||offered)){
      const canStart=n=>fresh(n)&&['愿望','决定','考虑'].includes(n.kind)&&ordinaryLine(n);
      const unspoken=n=>canStart(n)&&!addressed.has(n.id);
      const displaced=open.find(n=>canStart(n)&&n.kind==='愿望'&&n.改观?.前提已不再采用
        &&before.lessons.some(l=>intersect(lines.get(n.id),l.line)&&earlierThan(now,witnesses.get(l.后来.source),DAY)
          &&open.filter(p=>idOf(p.source)>idOf(l.后来.source)).length<2));
      const spoken=open.filter(n=>canStart(n)&&earlierThan(now,addressed.get(n.id),2*DAY))
        .sort((a,b)=>addressed.get(b.id).deliveredAt-addressed.get(a.id).deliveredAt)[0];
      const underway=currentActivity&&open.find(n=>n.id===before.first?.id&&canStart(n));
      const motive=underway||displaced||(back&&spoken)||open.find(unspoken)||spoken;
      if(!last||offered||/想(?:做|说|聊|听)|心事|惦记|你自己想|在想什么/u.test(cue)){
        // An open invitation can put two live wishes back in view. Keep
        // adjacent follow-ups on their read-only path and don't use a
        // greeting, a local choice or a named subject to open the pair.
        const notes=motive?.kind==='愿望'&&before.pending?.has(motive.source)&&inviting&&practiceContext
          &&ordinaryTurn&&safeRecallField(text)&&!local&&!participant&&!localChoice&&!prev?.literal
          &&!last?.indirect&&!adjacent(motive)&&unspokenPair(witnesses.get(motive.source));
        if(notes&&notes.every(n=>n.kind==='愿望')){
          together=notes;
          focal.push(...notes);
        }else{
          pick(motive);
          // On a free choice the newest wish need not be the one she
          // still cares about most. Only offer independent, unspoken
          // interests here. Never turn a specific question, a bid, or
          // an unfinished decision into an invitation to change subject.
          if(motive&&focal.includes(motive)&&motive.kind==='愿望'&&unspoken(motive)
              &&offered&&!back&&!currentActivity&&!delayed&&!local&&!participant&&!localChoice
              &&practiceContext&&ordinaryTurn&&!direct.length&&!waiting&&!prev?.literal
              &&!explicitTopicBreak.test(text)&&!newSubject.test(cue)&&!text.includes('\n')
              &&Number.isSafeInteger(eventOrder)&&Number.isSafeInteger(limits?.withhold)){
            for(const n of open){
              if(n.kind!=='愿望'||n.source===motive.source||!unspoken(n)||n.stage||lines.get(n.id)?.size!==1
                  ||before.pending?.has(n.source)||!Object.keys(n).every(k=>['id','kind','text','source','since'].includes(k))
                  ||!ownConsideration(n.text,true)||!personalRecall(n.text))continue;
              const q=witnesses.get(n.source);
              if(!safeQuote(q)||q.literal||q.indirect||q.closed||q.reconsidered||q.delayed||q.pendingMove
                  ||q.observedOrder!==idOf(n.source)||q.observedOrder>=eventOrder||q.observedOrder<=limits.withhold
                  ||!earlierThan(now,q,BACKGROUND)||disputed(before,q,limits)
                  ||![q.userExcerpt,q.assistantExcerpt].every(t=>!intimateLine(t)&&personalRecall(t)&&safeRecallField(t)))continue;
              alternatives.push(n);
              if(alternatives.length===2)break;
            }
          }
        }
      }
    }
  }
  // A feeling can colour a next action even when nobody names it. This
  // narrow background slot follows a witnessed event, not vocabulary in
  // the new line. Outside the nearby exchange, an explicit question about
  // how she feels can still reach a live mood. No offline cause is inferred.
  if(usable&&!quiet&&!delayed&&own===cue){
    const aboutHer=/(?:你|虚照).{0,8}(?:心情|感受|感觉怎么样|心里怎么样|高兴吗|开心吗|不开心|还好吗|怎么了)|^(?:现在|今天|最近|这会儿)?心情(?:怎么样|如何|好吗|呢)/u.test(cue);
    // The same object can be segmented differently after a verb. A word
    // just named in full can recall the *recent public occasion* for a
    // feeling, never relax the limits on retrieving an old private note.
    const occasion=n=>{
      const line=witnesses.get(n.source)?.userExcerpt;
      return line&&moves.includes(n.source)&&(detail(line)||[...bits].some(b=>distinct(b)&&!emptyCue.test(b)
        &&line.includes(b)&&bounded(termsNow,b)));
    };
    const background=!scope.local&&!scope.participant&&!newSubject.test(cue)&&!revoked(cue)&&!stop.test(cue)&&!reportedSpeech(cue)
      &&!/(?:要是|如果|假如|假设|倘若|万一|假定|举例)/u.test(cue);
    const moods=open.filter(n=>n.kind==='情绪'&&fresh(n)&&(!allocation||n.source===turn.sourceId)
      &&(aboutHer||moves.includes(n.source)&&earlierThan(now,witnesses.get(n.source),1800000)
        &&(background||allocation||occasion(n)))
      &&(specific||!romanticText(evidence(n))||ordinary(n)&&(directTurn&&n.source===turn.sourceId||direct.some(p=>p.source===n.source)||occasion(n)))
      &&safeQuote(witnesses.get(n.source)));
    // Keep the live feelings about one event together regardless of
    // proposal order. A tight view must not manufacture a single verdict.
    for(const source of [...new Set(moods.map(n=>n.source))].slice(0,aboutHer?2:1)){
      const together=moods.filter(n=>n.source===source);
      if(focal.length+together.filter(n=>!focal.includes(n)).length<=3)
        for(const n of together)pick(n);
    }
  }
  const fits=()=>size(view)<=limit;
  const put=(arr,x)=>{arr.push(x);if(fits())return true;arr.pop();return false;};
  const ids=new Set(),sent=new Set();
  function add(n){
    if(!n||ids.has(n.id)||ids.size>=4)return;
    // Never present a dependent tactic without the premise it still uses.
    if(n.depends&&!ids.has(n.depends)){
      const p=open.find(x=>x.id===n.depends);
      if(!p||ids.size>2)return;
      add(p);
      if(!ids.has(n.depends))return;
    }
    // Reserve the original exchange and the report together. A small
    // window must still leave room for the latest reply if they don't fit.
    const proof=proofFor(n),count=view.旧话.length;
    for(const source of proof)include(witnessFor(n,source));
    if(proof.every(source=>sent.has(source))&&put(view.心事,n))ids.add(n.id);
    else for(const q of view.旧话.splice(count))sent.delete(q.source);
  }
  function include(q,forNote){
    if(!safeQuote(q))return;
    if(sent.has(q.sourceId)){
      const item=view.旧话.find(x=>x.source===q.sourceId);
      if(forNote&&ids.has(forNote.id)&&item&&!item.仅作引语&&!item.为此开过口
        &&item.我===q.assistantExcerpt&&item.他===q.userExcerpt){
        item.为此开过口=forNote.id;
        if(!fits())delete item.为此开过口;
      }
      return;
    }
    if(sent.size>=4)return;
    const item=quote(q);
    if(!q.literal&&before.pastFeelings.has(q.sourceId))item.有感受仅当时可知=true;
    if(forNote&&ids.has(forNote.id))item.为此开过口=forNote.id;
    if(put(view.旧话,item))sent.add(q.sourceId);
  }
  // An answer can reverse a preceding choice without repeating a single
  // noun from it. Retrieve the exchange *and* the next verified response
  // from the original unfiltered sequence. Filtering first could pair a
  // question with a stranger to that question across a withdrawn message.
  const pairs=[];
  function link(a,b){
    if(!pairs.some(p=>p[0]===a&&p[1]===b))pairs.push([a,b]);
  }
  function episode(q,forNote){
    if(!safeQuote(q)||q.literal)return;
    const index=before.quotes.findIndex(row=>row.sourceId===q.sourceId&&row.deliveredAt===q.deliveredAt
      &&row.userExcerpt===q.userExcerpt&&row.assistantExcerpt===q.assistantExcerpt);
    const earlier=index>=0?before.quotes[index+1]:null;
    const following=index>0?before.quotes[index-1]:null;
    // Search may have found the answer. In that case, recover its question
    // before adding other material, even though the question did not match.
    const prompt=safeQuote(earlier)&&!earlier.literal&&idOf(earlier.sourceId)<idOf(q.sourceId)
      &&(specific||!romanticText(earlier.userExcerpt+' '+earlier.assistantExcerpt))
      &&possibleAnswer(q.userExcerpt,earlier.assistantExcerpt,(q.receivedAt??q.deliveredAt)-earlier.deliveredAt);
    include(q,forNote);
    if(prompt&&sent.has(q.sourceId)){
      link(q.sourceId,earlier.sourceId);
      include(earlier);
    }
    const gap=following?(following.receivedAt??following.deliveredAt)-q.deliveredAt:null;
    const answers=following&&gap>=0&&(gap<=1800000||
      possibleAnswer(following.userExcerpt,q.assistantExcerpt,gap)||
      forNote&&gap<=12*3600000&&responseAfterPause(following.userExcerpt));
    if(answers&&safeQuote(following)&&!following.literal&&idOf(following.sourceId)>idOf(q.sourceId)
        &&(specific||!romanticText(following.userExcerpt+' '+following.assistantExcerpt))){
      if(!prompt||leavesQuestion(q.assistantExcerpt)||correctionCue(following.userExcerpt)
          ||amended.test(following.userExcerpt)||/改主意|改口|换成|先前说错/u.test(following.assistantExcerpt)){
        link(q.sourceId,following.sourceId);
        if(sent.has(q.sourceId))include(following);
      }
    }
  }
  if(delayed){
    // A fragment like “me too” after a pause may answer the old question.
    // Without an evidenced pending move there is nothing to update. Keep
    // the speaker's words available without treating adjacency as assent.
    include(last.pendingMove?last:{...last,literal:true});
    if(sent.has(last.sourceId))view.隔了一阵才接话='上次你开过口。这次可能接的是那句话，也可能另有话题。没有证据表明他已经答应或做到了。';
    if(!fits())delete view.隔了一阵才接话;
  }
  if(directTurn&&turn!==last){
    include(last);
    link(turn.sourceId,last.sourceId);
  }
  if(localPurpose||handoff)include(turn);
  if(together){
    // Reserve the alternatives and their premises before considering
    // optional associations. Roll back a short reservation as a unit.
    const start=view.旧话.length;
    for(const n of together)add(n);
    for(const n of view.心事)include(witnesses.get(n.source));
    if(handoff&&!sent.has(last.sourceId)||!together.every(n=>ids.has(n.id))||!view.心事.every(n=>sent.has(n.source))){
      ids.clear();
      view.心事.length=0;
      for(const q of view.旧话.splice(start))sent.delete(q.source);
    }
  }
  for(const n of focal)if(!together?.includes(n))add(n);
  for(const n of view.心事)if(n.kind==='关系'||n.kind==='看法'||n.depends)include(witnesses.get(n.source));
  for(const n of view.心事)if(n.kind==='情绪')include(witnesses.get(n.source));
  if(usable&&!quiet&&!delayed&&own===cue&&!revoked(cue)&&!stop.test(cue)){
    const direct=!anchor&&!correction&&!reading.mixed&&!prev?.literal;
    const named=experiencedCourse(cue,before.outcomes,reading);
    const renewed=direct&&!named?offeredCourse(cue,before.outcomes):undefined;
    const selected=named?(direct?named:[]):renewed;
    for(const row of selected??(before.outcomes?.length&&reflectsOnOwnCourse(cue)?[...before.outcomes].reverse():[])){
      const sources=resultSources(row),statements=sources.map(id=>witnesses.get(id));
      const data=[row.当时的做法,row.当时愿付,row.听见,...(row.依据?.map(r=>r.听见)||[]),...(row.自认如愿||[]),...(row.自认错过||[])].filter(Boolean);
      if(!statements.every(selected?q=>witnessed(q):safeQuote)||!data.some(detail)||hiddenByLimit(limits,row.start,...data)
        ||!specific&&data.some(romanticText))continue;
      const count=view.旧话.length;
      for(const q of statements)include(q);
      if(sources.every(k=>sent.has(k))){
        view.当时的取舍={...row,说明:'如愿或错过是你当时的判断。愿付不等于已付。'+(renewed?'这次也有人请你拿主意，旧办法、旧感受都可以变。':'')};
        if(!fits())delete view.当时的取舍;
      }
      if(!view.当时的取舍)for(const q of view.旧话.splice(count))sent.delete(q.source);
      break;
    }
  }
  // The two sides of an interaction are evidence, not a summary of thoughts.
  if(immediate&&(!quiet||earlierThan(now,prev,120000)))include(prev);
  if(prev?.literal&&sent.has(prev.sourceId)&&before.contextOfReply)include(before.contextOfReply);
  for(const n of focal){
    if(!ids.has(n.id))continue;
    for(const p of open)if(intersect(lines.get(n.id),lines.get(p.id)))add(p);
    if(!prev?.literal){
      const move=addressed.get(n.id);
      episode(move,n);
      include(witnesses.get(n.source));
    }else if(means(n.kind)&&!n.改观&&own===cue&&!quiet&&!revoked(cue)&&!romanticText(evidence(n))){
      // An unrelated hypothetical must not erase the original evidence
      // for an independently selected plan. Don't expand from the quote.
      const q=witnesses.get(n.source);
      if(witnessed(q)&&q.sourceId!==prev.sourceId)include(q);
    }
  }
  if(!quiet&&!prev?.literal&&usable){
    const lesson=before.lessons.find(l=>!allocation&&(detail(l.当时.片段)||detail(l.后来.片段))
      ||view.心事.some(n=>intersect(lines.get(n.id),l.line)));
    if(lesson){
      const earlier=witnesses.get(lesson.当时.source),later=witnesses.get(lesson.后来.source);
      if(safeQuote(earlier)&&safeQuote(later)){
        const count=view.旧话.length;
        include(earlier);include(later);
        if(sent.has(earlier.sourceId)&&sent.has(later.sourceId)){
          view.又想起={当时:lesson.当时,后来:lesson.后来};
          if(!fits())delete view.又想起;
        }
        if(!view.又想起)for(const q of view.旧话.splice(count))sent.delete(q.source);
      }
    }
    // Exact in-conversation evidence can matter even if neither party made
    // any durable mark. A vague request to remember proves no specific fact.
    if(similarQuestion)include(similarQuestion);
    else episode(past);
    if(ownAnswer&&links?.size&&sent.has(ownAnswer.sourceId)){
      // A fresh decision can overtake an earlier revision. Each update
      // needs the exact question link from its own request, as well as
      // both delivered texts and the ordinary privacy and size checks.
      for(const q of quotes){
        const old=links.get(q.sourceId);
        if(old?.respondsTo!==ownAnswer.sourceId||!admissible(q)||old.input_text!==q.userExcerpt
            ||old.output_text!==q.assistantExcerpt||q.deliveredAt<=ownAnswer.deliveredAt
            ||!(asksToReconsider(q.userExcerpt)||asksForAnswerAgain(q.userExcerpt)))continue;
        include(q);
        const seen=view.旧话.find(r=>r.source===q.sourceId);
        if(seen&&seen.他===q.userExcerpt&&seen.我===q.assistantExcerpt){
          seen.答的是=ownAnswer.sourceId;
          if(!fits())delete seen.答的是;
        }
      }
    }
    for(const n of view.心事)include(witnesses.get(n.source));
    if(!localOnly&&(response&&!localChoice||direct.length))for(const q of recent.slice(1))include(q);
    if(!sent.size && /刚才(?:说|问|聊)|接着刚才|上回说到|上次(?:说|聊)到/u.test(cue))include(prev);
  }
  // A live decision can be a retrieval cue in its own right. One step
  // only: select by the consequence she says she is risking. Merely being
  // the latest interaction with this person is not a sufficient link.
  if(usable&&!quiet&&own===cue&&!prev?.literal){
    const stake=focal.find(n=>ids.has(n.id)&&fresh(n)&&(endsOf(n)||['考虑','决定'].includes(n.kind)&&(n.expect||n.cost)));
    if(stake){
      const risk=[...Object.values(endsOf(stake)||{}),stake.expect,stake.cost].filter(Boolean).join(' '),terms=echoes([risk]);
      const evidenceOf=n=>[n.text,n.expect,n.see].some(s=>containsDetail(s,risk,terms));
      const earlier=open.filter(n=>['关系','看法'].includes(n.kind)&&n.see&&idOf(n.source)<idOf(stake.source)
        &&safeQuote(witnesses.get(n.source))&&(specific||!romanticText(evidence(n)))&&evidenceOf(n));
      const memory=earlier[0];
      if(memory&&!ids.has(memory.id)){
        const prior=before.exchange;
        const related=prior?.stake.id===stake.id&&prior.memory.id===memory.id;
        const other=earlier.find(n=>n.source!==memory.source);
        const support=[witnesses.get(stake.source),witnesses.get(memory.source),other&&witnesses.get(other.source),
          ...(related?[prior.speech,prior.reply,prior.other]:[])].filter(Boolean);
        const n0=view.心事.length,q0=view.旧话.length;
        if(support.every(q=>safeQuote(q)&&(specific||!romanticText(q.userExcerpt+' '+q.assistantExcerpt)))){
          // Reserve room for an opposing experience as well. Never let a
          // tight byte limit turn remembered ambivalence into one verdict.
          add(memory);if(other)add(other);
          for(const q of support)include(q);
          if(!ids.has(memory.id)||other&&!ids.has(other.id)||support.some(q=>!sent.has(q.sourceId))){
            for(const n of view.心事.splice(n0))ids.delete(n.id);
            for(const q of view.旧话.splice(q0))sent.delete(q.source);
          }
        }
      }
    }
  }
  // Preserve an intention deliberately kept on the immediately preceding
  // exchange before filling the remaining slots with older impressions.
  // Its own delivered words must be in view, even if she did not name
  // that intention aloud. Never bring it back through a discarded quote.
  const continuing=()=>practiceContext&&!delayed&&!ack&&own===cue&&!newSubject.test(cue)
      &&last&&!last.closed&&!last.indirect&&witnessed(last)&&earlierThan(now,last,1800000)
      &&witnesses.get(last.sourceId)?.chosen&&sent.has(last.sourceId)
      &&view.旧话.some(q=>q.source===last.sourceId&&!q.仅作引语&&!q.对方后来纠正了
        &&q.他===last.userExcerpt&&q.我===last.assistantExcerpt);
  if(continuing()&&!before.pending?.has(last.sourceId)){
    for(const n of open)if(n.source===last.sourceId&&fresh(n)&&ordinaryLine(n)&&!n.depends
        &&['愿望','考虑','决定','情绪'].includes(n.kind))add(n);
  }
  // The shared evidence budget holds up to four utterance pairs. Keep
  // differing impressions side by side. Each is admitted with its complete
  // evidence or omitted together. Neither recency nor a cue settles a clash.
  const repair=correctionOnly(text)&&!reportedSpeech(text)&&!revoked(text)
    &&!personalExchange(text)&&!contactLimit(text)&&!romanticText(text)&&!otherSubject(text,{outsidePair:true});
  if(usable&&!anchor&&!question&&!delayed&&!quiet&&!reading.readOnly&&reading.target==='neutral'
      &&!view.旧话.some(q=>q.仅作引语)&&(repair||ordinaryTurn)){
    const direct=[],other=[],heard=echoes([text]);
    // A comparison with no named subject may refer to the immediately
    // preceding choice. An intervening turn requires a concrete detail.
    const comparison=/^(?:你|虚照)(?:自己)?(?:原来|当时|当初|之前|先前|以前)的?(?:主意|想法|打算|选择|决定|看法|判断)?(?:跟|和|与)?(?:现在|如今|这次)?(?:还|也|是|都|也会)?(?:一样|相同|不同|这样想|这么想|这么选|这样选|怎么想|怎么选)的?[吗么呢呀啊？?。]*$/u.test(text);
    for(const n of before.open){
      const proof=proofFor(n);
      if(!n.积累||!proof.length||intersect(lines.get(n.id),invalid)||!proof.every(source=>{
        const q=witnessFor(n,source);
        return safeQuote(q)&&neutral(n.kind==='体会'?reflectionSource(q.userExcerpt):q.userExcerpt)&&neutral(q.assistantExcerpt);
      }))continue;
      const first=before.firstAnswers?.get(n.id);
      if(first&&(explicitTopicBreak.test(text)||newSubject.test(text)||!safeRecallField(text)
          ||!(comparison&&eventOrder===idOf(n.source)+1)
            &&![first.userExcerpt,first.assistantExcerpt,n.see,n.text].some(s=>containsDetail(s,text,heard))))continue;
      if(repair){
        if(!oldDetail({text:n.text,on:n.see},text,heard)||!identifiesExperience(n,text,heard))continue;
      }else if(n.kind==='习惯'){
        // A one-off legacy trial retains its original narrow privacy scope.
        if(!practiceContext||proof.length===1&&(!relevantPractice(n.cue,cue)||dormant(n,now)&&!word(n)))continue;
      }
      // A repeated, specific original passage gets space before recency
      // evicts it. No vocabulary is required to admit a different experience.
      if(n.see&&text.includes(n.see)&&containsDetail(n.see,text,heard))direct.push(n);
      else other.push(n);
    }
    const offset=view.心事.length;
    let cited=false;
    for(const n of [...direct,...other]){
      if(ids.size>=4)break;
      const paired=before.firstAnswers?.has(n.id);
      if(paired&&cited)continue;
      add(n);
      if(paired&&ids.has(n.id))cited=true;
    }
    // Repetition can reserve space but cannot mark a preferred answer.
    // Present what fit in the same order as on any other turn.
    if(direct.length&&other.length){
      const admitted=view.心事.splice(offset);
      view.心事.push(...before.open.filter(n=>admitted.includes(n)));
    }
    // Only complete personal reflections left out for lack of slots.
    // Start from the same eligible list as the live notes, never from
    // raw history. Keep both witnesses when she revised her impression.
    if(!repair&&practiceContext&&ordinaryTurn&&!text.includes('\n')
        &&Number.isSafeInteger(limits?.withhold)&&Number.isSafeInteger(eventOrder)){
      const rows=[];
      for(const n of other){
        if(ids.has(n.id)||n.kind!=='体会'||!n.see||!ownConversation(n.text))continue;
        const proof=proofFor(n);
        if(ids.size<4&&sent.size+proof.length<=4||proof.some(k=>sent.has(k)))continue;
        // The unmarked first answer has no independent menu permission.
        if(before.firstAnswers?.has(n.id))continue;
        const pairs=proof.map(k=>witnesses.get(k));
        if(!pairs.every(q=>q.chosen&&!q.closed&&!q.literal&&!q.indirect&&!q.reconsidered
            &&!shelves.get(view)?.some(e=>e.origin.sourceId===q.sourceId)
            &&q.observedOrder===idOf(q.sourceId)&&q.observedOrder>limits.withhold&&q.observedOrder<eventOrder
            &&q.deliveredAt<=now&&q.deliveredAt>=now-LIFE_DAYS*DAY
            &&personalRecall(reflectionSource(q.userExcerpt))&&personalRecall(q.assistantExcerpt)&&!disputed(before,q,limits)))continue;
        const title={当时:n.since,原话片段:n.see,我的体会:n.text};
        const reflection={当时:n.since,我的体会:n.text,原话:pairs.map(quote),
          范围:'体会是我当时的理解，未必说出口。对照原话，今天可以不一样。仅供回想。'};
        rows.push({title,reflection});
      }
      if(rows.length)reflections.set(view,{rows,limit});
    }
  }
  // If a previous exchange would fit only by dropping its known response,
  // omit the partial episode. No "yes", "no" or silence creates a new fact.
  for(let available=sent.size+1;available!==sent.size;){
    available=sent.size;
    for(const [source,needed] of pairs)if(!sent.has(needed))sent.delete(source);
  }
  view.旧话=view.旧话.filter(q=>sent.has(q.source));
  for(const q of view.旧话)if(q.答的是&&!sent.has(q.答的是))delete q.答的是;
  if(view.当时的取舍&&!resultSources(view.当时的取舍).every(k=>sent.has(k)))delete view.当时的取舍;
  if(view.又想起&&(!sent.has(view.又想起.当时.source)||!sent.has(view.又想起.后来.source)))delete view.又想起;
  // If the quote budget, a withdrawal or a missing receipt hides the
  // evidence, withhold the belief and any method requiring it as one unit.
  view.心事=view.心事.filter(n=>(!['关系','看法','情绪'].includes(n.kind)&&!n.depends&&n!==localPurpose||sent.has(n.source))
    &&proofFor(n).every(source=>sent.has(source)));
  // The first feeling to fit cannot stand in for the whole reaction.
  // The evidence may still be useful on its own when both do not fit.
  const feelings=view.心事.filter(n=>n.kind==='情绪');
  view.心事=view.心事.filter(n=>n.kind!=='情绪'||open.every(p=>p.kind!=='情绪'
    ||p.source!==n.source||!fresh(p)||feelings.includes(p)));
  if(continuing())offerPair(last,scope,decision);
  view.心事=view.心事.filter(n=>!n.depends||view.心事.some(p=>p.id===n.depends));
  // Both considerations and the original exchange must survive the byte
  // and proof limits. Never imply a choice merely because one item fits.
  if(together&&!together.every(n=>sent.has(n.source)&&view.心事.includes(n)))
    view.心事=view.心事.filter(n=>!together.includes(n));
  if(usable&&!quiet&&!delayed&&own===cue&&!revoked(cue)&&!stop.test(cue)&&!correction&&reviewsHistory(cue)){
    const support=relatedPassages(before,cue,detail,safeQuote);
    if(support){
      view.同一件事的原话={...support,说明:'只数有据的说法。前后可能有变，按原话和时间看。'};
      if(!fits())delete view.同一件事的原话;
    }
  }
  for(const n of view.心事)if(addressed.has(n.id)&&sent.has(addressed.get(n.id).sourceId))include(addressed.get(n.id),n);
  // This is not a project or a claim about the contact. Project it only
  // alongside its immediate, unbroken, independently witnessed exchange.
  const move=before.impulse;
  if(move&&usable&&!delayed&&!correction&&!reading.readOnly&&!reading.exchangeOnly&&own===cue
      &&!newSubject.test(cue)&&!revoked(cue)&&!stop.test(cue)&&!reportedSpeech(cue)&&!contactLimit(cue)
      &&immediateMove(move.text)&&!romanticText(move.text)&&last?.sourceId===move.source&&witnessed(last)
      &&earlierThan(now,last,1800000)&&view.旧话.some(q=>q.source===move.source&&!q.仅作引语
        &&q.他===last.userExcerpt&&q.我===last.assistantExcerpt)){
    view.上回话尾的打算=move;
    if(!fits())delete view.上回话尾的打算;
  }
  // Reserve no space at the expense of live feelings or corrections.
  // A choice can only reach the speaker with its complete public pair.
  if(alternatives.length&&view.心事.some(n=>n.kind==='愿望'&&sent.has(n.source))){
    for(const n of alternatives){
      if(view.心事.length>=4)break;
      if(sent.has(n.source)||view.心事.some(p=>p.text===n.text))continue;
      const at=view.旧话.length;
      include(witnesses.get(n.source));
      if(!sent.has(n.source))continue;
      if(!put(view.心事,n)){
        view.旧话.splice(at);
        sent.delete(n.source);
      }
    }
  }
  view.旧话.sort((a,b)=>idOf(a.source)-idOf(b.source));
  return view;
}

// A claim about a particular earlier act ("the print you sent") cannot be
// established by an exchange merely about the same class of object.
function referencedAct(t){
  const match=t.match(/(?:你|我)(?:刚刚|刚才|上次|上回|那天|之前|先前|昨天)([^，,。！？!?\s的]{1,8})的(?:那|这)/u);
  return match?.[1].replace(/(?:给我|给你|给他|给她|亲自|曾经|过|了|还|又|也|的)/gu,'')||'';
}

// The prior exchange can supply an omitted argument, a practical constraint
// or a turn of phrase. Grant the already selected speaker limited access to
// that exchange, never an inferred answer, intention or updated relationship.
const newSubject=/^(?:早安|早上好|嗨|晚上好|午安|在吗|对了|另外|换个|顺便问|说个|问你个|请问|新话题)|^(?:我?想|能|可以|可不可以)?(?:问你|聊聊)(?:个|件|点)?别的/u;
// A reader may select the prior pair even after an explicit topic break.
// Check the whole turn before either the decision or follow-up path grants
// access. Do not apply newSubject to every clause ("另外一头", "换个花盆").
const explicitTopicBreak=/(?:^|[，,。！？!?；;：:\s])(?:那|我|我们|咱们|先|再|想){0,3}(?:(?:[来说聊开](?:一个|个)?)?新的?话题|换(?:一个|个)?(?:话题|问题)|(?:问你|聊聊?)(?:个|件|点)?别的)/u;
export function freshSubject(text){
  const direct=socialText(text);
  const shift=explicitTopicBreak.exec(direct);
  if(!shift)return false;
  // "换个话题" can introduce an explicit request for a different memory.
  // The old decision pair is still withheld by offerPair below.
  return !reviewsHistory(direct.slice(shift.index+shift[0].length));
}
const locatingTime=/(?:今[早晚天夜]|明[早晚天夜]|后天|周末|下(?:周|星期|个月|个星期)|早上|上午|下午|中午|晚上|夜里|这(?:个)?(?:月|季节|星期)|小时候)/u;
const clarification=/原话|怎么[说问讲].{0,5}[?？]|说的什么/u;
const intimateAct=/(?:亲[亲我你]|吻|抱抱|拥抱|牵手|越界|撒娇|约会|恋爱|交往|在一起|告白|表白|分手)/u;
const privateScene=t=>contactLimit(t)||intimateAct.test(t)
  ||romanticText(t)&&(facetOf(socialText(t))==='closeness'||relationCue.test(socialText(t)));
// A follow-up can omit both the subject and the question mark. Distinguish
// deictic and comparative expressions from an explicit change of topic.
// Prior commitments or constraints can matter even with no lexical overlap.
const interrogative=/[?？]|[吗么呢嘛哪谁几啥怎咋]|多少|什么|如何|还是|多[久长远重高大]|(\p{L})[不没]\1|[没不吧呗][呀啊哇~～。！!\s]*$/u;
const deixis=/[他她它]|[那这](?:一|[位张本只件格支类种回份个些])|(?:^|[，,])[^。！!，,]{1,8}的(?:是|有|在|呢|还|能|怎么办|怎么|哪)/u;
const backward=/刚才|刚刚|当时|后来|[上下半]句|上一|之前|接着|这[样儿下]|前者|后者|先前|还[想要能在得]|也[算要想有能]|又要|会不会太|你(?:是|在|猜|说呢)|我替你|让我|由我|我能|我可以|要不要再|行吗|成吗/u;
const binding=/答应|约好|说好|保证|只[能好有许准在剩]|剩[下了]|得[先在去留等]|还得|不能|不[许准让行够]|没[法空有]|先[别不]|给[你我]留|留给|说定/u;
const premise=/没[了能]|想不想|[不没](?:到|够|及|了|动|行|得|许|让|准|可以|肯)|不想|还[要剩]|才[能会]|给我|替我|陪我|等我|让我/u;
const utterance=/[，,。！!]\s*(?:那|所以|可是|但)?(?:你|我|要不要|该不该|能不能)/u;
// A short follow-up may omit its subject and punctuation, or contain
// several clauses. Do not require a second-person pronoun or a shared noun.
// Leave the connection to the reader. A standalone polar question, a
// different participant or a fresh set of alternatives is insufficient.
function openFollowUp(s,q,besideForm=false){
  if(!interrogative.test(s)||choices.test(s)
      ||/[咱他她、]|[与和或].{1,12}哪|[跟和与给对带让]你/u.test(s))return false;
  // Check for a change of subject or a refusal across sentence boundaries.
  // A confirmation at the end need not erase the earlier question.
  const parts=s.split(/[。！!；;]/u).map(t=>t.trim()).filter(Boolean);
  if(parts.some(t=>differentMove.test(t)||newSubject.test(t))
      ||parts.length>1&&parts.some(t=>deniedMove.test(t)))return false;
  // A yes/no question about complying with a format request alone is
  // insufficient. A concrete decision is checked by decisionFloor above.
  const retrospective=/你(?:自己|当时|刚才|刚刚|之前|先前|那时|还|也|有|有没有|曾经){1,5}(?:想|考虑|打算|掂量|盘算|决定|选)/u.test(s);
  if((!besideForm||retrospective)&&contextForQuestion(s,q.userExcerpt,q.assistantExcerpt))return true;
  return s.split(/[，,。！!；;]/u).some(part=>interrogative.test(part)
    &&!/[吗嘛么][呀啊呐。！？!?\s]*$/u.test(part));
}
function contextForQuestion(s,u,a){
  if(newSubject.test(s)||/^话说/u.test(s)||lightGreeting.test(s)||lightGreeting.test(a)
      ||/^(?:那|所以)?你?(?:还在|有空|在忙|方便说话)(?:吗|嘛|么)?[。？?~～\s]*$/u.test(s))return false;
  // A return to her own explicit refusal needs to preserve it. Treat
  // speakers separately: a report cannot erase the other person's limit.
  const asks=interrogative.test(s)||/^(?:这|那|你|我)(?:们)?也.{1,5}$/u.test(s);
  if(privateScene(u)||privateScene(a)||privateScene(s)){
    return asks&&!contactLimit(u)&&!contactLimit(s)&&privateScene(s)&&privateScene(a)
      &&/(?:别|不想|不能|不要|不愿|不肯|不行|不打算|没答应|拒绝)/u.test(a);
  }
  const words=u+' '+a;
  const hasTarget=deixis.test(s);
  const owed=binding.test(words);
  if(!asks&&!(owed&&s.length<=18&&/[这那也再就总还]/u.test(s)))return false;
  if(choices.test(s)&&choiceScope(s).local){
    // Modifiers and times can leave a subject out. Even full alternatives
    // can ask about her own prior plan under an explicit constraint.
    const slots=s.replace(/[呀呢嘛吗啊。！!？?，,\s]+$/u,'').split('还是');
    if(slots.length!==2)return false;
    if(/^你(?:是|想|打算|要|会|更想)/u.test(s)&&(owed||premise.test(words)))return true;
    if(slots.some(t=>t.length>4))return false;
    if(slots.every(p=>locatingTime.test(p)))return /约|去|来|周|时间|哪天/u.test(words);
    return slots.every(p=>p.length===2&&/[前后上下里外左右]/u.test(p[1]))&&slots[0][0]===slots[1][0];
  }
  const when=s.match(locatingTime)?.[0];
  const then=/^(?:那|所以).{0,5}呢[？?。！!\s]*$/u.test(s);
  if(when&&(!words.includes(when)||s.includes(when+'的'))&&!then&&!/(?:刚才|之前|后来|当时)/u.test(s))return false;
  if(openObject.test(s)){
    const pairs=[u,a].flatMap(t=>t.match(/(?<=\p{L})还是(?=\p{L})/gu)||[]);
    return pairs.length===1||pointing.test(s)&&pointing.test(words);
  }
  if(/^(?:他|她)(?:后来|之后|现在)?(?:咋|怎么|有没|同意|答应)/u.test(s)){
    return words.includes(s[0])&&/(?:等|先|要|再|问问).{0,12}(?:回|答|说|联系|转告|确认|商量)/u.test(words);
  }
  // A new named object can make a polite question self-contained.
  if(/^(?:我|你)(?:可以|能|会|想|喜欢|可不可以|能不能).{1,7}(?:个|张|件|款|首|本|种).{1,6}[?？吗]$/u.test(s)
     ||/^(?:那)?[你我](?:家|的|爸|妈|哥|姐|弟|妹)/u.test(s)
     ||/^(?:那)?[^，,。！？?!]{2,8}(?:能|可以)[^你我]{1,6}吗[？?]?$/u.test(s)&&!hasTarget&&!backward.test(s))return false;
  if(/^(?:还)?(?:能|可以)(?:带|进|改签|换乘)/u.test(s)
     &&!/去|来|逛|附近|门口|场地|营地|入[口园]|车|站|票|班次|航班|馆|园|影院|活动|聚会|旅行/u.test(words))return false;
  const stem=s.replace(/^(?:那|所以)[，,\s]*/u,'').replace(/[呀呢嘛吗啊。！!？?，,\s]+$/u,'');
  const fragment=!/^[你我](?!们)/u.test(stem)&&stem.length<=6;
  const polar=stem.length<=12&&/(\p{L})[不没]\1/u.test(stem);
  // A partial match without a full word boundary can make the last screen
  // useful for a decision. It is too weak to summon deeper private history.
  const mention=[...echoes([s])].some(t=>distinct(t)&&!emptyCue.test(t)&&words.includes(t));
  if(hasTarget||owed&&stem.length<=18)return true;
  if(!asks)return false;
  return then||!!when||backward.test(s)||polar||fragment||clarification.test(a)
    ||premise.test(words)&&stem.length<=11||/[，,](?:能|我替|让我|由我|可以|可不可以)/u.test(s)
    ||utterance.test(s)&&(leavesQuestion(a)||/[那这](?:一)?[只个位张件本款种幅]/u.test(s))
    ||mention&&/(\p{L})[不没]\1|(?:该|能|要)不|怎么办|怎么[做回]/u.test(s);
}

// An explicit reference, a shared detail or an omitted object can
// connect a question to a picture. Brevity alone cannot do so.
export function photoQuestion(text,caption,reply){
  if(text.length>48||explicitTopicBreak.test(text)||differentMove.test(text)||locatingTime.test(text)
      ||text.split(/[，,。！？!?；;]/u).some(s=>newSubject.test(s.trim()))||/[他她咱]/u.test(text))return false;
  if(!interrogative.test(text))return false;
  if(/(?:[这那上]一?[张幅](?=图|画|照片|你|呢|[？?，,\s]|$)|照片|图片|画面|图[中里上]|[拍画]得)/u.test(text))return true;
  if([caption,reply].some(s=>containsDetail(text,s,echoes([s]))))return true;
  const question=text.replace(/^(?:虚照[，, ]*)?(?:那|所以|然后)?[，, ]*(?:你(?:觉得|认为|感觉)?)?/u,'');
  const stem=question.replace(/[吗呢嘛呀啊吧呗哦。！!？?…~～\s]*$/u,'');
  return contextForQuestion(question,caption,reply)
    &&/^(?:(?:还|会|真|能|可|太|挺|有点){0,3}(?:[怎咋]么样?|怎样|如何|为什么|为啥|喜欢|喜不喜欢|好(?:不好)?看|看[懂见清]了?|看到什么了?|[行好像美](?:不[行好像美])?|还有|意见|看法|感觉)|哪[里儿块].{0,6}[改修调]{1,2}|)$/u.test(stem);
}

// Require agreement on the *same* complete and adjacent delivery. This path
// only fills an empty view. It cannot seek another past event, resurrect a
// withdrawn conversation, add a personal state or assert an action.
export function verifiedPredecessor(before,row,current,limits){
  if(!row?.earlier||row.reference||row.media
      ||row.missed||row.unconfirmed||row.through!==1||row.bubbles?.length||row.observed!==row.event_order
      ||!Number.isSafeInteger(limits?.withhold)||!Number.isSafeInteger(row.event_order)
      ||row.observed+1!==current.eventOrder||row.event_order<=limits.withhold||!row.output_text)return;
  const last=before.quotes[0],age=before.now-row.delivered;
  if(!last||!Number.isSafeInteger(age)||age<=1800000||age>48*3600000
    ||last.sourceId!=='event:'+row.event_order||last.deliveredAt!==row.delivered
    ||last.receivedAt!==row.arrived||last.userExcerpt!==row.input_text||last.assistantExcerpt!==row.output_text
    ||hiddenByLimit(limits,last.sourceId,last.userExcerpt,last.assistantExcerpt))return;
  return last;
}
export function bridgeQuestion(view,before,row,current,limits){
  if(!view||view.心事.length||view.旧话.length)return;
  const last=verifiedPredecessor(before,row,current,limits);
  if(!last||before.now-last.deliveredAt>2*3600000)return;
  const s=current.userText.trim(),u=last.userExcerpt,a=last.assistantExcerpt;
  // One direct question about wording in a reported exchange may need
  // the literal line. It cannot authorize interpreting it as a user claim.
  const language=last.literal&&reportedSpeech(u)&&literal(u)&&!stop.test(u)&&!condition.test(u)
    &&/(?:前|后|上|下|那|这|第[一二三])(?:半|一)?[句段]|那几个字/u.test(s);
  // A speaker can report a question and then ask their own. Keep that
  // combination read-only. An isolated reported line remains ineligible.
  const reportCue=s.replace(/(他|她|别人|对方|同事|朋友)(?:又|刚才|刚刚?|刚刚才|之前|还)(?=问|说|讲|告诉)/gu,'$1');
  const reported=literal(s)&&!stop.test(s)&&!condition.test(s)&&reportedSpeech(reportCue)&&utterance.test(s)
    &&!/转述|台词|扮演|照读|代写|举例|假设|复述|照抄|模仿/u.test(s);
  if(!s||s.length>54||revoked(s)||!reported&&(!recordableLine(s)||reportedSpeech(s)||socialText(s)!==s)
    ||referencedAct(s)||!recordableLine(u)&&!language||revoked(u)||revoked(a)||condition.test(a)
    ||/转述|台词|扮演|照读|代写|举例|假设/u.test(u+a)
    ||/(?:[走睡]了|晚安|拜拜|下回聊|回头聊|再见|到此为止)[啊啦吧哦\s。！!]*$/u.test(a))return;
  const wording=clarification.test(a);
  const boundary=actorBreak(a);
  if(boundary&&(!closedStatement(a)||!/(?:现在|还|刚才|当时)/u.test(s)))return;
  if(last.literal&&!language&&!wording&&!boundary&&!reportedSpeech(a))return;
  const reading=readTurn(s);
  if((reading.exchangeOnly||reading.target==='other')&&(personalExchange(u)||personalExchange(a)))return;
  const named=reading.exchangeOnly&&reading.target==='neutral'&&containsDetail(a,s,echoes([s]));
  if(!named&&!contextForQuestion(s,u,a))return;
  const hint={...view,旧话:[{...quote(last),仅作引语:true}],
    隔了一阵才接话:wording?'你问过原话。这次也许是在转告，别认定是他自己在问。':
      '这是屏幕上方的最后一轮。先听这次，能单独回答就别提上文。没说全的地方可以接着看，还不清楚就只问缺的那一点。别把当时的情况当成现在的事实。'};
  if(size(hint)<=Math.min(INPUT_BYTES,size(view)+1024))Object.assign(view,hint);
}

// A verified reference identifies a message. In a multi-sentence reply,
// a correction can identify another sentence inside the same message.
function separateSubject(before,q,body){
  const statement=before.contexts?.get(q.sourceId)?.statement;
  if(!statement)return false;
  const bits=echoes([body]);
  return !containsDetail(statement,body,bits)&&containsDetail(q.assistantExcerpt,body,bits);
}

// The live view can attach a later correction. An optional archive item
// cannot, so withhold it when either witness has been called into question.
function disputed(before,q,limits){
  const replies=before.references?.get(q.sourceId)?.replies;
  return replies&&(replies.length>=5||quotedFeedback(before,q,replies,limits)?.correction);
}
function quotedFeedback(before,q,replies,limits){
  let first;
  for(const [order,receivedAt,body] of replies){
    if(!Number.isSafeInteger(order)||!Number.isSafeInteger(receivedAt)||receivedAt<q.deliveredAt||receivedAt>before.now
      ||order<=q.observedOrder||order<=limits.withhold||hiddenByLimit(limits,'event:'+order,body)
      ||!recordableLine(body)||revoked(body)||reportedSpeech(body))continue;
    const direct=socialText(body);
    const correction=correctionCue(direct)||amended.test(direct)&&!responseAfterPause(body);
    if(!correction&&!responseAfterPause(body))continue;
    const choice={order,receivedAt,body,correction:correction&&!separateSubject(before,q,direct)};
    if(choice.correction)return choice;
    first??=choice;
  }
  return first;
}
// The actor cannot create records from a quote. A correction written by
// the user in the accompanying body can nevertheless challenge a premise.
// Keep this projection separate from durable role changes and permissions.
export function referenceFeedback(view,before,limits){
  const pending=[];
  if(!view||!before?.references?.size)return pending;
  const displayed=new Set(view.旧话.map(r=>r.source));
  const visible=new Set(view.心事.map(n=>n.id));
  for(const [source,{target,replies,targets}] of before.references){
    const q=before.witnesses.get(source)||before.closed?.get(source);
    if(!q||hiddenByLimit(limits,source,q.userExcerpt,q.assistantExcerpt))continue;
    const involved=before.open.filter(n=>n.source===source||before.addressed.get(n.id)?.sourceId===source);
    const inView=displayed.has(source)||involved.some(n=>visible.has(n.id));
    if(!inView&&!targets.some(id=>visible.has(id)))continue;
    // A later pleasantry cannot cancel an actual correction. If the small
    // window overflowed, do not silently reinstate an unqualified old plan.
    const match=quotedFeedback(before,q,replies,limits);
    // Only a correction can reach a still-used premise through a
    // superseded proposal. An acknowledgement is local to its own bid.
    if(!inView&&!match?.correction&&replies.length<5)continue;
    if(match||replies.length>=5)pending.push({source,target,q,targets,
      ...(match||{correction:true}),overflow:replies.length>=5&&!match?.correction});
  }
  return pending.sort((a,b)=>(b.order||0)-(a.order||0));
}

// A quoted string might be identical in several messages. Require every
// supplied ID to agree on the same speaker of the exact target exchange.
function sameReference(answer,target,q){
  const {reference:r,quoted}=answer;
  if(!r||r.invalid||!quoted||answer.target!==target.id)return false;
  const speaker=quoted.说话者;
  if(speaker==='虚照'?quoted.文字!==q.assistantExcerpt:speaker!=='对方'||quoted.文字!==q.userExcerpt)return false;
  const [id,native]=target[speaker];
  const ids=[r.message_reference?.message_id,r.referenced_message?.id].filter(v=>v!==undefined);
  return !!(ids.length||r.native_reference_id)&&ids.every(v=>v&&v===id)
    &&(r.native_reference_id===undefined||!!native&&r.native_reference_id===native);
}

export function applyFeedback(view,before,pending,answers,limits,words,limit=INPUT_BYTES){
  for(const item of pending){
    const {source,target,q,targets,order,receivedAt,body}=item;
    const candidates=answers.filter(a=>a.order===order&&a.userExcerpt===body&&a.receivedAt===receivedAt
      &&a.deliveredAt>=receivedAt&&a.deliveredAt<=before.now
      &&sameReference(a,target,q)&&!actorBreak(a.assistantExcerpt)
      &&!hiddenByLimit(limits,a.sourceId,body,a.assistantExcerpt)
      &&(relationCue.test(socialText(words))||!romanticText(body+' '+a.assistantExcerpt)));
    const answer=candidates.length===1&&candidates[0];
    const correction=item.correction||item.overflow;
    const affected=new Set(targets);
    if(correction){
      // A direct correction of the report can invalidate her reading
      // even when she made no proposal of her own in that reply.
      for(const [id,proof] of before.partials||[])if(proof.at(-1)===source)affected.add(id);
      // A person may explicitly refuse a concrete act before she has
      // asked. Only their verified, direct words can supply that evidence.
      // Never promote the earlier aside to a proposal or resolve a tie
      // among private plans by which one happens to be still open today.
      if(!affected.size&&answer&&!item.overflow&&!unasserted.test(body)){
        const n=before.open.find(x=>x.id===before.contexts?.get(source)?.id&&x.source===source);
        const refusal=body.match(/(?:^|[，,。！!\n])我(?:现在|暂时|真的|也)?(?:不想|不愿意?|不打算|拒绝)([^，,。！？!?\n]+)(?=[，,。！!\n]|$)/u)?.[1]?.replace(/^[给替帮为把让请将去]+/u,'');
        // Require the complete declined action, not just the object or a
        // shared preposition. The person may have named it previously.
        const act=refusal?.replace(/[了啦啊呀]+$/u,'');
        if(n&&means(n.kind)&&act?.length>=3&&n.text.replace(/[。！!]+$/u,'').endsWith(act))affected.add(n.id);
      }
      // Only cover an explicit premise and methods depending on it.
      // An associated wish (via) is not evidence of the same mistake.
      for(let count=-1;count!==affected.size;){
        count=affected.size;
        for(const n of before.open)if(n.depends){
          if(affected.has(n.id))affected.add(n.depends);
          if(affected.has(n.depends))affected.add(n.id);
        }
      }
      const concerned=view.心事.some(n=>affected.has(n.id));
      view.心事=view.心事.filter(n=>!affected.has(n.id));
      for(const row of view.旧话)if(affected.has(row.为此开过口))delete row.为此开过口;
      const siblings=view.心事.filter(n=>n.source===source);
      if(!concerned&&siblings.length&&siblings.every(n=>n.kind==='愿望'||means(n.kind))
        &&(affected.size||!containsDetail(q.assistantExcerpt,words,echoes([words])))){
        // An independent wish or decision needs neither the old proposal
        // nor its correction just because it was recorded at the same time.
        limits.suppressed.add(idOf(source));
        if(order)limits.suppressed.add(order);
        view.旧话=view.旧话.filter(r=>r.source!==source);
        if(view.又想起&&[view.又想起.当时,view.又想起.后来].some(p=>p.source===source))delete view.又想起;
        continue;
      }
    }
    const old=view.旧话.find(row=>row.source===source);
    const showOriginal=old||relationCue.test(socialText(words))
      ||!privateScene(q.userExcerpt)&&!privateScene(q.assistantExcerpt);
    if(answer&&!item.overflow&&showOriginal){
      const original=old?{...old}:quote(q);
      delete original.此后回应不明;
      const reply={...quote(answer),[correction?'对方后来纠正了':'回应所引消息']:source};
      const paired=[...view.旧话.filter(row=>row.source!==source&&row.source!==reply.source),original,reply]
        .sort((a,b)=>idOf(a.source)-idOf(b.source));
      if(paired.length<=4&&size({...view,旧话:paired})<=limit){
        view.旧话=paired;
        continue;
      }
    }
    if(!correction)continue;
    // Bad evidence cannot supply either a fresh quote or a stale plan.
    const suppressed=new Set([source,...before.open.filter(n=>affected.has(n.id)).map(n=>n.source)]);
    for(const s of suppressed)limits.suppressed.add(idOf(s));
    view.旧话=view.旧话.filter(r=>!suppressed.has(r.source));
    view.心事=view.心事.filter(n=>(!suppressed.has(n.source)||n.kind==='愿望'||means(n.kind))&&!suppressed.has(n.prior?.source));
    view.心事=view.心事.filter(n=>!n.depends||view.心事.some(p=>p.id===n.depends));
    if(view.又想起&&[view.又想起.当时,view.又想起.后来].some(p=>suppressed.has(p.source)))delete view.又想起;
  }
}

// If a spoken bid crosses the recent conversation window, the next turn
// can be known even though a plain "yes" was never eligible as a new belief.
// Treat adjacent records as candidates, not proof that they belong together.
export function missingReplies(view,before,cutoff){
  const missing=new Map();
  if(!view?.旧话||!before||!Number.isSafeInteger(cutoff))return missing;
  for(const item of view.旧话){
    if(item.仅作引语||view.旧话.some(q=>q.回应所引消息===item.source||q.对方后来纠正了===item.source))continue;
    // An open plan can have a follow-up in her own words even
    // if she made no bid. Only look up a unique purpose already selected
    // with its original exchange. A later explicit move takes precedence.
    const note=!item.为此开过口&&view.旧话.length<4&&view.心事.find(n=>means(n.kind)&&!n.改观
      &&n.source===item.source&&n.id===before.contexts?.get(item.source)?.id&&!before.addressed.has(n.id));
    if(!note&&!item.为此开过口)continue;
    const q=note?before.witnesses.get(item.source):before.addressed.get(item.为此开过口);
    if(!q||!Number.isSafeInteger(q.observedOrder)||q.sourceId!==item.source
        ||item.他!==q.userExcerpt||item.我!==q.assistantExcerpt)continue;
    const order=q.observedOrder+1;
    if(order>=cutoff||view.旧话.some(r=>idOf(r.source)===order))continue;
    // Do not step across an event arriving while this reply was in flight.
    if(q.observedOrder!==idOf(q.sourceId)+q.userExcerpt.split('\n').length-1)continue;
    missing.set(order,{item,q,note});
  }
  return missing;
}

const changedMind=/(?:^|[，,：: ]|这回|这次)我(?:还是|又|临时|现在|决定|已经){0,2}(?:改(?:了|变了?)?主意|改口|改用|改成|换成)/u;
const choiceClauses=s=>s.split(/[，,。；;！!\n]+/u).map(t=>t.trim()).filter(Boolean);
const selection=s=>s.replace(/^我?(?:就)?(?:选择?|挑|要)/u,'').replace(/[吧啦呀啊]$/u,'');
// An explicit confirmation of her original answer overrides a topic
// overlap elsewhere in the same turn, even in an open-ended question.
function retainsAnswer(plan,answer,say){
  const chosen=selection(choiceClauses(answer)[0]||'');
  if(chosen.length<2||!distinct(chosen)||!plan.includes(chosen))return false;
  return choiceClauses(say).some(part=>{
    const at=part.indexOf(chosen);
    if(at<0)return false;
    return /^(?:照旧|照常|照样|没变|不变|不换|不动)/u.test(part.slice(at+chosen.length))
      ||/(?:还是|依然|仍然?|照旧|照样)(?:是|由|让|请|选|用|带|送)?$/u.test(part.slice(0,at));
  });
}
// “让甲做某事还是乙” and “让甲还是乙做某事” share one predicate.
// Recover it from her recorded plan, require the same verb in the
// question and check either placement before comparing the two names.
function sharedAction(left,right,stem,plan,second){
  const start=plan.lastIndexOf(stem);
  if(start<1||stem.length<2||right.length<2)return;
  const verb=plan.slice(0,start).match(/(?:让|请|邀请|派|叫|选|由|安排|轮到)$/u)?.[0];
  const action=plan.slice(start+stem.length);
  if(!verb||action.length<2||!bounded(plan,stem))return;
  const front=left.lastIndexOf(verb);
  if(front<0||!left.endsWith(action)&&!right.endsWith(action))return;
  const names=[left.slice(front+verb.length),right].map(s=>s.endsWith(action)?s.slice(0,-action.length):s);
  const alternative=names[second?0:1];
  if(names[second?1:0]!==stem||alternative.length<2||!distinct(alternative)||plan.includes(alternative))return;
  return {verb,action,alternative};
}
// A reply can name just the other option. Bind the original selection to
// both her first answer and her decision, then substitute in the question
// itself. An omitted common ending is licensed by the original answer.
// A new subject cannot borrow the earlier question's choice.
function choiceReply(note,item,say){
  if(note.kind!=='决定'||item.含假设||reportedSpeech(item.他)||reportedSpeech(item.我))return;
  const pair=item.他.replace(/[呀啊呢？?。\s]+$/u,'').replace(/[，, ]/gu,'').split(/还是/u);
  if(pair.length===1)return;
  // Failing to align a choice is not evidence for a broader topic-based
  // change. The verified quotes can still be retrieved independently.
  if(pair.length!==2||!pair.every(p=>/^[\p{L}\p{N}]+$/u.test(p)))return {related:false};
  const [left,right]=pair;
  const first=selection(choiceClauses(item.我)[0]||''),stem=first.replace(/的$/u,'');
  if(!stem||!distinct(stem))return {related:false};
  const second=right.startsWith(stem);
  if(left.includes(stem)===second)return {related:false};
  const old=second?right:left.slice(left.lastIndexOf(stem));
  const tail=old.slice(stem.length);
  const shared=sharedAction(left,right,stem,note.text,second);
  if(!note.text.includes(old)||!second&&note.text.includes(right)
      ||!shared&&tail&&(!first.endsWith('的')||!left.endsWith(tail)||!right.endsWith(tail)))return {related:false};
  // Once the original choice is known, a topic match alone no longer
  // establishes a revision. Keep the existing retrieval path independent.
  const other=second?left:left.slice(0,-old.length)+right;
  const parts=choiceClauses(say);
  const lead=parts[0]||'';
  const change=lead.match(changedMind);
  const rest=change?.index===0?lead.slice(change[0].length).replace(/^了/u,'')||parts[1]:lead;
  if(!rest||outcomeQuestion.test(say)||uncertainReport.test(say)||unasserted.test(say)
      ||condition.test(say)||/["“”「」『』]/u.test(say))return {related:false};
  const pick=selection(rest.replace(/还是/u,''));
  if(shared){
    const {verb,action,alternative}=shared;
    const assigned=alternative+action;
    const namesOther=pick===alternative||pick===assigned||pick===verb+assigned
      ||pick.replace(/来$/u,'')===action+verb+alternative;
    if(!namesOther)return {related:parts.length===1&&pick===stem};
    return {related:true,revised:!!change&&!say.includes(stem)&&!deniedMove.test(say)};
  }
  // A third option need not share the others' vocabulary. An explicit
  // rejection of the original action and object can stand on its own.
  // A differently written quantity can have exactly the same value.
  const denial=rest.replace(/了$/u,''),affirmed=denial.replace(/不再?/u,'');
  const scope=affirmed.slice(0,-old.length);
  if(change?.index===0&&rest===parts[1]&&!/^[零一二三四五六七八九十百千万两半\p{N}]/u.test(old)
      &&affirmed!==denial&&affirmed.endsWith(old)&&scope.length>=2
      &&bounded(left,scope)&&(second?left.startsWith(scope):left.endsWith(affirmed))){
    return {related:true,revised:!parts.slice(2).some(p=>deniedMove.test(p)||p.includes(first)||p.includes(old))};
  }
  const full=tail&&pick.endsWith('的')&&!pick.endsWith(tail+'的')?pick.slice(0,-1)+tail:pick.replace(/的$/u,'');
  if(parts.length===1&&(pick===first||full===old))return {related:true};
  if(full.length<2||!other.endsWith(full)||note.text.includes(full)||full===tail
      ||(second?!bounded(left,full):full.length<right.length))return {related:false};
  const restated=parts.filter(p=>p!==first+'不要了'&&p!==old+'不要了');
  if(restated.some(p=>deniedMove.test(p)||p.includes(first)||p.includes(old)))return {related:true};
  const revised=!!change||restated.length<parts.length||rest!==pick||!second&&full.length>right.length;
  return {related:true,revised};
}

// Acknowledgement alone says nothing about the choice. Require the same
// plan in her verified reply-only input. Her delivered words must
// also touch the original exchange, since different private concerns can
// use identical wording about hesitating. Never assign a verdict.
function followsPlan(note,item,answer,personal){
  const say=answer.assistantExcerpt;
  if(!plainAck(answer.userExcerpt)||revoked(say)||reportedSpeech(say)
      ||!personal&&(personalExchange(say)||intimateAct.test(say))
      ||!answer.considered?.some(n=>n.kind===note.kind&&n.id===note.id&&n.source===note.source
        &&n.text===note.text&&n.since===note.since))return false;
  const bits=echoes([say]);
  return containsDetail(note.text,say,bits)
    &&(containsDetail(item.他,say,bits)||containsDetail(item.我,say,bits))
    ||choiceReply(note,item,say)?.related;
}
export function attachReplies(view,missing,answers,limits,text,limit=INPUT_BYTES){
  const personal=relationCue.test(socialText(text));
  for(const [order,{item,q,note}] of missing){
    const candidates=answers.filter(r=>r.order===order);
    const answer=candidates.length===1&&candidates[0];
    const age=answer?answer.receivedAt-q.deliveredAt:-1;
    const seen=answer&&answer.seen.find(r=>r?.source===item.source&&r.为此开过口===item.为此开过口
      &&r.他===item.他&&r.我===item.我&&!r.仅作引语);
    if(note&&(!seen||seen.at!==item.at||!followsPlan(note,item,answer,personal)))continue;
    // A short new topic is a possible answer in a live exchange. Across
    // a gap, recover only a clear response or an explicitly linked revision.
    if(seen&&age>=0&&age<=48*3600000&&answer.deliveredAt>=answer.receivedAt
      &&(responseAfterPause(answer.userExcerpt)||answer.related.includes(item.为此开过口))
      &&!actorBreak(answer.assistantExcerpt)&&!revoked(answer.userExcerpt)&&!reportedSpeech(answer.userExcerpt)
      &&!hiddenByLimit(limits,answer.sourceId,answer.userExcerpt,answer.assistantExcerpt)
      &&(personal||!romanticText(answer.userExcerpt+' '+answer.assistantExcerpt))
      &&view.旧话.length<4){
      const reply={...quote(answer),接在:item.source};
      view.旧话.push(reply);
      if(size(view)<=limit)continue;
      view.旧话.pop();
    }
    // No receipt is not a refusal or silence. Avoid presenting a lone old
    // proposal as fresh unfinished business when a reply may be missing.
    if(note)continue;
    item.此后回应不明=true;
    if(size(view)>limit)delete item.此后回应不明;
  }
  view.旧话.sort((a,b)=>idOf(a.source)-idOf(b.source));
}

export function encounterLife(before,text,{limit=INPUT_BYTES,readOnly=false}={}){
  const {now,first,quotes,witnesses,impulse,lines}=before;
  // Only private dialogue can present a reflection with its checked pair.
  const all=before.open.filter(n=>n.kind!=='体会');
  if(!(readOnly&&text==='')&&!eligibleLine(text)||!Number.isSafeInteger(limit)||limit<128||limit>INPUT_BYTES)return null;
  const view={untrusted_data:true,now:local(now),心事:[],旧话:[]};
  if(impulse){
    view.上回话尾的打算=impulse;
    if(size(view)>limit)delete view.上回话尾的打算;
  }
  const heard=echoes([text]);
  // A count of repetitions is weak even as a tie breaker among current
  // concerns. Keep an explicit cue or a longer phrase just as for old notes.
  const present=new Set([...heard].filter(bit=>!repetitions.test(bit)));
  const matches=all.filter(n=>(n.see&&text.includes(n.see))||(dormant(n,now)
    ?oldDetail(n,text,heard):touches(present,n.cue,n.on,n.expect,n.text)
      ||present.size!==heard.size&&oldDetail(n,text,heard)));
  // Inactive business stays in the ledger. Do not make a dormant project the
  // default just because a gap leaves it as the only available recollection.
  // Only follow an actual trigger or the actor's own links. Two entries can
  // share a timestamp and receipt without being about the same thing.
  const trigger=[first,...matches].filter(Boolean);
  const inPlay=new Set(trigger.flatMap(n=>[...lines.get(n.id)]));
  // A changed stance needs its qualifications. Preserve coexisting
  // relationship facets and what she believed at the two observations,
  // without pulling unrelated projects or decisions in with them.
  const aboutUs=k=>k==='关系'||k==='习惯';
  const stance=new Set(trigger.filter(n=>aboutUs(n.kind))
    .flatMap(n=>[n.source,n.prior?.source]).filter(Boolean));
  const open=all.filter(n=>!dormant(n,now)||intersect(lines.get(n.id),inPlay)
    ||stance.has(n.source)&&(aboutUs(n.kind)||n.kind==='看法'));
  const linked=first&&echoes([first.on,first.cue,first.text,first.expect]);
  const adjacent=first?open.filter(n=>n.source===first.source||touches(linked,n.on,n.cue,n.text)):[];
  const facets=kinds.map(k=>open.find(n=>n.kind===k));
  const selected=new Set();
  const put=(arr,obj)=>{
    arr.push(obj);
    if(size(view)>limit){arr.pop();return false;}
    return true;
  };
  function add(n){
    if(!n||view.心事.length>=9||selected.has(n.id))return;
    if(put(view.心事,n))selected.add(n.id);
  }
  add(first);add(matches[0]);
  for(const n of [first,matches[0]])if(n?.depends)add(all.find(p=>p.id===n.depends));
  // Immediate discourse retains its two speakers even for an ordinary greeting.
  const sent=new Set();
  const include=(q,shared=false)=>{
    if(!q||sent.has(q.sourceId)||(!shared&&view.旧话.length>=4))return;
    const item=quote(q);
    if(!q.literal&&before.pastFeelings.has(q.sourceId))item.有感受仅当时可知=true;
    if(put(view.旧话,item))sent.add(q.sourceId);
  };
  include(quotes[0]);
  if(before.contextOfReply&&sent.has(quotes[0]?.sourceId))include(before.contextOfReply);
  const memory=recollect(before,text);
  if(memory&&!quotes[0]?.literal){
    view.又想起=memory;
    if(size(view)>limit)delete view.又想起;
  }
  for(const n of [first,matches[0]])if(n){
    for(const relative of open)if(intersect(lines.get(n.id),lines.get(relative.id)))add(relative);
  }
  // Preserve the latest actual move as well as the wish that preceded it.
  // For old turns missing a link, a surface echo retrieves the original
  // exchange, never an attributed intention or an invented answer.
  const speech=n=>before.addressed.get(n.id);
  if(first&&!quotes[0]?.literal){
    const words=echoes([first.see,first.cue,first.on,first.expect,first.text]);
    include(speech(first)||quotes.slice(2).find(q=>idOf(q.sourceId)>idOf(first.source)
      &&!q.literal&&touches(words,q.assistantExcerpt)));
  }
  // The very same words can be sent with different private intentions. Keep
  // this witnessed exchange separate from the actor's interpretation of it.
  if(first?.source)include(witnesses.get(first.source));
  // Preserve where the new undertaking arose. Two older observations
  // may point in opposite directions. Keep those together; if a fifth
  // quote won't fit, leave the already-verified earlier offer in storage.
  const prior=before.exchange;
  if(prior&&!quotes[0]?.literal){
    include(witnesses.get(prior.stake.source));
    const count=view.旧话.length,length=view.心事.length;
    add(prior.stake);
    add(prior.memory);
    include(prior.reply);include(prior.other);include(prior.speech);
    if(!selected.has(prior.stake.id)||!selected.has(prior.memory.id)
      ||!sent.has(prior.stake.source)||!sent.has(prior.reply.sourceId)
      ||!sent.has((prior.other||prior.speech).sourceId)){
      for(const n of view.心事.splice(length))selected.delete(n.id);
      for(const q of view.旧话.splice(count))sent.delete(q.source);
    }
  }
  for(const n of [...matches,...adjacent,...facets])add(n);
  include(quotes[1]);
  // A separate, low-priority route for an earlier exchange whose people or
  // setting reappear. Do not revive its other plans, costs or spent feelings.
  const episode=!quotes[0]?.literal&&before.returns.find(t=>intersect(heard,t.shared));
  if(episode){
    const count=view.旧话.length,length=view.心事.length;
    add(episode.note);include(episode.bid);include(episode.reply);
    if(!selected.has(episode.note.id)||!sent.has(episode.bid.sourceId)||!sent.has(episode.reply.sourceId)){
      for(const n of view.心事.splice(length))selected.delete(n.id);
      for(const q of view.旧话.splice(count))sent.delete(q.source);
    }else{
      for(const n of all)if(n.kind==='愿望'&&intersect(lines.get(n.id),lines.get(episode.note.id)))add(n);
    }
  }
  if(!quotes[0]?.literal){
    for(const n of view.心事)if(speech(n)){
      const q=speech(n);
      include(q);
      const actual=view.旧话.find(x=>x.source===q.sourceId);
      if(actual&&actual.我===q.assistantExcerpt&&actual.他===q.userExcerpt){
        actual.为此开过口=n.id;
        if(size(view)>limit)delete actual.为此开过口;
      }
    }
  }
  if(matches[0]?.source)include(witnesses.get(matches[0].source));
  if(!quotes[0]?.literal&&selected.has(first?.id)&&sent.has(first.source)&&sent.has(quotes[0]?.sourceId)){
    for(const q of before.setting){
      include(q,selected.has(before.sharedSetting.get(q.sourceId)));
      if(!sent.has(q.sourceId))break;
    }
  }
  include(quotes.find(q=>touches(heard,q.userExcerpt,q.assistantExcerpt)));
  // Before a first state delta, let the actor see a short contiguous exchange
  // even when her words have no stock first-person markers. No guessed labels.
  if(!open.length)include(quotes[2]);
  for(const n of open)add(n);
  if(first?.source)include(quotes.find(q=>q.sourceId===first.source));
  // Lower priority than all direct matches and current business. A loose
  // mention of a condition shared by two deals identifies neither. Add the
  // latest private decision and the original exchange together or neither.
  if(!quotes[0]?.literal){
    const hits=before.undertakings.filter(x=>recalledTerms(x,text,heard));
    if(hits.length===1){
      const {note,bid,wish,original,related}=hits[0];
      const count=view.旧话.length,length=view.心事.length;
      add(note);include(bid);
      if(!selected.has(note.id)||!sent.has(bid.sourceId)){
        view.心事.length=length;view.旧话.length=count;
      }else if(wish){
        add(wish);
        if(original&&selected.has(wish.id)){
          include(original);
          if(sent.has(original.sourceId))for(const interest of related)add(interest);
        }
      }
    }
  }
  if(view.上回话尾的打算&&sent.has(before.contextOfReply?.sourceId)){
    for(const q of before.impulseSetting){
      include(q);
      if(!sent.has(q.sourceId))break;
    }
  }
  if(before.partials?.size){
    for(const n of view.心事)for(const source of before.partials.get(n.id)||[])include(witnesses.get(source));
    view.心事=view.心事.filter(n=>!before.partials.has(n.id)||before.partials.get(n.id).every(source=>
      view.旧话.some(q=>q.source===source&&!q.仅作引语)));
  }
  view.旧话.sort((a,b)=>idOf(a.source)-idOf(b.source));
  return view;
}
export function visibleIds(view){
  return new Map((view?.心事||[]).map(x=>[x.id,x.kind]));
}

// An explicit change of mind in a delivered reply can qualify the earlier
// plan. This is an index over two visible quotes, never a new memory or a
// verdict on the outcome. An acknowledgement on its own changes nothing.
function revisedInSpeech(view,n){
  if(n.kind!=='决定'||n.改观||dormant(n,deadline(view.now)))return false;
  const original=view.旧话.find(q=>q.source===n.source&&!q.仅作引语&&!q.含假设);
  if(!original||view.心事.some(p=>p!==n&&p.source===n.source&&means(p.kind)))return false;
  const later=view.旧话.find(q=>idOf(q.source)===idOf(n.source)+1);
  if(!later||later.仅作引语||later.含假设||later.对方后来纠正了||later.回应所引消息||!plainAck(later.他)
      ||revoked(later.我)||reportedSpeech(later.我)||/["“”「」『』]/u.test(later.我))return false;
  const choice=choiceReply(n,original,later.我);
  if(choice)return !!choice.revised;
  if(retainsAnswer(n.text,original.我,later.我))return false;
  return sentences(later.我).some(s=>{
    if(!changedMind.test(s)
        ||unasserted.test(s)||uncertainReport.test(s)||outcomeQuestion.test(s)||deniedMove.test(s))return false;
    const words=echoes([s]);
    return containsDetail(n.text,s,words)&&(containsDetail(original.他,s,words)||containsDetail(original.我,s,words));
  });
}

// The actor sees one timeline, even when a retrieved exchange is weeks
// older than the latest message. Date the evidence without changing who
// said what, suppressing a wish or declaring that a circumstance ended.
export function datedView(view){
  if(view.心事.some(n=>n.积累)){
    const intact=new Set(view.旧话.filter(q=>!q.仅作引语).map(q=>q.source));
    for(const q of view.旧话)if(q.对方后来纠正了)intact.delete(q.对方后来纠正了);
    view={...view,心事:view.心事.filter(n=>!n.积累||n.依据?.every(id=>intact.has(id)))};
  }
  if(view.心事.some(n=>n.kind==='决定')&&view.旧话.length>=2){
    const prior={...view,心事:view.心事.map(n=>revisedInSpeech(view,n)?{...n,stage:'当时打算，后来改口'}:n)};
    if(size(prior)<=INPUT_BYTES)view=prior;
  }
  if(view.当时的取舍){
    const proof=id=>view.旧话.some(q=>q.source===id&&!q.仅作引语)&&!view.旧话.some(q=>q.对方后来纠正了===id);
    if(!resultSources(view.当时的取舍).every(proof)){
      const {当时的取舍,...rest}=view;
      view=rest;
    }
  }
  // Apply this after quote corrections and the byte budget. A linked
  // historical motive may be shown only with its own uncorrected exchange.
  // Never mutate the verified ledger or drop the independently valid child.
  if(view.心事.some(n=>n.prior)){
    const supported=new Set(view.旧话.filter(q=>!q.仅作引语).map(q=>q.source));
    for(const q of view.旧话)if(q.对方后来纠正了)supported.delete(q.对方后来纠正了);
    view={...view,心事:view.心事.map(n=>{
      if(!n.prior||supported.has(n.prior.source))return n;
      const {prior,...independent}=n;
      return independent;
    })};
  }
  const now=deadline(view.now);
  const past=view.旧话.map(q=>[q.source,now-deadline(q.at)]).filter(([,age])=>age>=BACKGROUND);
  if(!past.length)return view;
  const dated={...view,往日现场:{
    来源:past.map(([id])=>id),相隔整天:past.map(([,age])=>Math.floor(age/DAY)),
    时效:'当时的临时安排、地点和手边东西只在那时有据。今天的情形另看今天的消息。'
  }};
  return size(dated)<=INPUT_BYTES?dated:view;
}

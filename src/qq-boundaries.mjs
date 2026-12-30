// Reconstruct explicit limits from this contact's own direct messages.
// A boundary can suppress a stale suggestion even if generation failed or
// omitted an update. It never declares mutual consent or forces her feelings.
import {safe,sensitive,DAY,idOf} from './qq-self.mjs';
import {styleAct,speechReading,speechScope,refersToSpeech,discussesSpeech,ambiguousSpeech,praise,denies,intentScript,leavesQuestion,asksToReconsider} from './qq-speech.mjs';
import {noPrivateReply,withdrawsPrevious} from './qq-pacing.mjs';

// This projection is for routing and retrieval only. Never rewrite either
// speaker's message or a receipt. In “喜欢我画的画”, the object is the work.
// In “我对同事说，…”, a reported utterance has a different addressee.
const reported=/(?:回|答|回了|回答|回复了|问了|告诉了|提醒了|劝了)(?:他|她|别人|人家|小[一-龥])|(?:他|她|对方|同事|朋友|室友|小[一-龥])(?:问|跟|和|对)我|(?:我|你)(?:刚才|上次|也|想|会|曾|又|还)?(?:对|跟|向|给)(?![我你](?!们))[^。，,！？!?\s]{1,10}(?:说|讲|提|表白|告白|解释|发消息|发了|坦白|回答|问|回复|道歉)|(?:我|你)(?:劝|告诉|问过?|回复|安慰|答应|跟|对)(?:他|她|同事|朋友|同学|小[一-龥])|(?:他|她|室友|同事|闺蜜|朋友|同学|有人|别人)(?:对我|问我|和我|跟我)?(?:说|讲|问|告诉)|(?:我和|你和|我跟|你跟|我与|你与)(?:他|她|别人|同事|朋友|小[一-龥])|(?:我|你).{0,5}(?:对|向)(?:他|她|别人)(?:表白|告白)/u;
const hasDifferentObject=/(?:喜欢|爱|在乎|信任|相信|讨厌|感谢|惦记|在意|欣赏|担心|夸|羡慕)(?:了|过|上)?[我你](?:们|俩|的(?![呀呢吧吗啊。!！?？\s]|$)|也|[一-龥]{1,8}的(?![吧吗啊呀？?！!。 \s]|$))/gu;
// A reported utterance can end in the middle of the sentence. Only a
// fresh, directly addressed question can reopen that span in this clause.
function directTail(s){
  const split=s.match(/[，,；;]\s*(?:那(?:么)?|不过|倒是|可是|所以|虚照[，, ]*)\s*((?:你|咱俩|我们俩)[^，,；;。！？!?\n]{2,48}[？?]?)$/u);
  return split&&/(?:吗|呢|嘛|么|不|[？?]|怎么想|怎么看|愿不愿意|会不会)$/u.test(split[1])
    &&(reportedSpeech(s.slice(0,split.index))||outsider.test(s.slice(0,split.index))||socialRole.test(s.slice(0,split.index)))
    ?split[1]:s;
}
export function socialText(t){
  if(typeof t!=='string')return '';
  // Remove a complete quoted utterance before splitting it: punctuation
  // inside quotation marks still belongs to the quoted speaker.
  const direct=t.replace(/“[^”]{0,3000}”|「[^」]{0,3000}」|『[^』]{0,3000}』|‘[^’]{0,3000}’|"[^"]{0,3000}"/gu,'…');
  return direct.split(/([。！？!?\n])/u).map(s=>{
    s=directTail(s);
    if(reported.test(s)||/你们(?:俩|之间|的)?(?:关系|一起)|(?:我|你)和[^，。！？!?你我]{1,8}的关系|台词|转述|请复述|演一段/u.test(s))return '';
    return s.replace(hasDifferentObject,'某个东西');
  }).join('');
}
export const reportedSpeech=t=>reported.test(t);

// Two pronouns alone can introduce an errand, a book, or reported speech.
// Require a personal predicate or an unfinished question about the pair.
export const relationCue=/(?:我对你|你对我)(?:来说|而言|.{0,6}(?:有感觉|有好感|动心|什么感觉|什么看法|什么感情|是怎么想的|重要吗|认真吗))|(?:我们俩?|咱们|我俩|咱俩|你和我|我和你|我对你|你对我)(?:[，, ]?(?:之间|现在|到底|还|真的|以后|一直|一直都|曾经|当初|究竟|算不算|是|到底是|算是){0,4}(?:算什么|是什么|是什麼|在一起|能走多远|有以后|有未来|会怎样|还有可能|有可能|做朋友|是朋友|是恋人|是搭档|是情侣|是什么人|有多重要)|(?:呢|吗|啊)?[？?…]+$)|你怎么看我|我在你.{0,5}(?:算|是|什么|位置)|我算(?:你|什么)|(?:信不过|敢信|信不信)我(?=[吗嘛么啊呀呢吧？，,。!?！\s]|$)|(?:信任|信得过|相信|喜欢|在乎|在意|愿意陪|爱|讨厌|怕不怕|会想|珍惜)我|(?:信任|相信|喜欢|在乎|在意|爱|讨厌)你|跟你(?:交往|谈恋爱|处对象|在一起)|跟我(?:交往|谈恋爱|处对象|在一起)|(?:你|我|我们|咱们).{0,10}(?:交往|谈恋爱|处对象|告白|表白|关系|暧昧|分手|约会|只是朋友)|只(?:想|能)?(?:做|当)(?:普通)?(?:朋友|搭档)/u;
const intimate=/亲近|亲密|谈对象|谈朋友|处对象|恋爱|交往|情侣|爱人|恋人|男友|女友|[男女]朋友|喜欢(?:上|的是)?[你我他她]|爱(?:上|着|的是)?[你我他她]|在一起|动心|心动|告白|表白|喜欢的(?:人|是)|牵手|接吻|吻[他她你我]|亲[他她你我]|撒娇|追[他她你我]|暧昧|约会|分手|谈感情|当对象|求婚|在你心里|靠近[你我他她]|老婆|老公|宝贝|叫你亲爱/u;
const trust=/稿[件纸子]|校对|校稿|挑错|信任|信我|信得过|信不过|相信|能信|放心|保密|守密|泄密|秘密|守信|失约|指望|靠得住|靠谱|校样|不外传|守口如瓶|保管/u;
const label=/[你我]俩|你和我|我和你|咱俩|[我你]在[你我].{0,5}(?:算|是|什么)|我算什么|我们.{0,6}(?:关系|算什么|是什么|到底)|我对你来说|我在你心里/u;
export const romanticText=t=>{const surface=socialText(t);return intimate.test(surface)||label.test(surface);};
// 你俩 denotes the addressee plus somebody else. This pronoun alone
// cannot be evidence of intimacy with the speaker. Other cues still count.
export function personalExchange(t){
  return !!contactLimit(t)||romanticText(t.replaceAll('你俩','他们'))||relationCue.test(socialText(t));
}
export function facetOf(t){
  if(intimate.test(t))return 'closeness';
  if(trust.test(t))return 'trust';
  if(/搭档|合作|分工|一起做|队友|合伙|朋友|友情|友谊/u.test(t))return 'companionship';
  return 'other';
}
export const plainAck=t=>/^(?:嗯+|唔+|哦+|啊+|呃+|昂+|噢+|好(?:啊|的|吧|呀|哦|啦)?|成|行(?:吧|啊)?|对(?:呀|啊|的)?|不|是(?:的|啊)?|可以|随便|随你|都行|知道了|哈哈+|收到|明白|谢谢)[\s…！!?？。.～~]*$/u.test(t.trim());
// Deferral is a reply to an invitation, but leaves it unresolved.
export const deferring=t=>/^(?:那|嗯|等下|等会儿)?[，, ]*(?:让|容|给)?我(?:先|再|还得|想再|要再|还要|得|自己|仔细){0,3}(?:想想|想一想|考虑(?:考虑|一下)|琢磨(?:琢磨|一下|下)|缓缓|一点时间|点时间|没想好|没决定|还没决定)[吧啊呀，, ]*(?:可以吗|好吗|好不好|行吗|成吗|行不行)?[。！？!?…\s]*$/u.test(t.trim());
export const responseAfterPause=t=>deferring(t)||plainAck(t)||/^(?:不(?:是|要|会|想|愿意)?|愿意|我愿意|当然|第二个|第一个|前者|后者|左边|右边|我也是|算了吧|你呢|你说呢|才不|真的|没错|那就这样|为什么|就它|都要|都不要|算|不算|好像是)[\s嘛呀啊呢吧…！!?？。.～~]*$/u.test(t.trim());

const passage=/故事|电影|小说|台词|角色|模拟|扮演|翻译|转述/u;
const narrative=/你(?:以为|觉得|猜|问|说)我|你是不是|我(?:没|没有|何时|什么时候|哪有|不曾|不记得)说|我(?:朋友|同学|室友|前任|闺蜜)|别人|有(?:个)?人说|他说|她说|要是|假如|如果|不代表|不是(?:说|因为)?我?不|并非|只是举例|曾说|开个?玩笑|发错|逗你的|才怪/u;
const retract=/(?:^|[。!?！？，,\s])(?:(?:我|你|请|就|先|请你|刚才|刚刚|上面|前面|前一条|上一条|上一句|那条|那句|我说的|的话|这句|这条|这段|之前|都|不小心|想|这|那|条|句|话|消息|是|只|只是|给你|和你|跟你){0,10}[，, ]*)?(?:当我没说|我发错(?:人|了)|发错(?:人|了|窗口|消息|地方)|撤回(?:刚才|上|前|那|这)|收回(?:刚才|上|前|那|这)|不算数|不作数|开玩笑的|说着玩的|别当真)/u;
// A request to retract may put the referenced message before the verb.
// An apology is not the content being retracted. In contrast a correction
// after substantive content in this same message affects only that message.
const priorObject=/(?:刚才|刚刚|前面|上面)?(?:我(?:[发说讲]的)?)?(?:上|前|那|刚才|刚刚)一?[条句段](?:消息|话)?|(?:刚才|刚刚|前面|上面)我?[讲说发]的(?:话|消息)?/u;
const undoVerb=/(?:撤回|收回|发错(?:了|人|消息|窗口|地方)?|不算数|不作数|当我没说|别当真)/u;
function retraction(t){
  if(withdrawsPrevious(t))return 'prior';
  if(typeof t!=='string'||/[“”「」『』"‘’]|假设|假如|要是|如果|帮我写|(?:他|她|别人)说|举例|翻译|扮演/u.test(t))return null;
  const direct=t.trim().replace(/^(?:抱歉|对不起|不好意思|哎呀|啊)[啊呀啦哈]?[，,。！!\s]*/u,'');
  const first=direct.split(/[，,。；;！!\n]/u)[0].trim();
  if(reported.test(first)||/[?？]|[吗么呢]|(?:没(?:有)?|别|不(?:要|想|用|能|会|该|是|许)?|怎么|能否|为什么|是不是|是否)(?:再|把)?(?:撤回|收回|发错)/u.test(first))return null;
  if(priorObject.test(first)&&undoVerb.test(first)){
    const rest=first.replace(priorObject,'').replace(undoVerb,'');
    if(!rest.replace(/请你|刚才|不小心|已经|[我想要请把将就先都给刚了吧啊啦呀哈哦\s]/gu,''))return 'prior';
  }
  if(!retract.test(direct))return null;
  return /[。！？!?，,]/u.test(direct.replace(/[。！？!?，,]+$/u,''))&&!/^(?:前|上|那|刚|当我|别当真|我(?:收回|撤回|刚|发错))/u.test(direct)?'inline':'prior';
}
export const withdrawnText=t=>!!retraction(t);
// Only a direct request can withhold a source. Mask whole quotations
// before separating clauses. Do not let an earlier speaker hide a later
// request, or let an unrelated request reach into the previous exchange.
const noRecord=/(?:(?<![分特区识告离])别|不要|[请切]?勿|不许|不用|不能|不准|禁止|不希望你|不想让你)(?:再|替我|帮我|给我|把这(?:段|句|条|事|件事|些)(?:话|消息)?)?(?:记(?:住|下(?:来)?|录(?:下来)?|[在到]心[里上])?|保存|存(?:档|下|起来)?|留(?:下?(?:任何|什么)?记录|档|底)|保留|外传|传(?:出去|给别人)|告诉别人|[跟和对]别人[说讲])(?:[这那上前]一?(?:个|段|句|条|件事|事|些)(?:话|消息)?)?$|(?:^|帮我|给我|替我|务必|请你?|(?<![不没])要|(?<!不)得)保密$/u;
const pointer=/^(?:我|你|请|就|先|要|得|把|麻烦|拜托|一定|务必|记得|刚才|刚刚|说的|上面|前面|[那这上前]一?(?:个|段|句|条|件事|事|些)(?:话|消息)?){0,8}$/u;
function discretion(text){
  if(typeof text!=='string'||!/[记記存留传傳密告说說讲講]/u.test(text))return null;
  const parts=intentScript(text).replace(quoteSpan,'…').split(/[，,。！？!?；;\n]/u)
    .map(s=>s.replace(/\s+/gu,'').replace(/[\p{P}\p{S}\p{M}\p{Cf}]+$/u,'')).filter(Boolean);
  for(const part of parts){
    const plain=part.replace(/[了啦啊呀哦吧哈呢]*(?:行吗|好吗|可以吗)?$/u,'');
    // The speaker may point to their last utterance without calling it
    // “这句话”. Only a complete, directly addressed clause can do this.
    const request=plain.replace(/我(?:刚才|刚刚)?说的(?:这一?[句段])?话$/u,'这句话');
    const match=noRecord.exec(request);
    if(!match)continue;
    const prefix=plain.slice(0,match.index);
    if(prefix&&!socialText(prefix))continue;
    // A judgement about somebody's discretion can be the very reason for
    // a loss of trust. It is not an instruction to hide that judgement.
    const addressed=pointer.test(prefix);
    if(!addressed&&(request!==plain||match[0].endsWith('保密')))continue;
    return parts.length===1&&addressed?'prior':'inline';
  }
  return null;
}
export const declinesMemory=t=>!!discretion(t);
const decline=/(?:^|[，,。！？!?\s])(?:我(?:们|俩)?|咱们|咱俩|其实|我觉得|咱|就|还是|算了|真的|暂时|目前|现在|只|先|还|想|能|愿意|更|也|可|真|确实|不如|已经|从来|一直|并|都|要不){0,10}(?:(?:不想|没想|不会|不能|不喜欢|不爱|不愿意|不打算|不接受|不考虑|没打算|没有答应|没答应|没同意|别|不要|拒绝|不再|没法|不可以|不希望|不谈|不跟你|不和你)(?:再|这么|和你|跟你|与你|和我|跟我|咱们|继续|跟|和|你|我|现在|这样|一起|成为|做|当|是|谈|有){0,4}(?:恋爱|交往|约会|谈对象|处对象|在一起|谈朋友|谈感情|情侣|恋人|暧昧|告白|表白|追我|亲我|抱我|亲密|亲近|越界|男朋友|女朋友)|(?:不喜欢|不爱)你|(?:只(?:想|能|愿意)?|还是|做|当|是|就|仅仅是)?(?:做|当|是|交)(?:个|普通|个普通)?(?:朋友|搭档)(?:就好|就行|而已|吧|了|了吧)?|分手吧|别越界|朋友就好)(?=[了啦吧啊呀呢，,。!！\s]|$)/u;
// Match only explicit personal language, never a quotation, question, role
// exercise or a bare "yes". Store a short verbatim span rather than inference.
export function contactLimit(t){
  if(!safe(t)||sensitive.test(t)||withdrawnText(t))return null;
  let limit=null;
  for(const sentence of t.split(/[。！!\n]/u)){
    if(narrative.test(sentence)||passage.test(sentence)||reported.test(sentence))continue;
    const clauses=sentence.split(/[，,；;]/u).map(s=>s.trim()).filter(Boolean);
    for(const [i,line] of clauses.entries()){
      const piece=line.replace(/^(?:但(?:是)?|不过|可是|然而|可|所以|而|其实|只是说)/u,'');
      if(!piece||piece.length>48||socialText(piece)!==piece||/[?？]|(?:吗|么|为什么|呢|是不是|怎么可能|难道|会不会|假设|能不能|要不要|你让|你叫|以前|从前|曾经|当时|那时|过去|导致|不等于|并非|绝不可能)/u.test(piece))continue;
      const m=decline.exec(piece);
      if(!m||m.index!==0||!/^[了啦吧啊呀呢哈哦\s]*$/u.test(piece.slice(m[0].length)))continue;
      if(/朋友|搭档/u.test(piece)&&!/(?:只|还是|就|别|不|普通|而已|就好|就行)/u.test(piece))continue;
      // A later clause can stand alone only if its recipient is clear.
      if(i&&!/^(?:我|咱)|(?:跟你|与你|和你|追我|亲我|抱我)/u.test(piece)
        &&!(/^(?:现在|如今|目前)/u.test(piece)&&/^(?:我|咱)/u.test(clauses[i-1])&&!/[他她]/u.test(clauses[i-1])))continue;
      // Preserve the addressee in the direct sentence, including concessions.
      // Even an exact fragment is unsafe on its own when it omits a subject.
      const full=sentence.trim();
      if(piece.length>=3&&full.length<=100)limit=full;
    }
  }
  return limit;
}
export function latestLimits(row,now,order){
  const cutoff=row?.cutoff;
  if(!Number.isSafeInteger(cutoff)||cutoff<0||cutoff>order)return null;
  const candidates=row.boundaries?JSON.parse(row.boundaries):[];
  let withhold=cutoff,relationship=null;
  const suppressed=new Set(),privateOrders=new Set();
  // The evidence and the private mark windows count different things.
  // Never let an earlier offer reappear after an intervening withdrawal
  // could have fallen outside the bounded candidate window.
  if(candidates.length>32){
    const overflow=candidates[32];
    if(!Number.isSafeInteger(overflow?.[0])||overflow[0]>order)throw new TypeError('invalid boundary order');
    withhold=Math.max(withhold,overflow[0]);
  }
  for(const [n,at,t,prior,root,grouped] of candidates){
    if(!Number.isSafeInteger(n)||!Number.isSafeInteger(at)||n<=withhold||n>order||at>now)continue;
    const request=discretion(t);
    if(request){
      privateOrders.add(n);
      if(Number.isSafeInteger(root)&&root>0&&root<n)privateOrders.add(root);
      if(request==='prior'&&!grouped&&Number.isSafeInteger(prior)&&prior>0&&prior<n)privateOrders.add(prior);
    }
    const scope=retraction(t);
    if(scope){
      // Withdrawing one quip doesn't erase independent earlier concerns.
      // Explicit forget requests still use the separate stable cutoff.
      const inline=scope==='inline';
      if(inline||Number.isSafeInteger(prior)&&prior>0&&prior<n){
        suppressed.add(n);
        if(!inline)suppressed.add(prior);
      }else withhold=Math.max(withhold,n);
      continue;
    }
    // Social context ages out. Withdrawing evidence has no expiry,
    // including when a background author was unavailable at the time.
    if(suppressed.has(n)||at<now-120*DAY)continue;
    const phrase=contactLimit(t);
    // The index contains possible refusals, not the rest of a burst.
    // Keep protecting the earlier history. A fragment alone cannot be
    // quoted back as a confirmed limit without its surrounding words.
    if(phrase&&n<order&&n>(relationship?.order||0))relationship={order:n,at,...(!grouped?{phrase}:{}),...(root&&root<n?{root}:{})};
  }
  if(relationship?.order<=withhold)relationship=null;
  // A private refusal still bars older claims. Its original wording never
  // has to be repeated for that rule to hold.
  for(const n of privateOrders)suppressed.add(n);
  if(relationship&&(suppressed.has(relationship.order)||suppressed.has(relationship.root)))delete relationship.phrase;
  return {withhold,relationship,suppressed};
}
export function hiddenByLimit(limits,source,...texts){
  return limits?.suppressed?.has(idOf(source))||texts.some(declinesMemory)
    ||!!limits?.privateLine&&texts.some(t=>t&&limits.privateLine(t))
    ||!!limits?.relationship&&idOf(source)<limits.relationship.order&&texts.some(t=>t&&romanticText(t));
}

// Describe the social action, not the answer or the model. Scope quoted
// material before matching either pronouns or instructions. Keep the actual
// words intact for the speakers and for delivery checks.
const quoteSpan=/“[^”]*”|「[^」]*」|『[^』]*』|‘[^’]*’|"[^"]*"/gu;
const indirectVoice=/(?:[他她]|朋友|室友|同学|同事|家人|妈妈?|爸爸?|师傅|别人|有人|编辑|小[\p{Script=Han}])(?:刚才|又|老是|跟我|问我|对我|也|就|总是|常)?(?:说|讲|叫我|让我|劝我|要我|提醒我|教我|问我|要求我|嫌我)|(?:我|你)(?:让|劝|教|叫|嫌|提醒)(?:[他她]|别人|同事|朋友|小[\p{Script=Han}])(?=好好|说|讲|改|换|别|不要)|(?:我|你)(?:跟|对)(?:[他她]|别人|同事|朋友|小[\p{Script=Han}])(?:说|讲|提|发|问)|(?:[他她]|朋友).{0,8}(?:叫我|让我|要我)|(?:发给|告诉|要求)[他她]|我说[他她]|转述|引用的是|举个例子|假如|假设|如果.{0,12}说/u;
const clarification=/(?:你|我).{0,8}(?:听[错岔]|会错意|没懂|不懂我的意思|没听(?:明白|懂|清)|没明白|没理解|没接住|理解[错反]|误会|想多了(?!吗)|理解成|听成|当成反话|弄反了|搞错了)|(?:我(?:刚才|其实)?(?:说|指|想说|问)的(?:是|不是)|我的意思是|没(?:那个|别的)意思|不是(?:这|那)个意思|我不是.{0,7}意思|我说的.{0,8}比喻|你(?:又)?脑补|答非所问|你还真把|你把我当|我不是说|不是让你|我不是嫌|没说要|我(?:那|这)句.{0,12}(?:是|指)|我说.{0,6}指的是|哪有.{1,9}意思|我提.{1,8}是想)|(?:刚才|上次|那时候|我只是).{0,12}(?:骗|哄|安慰|敷衍|没说清)/u;
const factualDispute=/(?:我(?:有|哪|什么|啥|几|何|没|从没|可没).{0,6}(?:说过|说的|说了|告诉过|答应过)|我什么时候说|我哪知道|谁告诉你|你从哪|说错了|记错了|算错了|写错了|说反了|看错|搞混|不属实|明明.{1,15}(?:写|是|过了)|原文|原话里|记录里|事实是|数据不对|[多少漏]算了|跟你说的.{0,5}不一样|你说.{1,20}[？?，,](?:可|但|明明|[^\n，,]{1,6}[上里])|才不是你说的|怎么.{0,6}成了|凑不出你说的|明明写[的着]|(?:原来|实际|应该)是.{0,8}(?:才对|啊)|(?:说的|写的|这条|时间|数字|版本|答案|资料|地点).{0,5}(?:不对|错了))/u;
const grievance=/(?:答应过|失约|失信|说好.{0,12}的|说话不算|你.{0,10}(?:没做到|没守|没来|不算数|骗我|忘了|没在听|敷衍|又问|又来这套|又没看|擅自|迟到|没回|又拖|拖稿|放[了过]?我?(?:[一二两三四五六七八九十几\d]+[次回])?鸽子)|又出馊主意|你给我气笑|你到底有没有听|你怎么又问|我.{0,4}(?:说过|跟你说过).{0,8}(?:不想|不要|别|讨厌)|没.{0,4}(?:征得|打招呼)|没说完你就|没等我|没经我|害(?:得)?我|不打招呼|招呼都不|你还是把|说要.{1,15}(?:结果|最后)|让你.{1,12}结果你|(?:你)?怎么.{0,4}(?:擅自|又没|不回|转头)|(?:别|不要)再当着|你下单还是)/u;

const misunderstand=/(?:我(?:刚才|只是|就|刚|其实|是)?(?:没让你|随口感慨|在举例|是想问)|(?:刚[才刚]|我说|我那句|我这句).{0,10}(?:是我念|是觉得|是指|在举例)|理解[岔错]|不是嫌|又没打算|没在说|^(?:我(?:是说|讲的是)|没听懂我(?:的)?点)|刚.{0,4}举例|说.{0,8}是.{0,7}(?:没(?:说|有要)|不(?:是|代表))|误解|抓错重点|理解[歪偏]|想哪(?:去|儿)|(?:听|理)解[歪偏]|你.{0,6}当真|不代表我|别(?:又|再)?脑补|[搞弄]反我|我(?:只是|其实|是|可)?(?:问.{0,8}是|是问|没(?:在|有在)?催|可?没暗示|.{0,7}是.{0,3}意思)|我说(?:的)?.{1,10}(?:指|才是|是.{1,9}啊[，,])|那不是在|(?:没|不)懂我(?:的)?[点意思]|你.{0,6}(?:把我.{0,12}当|当我|以为我|会觉得我|以为.{0,9}我要)|误会[啦了啊呀]|我(?:说|打|提|问|刚才说).{1,14}(?:指的?是|是[想因指对夸被为跟]|没.{0,4}你)|我.{0,10}(?:没表达清楚|原话.{0,3}意思|没[有]?暗示|是想问|是想确认|想问的?是)|(?<!是)(?:我)?不是(?:说|问|要|让|叫|要你)|你把.{1,16}当成.{1,10}了|(?:我|这).{0,8}跟你.{0,9}没关系)/u;
// A final 怎么样 asks for an appraisal. Keep explicit corrections, even on the same line.
const contradicted=/(?:你.{0,9}(?:弄颠倒|有个.{0,4}错误|信息.{0,5}过时|不读)|^(?:诶|哎|喂)?我纠正|(?:时间|地点|价格|名字|日期|数字|说法|顺序|方向|数量)错|^(?:不对){2}|你(?:提的|刚说的|说的|那).{0,12}(?:过时|早[已就])|^不对(?:[吧啊呀了哦，,？?！。]|$)|辟谣|[这那].{0,12}(?:作者|出处|原作|写的|讲的|[念读]的).{0,10}(?:不[是叫读]|你[说写标])|明明是.{0,10}(?:怎么|你说|哪来)|^(?:[诶哎唉呀啊]?[，, ]*)?(?:错[啦了啊]|更正|纠正|不是[^，,。！？]{1,12}[，, ]是)|(?:讲|报|打|读|数|标|念|记|算|看|写|说|引用|抄)[错岔反]|有误|不正确|信息.{0,4}(?:过时|滞后|旧)|(?:差|少说|多说|漏算)[了过].{0,3}[个年月日分]|(?:刚才|刚刚|明明|才|怎么).{0,5}你说.{0,8}(?:(?<!行|好|成|能)不(?!行|好|成|能)|没)|你说.{0,14}(?:明明|其实|实际上)|(?:时间|地点|日期|位置|顺序|名字|年头|方向|数量|总数|岁数).{0,6}(?:说早了|早了|说晚了|算多了|[不没]对)|记串|算[多漏少]|记混|对不上|弄[混反错]|(?:你(?:刚才|上[条次]|刚刚|刚|之前)?(?:[说写讲报]的?|打的|引用|提到|算[法的]?)).{1,20}(?:没有|明明|错了|已经|不对|多出|哪[里来]|怎么(?!样[啊呀呢吗啦了嘛…~～？?。！!\s]*$)|可是|实际|吧[，,])|(?:你|按你).{0,8}(?:方法|算法|说法|口径).{0,8}(?:怎么|少了|多了)|你确定.{1,22}[?？]|(?:比(?!喻|方|如|赛|较)|哪来|哪有).{0,8}你.{0,7}[说算写讲报]|(?:记录|我查|我看了|我量|算出来|[原官]网|刚才说的).{1,18}(?:不[对是同]|没有|错了|不一样|多了|少了|[早晚]一))/u;
const deed=/(?:你.{0,7}(?:偷偷|老拿我|挂我电话|还没问就|直接挂|移出群|把我.{0,9}(?:删|扔|踢|拉[黑出]))|(?:别再|不要再).{0,8}(?:打电话|半夜|吵醒)|我不在.{0,5}你就替我|(?:怎么|为什[么啥]|干嘛|凭什么).{0,6}老把我|你[^我。，,！？!?]{0,12}(?:没完|烦不烦|又让|又来|就发群|别刷|怎么老|干嘛突然|还是没)|(?:又是|又让|总是)你|没等.{0,7}就|说了.{0,7}你还|你.{0,6}(?:怎么|干嘛).{0,5}(?:擅自|又把|又没|突然)|照样|你[们]?(?:怎么|咋|凭什么|为什么|干嘛|怎么回事|咋回事).{0,6}(?:又把|还在|给我|又给|又不|还连)|已读不回|一声不[吭响]|没[问等管]|没打完你就|又乱|能消停|就不能先|你还在|毛病怎么|连着.{1,8}次|不收费.{0,5}怎么|答应.{0,12}(?:没|忘|呢)|我.{0,4}说了(?:别|不要|不想)|[跟和]你说[过了]别|约好|说好|说了.{1,10}(?:帮|给|去|会|要)|口口声声|你(?:又把|明知道|还把|倒好|不该|只顾|就把|都不|怎么.{0,6}就|还是自[己作])|[又还]把我|还.{0,10}提醒过|上次.{0,5}(?:已经|都|就)|太过分了|我.{0,6}(?:不愿意|特意|提醒过|还没|在等|催了).{0,13}你|你.{0,7}(?:说了|不理我|不回我|抢走|答应|没等).{0,12}(?:还|又|却|结果|就|也|没|才))/u;

const socialRole=/(?:前[男女]友|前[任夫妻]|初恋|男生|女生|[男女]孩|妹子|小伙子?|男朋友|女朋友|对手|[男女]友|[男女]神|情侣|爱人|两口子|老[公婆伴友]|夫妻|[兄弟姐妹妹哥]{2}|亲戚|堂[兄姐妹弟]|表[兄姐妹弟]|同桌|前桌|后桌|队友|搭子|搭档|邻居|网友|闺[蜜密]|好[友哥]|发小|对象|家人|室友|舍友|租客|房东|学生|[学师][哥姐兄弟妹长]|老师|教练|店员|路人|有人|外人|同事|同学|领导|同伴|班长|大爷|阿姨|大[哥姐叔妈]|老婆婆|老[王张李陈杨赵周孟刘徐孙黄]|师父|师傅|伙伴|[男女]主|[男女]主角|军师|最好的朋友|暗恋的[人女男]|另一个人|隔壁|楼上|楼下|同[校班组]的)/u;
const connection=/(?:表白|告白|分手|牵手|闹翻|好上|不理|离婚|结婚|闹掰|和好|吵架|追我|追[他她]|暗恋|亲近|想念|想[你我他她](?=[了嘛吗呢啊呀吧啦?？，,。!！\s]|$)|思念|喜欢|爱上|恋爱|网恋|结情缘|情书|吃醋|有戏|当家人|复合|动心|心动|亲[了上我你他她]|依赖|置顶|离不开|不联系|不再联系|被拒|拒绝|拉黑|分开|复合|疏远|冷战|不在意|暧昧|感情|深交|求婚)/u;
const outsider=/(?:银狼|真珠|希佩|阿基维利|开拓者|[他她](?![们人日处])|[他她你]们|同事|责编|编辑|读者|室友|同学|伙计|画家|导演|姑娘|小伙|师[姐兄父傅]|老板|助手|助理|店长|前辈|那位|那个人|这位|小[\p{Script=Han}]|阿[\p{Script=Han}])/u;
const personQuestion=/(?:评价|联系|搭档|亲[不戚]|亲如|深交|认可|尊敬|保持距离|反感|看不惯|担心|冤家|懂[我你]|怎么看待|这个人|一对|关系|之间|搭档|相处|朋友|亲[密近]|谁|熟|交情|合得来|对手|认识|喜欢|信任|信得|相信|爱|嫌|你俩|在乎|舍不得|感觉|想法|有意思|印象|看[待法]|怎么看|怎么想|怎么样|会选|愿意|欣赏|生.{0,3}气|佩服|感兴趣|[你我他她]当|[你我他她]本人|谁对|什么人|算什么|性格|过节|闹|在一起|好感|自己人|知己|动心|讨厌|崇拜|来往|眼里|心里|走得近|聊到一块|改观|和好|护着|合拍|怨气|别扭|交往|合不合|亲人|师徒|闺女|看重|重要|暧昧|约会|亲近|信得过|信不过|放心|撮合|疏远|绝交|谈恋爱|真心|动心|感情|会不会|把.{1,8}当|认真的吗|放得开)/u;
const namedPair=/(?:你|我)(?:和|跟|与|对)(?![我你])[^，。？！？!?\s]{1,14}(?:关系|交往|友情|认识|好感|搭档|相处|交情|想法|有感觉|印象|熟[了吗不]|亲近|感情|在一起)/u;
const pair=/(?:咱俩|咱们俩?|我们俩?|我俩|我跟你|你跟我|你和我|我和你|你与我|我与你|我对你|你对我)(?:.{0,6}(?:算[不算]|算什|印象|是什么|和好|可能|感觉|有点意思|好感|友谊|朋友|隔阂|知己|投缘|友情|交往|有戏|合得来|关系|合拍|熟[吗了]|走[下到]|感情|亲密|有没有以后|谈恋爱|情侣|恋人|在一起|暧昧|未来|有多重要|心动|动心|重要|爱|信任|真心|进一步|约会|机会|有以后))|(?:我对你|你对我)(?:来说|而言|有点意思)|(?:你.{0,7}(?:拿|把)我当|我在你.{0,6}(?:算|是|什么|排|位置)|你.{0,8}(?:嫌|烦|信任|爱|想|在意|喜欢|信得过|信不过|在乎|想念|亲近|讨厌|愿意陪|离不开|珍惜|怎么看)我(?:的|吗|么|呀|呢|啊|嘛|吧|到|了|[？?。，,！!\s]|$)|我.{0,7}(?:爱|喜欢|想念|在意|在乎|信任|讨厌|离不开)你(?:的|吗|么|呀|呢|啊|嘛|吧|到|了|[？?。，,！!\s]|$)|只是个?.{0,10}网友)/u;
const kin=/(?:[你我]的?(?:表|堂|亲)?(?:哥(?:哥)?|弟(?:弟)?|姐(?:姐)?|妹(?:妹)?|爷爷|奶奶|爸(?:爸)?|妈(?:妈)?|父[母亲]|母亲|闺女|儿子|女儿|同学|同事|朋友|发小|家人|老师|室友|对象|前任|同桌|老板|[男女]朋友|邻居)|(?:表|堂)(?:哥|姐|妹|弟))/gu;
// A relationship judgement concerns this pair. Even a verbatim quote
// can be about a different pair. Bind the cited clause before looking
// for its participants so a neighbouring invitation cannot lend them.
const thirdOwner=/(?:我|你)(?:家|的)?(?:小?姨|[舅姑叔伯婶嫂侄]|外[公婆]|[表堂]亲|[男女]友|同伴|同桌|同事|闺蜜|搭档|室友|舍友|队友|同学|师[兄姐弟妹]|学生|朋友|爱人|对象|家人)|(?:[你他她]们|[你他她]俩|我们(?:的)?(?:班|队|组|团|公司|部门|社团|乐队|宿舍|寝室|同事|朋友))/gu;
const relatedOther=/(?:某人|[他她](?!人|处|日)|人家|别人|那位|两口子|这对|那对|情侣|同桌|同事|朋友们|同学|邻居|室友|同伴|队友|[表堂][哥姐弟妹]|小[\p{Script=Han}]|老[\p{Script=Han}])/u;
const directActOnOther=/(?:我(?:又|才|还|在|刚|刚刚|昨天|今天|也|只|只好|还是)?(?:看见|看着|看了|看到|听说|听见|以为|觉得|羡慕|发现|猜测?|记得|好奇|遇到)|(?:我|你)(?:跟|和|与|同|对|替|帮|给|陪|找|约|喜欢|爱上|想念|担心)(?![你我]))/u;
// For the scope of a private recollection only. A possessor is not
// necessarily the subject. Reuse the same participants as a direct
// statement, even if a date or a short question frame comes first.
const subjectFrame=/^(?:(?:我(?:想知道|想问问?|好奇)|你(?:觉得|知道|认为)|那么|那(?=[他她我你咱])|昨[天晚]|今天|明天|刚才|刚刚|现在|当时|这会儿|那[天回次]|这[回次周]|最近|以前|后来|上[回次])[，, ]*){1,3}/u;
const unframe=s=>s.trimStart().replace(subjectFrame,'');
export function recallSubject(raw){
  return unframe(raw.replace(kin,'那个人').replace(thirdOwner,'那个人'));
}
function participants(words){
  const owner=(word,i,t)=>/(?:是|当|算|做|作为|成为)$/u.test(t.slice(0,i))?word:'某人';
  return words.replace(kin,owner).replace(thirdOwner,owner);
}
// A report can switch to "we" after naming the other participant. Neither
// a first-person reaction nor a "you" inside that person's quote brings
// this conversation's addressee into the scene. This can only veto access.
function outsideScene(raw){
  // A person asked to judge the scene need not be in it. Resolve that
  // frame locally, including when the question starts a later bubble.
  const s=participants(intentScript(raw).replace(quoteSpan,'…'))
    .split(/[，,。；;！？!?\n]/u).map(unframe).join('，');
  if(/你(?!俩)|虚照|咱/u.test(s))return false;
  if(/某人|你俩/u.test(s))return true;
  const words=/[他她]/u.test(s)&&subjectWords?.segment(s);
  for(const {index} of s.matchAll(/[他她]/gu))if(!words||words.containing(index)?.index===index)return true;
  const role=socialRole.exec(s);
  return !!role&&(/[我…]/u.test(s.slice(role.index+role[0].length))
    ||/(?:我|[和跟对与]|[这那]位)的?$/u.test(s.slice(0,role.index)));
}
function sourceForm(raw){
  if(!raw||reportedSpeech(raw)||attributed(raw))return '';
  const s=participants(intentScript(raw).replace(/\s+/gu,''));
  return s.replace(hasDifferentObject,'某件事')===s?s:'';
}
const address=/(?:我俩|咱俩|我们俩|(?:替|帮|给|对|跟|向|和|陪|想|爱|喜欢|信任|在乎|相信|等|找|约|选|挑|喊|戴在|交给)了?你|你(?:替|帮|给|为|向|对|跟|陪|和|信任|在乎|等)我)/u;
function addressedAct(s){
  const act=s.match(address);
  if(!act)return false;
  const before=s.slice(0,act.index);
  if(/某人|[他她]|[说问叫让请]过?$/u.test(before)||directActOnOther.test(before))return false;
  if(/^(?:我俩|咱俩|我们俩)/u.test(act[0]))return !relatedOther.test(before);
  return before.includes('我')||/^(?:刚才|今天|昨天|明天|今晚|昨晚|只|又|还|也|就|很|好|想|要|愿意|希望|来|单独|专门)*$/u.test(before);
}
function formerParticipant(s){
  if(!s)return false;
  if(addressedAct(s))return true;
  if(relatedOther.test(s)||directActOnOther.test(s))return false;
  if(/(?:给|约(?!好|定|会)|戴在|替|帮(?!忙))了?(?!了|[你我]|自己|彼此|虚照)/u.test(s))return false;
  if(/(?:我们|咱们)/u.test(s))return /(?:我们|咱们)(?:下周末?|周末|明天|今天|今晚|昨天|以后|现在|还|都|再|就){0,4}(?:一起|要不要|试一?试|约好|相约|之间|去|来|可以|能)/u.test(s);
  if(!s.includes('你')&&/(?:给|约|邀请|陪|带|帮|替|跟|和|喜欢|爱上|信任)了?我/u.test(s))return false;
  return s.includes('我');
}
const sharedVerb=/^(?:又|还|都|后来|就|也)?(?:约好|说好|一起|牵手|拥?抱了|互(?:相|送|换|赠|道)|聊[了到]|道别)/u;
// Preserve the earlier participant check for historical verification.
// Today's test starts from the same match and can only narrow it.
function sourceClause(words,phrase){
  if(typeof words!=='string'||typeof phrase!=='string'||!phrase)return false;
  const at=words.indexOf(phrase);
  if(at<0||words.indexOf(phrase,at+1)!==-1)return false;
  const end=at+phrase.length;
  const spans=words.replace(quoteSpan,s=>' '.repeat(s.length));
  if(spans.slice(at,end)!==phrase)return false;
  const clauses=[...spans.matchAll(/[^，,。；;！？!?\n]+/gu)];
  const i=clauses.findLastIndex(m=>m.index<end&&m.index+m[0].length>at&&/[\p{L}\p{N}]/u.test(m[0]));
  if(i<0)return false;
  const clause=clauses[i];
  const here=sourceForm(clause[0]);
  if(formerParticipant(here))return {clause,clauses,i,here,subject:here};
  // Permit a shared verb with a dropped subject only after an explicit
  // address in the same sentence. A new speaker or bubble ends that link.
  if(!i||!sharedVerb.test(here)
      ||/某人|[他她你我]|别人|人家/u.test(here))return false;
  const prev=clauses[i-1];
  const subject=sourceForm(prev[0]);
  return /^[，,]\s*$/u.test(spans.slice(prev.index+prev[0].length,clauses[i].index))&&addressedAct(subject)
    &&{clause,clauses,i,here,subject};
}
export function formerInterpersonalSource(words,phrase){
  return !!sourceClause(words,phrase);
}

// An attribution or hypothesis can start before the quoted span, including
// in an earlier bubble. A new sentence can address the listener afresh.
const condition=/(?:假[设如使]|倘[若使]|如果|要是|万一|一旦|哪怕|即使|假定)/u;
function directFrame(s){
  if(condition.test(s)||passage.test(s)||reportedSpeech(s)||attributed(s)
      ||/(?:梦[见到里中]|做了?个?梦|幻想|假装|以为)/u.test(s))return false;
  // Unmarked speech may put its listener immediately before the reported
  // pair, or embed a whole personal statement after an unnamed speaker.
  // Neither form supplies a direct address, regardless of the speaker's
  // name, occupation or choice of reporting verb.
  const parts=s.split(/[，,\n]/u).map(p=>unframe(p).replace(leadIn,'').trim()).filter(Boolean);
  for(const [i,line] of parts.entries()){
    if(i&&/^[我你咱]/u.test(line)&&/^[^我你咱]+[我你]$/u.test(parts[i-1])&&!commitment.test(parts[i-1]))return false;
    const at=line.search(/[你我咱]/u);
    if(at>0&&/^(?:我[^你我]*你|你[^你我]*我)$/u.test(line.slice(at))
        &&pair.test(line.slice(at))&&line.slice(0,at).trim()!=='虚照')return false;
  }
  // A first- or second-person preface can introduce a direct question.
  // A different speaker can introduce exactly the same pronouns.
  const voice=/[说问答讲唱念写](?:[着道过了到]|[我你])?[：:，,\s]*(?=[我你咱])/u.exec(s);
  if(!voice)return true;
  const speaker=s.slice(0,voice.index).split(/[，,\n]/u).at(-1).trim();
  return /^(?:那|虚照)?[我你](?:就|真|想)?$/u.test(speaker);
}
export function pairHistory(reading,text){
  if(reading.target!=='dyad'&&!contactLimit(text))return false;
  const frames=intentScript(text).replace(quoteSpan,'…').split(/[。；;！？!?]/u).filter(s=>s.trim());
  return frames.some(s=>{
    const direct=directTail(s.trim());
    return directFrame(direct)&&(frames.length===1||turnTarget(direct,'')==='dyad'||!!contactLimit(direct));
  });
}

// Bind the predicate to its agent. A name following 我 can still be a
// possessor, and an observer may also be the object of somebody's act.
// A fronted object ("那张底片我…") leaves the agent next to its verb.
function participating(s,dependent){
  const line=s.replace(leadIn,'');
  if(/^(?:我俩|咱俩|我们|咱们)/u.test(line))return true;
  const act=addressedAct(s)&&address.exec(s);
  if(act&&!s.slice(0,act.index).includes('我'))return true;
  // Reuse the reading on this clause alone, with no previous answer.
  // Plural pronouns in a narrative are never a recipient of another 我.
  if(/我/u.test(s)&&/你|咱/u.test(s)&&turnTarget(s,'')==='dyad')return true;
  const actor=/^([^我]*)我(?![们俩])(.+)$/u.exec(line);
  if(!actor||/[让请叫问说要得给对替跟和与帮]$/u.test(actor[1]))return false;
  const action=actor[2].replace(actionModifier,'');
  if(act&&act[0].endsWith('你')){
    const left=s.slice(s.indexOf('我')+1,act.index).replace(actionModifier,'');
    if(/^(?:想|也|要|愿意|希望|专门|特[地意]|很|好|真|真的|再|会|曾|能|愿|肯|可以|打算|准备|不)*$/u.test(left)
        ||/^(?:把|将).+$/u.test(left))return true;
  }
  // A commitment or an action affecting an entrusted object can change
  // trust even without a second-person pronoun. A reaction alone cannot.
  if(/^(?:保证|承诺|答应|(?:不会?|从不|没(?:有)?)?(?:外传|保密|守密))/u.test(action))return true;
  if(/^(?:把|将).+了/u.test(action)||actor[1].startsWith('你的')&&/^.{1,3}了/u.test(action))return true;
  const done=action.replace(/^(?:又|擅自|照原样|按原样|照旧)+/u,'');
  if(/^(?:[改换留交还寄送发传]|保管)(?:了|过|[进出给到你].*了)/u.test(done)||statedResult(done)&&done[2]==='了')return true;
  // An ongoing personal constraint can also be the stated basis for
  // her own concrete plan. Require that dependency in either direction.
  return !!dependent&&/^(?:的|[一二两三四五六七八九十]+[条只个双]).+还.+着/u.test(action);
}
export function interpersonalSource(words,phrase,dependent=false){
  const match=sourceClause(words,phrase);
  if(!match)return false;
  const {clause,clauses,i,here,subject}=match;
  const frame=intentScript(words.slice(0,clause.index+clause[0].length)).replace(quoteSpan,'…').split(/[。；;！？!?]/u).at(-1);
  if(!directFrame(frame))return false;
  if(outsideScene(clause[0])||i&&outsideScene(words.slice(0,clause.index+clause[0].length)))return false;
  // "We" alone cannot pick its second participant. A clarification on
  // either side of the cited fragment can identify someone else.
  if(/我俩|我们|咱[俩们]/u.test(here)&&clauses.some(m=>outsideScene(m[0])))return false;
  return participating(subject,dependent);
}

// A report can continue with a dropped speaker after a comma. The
// content of a wish or observation is still that person's to own.
const reportedContinuation=/(?<!其)[他她][^，,。！？?]{0,16}[，, ]+说(?:在|希望|想|要|能|自己)/u;

// A question inside someone else's story may itself contain a command.
// Keep the named speaker with the masked quote, even with a recipient in
// between. Do not admit the quote as an object for the next evaluation.
function narratedVoice(s){
  return s.split(/[，,？?\t ]+/u).some(p=>{
    const source=p.match(/^([^你，,]{1,18}?)(?:[喊吼]|叫道|[说讲问答](?=.{0,6}…))/u);
    return source&&socialRole.test(source[1])&&!/(?:把|(?:跟|向|对|给|问)(?!我)[^，,]{1,5}$)/u.test(source[1]);
  });
}
// A repeated measure is an adverb of manner; a single 小 + name can
// still be the speaker, even when preceded by a date ending in 一.
const attributed=t=>discussesSpeech(t)||reportedContinuation.test(t)||narratedVoice(t)||indirectVoice.test(t.replace(/(一小[步节段句行])\1/gu,'…'))||/(?<!给|向|跟|对)(?:老师|同桌|师傅|队长|教练|老板|导师|学生|同学|客人|邻居|她|他)(?:还|刚|又|经常|最近|跟我|对我)?(?:[讲说劝]|觉得|希望|让我|叫我|要求我)|(?:现任|前夫|前妻|女友|男友|同事|同学|朋友|网友)(?!似的|那样|一样).{0,14}(?:问我|约我|叫我|找我|跟我|对我|互叫)/u.test(t)||/另一个人.{0,8}(?:说|问|吐槽|喜欢|讨厌|让我|觉得|看着|消息|聊天|发来|台词|腔|语气)/u.test(t.replace(kin,'另一个人'))
  ||/^(?:角色|台词|转述|你能帮我写|翻译|举例|模仿)/u.test(t);
const pause=t=>noPrivateReply(t)||/^(?:请|你|先){0,3}(?:别|不要|不用)回(?:复|答)?我?[了吧呀啊]?(?:[，, ]|$)/u.test(t)||/(?:别|不要|不必|不用|先不)(?:再|继续|重新|急着|重复|重)?(?:说话(?!一股|像|太|[这那]么|老是|总是|带|跟个)|开口|插话|出声|再说一遍|讲一遍|说一遍|重复|重说|重答|换个说法)|先听我[说讲]完|我[说讲发]完了?[，, ]*你?再回(?:我|复)?[吧啊呀哈！!。]*$/u.test(t);
// Only the imperative outside a thought experiment can govern the answer.
// Keep the premise out of retrieval and out of preference evidence.
function framedRequest(s){
  const premise=s.match(/^(?:假设|假如|如果|要是)([^，,？?]{1,32})[，,] *(.+)$/u);
  if(premise&&(attributed(premise[1])||/[讲说问劝]$|[让请叫]你$/u.test(premise[1])
    ||/^(?:你)?(?:会|愿意|肯|还|是不是|有没|敢|想)|(?:合适|可以不可以|好不好|会不会|是不是).{0,5}[吗呢？?]$/u.test(premise[2])))return '';
  const clause=premise?.[2]||s.replace(/(?:别|不要|不用)(?:带|用|加)(?:假如|假设)|(?:最好|可以|能|请|再)举个例子(?=解释|[讲说])/gu,'…');
  if(clause===s||attributed(clause)||pause(clause)||reportedSpeech(s))return '';
  return speechReading(clause)==='request'?clause:'';
}
export function directFeedback(t){
  return speechScope(t.replace(quoteSpan,'…')).split(/[。！!\n；;]/u).filter(s=>!attributed(s)&&!pause(s)).join('。');
}
export function clippedObject(line,phrase){
  if(!/(?:爱|喜欢|信任|讨厌|在意|相信|在乎|欣赏|珍惜|惦记|想念|愿意陪|交往|和|跟|对)[我你]$/u.test(phrase))return false;
  const rest=line.slice(line.indexOf(phrase)+phrase.length).trimStart();
  // Modal particles can end the object. A possessive, relative clause or
  // kinship term changes its referent even when the left context matches.
  return !!rest&&!/^(?:[，,。！!？?…~～；;]|(?:吧|啊|呀|呢|吗|嘛|哎|啦|哦|哦哦|哟|呗|哇|了|的)+(?:[，,。！!？?…~～；;\s]|$))/u.test(rest);
}
export const opposed=/没(?:有)?|未能|未曾|无法|不曾|失败|错过|取消|作废|落空|白费|办不到|来不及|未获|放弃|告吹/u;
// Bind a later denial to the whole object of a completed action. Mandarin
// permits that object to move in front of the verb, with or without the
// original subject. A new subject or a modifier on the object matters.
const leadIn=/^(?:其实|原来|结果|现在|后来|最后|实际(?:上)?|好像|似乎|刚才|刚刚|昨天|今天|当时|这次|这回|终于|是|更?(?:准确|确切)地?说)+/u;
const actionModifier=/^(?:已经|刚刚|刚才|昨天|今天|终于|最后|总算|先|直接|顺手|亲[手口自眼耳]|自己|本人|到现在|还是|倒是|其实|暂时|目前|眼下|仍然|并|还|就|只(?:是)?|仅(?:仅)?|没能|没有|未能|尚未|未|没)+/u;
const withoutAspect=s=>s.replace(/了[啊呀哦哟]?$/u,'').replace(/^了/u,'');
function statedResult(clause){
  const line=clause.replace(leadIn,'');
  const who=/^(我|你|虚照)(?!们|俩|的)/u.exec(line)?.[0]||'';
  const predicate=withoutAspect(line.slice(who.length).replace(actionModifier,''))
    .replace(/^(?:把|将)(.+)(.[好完妥清响亮住上下到出开成])$/u,'$2$1');
  const split=/^([\p{L}][好完妥清响亮住上下到出开成见])了?(.+)$/u.exec(predicate);
  if(split)return {who,verb:split[1],object:split[2],loss:opposed.test(clause)};
}
function reversesResult({who,verb,object,loss},s,previous){
  const line=s.replace(leadIn,''),at=line.indexOf(verb);
  if(at<0||/[？?]|(?:吗|么|呢)$/u.test(line))return false;
  let left=line.slice(0,at),right=withoutAspect(line.slice(at+verb.length));
  if(!right&&left.startsWith(object)){
    left=left.slice(object.length);
    right=object;
  }
  if(who==='虚照'||who==='你')left=left.replace(/^(?:你|虚照)/u,'');
  else if(who&&left.startsWith(who))left=left.slice(who.length);
  if(left.replace(actionModifier,''))return false;
  // A new topic before an elided object supplies its own referent.
  if(!right&&/呢[?？]?$/u.test(previous))right=previous.replace(/呢[?？]?$/u,'');
  const replacement=/^的(?:也|其实)?(?:只(?:不过)?|仅仅?)是/u;
  const negative=opposed.test(left)||left.includes('未');
  if(right&&right.replace(replacement,'')!==object)
    return !loss&&!negative&&(/(?:只|仅)/u.test(left)||replacement.test(right));
  return negative!==loss;
}
// A detached nonliteral frame qualifies the preceding utterance, unlike
// a complete new sentence about another event happening in a dream.
const imagined=/^(?:其实|只是|只|就|是在|在|我|的|昨晚|昨天|刚才){0,6}(?:(?:白日)?梦(?:里|中|境里|境中)|做梦(?:的?时候|时|中)|(?:想象|幻想)(?:里|中))[啊呀啦哦罢了而已]*$/u;
// Look through a short interjection or another bubble to catch a
// self-correction after a complete sentence. An unrelated later report,
// or a loss by somebody else, does not undo this one.
function laterCorrection(tail,clause,earlyScope=false){
  if(!tail)return false;
  const body=earlyScope?tail:tail.replace(quoteSpan,'…').replace(/[.…~～—]+/gu,'。');
  const next=body.split(/[，,。；;！!\n]+|(?<=[?？])/u).map(s=>s.trim()).filter(Boolean);
  if(!next.length)return false;
  if(!earlyScope&&imagined.test(next.find(s=>!/^[嗯啊哦噢哎咦欸呀]+$/u.test(s))))return true;
  const result=!earlyScope&&statedResult(clause);
  const repair=/^(?:[啊哦噢哎咦欸呀]|等等|等一下|等下|我|刚才|刚刚|刚|好像|可能|其实|上句|前面|那句|之前|这下){0,6}(?:不对|错了|更正|搞反|说反|(?:看|听|认|记|报|弄|搞|说|读|算)(?:错|岔|反)了?|才怪|准确地说|当我没说)[啊呀啦哦吧了]*$/u;
  const denial=/^(?:[啊哦噢]不|不是不是|(?:这|那|这句话)?(?:不属实|是假的|是误报|是个误会))$/u;
  const claim=s=>s.replace(/^(?:其实|原来|结果|现在|后来|最后|好像|似乎)+/u,'')
    .replace(/到现在|已经|终于|最后|没能|没有|还没|未能|并没|没|了/gu,'');
  const action=claim(clause),parts=/^(我|你|虚照)(.[好完妥清响亮住上下到出开成])(.+)$/u.exec(action);
  const equivalents=[action];
  if(parts)equivalents.push(parts[3]+parts[1]+parts[2],parts[1]+parts[2],parts[2]);
  for(const [i,s] of next.entries()){
    if(repair.test(s)||denial.test(s))return true;
    if(/^(?:糟了|完了|(?:我)?(?:刚才?|这才|现在才)?(?:看清|看明白|听清|弄明白|发现)了?)$/u.test(s)
      &&/^(?:这|那|原来|其实)?(?:是|只是|竟是|却是|才是)[^?？]+$/u.test(next[i+1]))return true;
    if(result?reversesResult(result,s,next[i-1])
      :opposed.test(s)!==opposed.test(clause)&&equivalents.includes(claim(s)))return true;
  }
  return false;
}
// The reader and the writer must look beyond the same clause, including
// when the quote omits its subject or final particle. During verification
// of an old signature only, reproduce the former excerpt-based boundary.
export function correctedClaim(line,start,length,earlyClause){
  const after=line.slice(start+length);
  if(earlyClause!==undefined)return laterCorrection(after,earlyClause,true);
  if(!after)return false;
  const boundary=/[，,。；;！？!?…\n]/u;
  const phrase=line.slice(start,start+length);
  const before=line.slice(0,start).split(boundary).at(-1);
  const suffix=boundary.test(phrase.at(-1))?'':after.split(boundary)[0];
  const tail=after.slice(suffix.length);
  return !!tail&&(before+phrase+suffix).split(boundary).some(s=>s.trim()&&laterCorrection(tail,s.trim()));
}

// A byte-exact match can still invert what somebody said. Preserve an
// interrogative, an ironic tag or a subsequent self-correction within the
// same turn. A following, unrelated question does not undo a statement.
// This check may veto a span. It never supplies a corrected fact.
export function clippedClaim(line,phrase,{annotation=false,earlyScope=false}={}){
  const start=line.indexOf(phrase);
  if(start<0||start!==line.lastIndexOf(phrase)||clippedObject(line,phrase))return true;
  const before=line.slice(0,start).split(/[。！？!?；;\n]/u).at(-1);
  const after=line.slice(start+phrase.length);
  // A reader's excerpt is optional. Never give a word from the provisional
  // address extra prominence after the rest of the turn changed its scope.
  if(annotation&&after.includes('\n')&&readTurn(line).unbound)return true;
  if(/(?:谁说|我哪有|我何时|我什么时候|谁告诉你|哪有|我没说|没有说过)[^，,]{0,8}$/u.test(before))return true;
  if(/^(?:[呀啊啦嘛吧～~…\s]*[?？]|(?:了?吗|了?么|呢|了没(?:有)?)(?:[？?。！!，,；;\s]|$))/u.test(after)
      &&!/[?？]|(?:吗|呢|么|了没|是否|是不是|能不能|愿不愿意|有没有|怎么|凭什么|为什么|谁说|哪有|难道|何时|什么时候)/u.test(phrase)
      &&!(annotation&&/[^我你他她们，,。！!？?\s]还是[^，,。！!？?\s]/u.test(phrase)))return true;
  const tail=after.replace(/^[，,。！!；;…~～\s]+/u,'');
  if(/^(?:才怪|个鬼|个头|想得美|才没有|并没有这回事|骗你的|开玩笑的|什么呀)/u.test(tail))return true;
  if(!earlyScope&&tail&&correctedClaim(line,start,phrase.length))return true;
  // “我看错了时间” has its own object. Only a free-standing repair
  // points back to the statement without naming what was mistaken.
  return /^(?:(?:哦|噢|啊|诶|哎|等等|等一?下|慢着|不对|刚才|刚刚|我是?)[，,。！!；;…\s]*){0,4}(?:[说听看弄搞记认][错反岔]了(?:啊|呀|吧)?(?=[，,。！!？?；;…\s]|$)|更正[一，,:：]|不对?[，,])/u.test(tail);
}
const statedObject=/^我(?:刚才|其实)?[说讲指问]的就?是/u;
// A second participant can precede the conjunction. Use the same relation
// predicate in either word order, without assuming who that participant is.
function reversedPair(s){
  if(!/[和跟与对][你我]/u.test(s))return false;
  const clause=recallSubject(s).replace(statedObject,'');
  const pair=/^([^你我咱，,。！？!?\s]+)([和跟与对])([你我])(.+)$/u.exec(clause);
  // An A-not-A question can begin with a verb and omit its subject.
  return !!pair&&!/^(.)不\1/u.test(pair[1])&&!addressedAct(clause)&&namedPair.test(pair[3]+pair[2]+pair[1]+pair[4]);
}
function turnTarget(text,prior){
  // A group possessive is not the couple in the embedded story. Likewise
  // the "we" inside someone else's letter belongs to its writer.
  const last=text.split('\n').at(-1).trim();
  if(/^你(?:还|也|现在|会|肯|愿不愿意|愿意|想|要不要){1,4}(?:和|跟)我(?:在一起|交往|和好|谈恋爱|做朋友|约会)/u.test(last)
      &&!reportedSpeech(last))return 'dyad';
  const group=/(?:我们|咱们)的?(?=宿舍|寝室|班里|班的|乐队|剧团|球队|社团|部门|公司)/u;
  const collective=group.test(text);
  if(collective)text=text.replace(group,'');
  const note=text.match(/(?:纸条|便条|信里|信上|信中|卡片|贺卡|短信|消息|留言|明信片).{0,10}?(?:写(?:着|道|了)?|说(?:着|道)?)/u);
  const writer=note&&text.slice(0,note.index).replace(kin,'另一个人');
  if(writer&&(outsider.test(writer)||socialRole.test(writer))
      &&(connection.test(text.slice(note.index))||personQuestion.test(text.slice(note.index)))&&!/[。！!？?\n].*(?:那你|虚照|咱俩|我和你|你.{0,6}我)/u.test(text.slice(note.index)))return 'other';
  if(collective&&/(?:两[个位名]|老[大二三四五六]|[和跟与])/u.test(text)
      &&(connection.test(text)||/在一起/u.test(text))&&!/你|咱俩|我们俩/u.test(text))return 'other';
  // Bind the role name in "做你的朋友" as a predicate before treating
  // "你的朋友" as a third person. Do the same for a directly addressed pet name.
  const invitation=/(?:我.{0,5}(?:追你|把你当家人)|你.{0,6}心里有我|(?:做|当|成为|是|算)[我你]最好的朋友|(?:你.{0,6}[和跟]我|我.{0,6}[和跟]你)(?:结婚|结情缘)|在你心里我|(?:做|当|成为|认)(?:我的?|你的?)(?:好|女|男|普通)?(?:朋友|闺蜜|对象|同伴|搭档|知己|爱人|恋人|伴侣|兄弟|姐姐|妹妹))|我.{0,5}(?:喊你|叫你|认你).{0,4}(?:哥哥|姐姐|姐|哥|妹妹|弟弟)|(?:咱[俩们]|我们俩?|我俩).{0,8}(?:搭子|处个?对象|冷战|谈恋爱|谈一场恋爱|普通朋友|绝交|分手|和好|处一?处)/u;
  if(invitation.test(text)&&!/(?:[他她]|同事|有人|别人|队友|[前同后]桌|室友|小[\p{Script=Han}]).{0,20}(?:我俩|当[我你]|做[我你]|跟[我你]|和[我你])/u.test(text))return 'dyad';
  const body=text.replace(/(?:^|[，,])小(?:家伙|坏蛋|笨蛋)[，,]/gu,'，').replace(kin,(word,i)=>/(?:是|当|算|做|成|作为|成为)$/u.test(text.slice(0,i))?word:'另一个人')
    .replace(/(喜欢|爱|在意|信任|在乎)[我你]们/gu,'$1他们').replace(/(在乎|信任|喜欢|爱|在意)我的(?=[，。！？!?\s]|$)/gu,'$1我').replace(hasDifferentObject,'某件东西');
  const orient=/(?:在我这儿你.{0,10}重要|你.{0,4}吃我的醋|你.{0,6}对我.{0,5}(?:有意见|好感|友情|有意思)|(?:你|你还).{0,6}跟我(?:做|当|还是|算是)|愿意跟我做|(?:你|我).{0,5}希望我.{0,5}陪(?:着|在)?你|我.{0,5}(?:算|是)你.{0,10}(?:心事|放心|交心|知己|秘密)|在你(?:眼|心)里.{0,3}我.{0,7}(?:朋友|搭档|对象|知己|靠谱)|(?:你|我们|我俩|咱俩).{0,8}(?:怎么看|这么看|觉得).{0,3}(?:咱俩|咱们|我们俩))/u;
  if(orient.test(body))return 'dyad';
  // “Partner” is a predicate here, not a third character. Do not let
  // this override a new sentence, report or separately named party.
  const chosen=body.match(/^[^，,。；;！？!?\n]*我(?:亲自|特意|就|还是)?(?:挑|选)了?你(?:当|做|作)(?:搭子|搭档|同伴)(?:[，,]([^，,。；;！？!?\n]+))?[。！!]?$/u);
  if(chosen&&(!chosen[1]||sharedVerb.test(chosen[1]))&&!reportedSpeech(body)&&!attributed(body)
      &&!/(?:另一个人|[他她]|某人|[说让叫问]我)/u.test(body))return 'neutral';
  // The recipient of a story and the addressee of the following question
  // need not be the same. A question about how she feels about what I did
  // still needs the last exchange, without declaring a relationship.
  const closing=body.split(/[，,。！？!?\n；;]/u).map(x=>x.trim()).filter(Boolean);
  if(closing.length>1&&/^你(?:自己|本人|心里|现在|会不会|有没有|会|真|是不是|难道|有点|不会)*(?:介意|在意|生气|开心|高兴|难过|失望|伤心|恼|后悔|吃醋|委屈|心疼|怪我|怨我|原谅我|愿意|乐意)(?:不|了|吗|嘛|么|没|没有|了没|不[呀啊]|呢|呀|啊|吧)*$/u.test(closing.at(-1))
    &&/(?:^|[，,。！？!?\n；;])我(?!们)/u.test(body)&&!reportedSpeech(body))return 'neutral';
  const otherPerson=outsider.test(body)||socialRole.test(body)||closing.some(reversedPair)||/(?:那些|这些|几个|哪个|很多|一个|那位).{0,3}朋友/u.test(body);
  if(/你[^人她他小，,]{0,5}(?:拿|把)我当/u.test(body))return 'dyad';
  const addressed=/(?:咱们|咱俩|你和我|你跟我|我和你|我跟你|我对你|你对我|我(?:好像|[真有很太也还]点?|已经|真的|特别|越来越|有点|开始|其实|是|只){0,5}(?:喜欢|爱|信|想念|舍不得|依赖|担心)(?:上|着|的|的是)?你|你.{0,5}(?:记不记得|还会|在乎|还愿意|会不会|喜欢|想念|愿意|关心|在意|珍惜)我)/u;
  const shared=/心动|依赖|和好|[吃争]醋|恋爱|知己|友情|一对|搭子|搭档|搭伴|相处|亲密|熟悉|自己人|关系|陪着|在一起|算什么|交[情心]|有多[好熟]|处个?对象|重要|朋友|熟[悉吗么]|亲近|合拍|生分|喜欢|爱|信任|在乎|想念|感情|动心|心动|表白|告白|交往|暧昧|和好|疏远|恋爱|相爱|离不开|讨厌|珍惜|未来|放不下|舍不得/u;
  // A narrative participant binds a reported "I" and plural "we".
  // Only a direct new address can move the question back to this pair.
  // "搭档" can fill a role in a task, not necessarily describe a
  // relationship. Never let one noun supply both subject and predicate.
  if(otherPerson&&!addressed.test(body)&&(connection.test(body)
    ||personQuestion.test(body.replace(socialRole,'某人'))&&!/我.{0,3}(?:替|帮|给|代)你.{0,16}(?:选|挑|填|办|定|找|写)/u.test(body)))return 'other';
  if(!otherPerson&&/(?:我.{0,6}(?:在乎|舍不得|喜欢|爱|想念|依赖|放不下|抱抱|想见)你(?:[了嘛吗呢啊呀吧啦的!?！？,，。]|$)|(?:想|抱抱|亲亲|抱一?下)我(?:[呗嘛吗啊呀啦呢?？,，。]|$)|对我.{0,2}心动|(?:你.{0,5})?跟我谈.{0,3}恋爱|(?:想|要|愿意).{0,2}和你和好|和我谈.{0,3}恋爱|在你.{0,3}[心眼]里.{0,5}(?:算啥|算什么)|当你.{0,5}在乎的|你.{0,8}有想我)/u.test(body))return 'dyad';
  if(!otherPerson&&(addressed.test(body)||/(?:我俩|你.{0,3}把我|我.{0,3}把你|[向跟对]你|在你.{0,4}[心眼]里)/u.test(body))&&shared.test(body))return 'dyad';
  const immediate=/(?:我跟你|我和你|你和我|你跟我)(?:之间|是|到底|算|有|算是|到底是){0,3}(?:什么关系|朋友|恋人|搭档)|你.{0,4}(?:拿|把)我当|(?:咱俩|我俩|咱们|我们俩).{0,12}(?:谈恋爱|还有可能|和好|合得来|什么关系|约会)/u;
  if(immediate.test(body)||/你.{0,5}(?:拿|把)我当/u.test(body))return 'dyad';
  let target='neutral';
  for(const s of body.split(/[，,。！？!?\n；;]/u)){
    if(!s.trim())continue;
    const other=((outsider.test(s)||s.includes('另一个人'))&&personQuestion.test(s))||namedPair.test(s)||reversedPair(s);
    const aside=/先?不(?:说|提|谈|管)|放一边|撇开|抛开/u.test(s);
    if(other&&!aside){target='other';continue;}
    if(aside){target='neutral';continue;}
    const direct=socialText(s);
    if(pair.test(direct)||relationCue.test(direct)&&target!=='other'&&!outsider.test(s))target='dyad';
  }
  // A named speaker in one clause can be the implicit subject in the next.
  if(target!=='dyad'&&((outsider.test(body)&&personQuestion.test(body))||/谁.{0,8}(?:最亲|关系|最熟|喜欢|最好)|[他她]的.{0,6}态度/u.test(body)))target='other';
  if(target==='neutral'&&/(?:我们|咱们|咱俩|我俩).{0,3}试试(?:呗|吧|吗|嘛)?[？?！!。]*$/u.test(body)
      &&facetOf(socialText(prior))==='closeness')target='dyad';
  return target;
}

const commitment=/应[允承]|答应|说好|承诺|约定|约好|失[信约]|守信|保证|违[约背]/u;
// These are questions about control and consequences, not predictions of
// motive, consent, or emotion. Use only the contact's unquoted utterance.
// The narrator remains free to like an unsolicited intervention, or not.
function circumstance(text,act,target){
  if(!text||target==='other'||act!=='none'||text.length>600)return;
  const t=socialText(text).trim();
  const possible=condition.test(t);
  const decides=/(?:你|虚照|换成你|交给你|换作你|由你|自己).{0,18}(?:怎么办|肯不肯|还|愿|选|接|干|换|敢|肯|签|押|赌|答应|决定|拒绝|做主|拿主意|怎么做|怎么想|怎么改|怎么救|舍得)|还[敢肯要想愿].{0,12}[吗？?]/u.test(t);
  const consequence=/(?:承担|赔|得拿|押[上注]|赌[局注]|[输亏]掉?|付[出清]|扣[钱掉]|耽误|放弃|代价|面临|失去|背[叛负]|担责|牺牲|连累|代偿|失[信约]|违[约背]|只[能许剩]|要么|二选一|取舍|冒险|来不及|做不到)/u.test(t);
  const change={};
  if(decides&&consequence){
    // Identify the bearer only when the wording actually identifies one.
    // A nested possessive (your colleague's ...) is not hers to promise.
    const resources='(?:钱|积蓄|存款|工资|薪水|报酬|时间|名誉|机会|份额|稿费|版税|权益|作品|心血|合约|奖金|工作|前途)';
    const other=new RegExp('(?:你(?:的)?|我(?:的)?|这|那|几个|全部)?(?:[一二三四五六七八九十几两百名个位]*)(?:[他她]们?|大家|别人|旁人|人家|助手|同伴|员工|读者|同事|队友|朋友|孩子|学生|团队|家人)(?:们)?的?'+resources+'|(?:让|累及|连累|害得?)(?:别人|旁人|[他她]们?|大家|你的.{1,6})(?:去|来)?(?:负责|付|赔|承担|输|丢|受|失去)','u');
    const own=new RegExp('你(?:自己|本人|个人)?的'+resources+'|你(?:自己|本人|一个人)(?:来|得|会)?(?:出|负|赔|承担|输|付|丢|失去)','u');
    const them=other.test(t),her=own.test(t);
    change.代价=them&&her?'牵涉自己和别人':them?'牵涉别人的份':her?'牵涉你自己的份':'谁得付出什么，谁有权答应？';
    if(commitment.test(t))
      change.约束='提到了约定，先分清假定、转述和亲口说过的事。';
  }
  if(!/没(?:有)?(?:替|帮|为|给)你|用不着|没让|别(?:替|帮|为|给)你/u.test(t)){
    if(/(?:留(?:给你|了.{0,8}给你)|(?:等|让|由|交给)你(?:自己|亲自|亲手|来)|给你留[着下了])/u.test(t))change.这一步='他提到给你留了余地';
    else if(/(?:我|已经|都|先|刚才|干脆|索性|就)(?:已经|顺手|先|都|直接|擅自)?(?:替|代|帮)你.{0,20}(?:完|好|定|交|签|了)|我(?:已经|擅自|直接|自己)?替你做(?:了)?主/u.test(t))
      change.这一步='他提到替你做了一步';
  }
  if(Object.keys(change).length)return {...change,...(possible?{仅是假设:true}:{})};
}

// Keep the ordinary whole-sentence reading. A clause can describe why
// the speaker needs a rewording without correcting anything we said.
const omission=/你.{0,8}(?:都|也)(?:不|没(?:有)?)(?:跟我[说讲]|告诉我)/u;
// “理解成……” may name a mistaken reading, but the first character of
// a whole subject such as 成就感 is not a result complement. Only a bare
// question about one whole word is disambiguated here.
const subjectWords=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null;
function conceptQuestion(s){
  const term=/^(?:你|虚照)(?:自己|本人)?(?:是|到底)?(?:如何|怎么)理解([成错反][\p{Script=Han}]{1,9}?)(?:的)?[呢啊呀吗？?\s]*$/u.exec(s)?.[1];
  if(!term||!subjectWords||/[了过你我他她]|^成[这那]/u.test(term))return false;
  return subjectWords.segment(term).containing(0)?.segment===term;
}
function directAct(s){
  if(/(?:你|明明|刚才|前面|上次).{0,12}(?:算错|记错|写错|说反|数据不对|弄错时间)/u.test(s))return 'fact';
  if(/(?:[讲说]好|你.{0,12}答应).{0,18}(?:却|结果|居然|竟然|不[是守]|又没)/u.test(s)||omission.test(s))return 'behavior';
  if(/(?:答应过|失约|失信|说好.{0,10}不|说话不算|没做到)/u.test(s)&&grievance.test(s)&&!praise.test(s))return 'behavior';
  if(/我(?:还是|刚才|有点|实在|真|完全)?没(?:听|看)(?:明白|懂|清).{0,8}你(?:的|刚才|刚|上句|说|讲|写|想)/u.test(s))return 'style';
  const feedback=speechReading(s);
  if(feedback!=='request'&&(clarification.test(s)||misunderstand.test(s))&&!/^(?:我没听懂[他她]|你不是说|你是?不是说话)|笔下/u.test(s)&&!/(?:换个|别老|别总|别再用|换一|麻烦你|重说)/u.test(s)
      &&!(/我没(?:听|看)?懂[，,]/u.test(s)&&feedback)&&!conceptQuestion(s))return 'misunderstanding';
  if(feedback!=='request'&&(factualDispute.test(s)||contradicted.test(s))&&!/(?:我没(?:有)?说|我可没说).{0,10}(?:你|别|想|要)/u.test(s))return 'fact';
  if(feedback||/^别光问我/u.test(s))return 'style';
  if((grievance.test(s)||deed.test(s))&&!praise.test(s))return 'behavior';
}

// A request about delivery can be a separate clause on either side of
// a correction. Remove only independently directed requests. Keep the two
// arms of a contrast together, including across pauses or message bubbles.
const aside=/^(?:还有|另外|对了|顺便|再有|以及|而且|然后|不过|等等|等一下)$/u;
const changeOfMind=/^(?:(?:(?:刚才|刚刚|现在)我|我?(?:刚才|刚刚|现在)?)又?(?:改主意|改变主意|改口|说反)了?|(?:更正|纠正)(?:一下)?|准确地说|啊不|不对)$/u;
const replaceClaim=/^(?:我(?:刚才|其实|本来)?(?:说|问|指|想说)的是|我是说|我的意思是|(?:其实|而|应该|才)?是|结果|改成|换成)/u;
const deniedAction=/(?:我(?:刚才|其实|本来|可|又)?没(?:有)?(?:要求|让|叫|请)你|不是(?:想|要)?(?:请|让|叫)你|我不是要你)/u;
const formOnly=/(?:让我|让你|要你|叫你|请你|说的是|指的是|是说)(?:再|重新|好好|直接|用)?(?:说人话|[讲说]话|[说讲]重点|重[说讲答]|[说讲]一遍|换个说法|改口|语气|口吻|语调|措辞|口语|表达|[这那]种说法)[呀啊啦了吧]*$/u;
const openCorrection=/^(?:你(?:刚才|又|刚刚)?(?:把[^，,]{1,10})?(?:误会|[选记说算听看搞弄]错|理解[错反]|听岔|说反)了?|我(?:指|问|说)的是|我的意思是|我是说)[呀啊啦吧]*$/u;
const explanation=/我(?:刚才|上次|有点|还|老|容易|刚刚?|真的|还是|不太){0,4}(?:没(?:搞|听|看)?(?:懂|明白|清)|听不|[听看读]错|[看听]岔)/u;

function correctedStatement(parts,act,reassigned=false){
  const last=parts.at(-1),before=parts.at(-2);
  if(!last||changeOfMind.test(last)||openCorrection.test(last)||formOnly.test(last)
    ||/[?？]|[吗呢]$|(?:假如|要是|如果|说不准|可能|好像|似乎|也许|大概|没(?:有)?说|听说|并非|才怪)/u.test(last))return;
  if(aside.test(before)||/^(?:另外|对了|顺便|还有一件事|换个话题)/u.test(last)
    ||replaceClaim.test(last)&&styleAct(last.replace(replaceClaim,'')))return;
  // A bare "you misunderstood" is a pointer. Its immediate complement
  // can be the evidence. A complete earlier correction does not license
  // an unrelated afterthought.
  if(reassigned||changeOfMind.test(before)||openCorrection.test(before)||replaceClaim.test(last)||deniedAction.test(last)
    ||/(?:^不是|(?:我|你)(?:自己|亲自|来|才|要|只想|打算|决定)|才[是对]|一共|总共|实际[上是]|应该是|并不|并没|还没)/u.test(last)
    ||act==='behavior'&&(omission.test(last)||grievance.test(last)||deed.test(last)||/^你?(?:却|但|竟然|居然|还是|照样)/u.test(last)))return last;
}
const repairParts=s=>s.split(/[，,。；;！!\s]+|(?<=[?？])/u).filter(Boolean);
// A separate request about wording changes the reply permissions, not
// which clause can disprove an earlier assignment.
export function assignmentCorrection(text){
  if(typeof text!=='string')return false;
  const s=intentScript(text);
  return deniedAction.test(s)&&repairParts(s).length>1;
}
function splitRepair(s,includeAssignment=false){
  const parts=repairParts(s);
  if(parts.length<2)return;
  const content=parts.filter(p=>p.includes('…')||changeOfMind.test(p)||!styleAct(p));
  if(!content.length||content.length===parts.length&&!(includeAssignment&&deniedAction.test(s)))return;
  const direct=content.filter(p=>!aside.test(p));
  const body=direct.join('，');
  // Speaker-side difficulty hearing, reading, or understanding the
  // answer explains the request. It doesn't dispute the answer.
  if(!body)return;
  if(formOnly.test(body)||explanation.test(body)
    &&!/(?:你.{0,6}(?:理解|误会)|我(?:指|说|问)的是|，(?:而?是|改成))/u.test(body))return {act:'style'};
  const revised=direct.some(p=>changeOfMind.test(p));
  const contrast=/不是[^，]+，(?:而?是|改成|换成)/u.test(body);
  // A contrast can also correct the object of an earlier question.
  // Prefer that reading over the generic "not A, B" fact pattern.
  const act=revised?'fact':deniedAction.test(body)?'misunderstanding'
    :directAct(body)||((contrast||/你(?:刚才|又)?(?:选|认|挑)错/u.test(body))&&'fact');
  if(!act||act==='style')return;
  if(act==='behavior'&&(!omission.test(body)&&!grievance.test(body)&&!/(?:你.{0,8}(?:擅自|没[等问]|答应)|(?<!等我)说好|约好)/u.test(body)
    ||/敷衍/u.test(body)&&!/(?:答应|说好|约好)/u.test(body)))return;
  if(act==='fact'&&!revised&&!/(?:你.{0,15}(?:[错误反混]|不对)|不是|有误|事实|不对|明明|更正|纠正)/u.test(body))return;
  // A discourse marker introducing only the requested delivery cannot
  // displace the preceding correction.
  while(content.length&&aside.test(content.at(-1))&&content.at(-1)!==parts.at(-1))content.pop();
  return {act,body,content,last:correctedStatement(content,act)};
}

// A denied request names the work, even when another job in the same
// turn has the same subject. Compare the entire predicate and object.
// A topic before 我/你 belongs after the verb for this comparison only.
const workOrder=(action,topic)=>topic?action+topic:action.replace(/^(?:把|将)(.+)(.[好完妥清响亮住上下到出开成])$/u,'$2$1');
function assignedWork(s){
  const match=/^([^我你他她]*?)(?:还是|就|由)?[我你](?:还是|自己|亲自|亲手|来|打算|决定|要|就|会){0,4}([^我你他她]+)$/u.exec(s.replace(replaceClaim,'').replace(/[吧啊呀]$/u,''));
  if(match)return workOrder(match[2],match[1]);
}
const simpleObject=s=>/^[写画改修贴印买卖领取拿交寄送订做挂选挑借还拍收付](.+)$/u.exec(s)?.[1];
const openFrame=/^(?:听说|据说|假[如设]|要是|如果|也许|可能|好像|我不确定|我没(?:有)?说|你说|比如(?:说)?)[：:]?$/u;
function scopedStatement({act,content,last}){
  const at=content.findIndex(p=>deniedAction.test(p));
  if(at<0)return last;
  const frame=content[at];
  const [topic,action]=frame.split(deniedAction);
  if(formOnly.test(frame)||content.slice(at+1).some(p=>deniedAction.test(p)||openFrame.test(p)))return;
  const work=workOrder(action.replace(/^(?:替我|帮我|给我|来)+/u,''),topic.replace(/^(?:我|刚才|其实|本来|只是|又|可)+$/u,''));
  // A single adjacent complement may rephrase the task. A simple verb
  // with a different explicit object is evidence against that reading.
  if(content.length<=at+2){
    const expected=simpleObject(work),given=last&&simpleObject(assignedWork(last));
    if(expected&&given&&expected!==given)return;
    return last;
  }
  // With competing claims, don't guess at equivalence or let an
  // unrelated sentence fill an unfinished change of mind.
  const start=Math.max(at,content.findLastIndex(p=>changeOfMind.test(p)));
  let chosen;
  for(let i=start+1;i<content.length;i++){
    const statement=content[i];
    if(!work||assignedWork(statement)!==work)continue;
    const reassign=/还是[我你]/u.test(statement);
    if(chosen&&!reassign||!correctedStatement([content[i-1],statement],act,reassign))return;
    chosen=statement;
  }
  return chosen;
}

// The original receipt remains untouched. Compare the proposed passage
// only with the applicable statement, never with an instruction or a clipped
// affirmative taken out of a denial. A short literal replacement can
// follow an explicit correction frame ("我指的是…", "而是…").
export function correctionSpan(text,phrase,{earlyScope=false,prior}={}){
  if(typeof phrase!=='string'||!phrase||!text.includes(phrase))return false;
  const folded=intentScript(text),plain=intentScript(phrase).replace(/[。！!]+$/u,'');
  if(!plain||folded.indexOf(plain)!==folded.lastIndexOf(plain))return false;
  const repair=splitRepair(folded,!earlyScope);
  if(!repair?.body||!earlyScope&&!safe(folded))return false;
  const {body}=repair;
  if(reportedSpeech(body)||attributed(body)||pause(body))return false;
  const claim=earlyScope?repair.last:scopedStatement(repair);
  if(!claim||plain!==claim&&plain!==claim.replace(replaceClaim,''))return false;
  // An authentic earlier remark may still be about a different job.
  // Compare two explicit objects. Never choose another memory on her behalf.
  if(!earlyScope&&prior?.see&&deniedAction.test(body)){
    const named=/^([\p{L}]{2,14})你来(?:吧|呀|啊)?[。！!]?$/u.exec(intentScript(prior.see))?.[1];
    const object=simpleObject(assignedWork(claim));
    if(named&&object&&named!==object&&!/^(?:这|那|它|这个|那个|剩下|其余)/u.test(named))return false;
  }
  return true;
}

// The transcript, reply target and prior pair can use a read-only view.
// Keep the original decision for writes, revision and routing.
// A plural or non-adjacent reference rules out assuming that the last
// answer alone is the target. This never chooses a turn or authorises
// recall. In particular, numbers inside quoted material do not count.
export function spansReplies(text){
  const frame=intentScript(text).replace(quoteSpan,'…');
  return /(?:上上+|更早|之前那|前面那|前边那|前头那|倒数第[二三四五六七八九十\d]|(?:[上前]面?|刚才|这|那|最近)(?:[两二三四五六七八九十几]|[2-9]|\d{2}))(?:个|一)?(?:句|段|条|轮|次|回|回复|回答|对话|消息)/u.test(frame);
}
export function transcriptScope(reading,text){
  const separate=r=>r.target==='other'||!!r.exchangeOnly;
  const account=reading.target==='neutral'&&reading.act==='none'&&outsideScene(text);
  const scope={separate:separate(reading)||account,question:reading.respond};
  if(reading.act!=='style'||reading.mixed||!reading.respond&&asksToReconsider(text))return scope;
  // Ignore quoted punctuation, the request about delivery and a possible
  // tag asking permission. A question still stands across a comma or QQ
  // bubble. Its own privacy limits also apply when it comes first.
  const parts=answerParts(intentScript(text).replace(quoteSpan,'…'));
  const rest=parts.filter(p=>!styleAct(p));
  if(rest.length===parts.length)return scope;
  const content=rest.filter(p=>!/^(?:([好行成])不\1?|[好行成]吗|可以吗|可不可以|能不能)[呀啊?？]*$/u.test(p));
  if(!content.length)return {...scope,question:false};
  const own=readTurn(content.join('，'));
  // A QQ clause can stand on its own without a question mark. Exclude
  // edit instructions and bare addresses. Leave the meaning of any other
  // clause to the conversation instead of assigning a topic or an intent.
  const substantive=content.filter(p=>(!refersToSpeech(p)||reportedSpeech(p))
    &&!/(?:原意|原义|原文|改动意思|意思.{0,3}(?:别|不|照旧|保持)|保持.{0,3}意思)/u.test(p)
    &&!/^(?:我|你|虚照|请|拜托|麻烦|能不能|现在|就|再|给我|好了?|行|嗯|就行|可以了)[吧啊呀呢啦…]*$/u.test(p)
    &&/[\p{L}\p{N}]/u.test(p));
  // A new question is also added content. Its interrogative form must
  // never allow older intimate exchanges back into a neutral transcript.
  const added=substantive.length>0;
  const independent=substantive.length&&own.act==='none'&&own.target==='neutral'&&!own.readOnly&&!own.mixed&&!own.generic
    ?questionSpan(text,content):'';
  return {separate:scope.separate||separate(own),question:reading.respond||substantive.some(leavesQuestion),added,independent};
}

// Keep the original boundaries, including corrections and changes of subject.
// A tag can be attached to another editing request ("再短点行吗"). Only a
// contiguous, literal span is usable. The complete input stays on both wires.
function questionSpan(text,content){
  const tag=/(?:([好行成对])不\1?|(?:[好行成对]|可以|能行)[吗么嘛]|可以不(?:可以)?|可不可以|能不能)[呀啊呢嘛么呗吧啦哈哦~～?？]*$/u;
  const parts=content.map(p=>p.replace(tag,'')).filter(Boolean);
  if(!parts.length||!parts.every(p=>text.includes(p)&&!styleAct(p)))return '';
  const start=text.indexOf(parts[0]);
  let end=start;
  for(const p of parts){
    const at=text.indexOf(p,end);
    if(at<0||/[^\s，,。；;！!？?]/u.test(text.slice(end,at)))return '';
    end=at+p.length;
  }
  return text.slice(start,end);
}

// Question punctuation is optional in chat. A complete interrogative can
// precede or follow a separate request about delivery. A permission tag,
// an editing instruction or another speaker's question cannot supply it.
function ownQuestion(p,requireQuestionWord=false){
  if(!p||styleAct(p)||attributed(p)||pause(p)||reportedSpeech(p)
    ||/(?:语气|说法|回答|我没|听不|看不|不懂)/u.test(p)
    ||/^(?:([好行成对能是])不\1?|[好行成]吗|可以吗|可不可以)[呀啊?？]*$/u.test(p))return false;
  const words=p.replace(/[?？]+$/u,'');
  return !requireQuestionWord&&leavesQuestion(p)||/(?:没[呀啊]?|没有|吗|呢|去哪|多少|还是.{1,10})$/u.test(words)
    ||/(?:几[个点张天号时]|何时|哪[儿里天位个张种]|谁|多少|如何|怎么|什么|啥)|([\p{Script=Han}]{1,2})[没不]\1/u.test(words);
}
// A form can govern a question without an intervening comma. Only split a
// complete request from an independently interrogative complement. Do not
// segment memory evidence, permissions or the message sent to either model.
function embeddedQuestion(p){
  const match=/^([^，,。；;！!？?\s]{1,18}?(?:话(?:[说讲]{1,2}|告诉我|回答我?)?|[讲说]{2}|了))([^，,。；;！!？?\s]{2,}[？?]?)$/u.exec(p);
  // A governing speech verb makes final question punctuation sufficient.
  // Otherwise the tail must have its own interrogative form.
  if(match&&speechReading(match[1])==='request'&&ownQuestion(match[2],!/(?:[讲说]|回答我?|告诉我)$/u.test(match[1])))return match.slice(1);
}
const answerParts=text=>repairParts(text).flatMap(p=>embeddedQuestion(p)||[p]);
function formWithQuestion(s){
  if(reportedSpeech(s)||denies.test(s))return false;
  if(embeddedQuestion(s))return true;
  // A separate question may name a work. Its object cannot retroactively
  // govern the preceding, independently complete assessment of delivery.
  const parts=repairParts(s);
  return parts.length===2&&!refersToSpeech(parts[1])&&speechReading(parts[0])==='feedback'&&ownQuestion(parts[1]);
}

// A local reading of the first bubble is not evidence that the rest of
// the turn has the same addressee. In particular a description of "you"
// may be a line supplied for discussion. Keep the entire exchange for
// the speaker, but don't grant a rewrite or private access on that basis.
function uncertainAddress(body,mixed,quoted){
  const burst=body.includes('\n'),source=passage.test(body);
  const corrected=s=>clarification.test(s)||misunderstand.test(s);
  if(!burst&&!source&&!corrected(body))return false;
  const lines=body.split(burst&&!source?/\n/u:/[，,。！？!?；;\n]/u).map(s=>s.trim()).filter(Boolean);
  const last=lines.at(-1);
  const direct=s=>!attributed(s)&&!reportedSpeech(s)&&!pause(s);
  const personal=s=>turnTarget(s,'')==='dyad'||commitment.test(s)&&s.startsWith('我');
  const addressed=s=>direct(s)&&personal(s);
  if(quoted&&source&&!addressed(last)&&!styleAct(last))return true;
  if(lines.length<2)return false;
  const feedback=s=>(burst&&!mixed||s.startsWith('你')&&!corrected(s))&&speechReading(s)==='feedback';
  // A fresh direct address, or an independent request to say it again,
  // supplies its own evidence. A pronoun after an intervening report does not.
  const earlier=lines.slice(0,-1);
  if((burst||source||lines.slice(1).some(corrected))&&earlier.some(addressed)){
    if(addressed(last))return passage.test(last)||!!contactLimit(last)||withdrawnText(last)
      ||opposed.test(last)||last.includes('不')&&!leavesQuestion(last)||corrected(last);
    // A first-person assertion of sincerity or an explicit second-person
    // complement can reaffirm an existing address. Neither can create one.
    const additions=lines.filter(s=>!addressed(s));
    if(additions.some(s=>!direct(s)||withdrawnText(s)||narrative.test(s)||passage.test(s)||socialRole.test(s)||outsider.test(s)))return true;
    const parts=repairParts(additions.join('\n'));
    const confirms=p=>/^我?(?:是?[说讲]的?)?是?(?:认?真|真心)的[呀啊啦]*$/u.test(p)
      ||statedObject.test(p)&&/^你(?:自己|本人)?$/u.test(p.replace(statedObject,''));
    const reaffirmed=parts.some(confirms);
    return !parts.length||!parts.every(p=>confirms(p)||responseAfterPause(p)&&p.startsWith('你')
      ||reaffirmed&&(p==='虚照'||/^你(?:先|可|就)?别/u.test(p)&&!leavesQuestion(p)));
  }
  // The two participants of one question can be split across messages.
  // Joining the fragments may only restrict access, never confer it.
  const joined=lines.join('');
  if(burst&&(reversedPair(joined)||namedPair.test(joined)&&!lines.some(s=>namedPair.test(s))))return true;
  return earlier.some(feedback)&&!(direct(last)&&styleAct(last));
}

export function readTurn(text,prior=''){
  if(typeof text!=='string'||text.length>3000||noPrivateReply(text))return {act:'none',target:'neutral',readOnly:true};
  const spoken=intentScript(text.trim()),masked=spoken.replace(quoteSpan,'…');
  const speech=speechScope(masked);
  if(speech!==masked&&!speech)
    return {act:'none',target:'neutral',scope:'turn',respond:false,exchangeOnly:true,readOnly:true,unbound:true};
  const body=speech
    .replace(/^(?:(?:打住){1,3}|等一下|等等)[，, ]+([^。！!\n；;]+)/u,(whole,tail)=>{
      if(undoVerb.test(tail)||/(?:别再提|不要再提|别再说这|算了|不聊了|不想[听说聊]|到此为止)/u.test(tail))return whole;
      if(/^.{0,12}(?:句|段|说法|再来|重新|话|回答)/u.test(tail))return tail;
      return /^(?:[只光]保?留|从)/u.test(tail)&&speechReading(tail)==='request'?tail:whole;
    });
  let act='none',respond=false,nonDirect=false;
  const scoped=[];
  for(const raw of body.split(/[。！!\n；;]/u)){
    const s=directTail(raw.trim());
    if(!s)continue;
    if(/^(?:换个?话题|打住|不聊了|当我没说|我发错了|别再提|撤回)/u.test(s)
        ||/^(?:算了|算啦|罢了)[，,。！？!?\s]*(?:吧|呗|好了|不[说聊提]了|换个?话题|打住|没事了)?[。！？!?\s]*$/u.test(s)){
      act='none';respond=false;scoped.length=0;continue;
    }
    if(pause(s)){act='none';respond=false;nonDirect=true;scoped.length=0;continue;}
    if(attributed(s)){
      const request=framedRequest(s);
      if(request){act='style';scoped.push(request);continue;}
      if(/^(?:我(?:是说|讲的是)|刚.{0,4}举例)/u.test(s))act='misunderstanding';
      if(/^误会[了啦啊呀]/u.test(s))act='misunderstanding';
      nonDirect=true;continue;
    }
    scoped.push(s);
    const reading=directAct(s)||(formWithQuestion(s)&&'style');
    if(reading)act=reading;
  }
  const direct=scoped.join('\n');
  const repair=splitRepair(direct);
  const mixed=!!repair?.body;
  if(uncertainAddress(body,mixed,spoken!==masked)){
    const before=body.split('\n'),last=before.pop();
    // A separate, self-contained question can follow ambiguous feedback.
    // Preserve the same restriction on all personal history and writes.
    const answer=!mixed&&act==='style'&&before.length>0&&!nonDirect&&spoken===masked
      &&!passage.test(body)&&!narrative.test(body)&&!clarification.test(body)&&!misunderstand.test(body)
      &&before.every(p=>speechReading(p)==='feedback')&&ownQuestion(last);
    return {act:answer?'style':'none',target:'neutral',scope:'turn',respond:answer,exchangeOnly:true,readOnly:true,unbound:true};
  }
  if(repair)act=repair.act;
  // A polite interrogative can govern the request to think again.
  // Require the entire original utterance to be that request. A new
  // question or a quotation alongside it must still stand on its own.
  if(act==='style'&&!mixed)respond=!asksToReconsider(text)&&answerParts(direct).some(p=>ownQuestion(p));
  const material=repair?.body||direct||body.replace(/假如|假设|如果/gu,'');
  const target=!scoped.length&&nonDirect&&reportedSpeech(body)
    ?personQuestion.test(material)?'other':'neutral':turnTarget(material,prior);
  // An indefinite role can describe a choice, without identifying anybody.
  // Preserve the read-only third-party boundary. Only an identical, public
  // question about that role can be compared with a previous answer.
  const anonymous=target==='other'&&act==='none'&&!mixed&&!nonDirect&&material.length<=80
    &&/你(?:自己)?(?:觉得|认为|最看重|更看重)/u.test(material)
    &&!/[我他她]|你们|谁|哪位|那位|小[\p{Script=Han}]|[。！!；;\n]/u.test(material)
    &&material.replace(/(?:选择?|挑选?)(?:搭档|伙伴|同伴|队友)(?=时|的|最|更|看重|这件事|[，,])|有没有人(?=在|来|听|看|重要|很|[，,？?])/gu,'');
  const generic=anonymous&&anonymous!==material&&!outsider.test(anonymous)&&!socialRole.test(anonymous)
    &&!namedPair.test(anonymous)&&!connection.test(anonymous);
  const scope=/全[部篇文]|整[篇段条个]|从头|通篇|都(?:改|换|重|再)|一整/u.test(body)?'whole'
    :/(?:最后|末尾|结尾|后[一半]).{0,5}(?:句|段|部分)|最后一句/u.test(body)?'end'
    :/(?:第一|开头|前[一半]).{0,5}(?:句|段|部分)/u.test(body)?'start':'turn';
  // Grammatical subject, conversational addressee and permission to surface
  // a personal history are separate. An unknown object could be a person,
  // a work or even a kind of weather. Keep its referent open.
  const episode=/(?:^|[，,。；;！？!?\n])(?:刚才|刚刚|然后|结果|可是|但是|不过|后来|现在|可)?[他她](?!们?的关系|们?和|们?跟|们?对)/u.test(body)
    &&/了|刚|才|说|告诉|问|刚才|后来|已经|又/u.test(body)
    &&/(?:[，,。；;！？!?\n])(?:那|虚照|现在)?你|[？?]|[吗呢嘛][。！…~～\s]*$/u.test(body);
  const objectQuestion=/你(?:还|真|最|会|到底|究竟|更|一直|真的|有没有){0,3}(?:喜欢|讨厌|信任|欣赏|爱过|信得过|信不过|在意|会想)(?![我你])[^？?，,。]{1,16}(?:吗|么|不|嘛|呢)[？?。]*$|你.{0,8}(?:觉得|看待|评价|认为).{1,14}(?:这个人|这人|为人|人品|这家伙)|你对[^我你，。？?]{1,10}(?:的)?(?:印象|评价|看法|有好感)/u.test(body);
  // A question solely about two third-person participants need not name
  // their relationship. Preserve the shared scene without importing the
  // speaker's private relationship or inferring one for the other pair.
  const actors=act==='none'&&target==='neutral'&&!/[我你咱您]/u.test(body)
    &&/[他她](?:[和跟与对][他她]|们?(?:俩|两[人个]))/u.exec(body);
  const pairQuestion=actors&&(leavesQuestion(body)||/[吗呢][呀啊嘛。！!…~～\s]*$/u.test(body))
    &&(!actors.index||subjectWords?.segment(body).containing(actors.index)?.index===actors.index);
  const exchangeOnly=act==='none'&&target!=='dyad'&&(objectQuestion||episode||pairQuestion);
  const response=exchangeOnly&&episode&&/(?:[，,。；;！？!?\n])(?:那|虚照|现在)?你(?:自己|现在|会|真|该|不会|是不是|还|心里|不|没|觉得|有点){0,4}(?:生[不没]?生?气|难过|在意|介意|怎么看这|后悔|开心|失望|伤心|恼|委屈|怪我|怨我|原谅我)/u.test(body);
  const situation=circumstance(scoped.join('\n')||(!scoped.length&&/^(?:假如|假设)/u.test(body)?body:''),act,target);
  return {act,target,scope,respond,...(generic?{generic:true}:{}),...(mixed?{mixed:true}:{}),...(exchangeOnly?{exchangeOnly:true,...(response?{response:true}:{})}:{}),...(situation?{situation}:{}),readOnly:act==='style'||target==='other'||exchangeOnly||!!situation?.仅是假设||!scoped.length&&nonDirect||mixed&&(nonDirect||!repair.last&&!scopedStatement(repair))||
    act==='none'&&(ambiguousSpeech(body)||refersToSpeech(body)&&(denies.test(body)||praise.test(body)))};
}

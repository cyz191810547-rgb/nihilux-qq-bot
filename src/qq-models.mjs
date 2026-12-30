import {approveReadings} from './qq-explore.mjs';
import {weigh} from './qq-choice.mjs';
import {eligibleFiction,prospectMode} from './qq-prospect.mjs';
import { sourceCalls, archiveAnchor, archiveQuery, archiveSearchTopic, blockArchive, lookupSourceRows } from './lore-archive.mjs';
import {memoriesFor,personalQuestion,asksAboutLife} from './nihilux-actor.mjs';
import {hasOptionalEvidence,isLightGreeting} from './qq-life.mjs';
import {terms,matches,sensitive,stop} from './qq-self.mjs';
import {contents,namedSubjects} from './qq-experience.mjs';
import {intentScript,speechScope,speechReading,refersToSpeech,leavesQuestion,invitesReply,bounded,tokenizer,asksToReconsider,answerReaction,asksForAnswerAgain} from './qq-speech.mjs';
import {preferenceEvidence} from './qq-continuity.mjs';
import {noPrivateReply,withdrawsPrevious} from './qq-pacing.mjs';
import {readTurn,socialText,reportedSpeech,plainAck,declinesMemory,withdrawnText,contactLimit,romanticText} from './qq-boundaries.mjs';
import {retrieveCanon,evidenceChoices,semanticShelf,attachShelf,semanticEvidence} from './canon-retrieve.mjs';
import {publicPage} from './nihilux-vectors.mjs';
import {detectSceneInversion} from './nihilux-drama.mjs';
import {
  analyzeTurnFrameLocal, resolveTurnFrame, planTurnFrame, bindRecentMoves, deliveryEvidence, needsAntecedent, publicQuestion as describedQuestion, privateClassifierInput,
  ACADEMIC_WORK_RE, STRUCTURAL_STEM_RE, SCENE_CONTINUE, stripVocative
} from './turn-frame.mjs';
import {
  DEEPSEEK_MODEL, DEEPSEEK_EFFORT, TIER1_CAP_MICROS, SOFT_CAP_MICROS, HARD_CAP_MICROS,
  beijingDayStart, localDay, todayAstraMicros, readAstraBudget, MODEL_NAMES, MODEL_HELP, CHAT_HELP,
  TASK_NOTICE, enabled, hasDeepSeek, defaultMode, parseModelCommand,
  pinModelStatement, choiceSql, modelControl
} from './qq-model-policy.mjs';
export {
  DEEPSEEK_MODEL, DEEPSEEK_EFFORT, TIER1_CAP_MICROS, SOFT_CAP_MICROS, HARD_CAP_MICROS,
  beijingDayStart, localDay, todayAstraMicros, MODEL_NAMES, MODEL_HELP, CHAT_HELP,
  TASK_NOTICE, enabled, hasDeepSeek, defaultMode, parseModelCommand,
  pinModelStatement, choiceSql, modelControl
};
// Require a complete result statement around the same object matched by
// the task guard. A request prefix or a second action keeps the guard.
function reportedAction(match){
  const {lead,verb,object,program}=match.groups;
  if(lead||object===undefined&&program===undefined)return false;
  const after=match.input.slice(match[0].length).trim().replace(/[。.!！…]+$/u,'');
  let before=(object??program).trim().replace(/[这那一]?[张份段个本]$/u,'');
  // 发 can also begin a perception or a state, with the item as subject.
  if(verb==='发'&&/^(?:现|觉|[烧热愁呆慌抖]了[，,])$/u.test(before))
    return /^(?:(?:破|坏|丢|损坏|失效|过期|不见)了|还没(?:有)?(?:画|做|写|整理|发|上传|下载)[完好]?)$/u.test(after);
  if(verb==='发')before=before.replace(/^送/u,'');
  return /^[完好错]?了$/u.test(before)&&!after
    ||/^[完好错]$/u.test(before)&&/^[了啦]$/u.test(after)
    ||!before&&/^(?:失败|成功|出错|报错)[了啦]$/u.test(after);
}
export function taskOnly(text) {
  const s=text.trim();
  if(/^(?:\/(?:files|code|skills|agents?|run|execute|task|ppt|sandbox)(?=\s|$)|(?:允许|批准|拒绝)私有(?=\s|$))/iu.test(s))return true;
  // “你画完海报，开心吗？” asks about the speaker. The object
  // belongs to the occasion, not a request to produce or deliver it.
  if(s.length<=120&&/^你(?:画|写|做|制作|整理|设计|修改|调试|执行|运行|跑|编译|部署|安装)(?:完|好|过|了|[^，,。？！!?\n]{1,48}(?:的?时候|之后|以后))/u.test(s)
      &&!/[。？！!?；;：:\n]/u.test(s.slice(0,-1))
      &&!/(?:帮我|替我|给我|请你|发我|发给|发去|发到|上传|下载|导出|发送|交给|转给|交付|转发|打包|寄给|传给|另存|打印|保存|再(?:来|做|画|写|跑|执行|运行))/u.test(s)
      &&personalQuestion(s)==='自己的感受')return false;
  // An inline table can be a text reply. Require the same operation and
  // local rows as the router, without a file, action or delivery request.
  const table=s.length<=3200&&/^([^：:\r\n]{1,90}表格[呀啊吧呗哈]*)[：:\r\n]\s*(.+)$/su.exec(s);
  if(table&&!/(?:附件|文件|文档|图片|海报|压缩包|幻灯片|演示文稿|excel|xlsx?|pdf|word|docx?|pptx?|上传|下载|导出|发送|发给|发我|执行|运行|代码|脚本|程序)/iu.test(s)
     &&suppliedText(table[2],table[1],false,/[？?]$/u.test(s),true))return false;
  if(/(?:不会|不要|不用|不想|无需|不必|别|不需要|怎么|如何|为什么|能不能|可不可以|你会|你能|我在|我得|我想|我正|我去|我要|我刚|我去|聊聊|教我|讨论|方法|思路|建议|大纲|文案|技巧|怎么做|是什么意思|好累|烦死|不想做)/u.test(s))return false;
  const action=/^(?<lead>(?:麻烦|请|帮我|给我|替我|你来|现在|立刻|直接|再|快|先|一下|你|去|能帮我|可以帮我)\s*)*(?:(?<verb>做|画|制作|生成|创建|输出|发|导出|写|整理|上传|打包|修改|转(?:换)?成|新建|下载)(?<object>.{0,48})(?:pptx?|幻灯片|演示文稿|文档|word|docx?|表格|excel|xlsx?|pdf|压缩包|文件|附件|图片|一张图|个图|海报)|(?:调试|执行|运行|跑|编译|部署|安装)(?<program>.{0,24})(?:代码|脚本|这个|这段|程序|命令|python|shell|项目|仓库)|(?:设置|建立|安排|创建).{0,8}(?:自动化|闹钟|定时任务|提醒)|(?:明天|每天|每周|定时|.{1,6}点).{0,8}提醒我|委派|调用子代理|开个沙箱)/iu.exec(s);
  return !!action&&!reportedAction(action);
}
// Reserve a web-only turn (with no private context) for a request for
// public information. A passing mention of weather, a headline or a flight
// must not erase the other person's half of an ordinary conversation.
const requestVerb=/(?:帮我|麻烦你|请你|给我|替我|让你|帮忙|顺便|帮我去|去|请|能不能|能否|可以|麻烦|还想|还是|对了|再|联网|上网|现在|看看){0,5}(?:查一?下|查一?查|搜一?下|搜一?搜|找一?下|找一找|查证|查找|查资料|检索|查询|核实|核对|(?:帮我|麻烦你|给我|替我|请你|你去|请|上网|联网)(?:阅读|读|看|查一?下|查一?查|搜一?下|搜一?搜|找一?下|找一?找|查|搜|确认)|(?:联网|上网)看看?|\b(?:please\s+)?(?:browse|search|google)\s+)/iu;
const infoType=/(?:天气(?:预报)?|气温|降雨概率|会下雨|会下雪|台风路径|新闻|热搜|实时(?:路况|数据|比分)?|现价|股价|汇率|[票金油房]价|航班|官网|来源链接|最近.{0,6}(?:发布|更新|发生)|最新(?:的)?(?:消息|版本|动态|进展|价格|情况|公告|报道)|\b(?:news|latest|current price|forecast|exchange rate)\b)/iu;
const infoQuestion=/(?:多少|几[度点号时]|高不高|冷不冷|热不热|会不会下|怎么样|如何|哪些|什么|发布了吗|更新了没|发生了|哪[家里个些天]|有没|延[误期]了吗|涨了吗|[会要]下[雨雪].?吗|能否给.{0,5}来源|有.{0,5}消息吗|[?？]$|^(?:show|what|how|when)\b)/iu;
const shortQuery=/^(?:[\p{Script=Han}a-zA-Z\d]{0,12})?(?:天气(?:预报)?|气温|今日新闻|最新(?:的)?(?:消息|新闻|版本|行情|进展|公告)|股价|汇率|现价|票价|实时路况|热搜榜|官网|官方链接|航班动态|价格|来源链接|(?:今日|明日)行情)[?？!！。…\s]*$/iu;
const personalContext=/我(?:的|们|今天|刚|在|听|看|觉得|想|怕|好|可|坐|等|爱|有点|最近)|你(?:和我|会不会|会陪|喜欢|觉得|是不是|想不想|愿意|陪我|在意|知道我|怎么看我)|[你我]俩|咱们|心情|难过|害怕|心烦|烦死|好烦|失落|开心|睡不着|[想抱]你|拥抱|抱抱|心疼|感情|心里|我.{0,3}航班|想起|好想|你知道吗|怎么办|不想聊|像不像|看过.{0,4}(新闻|消息)|这(?:种|样的)?天气|真(?:好|坏|适合|差)|聊聊|说起|讨论|提到|想到|不喜欢/u;
const noWeb=/(?:不用|不许|不必|不要|别|禁止|无需|不需要|不想|不可|不能|没让|不是让|没叫|不准|没必要|暂不|先不)(?:再|去|给我|替我|帮我|帮忙|让|叫|麻烦|你|自动|上网|联网|真的|现在|用|急着|继续|真|忙着){0,8}(?:联网|上网|查|搜|访问|打开|浏览|读网|检索|核实)|离线|do not (?:browse|search)|without (?:the )?(?:web|internet)/iu;
// A tool ban lasts until an explicit opt-in. A request for discretion
// withdraws this subject only. Neither is a topic like “保密法”.
const noTools=/(?:别|不准|不许|不要|禁止|请勿|不允许|无需|不用|不必|不需要)(?:再|去|帮我|替我)?(?:用|使用|动用|调用)?(?:任何|外部|第三方|联网|在线|搜索|检索|的){0,3}工具(?=帮我|替我|给我|查|搜|核实|检索|回答|上网|联网|了|啦|啊|吧|$)/u;
const keepPrivate=/(?:(?:^|请|记得|务必|一定要|替我|给我|帮我|你得|你要)保密|(?:不准|不许|不要|不能|请勿|别|禁止)(?:外传|传出去|往网上发|发到网上|发出去|发给(?:别人|任何人|其他人))|(?:用不着|犯不着)(?:再)?(?:查|搜)(?:一下)?)[了啦啊呀哦吧哈呢]*(?:可以吗|好吗|行吗)?$/u;
function publicQuestion(t){
  if(/^(?:news|weather|latest news|current price|forecast)(?:\s+.{0,40})?$/iu.test(t))return true;
  if(personalContext.test(t)||/怎么(?:做|用|写)|如何(?:做|用|写|制作)|原理|解释|是什么意思|能联网吗|能上网吗/u.test(t))return false;
  return infoType.test(t)&&(infoQuestion.test(t)||shortQuery.test(t))
    ||/(?:明天|今晚|今天|后天|现在).{0,12}(?:会(?:不会)?下[雨雪]|气温[多几]|多少度|几度|会降温吗)|(?:最新|今日).{0,12}(?:价格|行情|多少钱)/u.test(t);
}
const privateWeb = /(?:聊天记录|私聊|密码|密钥|验证码|私钥|身份证|手机号|电话号码|家庭住址|我(?:的|们的)(?:姓名|地址|账号|秘密|个人信息)|令牌|token\b|api.?key|bearer |authorization|[a-z0-9_.+-]+@[a-z0-9.-]+|(?:^|\D)1[3-9]\d{9}\b|https?:\/\/\S*(?:[?&](?:key|signature|sign|auth|token|rkey)=|@))/iu;
// Only a standalone public subject may cross the web boundary. The last
// applicable request replaces the earlier one. Never interpolate private
// nouns, a previous message or location inferred from the conversation.
const retractLookup=/(?:算了|算啦|罢了|打住|先别(?:了|啊|吧|哈|嘛)?$|先等等|先不麻烦|停一?下|回头再|等会儿?再|改主意了|到此为止|不查了|不搜了|不用了|免了|不需要了|不必了|取消|换个?话题|聊点别的|不聊了|当我没说|发错了|撤回|别管了|先不查|下次再查|不想让你.{0,4}(?:联网|查|搜)|never\s*mind|cancel)/iu;
const webReport=/(?:假如|如果|假设|比如|要是|举个例子|转述|台词|例句|(?:朋友|室友|同事|有人|别人|[他她我])(?:跟我|对我)?(?:说|问|叫我|让我|要我|请我|帮我查了))/u;
const pointer=/(?:刚才|刚刚|之前|上一[条句次]|前面|上面|上次|聊过|说过|那件事|这件事|这[个条份些](?:消息|信息|问题|新闻|东西|内容|人|事|资料)?$|那[个条份些](?:消息|信息|问题|新闻|东西|内容|人|事|资料)?$|那[儿边里]|这[儿边里]|附近|本地的|上文|原话|这些话|聊天|私信|你知道的|我的|我们的)/u;
const personalTopic=/我|咱|(?:你|他|她)(?:家|刚|住|爸|妈|的|说|们|给|在哪)|[爸妈]|生病|病房|住院|诊断|病历|诊所|开房|门牌|住址|联系方式|隐私|银行卡|QQ号|微信号|身份证|秘密|口令|[\u0000-\u001f\u007f\p{Cf}]|[“”「」『』"‘’]|[0-9]{10,}|[a-z0-9_-]{32,}|\b(?:my|our|private|password|secret)\b/iu;
// The provider should not receive identifiers, an origin on a local
// network, or a signed URL. Citations may have benign query parameters.
export function publicUrl(raw,citation=false){
  if(typeof raw!=='string'||raw.length>440||!/^https?:\/\/[^\s\\<>"\p{Cc}\p{Cf}]+$/iu.test(raw)
      ||!citation&&/[?#@\\]|%[0-9a-f]{2}/iu.test(raw))return false;
  try{
    const u=new URL(raw);
    return !u.username&&!u.password&&!u.port&&u.hostname.includes('.')
      &&!/(?:\d$|\.local(?:host)?$|\.internal$|\.lan$|\.home$|\.onion$)/iu.test(u.hostname)
      &&!privateWeb.test(decodeURIComponent(raw))&&!/[?&#](?:signature|access_?token|session|secret|rkey|auth|sig|key|pass(?:word)?)=/iu.test(raw);
  }catch{return false;}
}
// Plain Chinese chat often lacks punctuation. Keep a complete public
// head only when what follows is a new clause, not a missing argument.
function publicHead(subject){
  // Spaces between the public subject and a new thought are common.
  // Don't split a Latin multi-word subject or an incomplete clause.
  for(const boundary of subject.matchAll(/\s+/gu)){
    const head=subject.slice(0,boundary.index);
    if(shortQuery.test(head)||/^(?:今天|明天|今早|今晚|今日)(?:的)?新闻$/u.test(head)
      ||/[\p{Script=Han}]/u.test(head)&&publicQuestion(head))return head;
  }
  const split=subject.search(/(?:顺带|顺便|然后|因为|以便|好让|好给|这样就|免得|帮忙告诉|给.{1,16}(?:看|用|参考)|我(?:要|得|打算|好|想|能|今天|刚|等))/u);
  if(split<=0)return subject;
  const head=subject.slice(0,split).trim();
  return publicQuestion(head)||shortQuery.test(head)?head:null;
}
// A second thought can follow a complete question without a separator.
// Trim only after the entire candidate passed the existing privacy checks.
function withoutAside(q,folded){
  const at=folded.search(/(?<=吗)(?=\p{L}{1,6}(?:还在|刚从|要[来去]|正在|准备|打算|已经))|(?=(?:想|打算|准备)(?:给|替|帮)|[小阿老]\p{Script=Han}(?:今天|今晚|明天|刚|还(?!是)|正|想|要|在|准备|打算|已经))/u);
  if(at<=0)return q;
  const head=folded.slice(0,at);
  return publicQuestion(head)||shortQuery.test(head)?q.slice(0,at):q;
}
const privateTail=/化疗|开刀|手术|复诊|病情|就医|门诊|做检查|治疗期间|开庭|男朋友|女朋友|(?:小[一-龥]|同事|朋友|室友|爷爷|奶奶|儿子|女儿)(?:的|要|住|在|家|得了|去|刚|有没有|能不能)|附近|家里|刚才|那个人|这个人|那家人|QQ\s*[:：号]?[\d_-]+/iu;
// "查一下" can be part of "检查一下". Resolve the object before treating
// a check, a request to read, or a question in the source as a public query.
const wordingIssue=/(?:错别?字|错词|错漏|病句|语病|拼写|标点(?:符号)?|语法|语序|语气|用词|措辞|重复的?[字词])(?=$|并|再|和|是否|有[没无]|对不对|[吗呢，,]|(?:问题|不对|正确|错误)[吗呢]?$)|(?:通不通顺|是否通顺|顺不顺|写错|拼错)[了吗呢]*$/u;
const wordingObject=/(?:以下|下列|下面|上面|[这那此]|上一?)(?:的|这|那)?(?:一|几|两|些)?(?:句[子话]?|段(?:话|文字|内容)?|个[字词]|条(?:短信|消息|通知)|文本|文字|文案|内容)|下文|原文|文中|句子|语句/u;
const editSource=/(?:翻译|译[成为]|润色|改(?:一下|[写短长顺成为好得])|修改|重写|纠错|校对|检查|更正|修正|断句|排版|提取|提炼|整理|归纳|概括|总结|压缩|精简|简化|缩[短写]|扩写|拆[成分]|[分合转]成|标[注出]|\b(?:translate|proofread|rewrite|summarize)\b)/iu;
const linkRequest=/读|看|讲了|打开|访问|总结|说了|来自|核实|网页|内容|阅读|\b(?:read|open|summarize|check)\b/iu;
function wordingTask(head,hasSource){
  if(wordingIssue.test(head))return true;
  // A heading can introduce arbitrary material. Require evidence of a
  // public request in the heading itself before looking past its colon.
  if(hasSource&&(editSource.test(head)||rewrite.test(head)||!requestVerb.test(head)
      &&!infoType.test(head)&&!linkRequest.test(head)&&!/请问|上网|联网|查|搜|\d$/u.test(head)))return true;
  const fragment=wordingObject.exec(head);
  if(!fragment)return false;
  const tail=head.slice(fragment.index+fragment[0].length).trim();
  // Checking the provenance of an article or reading a linked page is
  // different from checking the wording pasted into the message.
  if(/出处|出自|来源|属实|真假|真实性|https?:\/\//iu.test(tail)||infoType.test(tail))return false;
  return hasSource||!tail||/怎么|该|哪里|有没|是否|要不要|对不对|读起|写得|说得|通顺|语气|用词|[吗呢]$/u.test(tail);
}
function* lookupLines(bubbles){
  let pending=false;
  for(const raw of bubbles){
    const bubble=raw.replace(/“[^”]*”|「[^」]*」|『[^』]*』|‘[^’]*’|"[^"]*"|'[^'\n]*'/gu,'…');
    if(!bubble.trim())continue;
    let source=pending||startsWithEdit(intentScript(bubble.trim()));
    pending=false;
    for(const line of bubble.split(/[。！？!；;\r\n\u2028\u2029]|(?<=\?)(?=[\s\p{Script=Han}])/u)){
      const folded=intentScript(line.trim());
      if(!folded)continue;
      const colon=folded.search(/[：:](?!\/\/)/u),head=colon<0?folded:folded.slice(0,colon).trim();
      const command=/^\/search\s/iu.test(line);
      const edit=!command&&editingRequest(folded);
      const local=!command&&wordingTask(head.replace(/\?+$/u,''),colon>=0);
      // A colon introduces the rest of this unquoted source, including
      // other sentences. A heading alone supplies the next line's scope.
      if(source)pending=false;
      else if(local&&colon>=0&&!/^\s*…$/u.test(folded.slice(colon+1))){
        source=true;
        pending=colon===folded.length-1;
      }else if(!command&&colon<0&&!folded.includes('…')&&editSource.test(head)
          &&(wordingObject.test(head)||edit&&/[\s，,]/u.test(head)))source=true;
      const indirect=source||local||webReport.test(folded)||rewrite.test(folded)||/我(?:只是|刚才|那会儿|刚刚|才)?(?:说|提到)|这几个字/u.test(folded)
        ||edit;
      yield {line,indirect,source};
    }
  }
}
// A relative clause about the addressee may need private context. Ignore
// the inside of work titles here only. The other checks still run on the
// complete subject. A tokenizer can join 你 to the following verb.
function aboutAddressee(topic){
  if(!/[你您].*的/u.test(topic))return false;
  const s=topic.replace(/《[^《》]+》/gu,'…');
  const words=tokenizer?.segment(s);
  for(const m of s.matchAll(/[你您](?=.*的)/gu)){
    if(!words||words.containing(m.index)?.index===m.index)return true;
  }
  return false;
}
// QQ can split one request between its object and the lookup verb. Use
// only two complete, adjacent messages already admitted to THIS request.
// A bare verb must never authorize a search through earlier conversation.
function joinedLookup(text,bubbles){
  if(bubbles?.length!==2||text!==bubbles.join('\n'))return;
  const [first,last]=bubbles.map(s=>s.trim());
  if(!/^(?:请|麻烦)?你?(?:帮我|替我|给我)?(?:去|上网|联网)?(?:查一下|搜一下|找一下|查查|搜搜|找找)(?:吧|呗|好吗|可以吗)?[。！？!?]*$/u.test(last))return;
  // Require a self-contained public definition, never a name, location,
  // account, pasted passage or a referent inferred from private history.
  const term=/^(?:请问|我问你|我想问一下|问一下)?[ ]*([A-Za-z][A-Za-z0-9]{1,9}[ ]*(?:是什么梗|是什么缩写|是什么的缩写|是什么意思|指的是什么|怎么读|的含义是什么))[呢啊呀]?[？?。]*$/u.exec(first);
  if(term&&!sensitive.test(term[1]))return '查一下'+term[1];
}
// An explicit lookup can refer to a public character just mentioned in
// this conversation. Only a fixed catalogue key can cross the boundary.
// Do not interpolate the private sentence, assistant text or an inferred name.
const LORE_MOTIFS = /智者的葬礼|第二次繁荣|点星船|神陨的烟花|幻月游戏|二相乐园|阿哈的回答|命运的魔术|黄昏战争|哲学的胎儿|浮脂[记纪]事|猴之章|千星一页|诗歌的理由|乐园百景图|妄想剧场|没有答案的漫画|献给幸福者的花束|8-bit的感动|带上它的眼睛|银河战力党|千禧杀手|度星者|苍天航路绒绒号|无梦咖啡|欢[乐闹]厨房|神的甜品店|漫画家和她的助手|浣熊都市的饭醉者|商业街争霸赛|像素飞机|银河杯|模拟宇宙|差分宇宙|人间喜剧|寰宇蝗灾|黄金与机械|不可知域|诺布莱斯虫|尊严蠕虫|戏梦点星|神的瞬息欢愉|星如我见|坠星启航地|零号关卡|贪噬禁果|当第一声|在世界尽头相会|愚者面具|虚数之树|量子之海|联觉信标|原动力|流光忆庭|虚构史学家|混沌医师|自灭者|石心十人|厄兆先锋|纯美骑士团|帝皇战争|血锦之纪/u;
const STRIP_DEMO = /^(?:也是|就是|那个|这个|那段|这段|那场|这场|在|属于|关于|叫作?|名为)\s*/u;
export function bareLookup(text){
  return /^(?:(?:那|要不|不如|其实|还是|干脆|能搜的|可以搜的|能上网的|可以上网搜的|你想想|你好好想想|好好想想|再想想|(?:我)?真的?没(?:有)?骗你|没骗你|你记漏了|你账本漏了|你漏记了|真有这(?:段|个|回事))[，,。！!]?)?(?:请|麻烦)?(?:你(?:自己)?|自己)?(?:真的)?(?:先|再|快|可以|能|需要|得|该|还是)?(?:去|帮我|替我|给我|上网|联网|到网上|去网上){0,3}(?:搜一?搜|查一?查|找一?找|搜一下|查一下|找一下|(?:去|上网|联网|到网上|去网上)(?:搜|查|补充经历|补补?课)|补充一?下?经历|补一?补经历|补补?课|翻翻资料|查证一?下)(?:了|吧|呗|呢|嘛|好吗|可以吗|看看|看|就知道了|就知道啦)?[，,。！？!?]*(?:(?:然后|再)?(?:好好)?(?:想清楚|想想|想一想|考虑一下|看看|再来聊|再说|补充经历)(?:再)?(?:回答我|说说看|告诉我|聊)?[。！？!?]*)?$/u.test(intentScript(text.trim()).replace(/ +/gu,''));
}
const shortMetaPushback = /^(?:不对|不是|不是这个|你没懂|你没理解|理解得?太浅|太浅了|没看懂|再想想|仔细想想|往深处想|认真想想|重新想想|好好想想|说错了|不对吧|不是吧|能搜的|可以搜|你再查查|再搜搜|你搜搜看|我真的?没(?:有)?骗你|没骗你|真的没骗你|你需要去?补充经历(?:了|吧)?|你去补补课|你账本漏了|你记漏了)[，,。！？!?…\s]*$/u;
function lastPublicSubject(lead,recent){
  let end=lead.eventOrder;
  for(const row of recent.slice(0,4)){
    if(!(row.scoped||row.webReply)||row.media||row.reference||row.missed||row.unconfirmed||row.late||row.failed
        ||!row.output_text||row.earlier||row.through!==1+row.bubbles.length
        ||(row.event_order+row.through!==end&&row.reportNext!==end)||!Number.isSafeInteger(row.arrived)
        ||lead.receivedAt-row.arrived>1800000||row.arrived>lead.receivedAt
        ||row.bubbles.some(([c,n],i)=>c!==i+2||n!==row.event_order+i+1))return;
    const said=[row.input_text,...row.bubbles.map(b=>b[2])];
    if(said.some(s=>sensitive.test(s)||noTools.test(s)||noWeb.test(s)||retractLookup.test(s)
        ||keepPrivate.test(s)||privateTail.test(s)||webReport.test(s)||privateWeb.test(s)))return;
    const revSaid=said.slice().reverse();
    const fallbackClean=[];
    for(const s of revSaid){
      const names=namedSubjects(s);
      if(names.length){
        const quoted=[...s.matchAll(/[《「『“]([^》」』”]{2,24})[》」』”]/gu)].map(m=>m[1]).find(q=>!personalTopic.test(q));
        const motif=LORE_MOTIFS.exec(s)?.[0];
        const cleanClause=s.split(/[，,。！？!?]/u).map(c=>c.trim().replace(STRIP_DEMO,'')).find(c=>c.length>=4&&c.length<=28&&!personalTopic.test(c)&&!/[你我咱他她]/u.test(c)&&!names.includes(c));
        const extra=quoted||motif||cleanClause||fallbackClean[0]||'';
        return {names:names.slice(0,2),extra:extra&&names.includes(extra)?'':extra};
      }
      const quoted=[...s.matchAll(/[《「『“]([^》」』”]{2,28})[》」』”]/gu)].map(m=>m[1]).find(q=>!personalTopic.test(q)&&!privateWeb.test(q));
      if(quoted)return {raw:quoted};
      const motif=LORE_MOTIFS.exec(s)?.[0];
      if(motif)return {names:[motif],extra:fallbackClean[0]||''};
      const clean=s.trim().replace(STRIP_DEMO,'').trim();
      if(clean.length>=3&&clean.length<=48&&!personalTopic.test(clean)&&!privateWeb.test(clean)&&!bareLookup(clean)&&!shortMetaPushback.test(clean)&&!/[你我咱他她]/u.test(clean))
        fallbackClean.push(clean);
    }
    if(fallbackClean.length)return {raw:fallbackClean[0]};
    const canWalkBack=said.every(s=>bareLookup(s)||shortMetaPushback.test(s.trim())||(s.trim().length<=36&&!personalTopic.test(s)&&!privateWeb.test(s)));
    if(!canWalkBack)return;
    end=row.event_order;
  }
}
function queryIntent(text,bubbles){
  if(!text||text.length>4096)return {};
  if(bareLookup(text))return {missingTopic:true};
  let topic='',restricted=false,cancelled=false,offline=false,bareVerbSeen=false;
  // With no QQ boundaries, a standalone edit heading still protects all
  // pasted lines. It cannot authorize the one-message provider shortcut.
  // Pass the isolated object through all ordinary privacy and web checks.
  const joined=joinedLookup(text,bubbles);
  const lines=joined?[joined]:bubbles??(pastedSource(intentScript(text))?[text]:text.split('\n'));
  for(const {line,indirect,source} of lookupLines(lines)){
    for(const raw of line.split(/[，,]/u)){
      const part=raw.trim();
      if(!part)continue;
      // A withdrawal can itself start with “我说…”. A mere question
      // after that cannot reopen the network, an explicit request can.
      const folded=intentScript(part);
      const direct=!indirect||!source&&/^我(?:都|已经)?说(?:了|过)/u.test(folded);
      const directive=direct?folded.replace(/\s+|[?~～…]+$/gu,''):'';
      const ban=noTools.exec(directive);
      // In “查一下不用工具查找端口的方法”, the tools belong to the subject.
      const banned=ban&&(!requestVerb.test(directive.slice(0,ban.index))||/^[了啦啊吧]*$/u.test(directive.slice(ban.index+ban[0].length)));
      if(banned||keepPrivate.test(directive)||retractLookup.test(folded)||noWeb.test(folded)||/^(?:还是|先)?(?:别|不要|不用)(?:再)?(?:找|看|读|翻|继续)(?:了|啦|吧|了吧)?[。…?]*$/u.test(folded)){
        if(banned||noWeb.test(folded)&&/联网|上网|离线|访问|浏览|web|internet|browse/iu.test(folded))offline=true;
        topic='';restricted=false;cancelled=true;continue;
      }
      if(indirect)continue;
      if(offline&&!/(?:现在|还是|改成|允许|同意|请|请你|可以|恢复)(?:可以|允许|重新)?(?:上网|联网)/u.test(part))continue;
      offline=false;
      if(/(?:查|搜|看|读|找)(?:了|过)|正在(?:查|搜)|网上看到/u.test(part))continue;
      const cmd=/^\/search\s+/iu.exec(part),verb=cmd||requestVerb.exec(part);
      const url=/https?:\/\/[^\s，。！？]+/iu.exec(part);
      if(cancelled&&!verb)continue;
      if(!verb&&!url&&!publicQuestion(part))continue;
      if(url&&!verb&&url.index>0&&!linkRequest.test(part))continue;
      const prefix=verb?part.slice(0,verb.index):'';
      const selfLookup=/^(?:请你?|麻烦你?|我(?:想|要|能(?:不能)?|可以)?|顺便|对了|再)?$/u.test(prefix.trim());
      if(!selfLookup&&/(?:^|[，,。\s]|因为|所以)(?:我|他|她|朋友|别人|同事)(?:准备|去|想|在|刚|要|自己|已经|会|正|也|正在|打算|让我|叫我|说)?$/u.test(prefix))continue;
      // 看、读 also describe shared activities. Require an information
      // request or a link before letting these verbs leave the chat.
      const observing=!cmd&&verb&&/(?:看|读)$/u.test(verb[0]);
      const object=verb?part.slice(verb.index+verb[0].length):part;
      const cleanedObject=object.replace(/^(?:请你?|麻烦你?|帮我|替我|给我|我想|我要|能不能(?:帮我)?|可不可以(?:帮我)?)\s*(?:上网|联网|去网上)?(?:查一?下|搜一?下|查查|搜搜|检索一?下|看看|找一?下|找找|问问)?\s*/u,'');
      const subject=(url?url[0]:observing?cleanedObject.replace(/^(?:看|读|一下|下)/u,''):cleanedObject)
        .replace(/^[\s：:]+|[。？?！!\s]+$/gu,'').trim().replace(/^请问\s*/u,'');
      if(observing&&!/(?:联网|上网)/u.test(verb[0])&&(
        /(?:[和跟陪约带想喊叫让邀]|邀请|盼着|不许|别|不要|不用|不想)$/u.test(prefix)
        ||!url&&(!infoType.test(subject)&&!publicQuestion(subject)&&!shortQuery.test(subject)
          &&!/(?:日出|日落|开馆|营业|开门|闭馆|发车|到站)(?:时间|几点)/u.test(subject)
          ||personalContext.test(subject))))continue;
      const q=url?subject:publicHead(subject),check=q&&intentScript(q);
      const rawCheck=intentScript(part);
      const isBareRemainder=!q||/^(?:一?[查搜找看]|一下|上网|联网|查|搜)?(?:吧|呗|吗|呢|啊|嘛|看看|看|好吗|可以吗|就知道了|就知道啦)?$/u.test(q);
      const privacyBlocked=pointer.test(check)||privateWeb.test(rawCheck)||privateWeb.test(check)
        ||personalTopic.test(check)||privateTail.test(rawCheck)||privateTail.test(check)
        ||(!url&&aboutAddressee(check))
        ||/(?:[那这]条说法|这个说法|那种说法|那件|小区.{0,16}(?:幢|栋|室|号)|\d+(?:栋|幢|室|单元|弄)|术后|某家|住哪|住在|单元号|宿舍号|家在哪|怎么联系|住[的址])/u.test(check);
      if(isBareRemainder&&!privacyBlocked){
        bareVerbSeen=true;
        continue;
      }
      if(q.length>240||q.includes('…')||privacyBlocked
        ||/^(?:这个|那个|天气真好|它|他|她|这|那)$/u.test(q)
        ||url&&!publicUrl(q)){
        topic='';restricted=true;continue;
      }
      topic=url?q:withoutAside(q,check);restricted=false;cancelled=false;bareVerbSeen=false;
    }
  }
  if(!topic&&!restricted&&!cancelled&&!offline&&bareVerbSeen)return {missingTopic:true};
  return {topic,restricted};
}
export const publicLookup=text=>!!queryIntent(text,[text]).topic;
const factual = /(?:有什么区别|有何区别|怎么做|怎么用|原理|介绍一下|解释一下|科普|写一?[段首篇]|列出|列个|计算|算一?下|算算|举例|给出|[0-9]\s*[-+×÷*/^=]\s*[0-9]|\b(?:how (?:do|can|to)|what is|translate|explain|summarize|calculate)\b)/iu;
// Describing an activity or offering to help her is a social turn.
// Only a request in the other direction suppresses personal updates here.
const editing=/(?:翻译|英译|中译|翻成|改写|润色|校对|总结|推荐)/u;
function editingRequest(text){
  if(!editing.test(text))return false;
  return text.split(/[。！？!?\n；;]/u).some(line=>{
    const i=line.search(editing);
    if(i<0)return false;
    const lead=line.slice(0,i).trim(),after=line.slice(i+2);
    if(/^(?:了|过|的|完了|得|时|工作|这件事)/u.test(after)&&!editing.test(after))return false;
    if(/(?:帮我|给我|替我|请你|麻烦你|你来|能否帮|你能不能|帮忙|用英文|用中文|能不能帮|你能帮)[^，,]{0,36}$/u.test(lead))return true;
    if(/(?:我来|让我|用我|我去|我帮|我给|我替|缺人|缺个|需要人|谁来|找人|请人|我可以|我能|你愿意让我|我想帮|上次|以前|昨天|当时|刚才|之前)[^，,]{0,24}$/u.test(lead))return false;
    return !lead||/请|帮|麻烦|想听|能不能|可不可以|你|如何|怎么|把|给|来个|求|需要|可以|能否|能帮|帮忙|一下|替|再/u.test(lead)
      ||/^(?:一下|下|给我|为|成)/u.test(after);
  });
}
// An explanation can hold a person to account. An open question about
// what she will do is also different from asking how to make something.
const explaining=/^(?:(?:请你?|帮我|给我|麻烦你|可以帮我|能不能帮我)\s*){0,3}(?:解释|科普|介绍)一下\s*(.*)$/u;
const referring=/(?:方才|那天|当天|上回|当时|承诺|失约|答应|说好|[这那](?:一?[条句件回事段次样]|个选择|个决定)|[你我他她咱]|前文|答过)/u;
function personalExplanation(topic,reading){
  return !topic||reading.act!=='none'||reading.target!=='neutral'||pointer.test(topic)||referring.test(topic)
    ||stakes.test(topic)||implication.test(topic)||memoriesFor(topic).length>0||retrieveCanon(topic).directHits>0;
}
const nextAction=/^(?:[那可但]|接下来|所以|然后|如果是|要是|换作?|轮到|现在|以后|[，, ]){0,5}(?:你|我|咱们?|我们)(?:自己|接下来|还要我|想让你|打算|准备|想要?|要|会|到底|究竟|该|应该|能|可以|希望|决定|来|又|还|愿意|以后|现在|[，, ]){0,6}怎么做(?:才好|才行|才对|才可以|才能.{1,16}|比较好)?[吗嘛呢啊呀好？?。！!… ]*$/u;
function factualRequest(text,reading){
  const line=intentScript(text.trim());
  if(!factual.test(line))return false;
  const explain=explaining.exec(line);
  if(explain)return !personalExplanation(explain[1],reading);
  return !nextAction.test(line);
}
// Only the receipt grants voice provenance. A user can type the ASR label
// literally. Keep the exact original for history and the two model payloads.
export const voiceTurn=(inputs,task)=>inputs.some(i=>i.voice||i.voiceUnavailable)||!!task.id?.startsWith('qqasr-');
export function speechText(i){
  return i.voice&&!i.voiceUnavailable?i.userText.replace(/^（语音转写）/mu,''):i.userText;
}
// Attachment eligibility is checked again against both upload pointers before
// download. This test only controls the dialogue path and draft budget.
export function dialogueInputs(inputs){
  let count=0;
  return inputs.every(i=>!i.reference&&(i.attachments||[]).every(f=>
    ++count<=4&&/^image\/(?:png|jpeg|webp|gif)$/u.test(f.mime)));
}
export function textPlan(text,{files=false,images=false,voice=false,reference=false,search=true,prior='',bubbles,previousAnswer}={}) {
  const reading=readTurn(text,prior);
  const inGamePrint=/阅读物|书架/.test(text)&&/《[^]*》/.test(text)&&archiveAnchor(text)
    &&!/(?:搜索|上网|联网|网上|查一下|查查|核实|搜一下|搜搜|\/search|网址|链接|https?:)/i.test(text);
  const query=search&&!inGamePrint?queryIntent(text,bubbles):{};
  const web=!!query.topic && !files && !voice && !reference;
  // The very same object that could make a question self-contained
  // can also point back to her own words. Retain read-only status either way.
  const candidate=!web&&!files&&!reference&&(!bubbles||bubbles.length===1)&&independentWork(text,reading,bubbles);
  const clarification=!!candidate&&asksAboutReply(candidate,previousAnswer);
  // A bare conceptual question can invite a judgment. Keep the read-only
  // work flag, but don't isolate the speaker from the conversation. Pasted
  // text, calculations and explicit dictionary operations have no term hint.
  const reflective=!!candidate?.term&&!editingRequest(text)
    && !/科普|术语|拼音|读音|定义|作业|考试|教材|论文|文献/u.test(text)
    && analyzeTurnFrameLocal(text).domain==='philosophy';
  const material=!!candidate&&!clarification&&!reflective;
  const work=files&&!images || reference || web || !!candidate || factualRequest(text,reading)||editingRequest(text)||text.length>900||/^\s*\//.test(text);
  const direct=socialText(text);
  const action = /别问|难过|失落|陪陪|想哭|害怕|有点怕|心情不好/u.test(direct) ? 'care'
    : reading.act!=='none' ? 'repair'
    : /晚安|再见|先这样|不聊了|打住|别说了/u.test(direct) ? 'close'
    : /换个?话题|聊点别的/u.test(direct) ? 'shift'
    : reading.target==='dyad'||reading.target!=='other'&&!reading.unbound&&stakes.test(direct) ? 'feelings' : implication.test(direct) ? 'choose' : 'free';
  return {web,webRestricted:!!(query.restricted||query.topic&&!web),work,action,reading,...(material?{material:true}:{}),
    ...(query.missingTopic?{missingTopic:true}:{}),
    ...(clarification?{clarification:true}:{}),...(web?{topic:query.topic}:{})};
}

export function planSnapshot(mode,task,snapshot) {
  const cur=snapshot.current;
  if (!Object.hasOwn(MODEL_NAMES,mode) || !cur.direct || cur.actor!==task.owner_openid ||
    cur.id!=='ctx:'+task.event_key || task.kind!=='private' || task.proactive!==0) return null;
  const bubbles=[task.input_text,...(cur.followups||[])];
  const text=bubbles.join('\n');
  const q=textPlan(text,{bubbles,files:!!cur.attachments?.length,reference:cur.referenceStatus!=='none',
    voice:task.id.startsWith('qqasr-'),search:task.mode==='search',priorWork:!!snapshot.candidates?.length});
  // A local receipt can only start an independent private turn, never grant
  // access to an unrelated workset or attach a candidate selected by name.
  const chat=cur.referenceStatus==='none' && (!cur.attachments?.length||snapshot.privateImages===true) && !q.web
    && !snapshot.input_error && snapshot.allowReplyMode && cur.text===task.input_text;
  return {should_reply:true,relation:'new_task',target_work_id:null,related_input_ids:[],
    ...(snapshot.allowReplyMode?{reply_mode:chat?'dialogue':'work',chat_action:chat?q.action:'free'}:{})};
}

const rewrite = /写一?[首段篇封]|代写|摘要|复述|解释.{0,10}(?:单词|词义|含义)|举个例子|英译|中译|歌词|造句|教我怎么|拟一?份|翻成|用英语怎么说|用英文怎么说|字面意思|translate/iu;
const stakes = /你对我来说|我对你来说|你眼里的我|想不想我|会想我吗|你眼里我|你觉得我们|你会留下|你会等我|你当真|你到底想|你是认真的吗|舍不得你|舍不得我|会不会嫌我|你有过.{0,5}(?:害怕|遗憾|后悔)|你希望我|我算什么|(?:你|我|咱们|我们).{0,10}(?:爱你|爱我|喜欢你|喜欢我|爱过|信任|在乎|在意我|离开我|会选谁|真心|动心|心动|怎么看我|舍得|后悔|承诺|关系|在一起|重要的人)|(?:喜欢|爱|讨厌|要不要|需不需要|信不信|愿不愿意陪|会不会想|想不想要)我(?:吗|么|啊|呢|嘛|[？?。]|$)|你.{0,7}(?:怎么想的|想要什么|真正想|心里|愿不愿意|会怎么选|自己选|害怕什么|愿意.{0,6}(?:陪|一起))|我爱你|我喜欢你|什么是爱|懂.{0,3}爱吗|你理解.{0,8}爱|不想活|活不下去|想死|自残|自杀/u;
const implication = /(?:只是|就是|其实|无非|不过).{0,6}(?:想|希望|要).{0,6}(?:陪|和你|跟你|留下|一起)|我在打比方|是个?比喻|我说的.{0,6}(?:我们|我俩|咱俩|你和我|我和你)|我的意思是|能不能.{0,6}(?:陪|留下)|你不觉得.{1,10}吗|(?:如果|假如|要是).{0,30}(?:我|你|我们).{0,26}(?:会|愿意|选择|还|呢|吗|怎么办)|你猜.{0,12}(?:为什么|谁|怎么想)|话里有话|潜台词|言外之意|你听出来了|你真的懂|你觉得我.{0,8}(?:什么|怎样|怎么样|怎么了)|不是字面|你自己的意思|别顺着我|别哄我|说真话|跟我说实话|(?:故意|是不是|干嘛|怎么).{0,6}(?:躲着?我|回避|敷衍我|绕开|转移话题|不正面|藏着)|你(?:刚刚|刚才|是不是).{0,8}(?:不高兴|生气|吃醋|介意|心虚|嘴硬|言不由衷)/u;
const reasoning = /(?:权衡|取舍|证明|论证|反驳|严谨|矛盾|自洽|逻辑漏洞|决策|风险评估|多方案|推导|分情况|论据|反例|因果|多角度|底层逻辑|优劣|利弊|边界条件|推理题|最优解|详细规划|从.{1,12}角度分析|一步步分析|为什么.{3,18}却|反事实|到底该不该|怎么选择|两难|如何抉择|帮我判断|值不值得|trade.?off|counterexample|prove that)/iu;
const shortFollow = /^(?:那|可是|但|所以|真的|为什么|然后|还是|你呢|还有呢|我呢|凭什么|换句话说|比如|什么意思|你的意思|我说的是|不对|你猜|嗯[？?]|怎么说|说下去|再说说|就这|后来呢|你自己|愿意吗|然后呢|还有吗|不然呢|算了|是吗|原来如此|这句话|你的回答)/u;
// Parse the instruction separately from its object. In particular, an
// address or question inside a complete quotation is part of the source.
// Only named output constraints may accompany the one operation.
const languages=/(?:简体中文|繁体中文|中文|汉语|普通话|粤语|(?:[英法德西意俄日韩泰葡阿]|西班牙|葡萄牙|意大利|阿拉伯|拉丁)[语文])/gu;
const polite=/^(?:(?:请问|请你?|麻烦你?|(?:你(?:能|可以)?|能|可以|能不能)?(?:帮忙|[帮替给]我)|你(?:能不能|可不可以|能否))\s*){0,3}/u;
const particle=/(?:就[行好成]|就可以)?[呀啊吧呗哈嘛啦哦呢哇哟]*$/u;
const sourceLabel=/(?:根据|[就给让把将从拿用])?(?:下面这?|以下这?|这|此)(?:[一两二三四几些\d]+个?|个|俩)?小?(?:[条句段份行篇则串](?:文字|内容|消息|句子|话|文本|短文|材料|记录|文案|公告|通知|短信|名单|简讯|文言)?|按钮(?:的?文?字)?|宣传语|数据|单词|文字|词语?|内容|文本|材料|信息|名字|项|话)(?:里面?|中)?的?/u;
const style=/^(?:更|比较|稍微|尽量|再|没那么|不那么|像)?(?:书面|正式|委婉|礼貌|口语|通顺|顺口?|简洁|自然|客气|轻松|简短|直白|通俗|精简|含蓄|人话|白话)(?:化|一?[点些]儿?)?的?(?:说法|表达|语|风格|版本|通知|公告|失物招领|外文)?$/u;
const size=/^(?:每[个条行句])?[一二三四五六七八九十百几两\d]{1,6}来?个?(?:[条点字项行段]|句话?|要点|重点)(?:以内|左右|摘要)?$/u;
const fields=/^(?:(?:(?:报名|活动|集合|会议)?(?:截止)?(?:日期|时间|地点)|人名|地名|姓名|事项|数字|序号|标题|关键词|(?:投诉|退货|故障|申请)?原因|品名|数量|单价|金额|价格|主持|记录)[和及、]?){1,6}(?:[一二三四五六七八九十两\d]+[列栏])?$/u;
const formatSpec=/^(?:(?:[一二三四五六七八九十两\d]+[列栏]的?)?表格?|勾选清单|清单|列表|条目|要点|重点|摘要|(?:带声调的?)?拼音|标点(?:符号)?|[句逗顿引分]号|语序|病句|错(?:别)?字|语病|语法|拼写|格式|重复项|重复的?[字词话]|空格|第[一二三]人称(?:来[写讲说])?|[主被]动语态|(?:[一两二三四五六七八九十\d]个?人的?)?对话|(?:简短的?)?[小短]?标题|简体|繁体|全?[大小]写|外文(?:版本?)?)$/u;
const constraint=/(?:(?:原意|意思|原文|文字|字|顺序)(?:不变|[别不](?:动|改|变)|留着|按(?:原序|先后)留)|(?:保留|保持|按)(?:原意|原文|(?:第一次出现的|原)?顺序)留?|[别不](?:押韵|改(?:原意|意思)|加新情节|打乱原?顺序)|(?:别|不(?:需要|用|要)?)(?:加?引号|补充背景|解释|说明)|(?:发群里|发公告|写邮件|发短信)用|(?:要|用)外文|要礼貌体|(?<!成)一行一个|(?:每[条项样个]|各)(?:单独)?占?一行|全?写成(?:24|12)小时制|(?:贴|印|用)在[^你我咱的，。]{1,8}[上里]的?|多写写(?:声音|颜色|外观|细节))$/u;
const translate=/^(?:(?:用外文)?(?:翻译|直译|意译|译|翻一?下)(?:一?下)?|(?:怎么|如何|咋)翻译?|[中英日韩法德俄西意泰葡阿]译[中英日韩法德俄西意泰葡阿]?|(?:用)?外文(?:怎么|咋|如何)[说写讲]|外文(?:说的)?是?(?:啥|什么)(?:意思)?|(?:给|来)一?个?外文版本?)$/u;
const editVerb=/^(?:翻译?|译|直译|意译|改写?|转(?:换)?|润色?|换|重写|缩写|扩写|整理|归纳|提炼|概括|总结|摘录?|提取|拎|分|排|列|校对|纠错|断句|标[注出上]?|压缩?|缩|简化|更正|修改|修正|检查|核对|挑|找找?|去掉|加上?|补上?|写|说|划|提|起|取|出|[捋做弄]成)(?:一?下)?(?:成|为|到|至|出|得|掉)?(?:一?个)?/u;
const standalone=/^(?:润色|润|校对|纠错|断句|改写|重写|修改|更正|修正|压缩|缩写|扩写|简化|概括|总结|提炼|整理|归纳|摘要|去(?:一?下)?重|分(?:一?下)?行|排序|顺一?顺|造一?个?句子?|(?:说人话|白话|口语|通俗|简短)版(?:给我一[份版])?)(?:一?下)?$/u;
const ordered=/^(?:(?:把)?(?:名单|名字|姓名)?按(?:字数|时间|日期|笔画数?|(?:姓的?)?拼音|字母)(?:从少到多|从多到少)?|从短到长|从长到短|从小到大|从大到小|按?[升降]序)(?:给我)?(?:排(?:个?序|[列好排])?|整理|理)(?:一?下)?$/u;
const delimited=/^(?:处理成)?用(?:逗号|顿号|分号|竖线|斜线|空格|制表符)分[隔开](?:的?文本)?$/u;
const documentType=/^把?(?:[简繁]体|汉字|语气|通知|公告|简讯|短文|文案|名单)(?=给我|帮我|[转改换缩压提标排])/u;
// Keep the object and output spec distinct. A bare verb like 写、挑 or
// 换 doesn't specify an editing job. Admit a field on either side of
// its verb, but never discard the rest of an unrecognised instruction.
function instruction(s){
  if(/^按[\p{Script=Han}]{1,5}和[\p{Script=Han}]{1,5}分(?:一?下)?类$/u.test(s)
    &&!/[你我咱]|谁|哪|喜欢|适合|应该|好坏|重要/u.test(s))return true;
  if(standalone.test(s)||translate.test(s)||ordered.test(s)||delimited.test(s))return true;
  if(/^(?:拆|分|排)成一行一[个项条](?:再加上?编号)?$/u.test(s))return true;
  if(/^(?:语病|错别?字|标点)(?:[帮替给]我)?(?:顺|改|改好)(?:一?下|了)?$/u.test(s))return true;
  const field=/^把?(.{1,24}?)(?:单独)?(?:提取|摘|拎|列|标)出来?$/u.exec(s);
  if(field&&fields.test(field[1]))return true;
  const verb=editVerb.exec(s);
  if(!verb)return false;
  const target=s.slice(verb[0].length).replace(/^(?:里面?|中)的?/u,'').replace(/并改好$/u,'');
  if(/^(?:写|说)(?!成|得)/u.test(verb[0]))return style.test(target);
  return style.test(target)||size.test(target)||fields.test(target)||formatSpec.test(target);
}
function operation(raw){
  if(!raw||raw.length>96)return false;
  let action='';
  const normalized=raw.replace(languages,'外文').replace(/\s+/gu,'')
    .replace(/^(?:我这儿?有|[听看][见到])一?[句段行]外文(?:[听看]不懂|没[听看]明白)(?=帮忙|帮我|请|麻烦)/u,'');
  for(const part of normalized.split(/[，,]/u)){
    if(!action&&sourceLabel.test(part)&&/^(?:太|好|有点)(?:啰嗦|冗长|重复|生硬)$/u.test(part.replace(sourceLabel,'')))continue;
    const s=part.replace(sourceLabel,'').replace(documentType,'')
      .replace(polite,'').replace(/^(?:帮|只|都|一行一个)/u,'')
      .replace(particle,'').replace(constraint,'').replace(particle,'');
    if(!s){
      if(action&&!constraint.test(part.replace(particle,'')))return false;
      continue;
    }
    if(action){
      if(!size.test(s)&&!style.test(s)&&!fields.test(s))return false;
    }else{
      if(!instruction(s))return false;
      action=s;
    }
  }
  return action;
}
const lineBreak=/[\r\n\u2028\u2029]/u;
const sourceDivider=/[，,。；;\s：:～~]+/gu;
// An explicit request can introduce arbitrary source, even if the source
// itself is too ambiguous to qualify for a standalone model call.
function startsWithEdit(text){
  for(const edge of text.slice(0,97).matchAll(sourceDivider)){
    const end=edge.index+edge[0].length;
    if(end<text.length&&(lineBreak.test(edge[0])||text[end]!=='…')&&operation(text.slice(0,edge.index)))return true;
  }
  return false;
}
function pastedSource(text){
  const split=text.search(lineBreak);
  if(split<=0||split>96)return null;
  const heading=text.slice(0,split).trim().replace(/[：:，,。~～]$/u,'').trim();
  return operation(heading)?{heading,body:text.slice(split).trim()}:null;
}
const pronunciation=/^(?:的?(?:拼音|读音|写法|外文)(?:是什么)?|(?:怎么|如何|咋)[读念]|念啥)$/u;
function quotedOperation(task,marks){
  if(marks.length!==2)return false;
  const [left,right]=marks;
  if(!['“”','「」','『』','‘’','""',"''"].includes(left[0]+right[0]))return false;
  const before=task.slice(0,left.index).trim().replace(/[：:，,。~～]$/u,'').trim();
  const body=task.slice(left.index+1,right.index).trim();
  const after=task.slice(right.index+1).trim().replace(/^[，,]/u,'').trim();
  if(!/[\p{L}\p{N}]/u.test(body))return false;
  // For a character-level correction the indicated character must
  // actually occur in the supplied sentence or quoted phrase.
  const usage=/^(.{1,120}?)[\s，,]{1,4}这(?:里|句中)的$/u.exec(before);
  if(usage&&/^\p{Script=Han}$/u.test(body)&&usage[1].includes(body)&&plainSource(usage[1]))
    return /^(?:用得?|写得?)(?:对不对|对吗|对了没|错了吗|正确吗)$/u.test(after.replace(particle,''));
  if(/^(?:把|将)?$/u.test(before.replace(sourceLabel,''))){
    const change=/^(?:里|中)(?:那个|的)?(\p{Script=Han})[换改]成(\p{Script=Han})(?:可以吗|行不行|行吗|对吗)(?:[，,](?:为啥|为什么))?$/u.exec(after);
    if(change)return body.includes(change[1])&&change[1]!==change[2];
    return !!operation(after)||pronunciation.test(after.replace(languages,'外文').replace(particle,''));
  }
  return !!operation(before)&&(!after||!!operation(before+'，'+after));
}
// A colon or a space is weaker than a matched quote. There must be
// evidence for a local object and no sign of a second request. Do not
// swallow another sentence, an antecedent or a request for judgement.
const personalMaterial=/虚照|模糊二维马|阿哈|宝贝|亲爱的|([哥姐弟妹爸妈])\1|[你咱您]|我[们俩]|上回|方才|那天|[前上]一?[次句段条]|[这那]一?[段句话]|[说讲聊]的|都说|说了啥|刚[说讲发]|想哭|伤心|太累|失眠|对不起|失约|约定|难受|失恋|失落|崩溃|撑不住/u;
const moreIntent=/[？?！!。；;：:…]|\.\s|顺[便带]|还有|然后|再(?:帮|给|替|说|想|问|讲|告诉)|[帮替给陪]我|我想|想听|怎么|咋|什么|为何|为啥|觉得|建议|合适|应该|多久|([\p{Script=Han}])[不没]\1|[吗呢嘛]|[么吧不]$|[，,\s](?:那|可|也|再|我|请|别|能|要是|如果|快|先|陪|聊|还|这样|不过|感觉)/u;
function plainSource(s){
  return /[\p{L}\p{N}]/u.test(s)&&!needsContext(s)&&!pointer.test(s)&&!reasoning.test(s)&&!implication.test(s)
    &&!stakes.test(s)&&!interpretive.test(s)&&!personalMaterial.test(s)&&!moreIntent.test(s)&&!memoriesFor(s).length;
}
// Unquoted text needs both a full instruction and an independent object.
// Neither a pointer, a style constraint nor a second request can serve as
// the latter. A target language binds a phrase, a table needs actual rows.
const backReference=/刚[才刚]|上[面文回次]|前面|以前的|原话|聊天|[昨前那]天的|之前|[上前后末][半一]?[条句段]|[这那](?:一|两|几|些)?[条句段份篇件]|[这那]个(?:[字词人]|东西|消息|意思|内容|留言|要求|问题|部分|事|了|$)|第[一二三四五六七八九十\d]+[句段条]|[说讲回发写]的|都说|说了啥|刚[说讲发]|[这那]样|[照跟按].{0,8}一样|[你我他她]的|(?:那|这)[边里]$/u;
const exchange=/虚照|模糊二维马|阿哈|宝贝|亲爱的|([哥姐弟妹爸妈])\1|[咱您]|[你我]俩|你和我|我和你|[跟和对]你|你(?:说|写|想|觉得|愿意|刚|上|也|怎么|到底|自己|平时|还|的)|我(?:想|很|好|真|觉得|其实|不想|没懂|说错)|想哭|伤心|累|失眠|对不起|失约|约定|约好|难受|失恋|失落|崩溃|撑不住|不行了|倒霉|难过|害怕|生气|敷衍|吵架|在意|想听|陪我|哄我|理解我|口吻|语气/u;
const secondRequest=/[？?！!…]|顺[便带手]|另外|还有|然后|再(?:帮|给|替|说|写|想|问|讲|告诉|来|算)|[帮替]我|告诉我|怎么|咋|啥|(?<!没)什么|为啥|为何|是否|觉得|建议|合适|应该|多久|谁|哪[个种句位些条天]|[吗呢嘛]|[么不没]$|[，,。；;\s](?:那|可是|可我|也|再|我|你|请你|给我|别|能|要是|如果|快|先|陪|聊|还|这样|不过|感觉|要像)/u;
const listOperation=/清单|列表|表格?|去(?:一?下)?重|排[序列]|分(?:一?下)?[行类]|成一行一|造一?个?句/u;
// An instruction and a position in a document do not supply a document.
const position=/^(?:先|再|接着?|就|只要|是|指|从|把|刚)?(?:上|下|前|后|首|末|中间|结尾|开头|收尾|末尾|最后|最[短长]|剩下|余下|其他|其余|倒数第?|第|那|这)(?:半|面|边|段|部分|俩|的|那|这)?[一二三四五六七八九十两几\d]{0,5}(?:个|道|句|条|行|页|点|问|段|种|部分|截|块|版|项|首|章|词|字|款|行字|个字|个词|句话|个句子|东西|的)?$/u;
function needsContext(s){
  const q=s.replace(/\s+/gu,'').replace(particle,'');
  return position.test(q)||/^(?:整[个篇段]|全部)(?:对话|聊天|内容|消息|文章)|^(?:刚[才刚]?|之前|上回|上次|前面|上面|下文|以前|上文|原来)(?:的|说|提|写|发|看|那|这)/u.test(q);
}
function suppliedText(raw,heading,trailing,question,colon){
  const action=operation(heading);
  if(!action||!trailing&&question)return false;
  const s=raw.replace(/\s+/gu,'');
  if(!/[\p{L}\p{N}]/u.test(s)||/https?:|\/search/iu.test(s)||needsContext(s))return false;
  if(/^(?:我要|我想要|我得|我需要|我是要|拿去|用来|好让|这样我|让我能|方便我)/u.test(s))return false;
  const label=sourceLabel.test(heading),lang=action.includes('外文'),list=listOperation.test(action)||ordered.test(action)||delimited.test(action);
  // A preference about the way she speaks is not a supplied text. Require
  // an actual source boundary or object for a style-only transformation.
  const verb=editVerb.exec(action);
  const document=documentType.test(heading)||/(?:通知|公告|失物招领)$/u.test(action);
  if(!colon&&!label&&!document&&!lang
      &&(verb&&style.test(action.slice(verb[0].length))||/^(?:[把给]?说人话|说简单点|别这么官方)$/u.test(action)))return false;
  if(list&&!/[\p{L}\p{N}][\s、，,。；;/|]+[\p{L}\p{N}]/u.test(raw))return false;
  if(!/\p{Script=Han}/u.test(s)){
    if(/(?:[.!?]\s+|[\n\r\u2028\u2029]\s*)(?:(?:and|what about|how about|do|did|are|would|could|will|can) you\b|(?:what|who|why|where|how) (?:do|did|are|would|can) you\b)/iu.test(raw))return false;
    return /\p{L}/u.test(s)&&!/[？?！!…]/u.test(s)||list&&/^[\d、，,；;/|]+$/u.test(s);
  }
  if(!colon&&!label&&!lang&&!list&&!constraint.test(heading.replace(particle,''))&&(standalone.test(action)||translate.test(action)))return false;
  const located=s.replace(/((?:周|星期|礼拜)[一二三四五六日天]|[一二三四五六七八九十两\d]{1,4}(?:点半?|时|日|号|月|年)|下班|午休|开会)之前/gu,'$1前');
  if(reasoning.test(s)||implication.test(s)||stakes.test(s)||backReference.test(located)||exchange.test(s)
      ||secondRequest.test(raw)||editSource.test(s)||requestVerb.test(s)||!list&&memoriesFor(s).length)return false;
  if(/([\p{Script=Han}])[不没]\1/u.test(s)&&!(label&&/对话|人称/u.test(action)&&s.includes('问')))return false;
  // Only a retrospective edit of a named sentence can isolate personal
  // wording. A single addressed phrase may also precede a language target.
  const marked=trailing&&label&&/(?:改|换|润|说法)/u.test(action);
  const report=/[，,。；;]/u.test(raw)&&!/[你咱]|我(?!们)/u.test(s)&&/缩|压|摘要|概括/u.test(action);
  if(interpretive.test(s)&&!marked&&!report)return false;
  if(/你/u.test(s)&&!marked&&!(trailing&&lang&&/^你[^，,。；;\s你]*(?:请|给我|帮忙|麻烦)/u.test(raw)))return false;
  if(/[我你]/u.test(s)){
    const turn=readTurn(raw);
    if(turn.target!=='neutral'||turn.act!=='none'||/(?:[不别]要?|请).{1,8}我[了啊吧]?$|想让你/u.test(s))return false;
  }
  if(!colon&&!label&&/(?<!给)我/u.test(s)&&!/[，,。；;一二三四五六七八九十百几两\d]/u.test(s))return false;
  const short=s.replace(languages,'外文').replace(particle,'');
  return !!short&&!/^(?:[看听想说讲]一?下|[这那上前后]几(?!天.{3})|那我|先不|又来|只要|就要|重来|先别|稍后|别|等等|算了|要像|要用|再来|重新|等会儿?发)|[呢呀嘛啊啦]$|^[^，,。；;]*的$/u.test(s)
    &&constraint.exec(short)?.index!==0&&!instruction(short)&&!size.test(short)&&!style.test(short)&&!formatSpec.test(short);
}
function suppliedMaterial(task,question){
  const marks=[...task.matchAll(/[“”「」『』"‘’']/gu)];
  if(marks.length)return quotedOperation(task,marks);
  const spelling=/^((?:\S{1,24}\s+)?[a-zA-Z]{2,32})\s*我?拼(?:对了没|对了吗|得对不对|错了吗)$/u.exec(task);
  if(spelling)return /^[a-zA-Z]+$/u.test(spelling[1])||/^外文/u.test(spelling[1].replace(languages,'外文'))&&plainSource(spelling[1]);
  for(const edge of task.matchAll(sourceDivider)){
    const start=edge.index,end=start+edge[0].length;
    if(!start||end===task.length||start>96&&task.length-end>96)continue;
    const left=task.slice(0,start),right=task.slice(end);
    const colon=/[:：]/u.test(edge[0]);
    if(suppliedText(right,left,false,question,colon)
      ||suppliedText(left,right,true,question,colon))return true;
  }
  // A directly attached translation object is unambiguous only when
  // the entire remainder is a single phrase, not a reference or a reply.
  const bare=/^翻译一下([^，,。；;！？!?：:\s]{3,48})$/u.exec(task);
  return !!bare&&(/^[你我][\p{Script=Han}]{1,4}[我你]吗$/u.test(bare[1])&&!/答应|承诺|了|过|还|又/u.test(bare[1])
    ||!question&&plainSource(bare[1])&&!/^(?:这|那|[上下前后]|刚|吧|啊|嘛)/u.test(bare[1]));
}
const math=/^[\d()+\-*/×÷＋－=.%％]+(?:等于多少|是多少|等于几|等于|是几|多少)?$/u;
const unit=/(?:市斤|公[里斤分]|[毫厘分千公]?[米升克瓦焦]|吨|斤|两|[平立]方[厘千分]?米|摄氏度|华氏度|英[里尺寸]|磅|秒|分钟|个?小时|天|周|年|[ckm]?m|[mk]?g|[km]?l)/iu;
const amount=/[零一二三四五六七八九十百千万两半点\d.]{1,16}/u;
const rate='(?:每(?:秒|分钟|小时)|/(?:s|min|h))';
const quantity=amount.source+unit.source;
const lengthInMeters=amount.source+'米[零一二三四五六七八九两\\d]{1,2}';
const units=new RegExp('^(?:把|将)?'+rate+'?(?:'+lengthInMeters+'|'+quantity+'(?:半|'+quantity+'|面粉|白糖|大米|水)?)'
  +rate+'?(?=等于|相当于|换|折合|合|是|有|几|多少)(?:等于|相当于|换算?成|折合|合|是|有)?'
  +rate+'?(?:多少|几)?'+unit.source+rate+'?(?:是多少|是几)?(?:[，,]?(?:按(?:现在)?(?:大陆的)?'+unit.source+'(?:来|算)|用小数))?$','iu');
const arithmetic=new RegExp('^'+amount.source+'(?:再?(?:加上?|减去?|乘以?|除以?)'+amount.source+'){1,6}(?:等于|是)?(?:多少|几)?$','u');
const clock=/^(?:[01]?\d|2[0-3])(?:[:：][0-5]\d|点(?:整|半|[0-5]?\d分?)?)(?:往[前后]推|提前|推迟|[加减])[\d一二三四五六七八九十两半]{1,4}(?:个半?)?(?:小时|分钟)(?:是|到)?几点$/u;
const discount=/^(?:原价)?\d{1,8}(?:\.\d{1,2})?(?:块钱?|元)?打[\d一二三四五六七八九](?:\.?[\d一二三四五六七八九])?折(?:之后|后)?[，,]?(?:最后|现在)?(?:是|要|还剩)?多少(?:钱|元|块)?$/u;
const equation=/^\d{0,6}([xyz])(?:[+＋\-－×*÷/]|加|减|乘以?|除以?)\d{1,6}(?:等于|=)\d{1,6}[，,]?\1(?:等于|是)(?:多少|几)$/iu;
const percent=new RegExp('^'+amount.source+'的(?:百分之'+amount.source+'|'+amount.source+'[%％])(?:是|等于)?(?:几|多少)$','u');
const share=/^(?:一[袋箱盒包篮])?\d{1,5}([颗瓶本个支份张块])[\p{Script=Han}]{1,4}?[，,]?(?:平均|均)?分给\d{1,4}个?(?:小朋友|同学|孩子|人|组)[，,]?每个?(?:人|组)(?:多少|几)\1$/u;
const side=amount.source+'[厘分毫千]?米';
const rectangle=new RegExp('^长方形(?:的)?长'+side+'[，,]?宽(?:比长[短长])?'+side+'[，,]?(?:求)?(?:面积|周长)(?:(?:是|有)?多少|多大|多长)?$','u');
// A price per item can include a pack size. The units in the price,
// optional pack size and question must agree.
const price=/^[\d一二三四五六七八九十两]{1,6}([盒箱件袋包套瓶块支个])(?:一?共|总共|合计)?\d{1,8}(?:块钱?|元)$/u;
function unitPrice(s){
  const parts=s.split(/[，,]/u);
  if(parts.length<2||parts.length>3)return false;
  let item=price.exec(parts[0])?.[1];
  if(!item)return false;
  if(parts.length===3){
    const rate=/^每(.)[\d一二三四五六七八九十两]{1,6}([盒箱件袋包套瓶块支个])$/u.exec(parts[1]);
    if(!rate||rate[1]!==item)return false;
    item=rate[2];
  }
  const ask=/^(?:平均)?[每一](.)(?:多少|几)(?:块钱?|元|钱)$/u.exec(parts.at(-1));
  return ask?.[1]===item;
}
function calculation(task){
  const s=task.replace(/\s+/gu,'').replace(/^(?:帮)?(?:算|计算)(?:一?下|一下子|算)?[，,]?/u,'').replace(/来着$/u,'');
  if(personalMaterial.test(s)||interpretive.test(s.replace(/分给\d{1,4}个?小朋友/u,'分给孩子'))||referring.test(s))return false;
  return math.test(s)&&/[\d)][-+×÷*/＋－][(\d]/u.test(s)||arithmetic.test(s)||units.test(s)
    ||clock.test(s)||discount.test(s)||unitPrice(s)||equation.test(s)||percent.test(s)||share.test(s)||rectangle.test(s);
}
// The object of a definition must stand on its own. Keep value questions,
// unfinished references and personal dilemmas with the character.
const interpretive=/谁|喜欢|想念|想你|陪我|理想|快乐|真诚|亲近|缘分|成长|友情|心动|感动|原谅|感情|友谊|朋友|爱|依赖|在乎|承诺|陪伴|偏心|答应|信任|失望|开心|幸福|难过|后悔|委屈|亲密|舍得|关系|心意|孤独|寂寞|意义|活着|人生|生命|死亡|痛苦|选择|值得|对错|自由|真心|愿望|犹豫|梦想|想法|决定|心情|分手|答案|态度|秘密|真相|道歉|愤怒|害怕|担心|勇气|感受|打算|心里|记忆里|永远|安全感|心安|牵挂|默契|烦躁|不合|好久不见|好感|温柔|体贴|宠爱|暧昧|尴尬|耐心|依恋|信任|感动|冷漠|相处|牺牲/u;
// An explanation still needs a named subject. Requests to account for
// a previous act often omit both the actor and the reason ("为什么又…").
const unresolved=/^(?:这|那|刚|之前|如果|假如|前面|上面|最后|还有|所以|其实|到底|又|怎么|为什么|为啥|[不没别](?:想|愿|能|该|要|知道|等|回来|跟|说|理|联系)|[昨今明前]天|[昨今明]晚|最近|那时|过去|以前|当年|小时候)|[了着]|的(?:事|原因|意思)|[那这]样|沉默|随便|再见|晚安|不回|生气|称呼|不理|忽然|不来|敷衍|不说|赌气|好吧|没来|消息|迟到|[吧的嘛呢吗啊呀]$/u;
const definition=/^(?:(?:什么|啥)[是叫](.{2,28})|(.{2,32})(?:(是(?:什么|啥)(?:意思)?|是怎么回事)|的定义|的原理|的单位|的首都|是多少(?:度|米|千米|克|平方千米)|有(?:什么|啥|何)区别|的区别|是干嘛用?的))$/u;
const readingWord=/^(.{1,24})(?:(?:怎么|如何|咋)[读念]|都?念啥|的拼音(?:是什么)?|用外文(?:怎么|咋)[说写]|的读音(?:是什么)?)$/u;
// A lexical question supplies its own term. A snippet used as an example
// must actually contain the word. Bare pronouns and personal commitments
// remain with the speaker, even when the turn ends in “什么意思”.
function lexicalTerm(s){
  const quote=/^([“「‘"])([^“”‘’「」"]{2,80})([”」’"])\s*[，,]?\s*(?:这里|句中|这句里)的([\p{L}]{1,12}?)(?:是)?(?:什么|啥)意思$/u.exec(s);
  if(quote&&'“「‘"'.indexOf(quote[1])==='”」’"'.indexOf(quote[3])&&quote[2].includes(quote[4])
    &&!/[你我咱]|虚照|刚才|之前|[?？]/u.test(quote[2]))return quote[4];
  const language=s.replace(languages,'外文');
  const term=/^(?:有个词叫|外文里(?:面)?的?)?([\p{L}][\p{L} ·-]{1,31}?)\s*(?:(?:指的是|是指)(?:什么|啥)|(?:是)?(?:什么|啥)意思(?:\s*[\p{Script=Han}]{1,6}里说的)?|(?:是)?褒义(?:词)?还是贬义(?:词)?(?:\s*有哪几种意思)?)$/u.exec(language)?.[1]?.trim();
  return term&&term.length>=2&&!/外文|[你我咱他她]|[这那哪]|算了|怎么|到底|别|说的|没事|不用|转身|等着|回头见|不回|不管/u.test(term)?term:undefined;
}
// For a why/how-long question require evidence of a physical process
// or a fixed measure. An open-ended choice or a request for her reasons
// does not become an information task just by mentioning the moon.
function publicFact(s){
  const q=s.replace(/\s+/gu,'').replace(/来着$/u,'');
  if(!/^[\p{L}\p{N}·，,]{3,52}$/u.test(q)||/[你我咱他她]|[这那]次|然后|顺便|难道|是不是|总是|感觉|觉得|喜欢|想起|到底|愿意|好像|应该|选择|等到|见面|一起|眼里|怎么办/u.test(q))return false;
  if(/^(?:\p{L}{0,12})(?:为什么|为啥)\p{L}{2,30}$/u.test(q)
      &&/水[珠滴汽蒸]|结(?:冰|霜|露)|下[雨雪]|彩虹|海水|天空|月[亮球]|太阳|地球|[反折散]射|发光|磁铁|电流|重力|浮力|沸腾|凝固|蒸发|光合|变色|呼吸/u.test(q))return true;
  if(/^[\p{L}]{1,10}用[\p{L}]{1,6}呼吸还是用?[\p{L}]{1,6}呼吸$/u.test(q))return true;
  if(!/自转|公转|平年|闰年|世纪|公历|农历|星期|光速|拼音|声调|音节|五线谱|乐谱|音符|音阶|行星|太阳系|半径|圆周率|纬度|经度/u.test(q))return false;
  return /(?:多久|多长时间|(?:几|多少)(?:个|颗|种|度|年|天|秒|小时|分钟|米|公里)(?:[声韵]母|声调|音节|音符|行星)?)(?:[，,]?不算轻声)?$/u.test(q)
    ||/(?:谱|乐谱).{0,20}(?:符号|音符|标记)(?:叫|是)(?:啥|什么)$/u.test(q);
}
// A zero subject in a question about a habit or an action can refer to
// the person speaking. Keep the conversation intact in that case.
function contextualSubject(s){
  const t=s.trim().replace(/^(?:请|再)?(?:介绍|解释|简述|讲|说说)(?:一下|讲)?/u,'');
  return needsContext(t)||/(?:自己|平常|平时|最(?:常|想|讨厌|怕|拿手|舍不得|放不下)|爱好|喜好|偏好|生日|口头禅|座右铭|[小乳本真网]名|名字|外号|绰号|家乡|见面|敷衍|干嘛|躲|瞒|不理|失联|消失|不肯|半夜|突然|故意|刻意|装[傻糊]|岔开|改口|每次|拖到|晾人|一声不|发一?个|转身就)/u.test(t);
}
// A named term is optional. Leave it out for a supplied example or an
// explicit dictionary task. Neither needs the speaker's private context.
const study=/^(?:有个词叫|术语|成语|单词|词组|科普|外文|[“「‘"])/u;
function objectiveQuestion(raw,reading){
  const short=raw.replace(/[，,](?:带声调|[一两三四五六七八九十\d]{1,3}句(?:话)?就[行好])$/u,'');
  const task=short.replace(particle,'');
  // Politeness at either end can look like a style complaint. Recheck
  // the complete request without the outer address or final particle.
  if(reading.act==='style'&&reading.target==='neutral'&&raw===short
      &&/^解释一?下\s*\p{L}{2,8}$/u.test(task))reading=readTurn(task);
  if(calculation(task))return true;
  if(reading.act!=='none'&&!(reading.act==='style'&&raw!==short)||reading.target!=='neutral'
    ||reasoning.test(task)||memoriesFor(task).length||retrieveCanon(task).directHits>0||interpretive.test(task))return false;
  const lexical=lexicalTerm(task);
  if(lexical&&!unresolved.test(lexical)&&!personalMaterial.test(lexical)&&!pointer.test(lexical)&&!referring.test(lexical)
    &&!needsContext(lexical)&&(/^(?:有个词叫|术语|成语|单词|词组)/u.test(task)
      ||!contextualSubject(lexical)&&!/^\p{Script=Han}{6,}$/u.test(lexical))){
    if(study.test(task.replace(languages,'外文'))||/褒义|贬义/u.test(task))return true;
    return {term:lexical,challenge:true};
  }
  if(personalMaterial.test(task)||pointer.test(task)||referring.test(task))return false;
  if(publicFact(task))return true;
  const subject=task.replace(/^(?:讲讲|解释一?下|介绍一?下|科普一?下|简述一?下)/u,'');
  if(!/^[\p{L}\p{N}· +_-]{1,48}$/u.test(subject))return false;
  const def=definition.exec(subject),word=readingWord.exec(subject.replace(languages,'外文').replace(/的外文(?=(?:怎么|咋)[说写]$)/u,'用外文'));
  const term=def?def[1]||def[2]:word?.[1];
  if(contextualSubject(term||subject))return false;
  if(term){
    if(unresolved.test(term)||/^\p{Script=Han}{6,}$/u.test(term)&&/(什么|啥)意思$/u.test(subject))return false;
    if(!def||!def[1]&&!def[3]||study.test(task)||study.test(subject))return true;
    return {term:term.trim(),challenge:def[3]==='是怎么回事'};
  }
  if(subject===task||task.startsWith('讲讲')||subject.length<2||personalExplanation(subject,reading))return false;
  const why=/^为什么(.{1,18})(?:是.{1,12}的|会.{1,12})$/u.exec(subject);
  if(unresolved.test(why?why[1]:subject)||contextualSubject(why?why[1]:subject))return false;
  return /^解释/u.test(task)&&!why&&!study.test(subject)?{term:subject.trim(),challenge:true}:true;
}
// A repeated term from the last delivered reply can be a request to
// clarify what she meant. A translation or a new term is independent.
function asksAboutReply({term,challenge},previous){
  if(!term||!previous)return false;
  const last=intentScript(previous);
  if(bounded(last,term,{spoken:true}))return true;
  // A short evaluation immediately after she proposed a course of action
  // can challenge that very proposal without repeating a word of it.
  // Explicit vocabulary study and a fresh named subject stay independent.
  return !!challenge&&/^\p{Script=Han}{4,5}$/u.test(term)
    &&/(?:我(?:还是|这次|宁愿|决定|打算|会|选|答应|偏要|不肯|不愿)|(?:^|[，。！？])(?:先|就|咱们|我们).{1,12}吧)/u.test(socialText(last));
}
function independentWork(text,reading,bubbles){
  if(text.length>3200||reading.mixed||
     ['misunderstanding','behavior','fact'].includes(reading.act))return false;
  const raw=intentScript(text.trim()).replace(/[？?。！!\s]+$/u,'')
    .replace(/(?<=[a-z])['’](?=[a-z])/giu,'');
  const question=/[?？]\s*$/u.test(text);
  if(lineBreak.test(text)){
    if(bubbles?.[0]?.trim()!==text.trim())return false;
    // A quotation can itself span several lines. Its delimiters must
    // match, and the instruction outside of them still has to stand alone.
    if(/[“”「」『』"‘’']/u.test(raw)){
      const marks=[...raw.matchAll(/[“”「」『』"‘’']/gu)];
      if(marks.length!==2||lineBreak.test(raw.slice(marks[1].index)))return false;
      const head=raw.slice(0,marks[0].index).trim();
      return !lineBreak.test(head)&&quotedOperation(raw,marks);
    }
    const source=pastedSource(raw);
    if(!source)return false;
    const {heading,body}=source;
    for(const line of body.split(lineBreak)){
      const clause=line.trim();
      if(needsContext(clause)||operation(clause)||retractLookup.test(clause)||shortFollow.test(clause)
         ||/^(?:喂|等[等下]|别了|还是|要?发给|要给|我(?!们)|再|帮我|请你)|吧$/u.test(clause))return false;
    }
    return suppliedText(body,heading,false,question,true);
  }
  const task=raw.replace(polite,'');
  return suppliedMaterial(task,question)||task.length<=240&&objectiveQuestion(task,reading);
}
const quotedTopic = /(?:台词|小说里|电影里|诗里|文案|语法|拼音|读音|什么语言)/u;

// A transient request can change the surface of this one reply. It
// cannot affect the work tier, subject access, or future preferences.
// Check the actual speech act around the quote, including negation and
// attribution. An absent, ambiguous or stale span is not evidence.
function deliverySpan(frame,currentText){
  if(typeof currentText!=='string')return null;
  const text=currentText.trim();
  const span=deliveryEvidence(frame,text);
  if(!span||frame.decision.continuity==='close'||frame.speechAct==='closure')return null;
  const {scope,quote,offset}=span;
  if(!speechScope(socialText(text)).includes(quote))return null;
  const before=text.slice(0,offset).split(/[。！？!?；;\n]/u).at(-1);
  const after=text.slice(offset+quote.length).split(/[。！？!?；;\n]/u)[0];
  const sentence=before+quote+after;
  const reading=readTurn(sentence);
  if(reportedSpeech(sentence)||reading.unbound||reading.situation?.仅是假设
    ||/(?:如果|要是|假如|假设|比如|原话|转述|台词|那个词|这几个字)/u.test(sentence)
    ||/(?:让我|说|写道|不想你?|别|不要|不用|不必|不需要|不准|不许)[，, ：:]*$/u.test(before))return null;
  const q=intentScript(quote);
  if(noPrivateReply(q)||withdrawsPrevious(q)||asksToReconsider(q))return null;
  const verb=stop.exec(q);
  if(verb){
    const complement=q.slice(verb.index+verb[0].length).trim();
    if(!noPrivateReply(verb[0])||!complement||stop.test(complement)||/[，,。！？!?；;]/u.test(q))return null;
  }
  // A complete direction can be unfamiliar to the edit detector. Require
  // it to stand on its own and concern speech. Reuse local corroboration
  // of direction when available; disagreement never changes the default.
  const directed=/(?:^|[，,])\s*(?:请|你|这次|麻烦|能不能|可以|就|给我)*\s*$/u.test(before);
  const complete=directed&&/^\s*(?:[，,]|$)/u.test(after);
  const known=preferenceEvidence(q,'current').find(x=>x.key==='length'&&x.scope===q);
  if(known&&(known.style?'compact':'broad')!==scope)return null;
  const explicit=/(?:长篇大论|详[细尽]|简[明略短单]|展开|只说结论|[一两]句话)/u.test(q);
  if(!speechReading(q)&&!explicit&&!(complete&&refersToSpeech(q)&&!leavesQuestion(q)))return null;
  if(reading.act!=='style'&&!complete&&!(explicit&&directed))return null;
  return {...span,complete};
}
export function requestedScope(frame,currentText){
  return deliverySpan(frame,currentText)?.scope??null;
}

// This projection only governs thought expenditure. Never use it to
// authorize an action, a history read, or a write. A request limiting how
// much to say can contain a complete silence verb. Keep its complement
// attached to it, and recheck the rest of the message independently.
function closedForThought(frame){
  const text=frame?.rawText||'';
  if(frame?.decision?.continuity==='close'||frame?.speechAct==='closure')return true;
  if(!stop.test(text))return false;
  const span=deliverySpan(frame,text);
  if(!span?.complete||span.scope!=='compact')return true;
  const {offset,quote}=span;
  if(!stop.test(quote))return true;
  const rest=(text.slice(0,offset)+'\n'+text.slice(offset+quote.length)).replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu,'');
  return !rest||plainAck(rest)||stop.test(rest)||noPrivateReply(rest)||withdrawsPrevious(rest);
}

// The budget tier controls eligibility. Effort only changes how carefully an
// already eligible speaker considers the turn, never the length of its reply.
function unsettled(frame){
  const d=frame?.decision;
  return d?.judgment==='open'||needsAntecedent(frame,frame?.rawText)
    ||(d?.uncertain&&['continue','repair','clarify'].includes(d.continuity));
}
function judgmentEffort(frame, base) {
  if (base==='xhigh'||base==='high'||!frame || ['greeting','closure'].includes(frame.speechAct)
      ||closedForThought(frame)) return base;
  const d=frame.decision, cues=d?.cues;
  const split=cues?.chooser && cues.cost && cues.chooser!==cues.cost;
  if (unsettled(frame) || frame.reflecting || split || d?.depth==='deep' || cues?.tension==='promise' || cues?.tension==='consent'
      || (cues?.cost && cues?.tension)) return 'high';
  if (d?.depth==='normal' || cues?.also || cues?.tension || cues?.cost || d?.continuity==='repair') return 'medium';
  return base;
}

// Reasoning continuity is a property of a delivered exchange, independent
// of subject access, speaker selection, token limits or long-term memory.
// A local fallback may raise effort but never inherit a hidden premise.
function thinkingTurn(f,previous,contiguous,eligible) {
  if(!eligible||f.domain==='study'||['closure','greeting'].includes(f.speechAct)
      ||closedForThought(f))return false;
  if(f.domain==='philosophy'||f.decision?.depth==='deep')return true;
  // A resolved exchange can continue on the same topic. Do not let a
  // historical effort estimate renew itself across every later turn.
  if(f.decision?.judgment==='settled'&&f.decision.depth==='brief')return false;
  if(!contiguous||previous.media||previous.reference||previous.webReply||previous.voice
      ||!['continue','clarify','repair'].includes(f.decision?.continuity))return false;
  return previous.reflecting===true||previous.reason==='reasoning'||f.priorDomain==='philosophy';
}

export function selectDeepSeekEffort(route, { web = false, material = false, text = '' } = {}) {
  const s = typeof text === 'string' ? text : '';
  const tier = route?.tier || '';
  const reason = route?.reason || route?.why || '';
  const isJoined = reason === 'joined';
  const techOrMath = route?.turnFrame?.domain === 'study'
    || ACADEMIC_WORK_RE.test(s) || STRUCTURAL_STEM_RE.test(s)
    || /(?:代码|算法|推导|证明|计算|公式|方程|函数|报错|[=+\-*/^√∫∑]\s*\d|\b(?:python|sql|js|ts|matlab|latex)\b)/iu.test(s);
  const f=route?.turnFrame;
  // Older routes called a direct format request a repair. Merely asking
  // for a different delivery need not force maximum effort on fallback.
  const editingOnly=route?.plan?.reading?.act==='style'&&f?.decision?.judgment
      &&f.decision.continuity!=='repair'&&f.speechAct!=='feedback';
  if ((tier === 'S1' && (!isJoined || techOrMath)) || techOrMath || (reason === 'repair'&&!editingOnly)) return 'max';
  if (web || tier === 'S2' || (isJoined && tier !== 'S3')) return 'high';
  if (tier === 'S3' || material || tier === 'D' || f?.decision?.judgment) return judgmentEffort(f,'medium');
  return DEEPSEEK_EFFORT;
}

// Both the planner's label and local continuity require a completed exchange.
function deliveredBefore(r,receivedAt) {
  return !!r?.output_text&&!r.earlier&&!r.missed&&!r.unconfirmed&&!r.failed&&!r.late
    &&(!r.delivered||!receivedAt||r.delivered<=receivedAt)
    &&(r.through===undefined||r.through===1+(r.bubbles||[]).length);
}

// No opaque score and no invented affinity. The current message, the previous
// *delivered* exchange, and actual role/recall signals are the routing evidence.
export function selectRoute(mode,ctx,task,recent=[],precomputedFrame=null) {
  return assessRoute(mode,observeTurn(ctx,task,recent),precomputedFrame);
}

// Capture the local, delivered evidence once per attempt. Both assessments
// must see the same utterance and permission boundary. Nothing from this
// structure is sent to the classifier or held for the next message.
export const completeSpeech=(inputs,task)=>!inputs.some(i=>i.attachments?.length)
  &&(!voiceTurn(inputs,task)||inputs.some(i=>i.voice)
    &&inputs.every(i=>!i.voiceUnavailable&&(!i.voice||!!speechText(i)?.trim())));
// Keep the original individual utterances for identity, permissions and
// quoting. Only the semantic view strips transport edge whitespace.
export const utteranceText=parts=>parts.join('\n').trim();
function observeTurn(ctx,task,recent) {
  const bubbles=ctx.inputs.map(speechText);
  const text=utteranceText(bubbles);
  const files=ctx.inputs.some(i=>i.attachments?.length), reference=ctx.inputs.some(i=>i.reference);
  const images=files&&dialogueInputs(ctx.inputs),voice=voiceTurn(ctx.inputs,task);
  const earlier=recent[0];
  const usable=r=>deliveredBefore(r,ctx.inputs[0]?.receivedAt);
  const contiguous=!reference&&usable(earlier);
  // Resolve speech boundaries before removing spaces. A quote in one
  // bubble must neither claim a grant nor erase the next direct address.
  const compact=s=>socialText(s).replace(/\s+/gu,'');
  const prior=contiguous?compact([earlier.input_text,...(earlier.bubbles||[]).map(x=>x[2]),earlier.output_text].join('\n')):'';
  const plan=textPlan(text,{files,images,voice,reference,search:task.mode==='search',prior,
    bubbles,previousAnswer:contiguous?earlier.output_text:undefined});
  if(plan.material&&!files&&!reference&&archiveAnchor(text)&&!editingRequest(text)
    && !/翻译|译成|改写|整理成|摘抄|摘要|提纲|作业|润色|写作|写一|逐字抄|仿写/.test(text))delete plan.material;
  const publicStory=(names,extra)=>{
    const list=Array.isArray(names)?names.join(' '):names;
    return '崩坏：星穹铁道 虚照 '+list+(extra?' '+extra:'')+' 剧情与官方资料';
  };
  if(plan.web&&namedSubjects(plan.topic).includes(plan.topic))plan.topic=publicStory(plan.topic);
  if(plan.missingTopic&&!files&&!reference&&!ctx.previousIntakeNotice
      &&!voice&&Number.isSafeInteger(ctx.inputs[0].receivedAt)){
    const allTexts=ctx.inputs.map(i=>String(i.userText||'').trim()).filter(Boolean);
    const burstUnsafe=allTexts.some(s=>sensitive.test(s)||noTools.test(s)||noWeb.test(s)||retractLookup.test(s)
      ||keepPrivate.test(s)||privateTail.test(s)||webReport.test(s)||privateWeb.test(s));
    if(!burstUnsafe){
      const siblingClues=[];
      for(const b of allTexts){
        if(bareLookup(b)||shortMetaPushback.test(b))continue;
        for(const seg of b.split(/[，,。！？!?\n]/u)){
          const c=seg.trim().replace(STRIP_DEMO,'').trim();
          if(c.length>=3&&c.length<=40&&!bareLookup(c)&&!shortMetaPushback.test(c)
            &&!personalTopic.test(c)&&!/[你我咱他她]/u.test(c)&&!siblingClues.includes(c)){
            siblingClues.push(c);
          }
        }
      }
      const found=contiguous?lastPublicSubject(ctx.inputs[0],recent):null;
      let topic='';
      if(found){
        const extra=[found.extra,...siblingClues].filter(Boolean).join(' ').slice(0,48);
        topic=found.names?publicStory(found.names,extra):[found.raw,...siblingClues].filter(Boolean).join(' ');
      }else if(siblingClues.length&&siblingClues.some(c=>namedSubjects(c).length||LORE_MOTIFS.test(c)||/\d\.\d\s*版本|支线|活动|剧情|星神|模拟宇宙/u.test(c))){
        topic=publicStory(siblingClues[0],siblingClues.slice(1).join(' ').slice(0,40));
      }
      if(topic){
        delete plan.missingTopic;
        Object.assign(plan,{web:true,work:true,topic});
      }
    }
  }
  // The comprehending speaker receives the actual pixels. The local frame
  // estimates effort from words only and never grants lookup or write access.
  const blockedFiles=files&&!images;
  const {act,target,situation}=plan.reading;
  const personal=compact(text);
  const live=ctx.turn?.life?.心事||[];
  const recall=live.some(it=>['决定','关系','看法'].includes(it.kind));
  const editorial=rewrite.test(text)||editingRequest(text)||quotedTopic.test(text);
  const social=(!editorial||act==='style') && /[\p{L}\p{N}]/u.test(personal) && !plan.web;
  const closure=/^(?:算了|算啦|不聊了|不想说了|不想聊了|别问了|不说了|下次再聊|先这样|我走了)[ 。.!！…]*$/u.test(text);
  const openQuestion=contiguous&&leavesQuestion(socialText(earlier.output_text));
  const correcting=openQuestion &&
    /^(?:你说呢|你还问|你问我|你觉得呢|这是重点吗|你真觉得|我怎么知道|我哪[里儿]?知道|又来|不是啊|不是这个|我都说了)/u.test(personal);
  // A question about her attention can decline the premise of the last
  // question. It doesn't confirm either alternative, or any past habit.
  if(openQuestion&&social&&target!=='other'&&!plan.work&&act==='none'
      &&/^(?:你(?:都|还|就|难道|真的|一直|怎么|居然|竟然){0,3})?(?:没(?:有)?|不(?:是)?|有没(?:有)?)(?:发现|留意到?|注意到?|[听看]出(?:来)?|觉[得察])我(?:平[常时]|老是|动不动|总[会是]|向来|一向|经常|每[次天]|习惯|(?:这么|那么|挺|很|特别)(?:喜欢|爱)).{1,28}(?:吗|嘛|么|没|[？?])[？?！!。…]*$/u.test(personal))
    plan.attention=true;
  const explicitStance=social&&target!=='other'&&!plan.reading.unbound&&(target==='dyad'||stakes.test(personal));
  // The recall layer has already checked that an offered pair belongs
  // to this exchange. The two speakers need not repeat the same wording.
  const witnessed=n=>ctx.turn.life.旧话?.some(q=>q.source===n.source&&!q.仅作引语
    &&recent.slice(1,4).some(r=>!r.earlier&&!r.reference&&!r.media&&!r.missed&&!r.unconfirmed
      &&q.source==='event:'+r.event_order&&q.我===r.output_text&&q.他===[r.input_text,...(r.bubbles||[]).map(b=>b[2])].join('\n')));
  const deciding=social&&(!plan.work&&contiguous||reference&&!blockedFiles)&&personal.length<=50
    &&live.some(n=>!n.stage&&(reference||n.source==='event:'+earlier.event_order||witnessed(n))
       &&(n.kind==='决定'&&n.aim||n.kind==='考虑'&&(n.aim||n.expect)&&live.some(p=>p.kind==='关系'&&p.see&&p.source!==n.source)))
    &&(/(?:决定|想好|选好|下定决心|拿定主意)(?:了|好了)?(?:吗|么|没|呢|没有)?[？?。！!…]*$/u.test(personal)
      ||/(?:谁|哪一?[个位幅张件种边])(?:好|呢|呀|啊|合适|比较好)?[？?。！!…]*$/u.test(personal)
      ||/(?:跟|和|给|同|找|选|请|挑|让)谁/u.test(personal)
      ||/[^，。！？?!\s]还是[^，。！？?!\s]/u.test(personal)&&/[？?]/u.test(personal));
  let priorReading;
  const previous=()=>priorReading??=readTurn(prior);
  let why=plan.web?'research':files?'image':reference?'quote':'conversation';
  if(closure)why='conversation';
  else if(plan.attention)why='subtext';
  else if(!plan.web && (!blockedFiles||social) && (act!=='none'||social&&correcting))why='repair';
  else if(!plan.web&&!blockedFiles&&plan.reading.response&&contiguous)why='subtext';
  else if(!plan.web&&!blockedFiles&&target==='other')why=reasoning.test(text)||/怎么想|为什么|怎么选|换作你|愿不愿意|(?:你|她).{0,8}会不会/u.test(text)?'reasoning':'character';
  else if(social&&situation?.代价)why='reasoning';
  else if(social&&situation?.这一步&&recall&&!blockedFiles&&!reference)why='continuity';
  else if(explicitStance)why='relationship';
  else if(social && (implication.test(personal)||/^(?:你猜|猜猜)[呢呀啊？?！!。]*$/u.test(personal)&& /[?？]|我们|一起|喜欢/u.test(prior)))why='subtext';
  else if(social && shortFollow.test(personal) && personal.length<64 && prior && !plan.work
      && !/[^那，。\s]还是[^？?，。\s]|今天(?:吃|喝)|换个?话题|我想吃|晚饭|早餐|现在几点|早安|晚安/u.test(personal)
      && (['repair','relationship','subtext'].includes(earlier.reason) ||
        !rewrite.test(prior)&&!editingRequest(prior) && (previous().target!=='other'&&(stakes.test(prior)||previous().act!=='none'||implication.test(prior)))))why='continuity';
  // When an actual unfinished purpose is visible, a question asking for
  // *her* choice can require continuity even without a relationship keyword.
  // Ordinary polls and disconnected questions do not meet both conditions.
  else if(deciding||social&&ctx.turn?.life?.当时的取舍)why='continuity';
  else if(social && recall && /那件事|你还想|那天|上回|答应|还记得|还算数|还愿意|记不记得/u.test(personal))why='continuity';
  else if(social && !blockedFiles && (reasoning.test(personal) ||
    /如果|假如|假设/u.test(personal)&&/同时|但是|然而|条件|前提|推断|结论/u.test(personal)))why='reasoning';
  if(plan.material)why='material';
  // Four-gear intelligent routing (S1/S2/S3 on gpt-6.3-astra, D on deepseek-flash) with
  // 3-stage daily budget guardrails ($3.50 / $4.50 / $6.00) to stay well under $200/month
  // while keeping in-character private banter on the same speaker.
  // Repeated explicit requests to keep playing may reach their own
  // invitation, but never jump over a missing delivery or a new subject.
  let preview=recent.slice(0,2).filter(usable);
  if(contiguous && SCENE_CONTINUE.test(stripVocative(text).topicText)){
    preview=[];
    for(const row of recent){
      if(!usable(row)||row.media||row.reference||!row.input_text)break;
      preview.push(row);
      if(!SCENE_CONTINUE.test(stripVocative(row.input_text).topicText))break;
    }
  }
  const recentPreview=preview.reverse().flatMap(r=>[
    ...(r?.input_text?[{source:'event:'+r.event_order,对方:[r.input_text,...(r.bubbles||[]).map(b=>b[2])].join('\n')}]:[]),
    ...(r?.output_text?[{source:'event:'+r.event_order,虚照:r.output_text}]:[])
  ]);
  const priorWasAcademicOrImage=contiguous&&(ACADEMIC_WORK_RE.test(prior)||STRUCTURAL_STEM_RE.test(prior)
    ||(earlier?.reason==='image'||earlier?.media)&&/(?:选[A-D]|频率|频差|相位差|相差高频|振荡|重载|拒动|误动|功角|母线|整定|继电|功率|电压|电流|电网|保护|短路|变压器|代码|函数|公式|定理|联络线)/iu.test(earlier?.output_text||''));
  const deepCritique=asksToReconsider(text)||answerReaction(text)||asksForAnswerAgain(text)
    ||/理解得.{0,8}(?:浅|不够|浮|表面|不对)|没(?:有)?(?:真的)?看懂|仔细想想|往深处想|认真想想|上点高度|理解不明白|太浅|敷衍|答非所问|没有真正理解/u.test(text);
  const personalTurn=!plan.material&&!plan.web&&!plan.webRestricted&&!blockedFiles&&!reference&&!editorial;
  return {text,personal,files,voice,images,blockedFiles,plan,earlier,contiguous,priorWasAcademicOrImage,
    preview:contiguous?recentPreview:[],social,closure,personalTurn,explicitStance,recall,deepCritique,deciding,why};
}

// Only the local observations are reusable. Re-evaluate authority to use
// lore, the current relationship, depth and effort from the selected frame.
function assessRoute(mode,observation,precomputedFrame=null){
  const {text,personal,images,blockedFiles,plan,earlier,contiguous,priorWasAcademicOrImage,
    preview,social,closure,personalTurn,explicitStance,recall,deepCritique,deciding}=observation;
  const {act,target}=plan.reading;
  let why=observation.why;
  const frame=precomputedFrame||analyzeTurnFrameLocal(text,preview,{
    priorDomain:priorWasAcademicOrImage?'study':(contiguous?undefined:'daily')
  });
  const reflecting=thinkingTurn(frame,earlier,contiguous,personalTurn);
  // A refined frame starts from the local one. Recompute this transient
  // bit when its domain or continuity changes instead of retaining it.
  const turnFrame=reflecting?{...frame,reflecting:true}:frame.reflecting?{...frame,reflecting:false}:frame;
  const canon=retrieveCanon(text,preview,{turnFrame});
  const dramaInv=detectSceneInversion(text,preview,turnFrame);
  const dailyChatter=!dramaInv.isLiveScene&&(turnFrame.speechAct==='greeting'||isLightGreeting(text)||/^(?:早安|早上好|午安|中午好|下午好|晚上好|晚安|刚醒|睡醒了|困死|好困|太困|好累|累死|饿了|好饿|去吃饭|先去忙|我去洗澡|下班了|下课了|中午吃|晚上吃|吃什么|喝什么)/u.test(personal));
  // Subject decisions belong to the turn frame. A prior assistant's use of a
  // philosopher's name is not a fresh request to discuss that philosophy.
  const philosophical=turnFrame.domain==='philosophy';
  // After a valid semantic classification, re-matching the same subject noun
  // would turn a vent or ordinary progress update back into a homework request.
  const isRelationalOverride=['vent','seek_company','affection','feedback'].includes(turnFrame.speechAct);
  // Upgrade for a conversational repair, not a particular topic or length.
  // Only an adjacent, witnessed response can be the target of implicit pushback.
  const pushback=contiguous&&personalTurn&&!plan.work&&!closure
    &&turnFrame.decision?.continuity!=='new_topic'&&!['greeting','closure'].includes(turnFrame.speechAct)
    &&(turnFrame.decision?.continuity==='repair'
      ||/(?:试过了?|试了|照做了?|按你说的|这么做|这样做|照着做).{0,12}(?:没用|没效果|不管用|不行|更糟|反而)|(?:别再|不用再|别老).{0,8}(?:劝|问|说|建议|教)|你(?:又|还是).{0,8}(?:误会|没懂|没听懂|没明白|没听明白)/u.test(personal));
  const isAcademic=!plan.web&&!blockedFiles&&!isRelationalOverride&&turnFrame.domain==='study'
    &&!explicitStance&&target!=='dyad'&&!stakes.test(personal);
  if (turnFrame.speechAct==='feedback'&&!plan.web&&!blockedFiles) why='repair';
  const promise=why==='repair'&&/答应过|承诺|说话不算|失约|失信/u.test(personal);
  const directed=/我.*你|你.*我|我们|咱们|我俩|咱俩/u.test(personal);
  const indirect=why==='subtext'&&(directed||!/(?:假如|如果|要是)/u.test(personal))||
    why==='continuity'&&(recall||['relationship','subtext','character','reasoning'].includes(earlier?.reason))||
    why==='repair'&&contiguous&&['relationship','character','reasoning','subtext'].includes(earlier?.reason);
  const trivialStyleRepair=!isRelationalOverride&&why==='repair'&&act==='style'&&!deepCritique&&!explicitStance&&!(canon.hasLoreContext&&canon.isDeepLore)&&!philosophical;
  const stickyLoreContinue=turnFrame.allowLore&&canon.stickyDeepLore&&!dailyChatter&&!isAcademic&&!isRelationalOverride
    &&(shortFollow.test(personal)||/展开|细说|详细|深[入度]|然后呢|所以呢|为什么|那[她他它]|怎么看|意思|后续|结局/u.test(personal));
  const factualObj=!plan.web&&!blockedFiles&&!explicitStance&&target==='neutral'&&!directed&&!(canon.hasLoreContext&&canon.isDeepLore)&&!philosophical
    &&factualRequest(text,plan.reading);
  const s1=!isRelationalOverride&&!plan.web&&!blockedFiles&&!plan.material&&!isAcademic&&!closure&&!dailyChatter&&(
    dramaInv.isLiveScene||(canon.hasLoreContext&&canon.isDeepLore)||philosophical||stickyLoreContinue
    ||(deepCritique&&(canon.depthScore>0||philosophical||['character','reasoning','relationship','subtext'].includes(earlier?.reason)||contiguous))
    ||(why==='character'&&canon.depthScore>=0.8)
    ||(why==='reasoning'&&!isAcademic&&!plan.work)
  );
  const s2=!s1&&!plan.web&&!blockedFiles&&!plan.material&&!isAcademic&&!closure&&!trivialStyleRepair&&(
    ['relationship','subtext'].includes(why)
    ||(why==='repair'&&!trivialStyleRepair)
    ||(why==='continuity'&&['relationship','subtext','character','reasoning'].includes(earlier?.reason))
    ||plan.action==='care'
    ||isRelationalOverride||pushback
    ||asksAboutLife(text)
    ||explicitStance
  );
  const s3=!s1&&!s2&&!plan.web&&!blockedFiles&&!plan.material&&!isAcademic&&!factualObj&&!closure;
  if(s1){
    if(why==='conversation'||why==='quote')why=philosophical||deepCritique?'reasoning':'character';
  }else if(isAcademic&&why==='conversation'){
    why='material';
  }
  const tier=s1?'S1':s2?'S2':s3?'S3':'D';
  // Short, everyday speech can carry the substance of a much larger
  // question. "brief" is not permission to shortcut the speaker's judgment.
  const lightweight=dailyChatter||closure||closedForThought(turnFrame)||plainAck(text)||!social&&!images;
  const ordinaryEffort=lightweight&&!images?'low'
    :turnFrame.allowLore&&!canon.factsOnly?'high':'medium';
  // Use the same reading as the router. A second list of philosophers
  // used to award more reasoning to an allusion than to the same question
  // in ordinary language. The output format remains independent.
  const unresolvedView=turnFrame.domain==='philosophy'&&!turnFrame.decision?.judgment;
  const deliberate=explicitStance||promise||deepCritique||pushback||isRelationalOverride
    ||plan.action==='care'||['relationship','subtext'].includes(why);
  const baseEffort=s1
    ?(dramaInv.isLiveScene||deepCritique||unresolvedView?'xhigh':'high')
    :s2
      ?(deliberate?'high':'medium')
      :s3
        ?(deliberate?'high':ordinaryEffort)
        :null;
  const dynamicEffort=mode==='mixed'&&baseEffort?judgmentEffort(turnFrame,baseEffort):baseEffort;
  const requested=mode==='deepseek'?'deepseek':mode==='astra'?'astra':(s1||s2||s3)?'astra':'deepseek';
  const reserve=s1||explicitStance||deciding||promise?0:indirect||s2?1:2;
  return {requested,why,plan,reserve,tier,dynamicEffort,canon,turnFrame};
}

// Recheck the session and the durable pin after switching leases and
// loading media. A newly paused account must not send the next POST.
export function continuationAllowed(c,task,route){
  const now=c.now();
  return c.db.prepare(`SELECT 1 FROM tasks t
    JOIN qq_task_models_v1 m ON m.task_id=t.id AND m.epoch=t.epoch AND m.owner_openid=t.owner_openid
    JOIN sessions s ON s.id=1 AND s.epoch=t.epoch AND s.owner_openid=t.owner_openid AND s.halted=0
      AND s.kind='private' AND s.target_id=s.owner_openid
    JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid
      AND e.actor_openid=t.owner_openid AND e.target_id=t.owner_openid AND e.conversation_kind='private'
      AND e.proactive=0 AND e.processed=1
    WHERE t.id=? AND t.lease_token=? AND t.lease_until>? AND t.active=1 AND t.state='submitting'
      AND t.cancel_requested=0 AND e.reply_deadline>? AND m.mode=? AND m.provider=? AND m.reason=?
      AND NOT EXISTS(SELECT 1 FROM qq_model_options_v2 o WHERE o.owner_openid=t.owner_openid AND
        ((o.mode<>m.mode AND NOT (m.mode='mixed' AND m.provider='deepseek' AND o.mode='deepseek')) OR (m.mode='mixed' AND m.provider='astra' AND o.daily_limit IS NOT NULL AND
          (SELECT COUNT(*) FROM qq_task_models_v1 u WHERE u.owner_openid=o.owner_openid
            AND u.mode='mixed' AND u.chosen_day=m.chosen_day AND u.provider='astra')>o.daily_limit)))`)
    .bind(task.id,task.lease_token,now,now,route.mode,route.provider,route.reason).first();
}

// Decide only whether a reader has work to add. The same speaker gets
// its full character, transcript, memory and permissions either way.
// Never consult this again for a pinned call or a superseded draft.
const offersLookup=text=>!!memoriesFor(text).length||matches(terms(text),contents);
// SelectRoute describes the work. The final voice is a separate decision.
// Plain chat (including homework follow-ups) keeps the same speaker. Only
// self-contained tool work can take the economy lane, never twice by default.
export function preferDialogueVoice(choice,env,hasMedia,previousProvider) {
  const frame=choice.turnFrame;
  const substantive=frame?.domain==='study'||frame?.domain==='relationship'||frame?.allowLore
    ||['repair','relationship','subtext','continuity','reasoning','character'].includes(choice.why);
  const specialist=choice.plan.web||hasMedia||choice.plan.material;
  if(choice.requested!=='deepseek'||choice.tier!=='D'||!env.OPENAI_API_KEY
    ||env.OPENAI_API_KEY===env.OPENAI_PUBLIC_API_KEY
    ||(specialist&&!substantive&&previousProvider!=='deepseek'))return choice;
  return {...choice,requested:'astra',dynamicEffort:judgmentEffort(frame,substantive||specialist?'medium':'low')};
}

// The work tier controls retrieval, consolidation and paid retries. A difficult
// exchange can warrant the same *first response* budget as philosophy without
// gaining any of those privileges. Keep both assessments until the allocation:
// the planner cannot see the exchange that motivated the original assessment.
function protectJudgment(local,choice) {
  const {plan,turnFrame:f}=choice;
  if(choice.requested!=='astra'||!f?.decision||f.allowLore||plan.work||plan.webRestricted||
      plan.missingTopic||closedForThought(f)||
      !['daily','relationship','philosophy'].includes(f.domain)||
      ['greeting','closure'].includes(f.speechAct))return choice;
  const personal=!local.turnFrame.allowLore&&local.turnFrame.domain!=='study';
  const demands=[choice.tier,personal&&local.tier];
  if(f.reflecting)demands.push(f.decision.depth==='deep'?'S1':'S2');
  // Reserve a first-response opportunity for original thought even on an
  // easily understood daily remark. Don't extend that choice into later
  // messages, trigger private reflection, or grant the paid retry budget.
  if(unsettled(f))demands.push('S2');
  const judgmentTier=demands.includes('S1')?'S1':demands.includes('S2')?'S2':choice.tier;
  // Preserve an independent high estimate. A semantic re-reading may
  // supersede the old keyword-only extreme, not the actual user's request.
  const original=personal&&local.dynamicEffort;
  const dynamicEffort=choice.dynamicEffort==='xhigh'||!f.decision.judgment&&original==='xhigh'
    ?'xhigh':original==='high'?'high':choice.dynamicEffort;
  if(judgmentTier===choice.tier&&dynamicEffort===choice.dynamicEffort)return choice;
  return {...choice,dynamicEffort,turnFrame:{...f,judgmentTier}};
}

export function allowLoreWeb(s){
  if(!s||s.length>300||blockArchive(s)||editingRequest(s)||/[\/]|https?:|www\.|@|保密|隐私|别记|不要记|别搜|别查|别联网|不联网|不查询|不许用|不要用|别用|内部资料|别告诉|外传|不出网|别上网|仅凭记忆|只凭记忆|不靠搜索|仅限本地|不准搜|未经授权|禁止搜索/u.test(s))return false;
  return ![sensitive,noWeb,noTools,retractLookup,keepPrivate,privateWeb,privateTail,webReport,rewrite].some(r=>r.test(s));
}
export async function fillArchiveGap(c,task,ctx,choice,raw,catalogue=null){
  const {plan,turnFrame:f}=choice;
  if(task.mode!=='search'||plan.web||plan.webRestricted||plan.material||plan.missingTopic||ctx.previousIntakeNotice
      ||voiceTurn(ctx.inputs,task)||ctx.inputs.length!==1||ctx.inputs.some(i=>i.reference||i.attachments?.length)
      ||!f?.allowLore||f.continuesLore||f.referent==='live_scene'||f.domain!=='hsr'||!archiveAnchor(raw)||!allowLoreWeb(raw))return choice;
  const p=catalogue??archiveQuery(raw),topic=archiveSearchTopic(p);
  if(!topic||!p.needsFresh&&(p.strong||!p.specific.length||choice.canon?.episodes?.length&&!p.genre))return choice;
  if(c.canSpend&&!c.canSpend({d1:p.needsFresh?1:Math.max(1,sourceCalls(p)),reserve:4}))return choice;
  if(!p.needsFresh){
    const rows=await lookupSourceRows(c,p);
    if(rows.length)return {...choice,publicSources:rows};
  }
  // Search only public catalogue keys. Never forward the current utterance or its context.
  return {...choice,why:'research',tier:'S2',reserve:1,
    ...(c.modelMode==='mixed'&&c.env?.OPENAI_API_KEY&&c.env.OPENAI_API_KEY!==c.env.OPENAI_PUBLIC_API_KEY
        ?{requested:'astra',dynamicEffort:'medium'}:{}),
    plan:{...plan,work:true,web:true,topic,archiveAuto:true,archiveFresh:!!p.needsFresh,archiveKeys:p.learnKeys}};
}
// The pre-existing routing prefix is the authority, not plan metadata.
// Verify adjacency and receipt boundaries again; never skip a hidden turn
// to recover an older purpose. Only enum labels cross the classifier wire.
function prepareMoves(c,frame,ctx,recent,moves){
  const lead=ctx.inputs[0];
  const plain=s=>typeof s==='string'&&s.trim()&&!s.trimStart().startsWith('/')&&!sensitive.test(s)
    &&!privateClassifierInput(s)&&!declinesMemory(s)&&!withdrawnText(s)&&!withdrawsPrevious(s)
    &&!stop.test(s)&&!contactLimit(s)&&!noPrivateReply(s)&&!romanticText(s);
  if(!(moves instanceof Map)||!moves.size||!lead||!plain(frame.rawText)||!ctx.inputs.every(i=>
      i.eventKey?.startsWith('c2c:')&&plain(i.userText)))return;
  const signals=[];
  let at=lead.receivedAt,order=lead.eventOrder,receipt=Infinity;
  for(const r of recent.slice(0,3)){
    const move=moves.get(r.event_order);
    if(!Array.isArray(move)||move.length!==3||r.through!==r.bubbles.length+1||r.event_order+r.through!==order||
        !r.scoped||!r.unmarked||r.media||r.voice||r.webReply||r.reference||r.recallLink||
        !deliveredBefore(r,at)||r.observed!==order-1||!(r.delivered<at)||
        !r.pages?.length||r.pages.at(-1).receipt>=receipt||r.pages.some(p=>p.order!==order-1||!plain(p.text)))break;
    const lines=[r.input_text,...r.bubbles.map(b=>b[2])];
    if(![...lines,lines.join(''),r.output_text,r.pages.map(p=>p.text).join('')].every(plain))break;
    signals.push([...move,!!invitesReply(socialText(r.output_text))]);
    at=r.arrived;order=r.event_order;receipt=r.pages[0].receipt;
  }
  if(signals.length)bindRecentMoves(c,frame,lead,recent,signals);
}
export async function chooseProvider(c,task,ctx,recent=[],{questionPending=false,exchangeReady=false,moves}={}) {
  const observation=observeTurn(ctx,task,recent);
  const local=assessRoute(c.modelMode,observation);
  let choice=local;
  const {files:hasImages,voice:hasVoice,text:rawTurnText}=observation;
  const hasMedia=hasImages||hasVoice;
  // A text classifier cannot judge a photograph it has not seen. Verified
  // transcripts do contain the utterance, subject to the same privacy checks
  // as typed words. Do not give that classifier raw audio or failed ASR.
  const allTextAvailable=completeSpeech(ctx.inputs,task);
  if(c.modelMode!=='mixed')choice=await fillArchiveGap(c,task,ctx,choice,rawTurnText);
  const shouldClassify=Boolean(!choice.plan.web&&!choice.plan.webRestricted&&!choice.plan.missingTopic
    &&allTextAvailable&&!ctx.inputs.some(i=>i.reference)&&!sensitive.test(rawTurnText)&&!privateWeb.test(rawTurnText)
    &&!keepPrivate.test(rawTurnText)&&!privateTail.test(rawTurnText)
    &&(c.modelMode==='mixed'||(c.modelMode==='deepseek'&&choice.turnFrame?.grayZone&&hasDeepSeek(c.env))));
  const prior=recent[0];
  const hasRecent=deliveredBefore(prior,ctx.inputs[0]?.receivedAt)&&!prior.media&&!prior.reference;
  // One mixed-mode planning request overlaps the budget and outage reads.
  // Pure mode never enters the planner. Only the pre-existing pure DS gray path remains.
  const f=choice.turnFrame;
  const reading=choice.plan.reading;
  // Mentioning someone else makes a turn read-only for relationship updates.
  // It does not establish a request to search for that person's biography.
  const other=reading?.target==='other'&&reading.act==='none'&&!reading.mixed&&!reading.exchangeOnly
    &&!reading.unbound&&!reading.situation?.仅是假设;
  const reconsiderLore=shouldClassify&&c.modelMode==='mixed'&&!choice.plan.material&&(!reading?.readOnly||other)
    &&f.allowLore&&!f.continuesLore&&f.referent!=='live_scene'&&!choice.canon?.factsOnly;
  const canSelect=reconsiderLore&&!reading?.readOnly;
  const catalogue=canSelect&&!blockArchive(rawTurnText)&&(archiveAnchor(rawTurnText)||f.domain==='hsr')
    ?archiveQuery(rawTurnText):null;
  // A surfaced work, source number, explicit edition or fresh announcement
  // already has an authoritative resolver. An ordinary descriptive question
  // instead nominates evidence by meaning from the full public index.
  const publicRead=shouldClassify&&c.modelMode==='mixed'&&typeof c.env?.AI?.run==='function'
    &&hasDeepSeek(c.env)&&c.env.QQ_TURN_PLANNER!=='0'&&c.env.QQ_TURN_PLANNER!=='legacy'
    &&rawTurnText.length<=320&&!privateClassifierInput(rawTurnText)&&allTextAvailable&&!choice.plan.material&&!choice.plan.work
    &&!ctx.previousIntakeNotice&&!f.continuesLore&&f.referent!=='live_scene'
    &&!reading?.mixed&&!reading?.respond&&!reportedSpeech(rawTurnText)&&!blockArchive(rawTurnText)
    &&!noTools.test(rawTurnText)&&!retractLookup.test(rawTurnText)&&!withdrawsPrevious(rawTurnText);
  const semantic=publicRead&&canSelect&&!catalogue?.needsFresh&&!catalogue?.sourceIds?.length
    &&!catalogue?.named&&!(catalogue?.genre&&catalogue?.strong);
  let shelf;
  async function candidatesForTurn(){
    if(semantic){
      const page=await publicPage(c,rawTurnText);
      shelf=await semanticShelf(c,rawTurnText,catalogue,page);
      if(shelf)return shelf.options;
    }
    return canSelect?evidenceChoices(f,choice.canon,catalogue):[];
  }
  const openJudgment=c.env?.QQ_TURN_PLANNER!=='forecast21';
  const parallel=shouldClassify&&!hasMedia&&openJudgment&&c.modelMode==='mixed'&&c.env.QQ_EXPLORE_MODE!=='0'
    &&task.event_key?.startsWith('c2c:')&&!task.cancel_requested&&ctx.inputs.length>0
    // A validated burst is one turn. Require each source to be admissible
    // before using the classifier's optional questions about the whole.
    &&(ctx.inputs.length===1||ctx.inputs.every(i=>i.eventKey?.startsWith('c2c:')&&!i.reference
      &&!sensitive.test(i.userText)&&!stop.test(i.userText)&&!noPrivateReply(i.userText)
      &&!i.userText.trimStart().startsWith('/')&&eligibleFiction(i.userText,f)))
    &&!reading?.mixed&&!reading?.respond&&reading?.act==='none';
  // An ephemeral question does not need a persistent encrypted prefix.
  // Historical forecast mode still needs storage. Honour explicit opt-out.
  const ephemeral=parallel&&task.lease_token&&task.lease_until>c.now()&&typeof c.canSpend==='function'
    &&!ctx.previousIntakeNotice&&c.env.QQ_ACTOR_ENGINE!=='annotated'
    &&c.env.QQ_STANCE_MODE!=='1'&&[undefined,'carry'].includes(c.env.QQ_PROSPECT_MODE)
    // Reuse a planned classification. Keep local philosophy local unless
    // exploration is expressly enabled or the established path is available.
    &&(f.domain!=='philosophy'||c.env.QQ_PROSPECT_MODE==='carry');
  if(shouldClassify&&c.modelMode==='mixed'&&hasRecent&&!hasMedia&&!ctx.previousIntakeNotice&&
     !f.allowLore&&f.referent==='present_dyad'&&['daily','relationship','philosophy'].includes(f.domain)
     &&!choice.plan.material&&!choice.plan.work&&!choice.plan.clarification&&!reading?.mixed&&!reading?.respond
     &&reading?.act==='none'&&c.env.ADMIN_ONLY==='1')prepareMoves(c,f,ctx,recent,moves);
  const classifyPromise=c.modelMode==='mixed'
    ? candidatesForTurn().then(candidates=>planTurnFrame(c,f,{skipRemote:!shouldClassify,candidates,publicRead,longDialogue:parallel&&!publicRead&&c.env.ADMIN_ONLY==='1',hasRecent:!!(hasRecent||exchangeReady||questionPending),exchange:exchangeReady,openJudgment,reconsiderLore,parallel,
        explore:!hasMedia&&(ephemeral||prospectMode(c.env)==='carry')&&eligibleFiction(rawTurnText,f)&&!choice.plan.material&&!choice.plan.work&&!choice.plan.clarification&&!ctx.previousIntakeNotice,
        asked:questionPending||hasRecent&&invitesReply(socialText(prior.output_text))}))
    : shouldClassify?resolveTurnFrame(c,rawTurnText,[],{localFrame:choice.turnFrame}):Promise.resolve(choice.turnFrame);
  // A transient hold comes only
  // from the last confirmed balance event for that account. It is not
  // extended by the substitute succeeding or by unrelated service errors.
  let budgetLimited=false;
  let spentMicros=0;
  let budget,last,refinedFrame;
  if(c.modelMode==='mixed'){
    const now=c.now();
    const budgetPromise=readAstraBudget(c,task.owner_openid,now);
    const outagePromise=(async()=>{
      try{
        // Both provider-specific latest outcomes use the same task and
        // attempt evidence. Read and validate each eligible attempt once.
        return await c.db.prepare(`WITH recent AS MATERIALIZED (
          SELECT t.rowid AS seq,w.updated_at AS at,j.key AS n,json_extract(j.value,'$.provider') AS provider,
            json_type(j.value,'$.creditDenied')='true' AS denied
          FROM tasks t
          JOIN qq_task_models_v1 p ON p.task_id=t.id AND p.owner_openid=t.owner_openid AND p.epoch=t.epoch
          JOIN workspace_task_runs w ON w.task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
          JOIN json_each(CASE WHEN json_valid(w.result_json) THEN w.result_json END,'$.dialogueAttempts') j
          WHERE t.owner_openid=? AND t.epoch=? AND t.state IN ('completed','failed') AND t.cancel_requested=0
            AND t.created_at BETWEEN ? AND ? AND t.id<>? AND w.updated_at BETWEEN ? AND ?
            AND t.context_version=2 AND t.event_key LIKE 'c2c:%' AND w.workspace_id IS NULL AND p.mode='mixed'
            AND j.type='object' AND (json_type(j.value,'$.error')='null' OR json_type(j.value,'$.creditDenied')='true')
        ) SELECT
          (SELECT denied FROM recent WHERE provider='astra' ORDER BY at DESC,seq DESC,n DESC LIMIT 1) AS no_astra,
          (SELECT denied FROM recent WHERE provider='deepseek' ORDER BY at DESC,seq DESC,n DESC LIMIT 1) AS no_deepseek,
          (SELECT p.provider FROM chat_deliveries d JOIN qq_task_models_v1 p
            ON p.task_id=d.source_task_id AND p.owner_openid=d.owner_openid AND p.epoch=d.epoch
            WHERE d.owner_openid=? AND d.epoch=? AND d.source_task_id<>? AND d.message_id<>''
            ORDER BY d.delivered_at DESC,d.rowid DESC LIMIT 1) AS last_speaker`)
          .bind(task.owner_openid,task.epoch,now-3600000,now,task.id,now-60000,now,
            task.owner_openid,task.epoch,task.id).first();
      }catch{
        // This hint is optional. The lease, account and mode checks below are not.
        console.log(JSON.stringify({code:'qq_recovery_hint_unavailable'}));
        return null;
      }
    })();
    [budget,last,refinedFrame]=await Promise.all([budgetPromise,outagePromise,classifyPromise]);
  }else refinedFrame=await classifyPromise;
  // Evidence selection or a retained local philosophy frame can yield
  // fresh advice without changing source. Re-assess the work in that case
  // too; preserve the same decision object used by the ephemeral readers.
  if(refinedFrame?.source==='deepseek_classifier'||refinedFrame?.decision){
    choice=assessRoute(c.modelMode,observation,refinedFrame);
  }else if(refinedFrame?.planner){
    choice={...local,turnFrame:refinedFrame};
  }
  // Decide the scope first. Suppressed lore must never send a public search or
  // touch the archive. Keep any verified rows for the speaker's one lookup.
  if(shelf)attachShelf(choice.turnFrame,shelf);
  const question=publicRead&&!f.allowLore&&describedQuestion(choice.turnFrame,rawTurnText);
  if(question){
    // No glossary hit. Use the actual question span, never history,
    // private memories, generated search terms or a web request.
    const page=await publicPage(c,question);
    const indirect=await semanticShelf(c,rawTurnText,null,page,question);
    // Public scope was already established before the lookup. An outage
    // cannot turn a question about a story into a private memory request.
    attachShelf(choice.turnFrame,indirect??{text:rawTurnText,kept:new Map()},true);
  }
  if(c.modelMode==='mixed'&&f.allowLore&&choice.turnFrame.allowLore
     &&!semanticEvidence(choice.turnFrame,rawTurnText))
    choice=await fillArchiveGap(c,task,ctx,choice,rawTurnText,catalogue);
  if(c.modelMode==='mixed'){
    choice=preferDialogueVoice(choice,c.env,hasImages&&!dialogueInputs(ctx.inputs),last?.last_speaker);
    choice=protectJudgment(local,choice);
    const judgmentTier=choice.turnFrame.judgmentTier??choice.tier;
    spentMicros=budget.micros;
    if(!budget.known)choice.budgetUnknown=true;
    if(choice.requested==='astra'){
      if(spentMicros>=HARD_CAP_MICROS){
        choice.requested='deepseek';
        choice.dynamicEffort=null;
        budgetLimited=true;
      }else if(spentMicros>=SOFT_CAP_MICROS){
        if(judgmentTier!=='S1'){
          choice.requested='deepseek';
          choice.dynamicEffort=null;
          budgetLimited=true;
        }else if(choice.dynamicEffort==='xhigh'){
          choice.dynamicEffort='high';
        }
      }else if(spentMicros>=TIER1_CAP_MICROS&&['S3','D'].includes(judgmentTier)){
        choice.requested='deepseek';
        choice.dynamicEffort=null;
        budgetLimited=true;
      }
    }
    if(last?.no_astra===1&&last.no_deepseek!==1){
      choice.requested='deepseek';
      choice.why='astra_outage';
    }else if(last?.no_deepseek===1&&last.no_astra!==1&&spentMicros<HARD_CAP_MICROS){
      choice.requested='astra';
      choice.why='recovery';
    }
  }
  const dialogue=c.modelMode==='mixed'&&choice.requested==='astra'&&!choice.plan.web&&dialogueInputs(ctx.inputs);
  const day=localDay(c.now());
  const reserve=choice.reserve;
  // Pre-reading is off unless explicitly forced by QQ_MIXED_READING=always.
  const read=dialogue&&!hasMedia&&choice.requested==='astra'&&choice.why!=='recovery'
    &&c.env.OPENAI_API_KEY&&c.env.OPENAI_API_KEY!==c.env.OPENAI_PUBLIC_API_KEY
    &&c.env.QQ_MIXED_READING==='always';
  // A superseded grant still occupies its daily slot. Its receipt is in
  // the preparing checkpoint, outside todayAstraMicros until settlement.
  // Permit just one extra Astra draft, on a strictly longer text prefix.
  const draftCap=choice.tier==='S1'?HARD_CAP_MICROS:choice.tier==='S2'?SOFT_CAP_MICROS:TIER1_CAP_MICROS;
  const allowance=dialogue&&!choice.budgetUnknown&&!budgetLimited
    &&c.env.OPENAI_API_KEY&&c.env.OPENAI_API_KEY!==c.env.OPENAI_PUBLIC_API_KEY
    ?Math.max(0,draftCap-spentMicros):0;
  const row=await c.db.prepare(`WITH allocation AS MATERIALIZED (
      SELECT CASE WHEN m.mode='deepseek' THEN 'deepseek' WHEN m.mode='astra' THEN 'astra'
        WHEN d.calls>0 AND (d.calls<>1 OR d.confirmed<>1 OR d.micros>=?) THEN 'joined'
        WHEN ?='astra' AND NOT EXISTS (
          SELECT 1 FROM qq_model_options_v2 o WHERE o.owner_openid=m.owner_openid AND
            ((o.mode<>'mixed' AND EXISTS (SELECT 1 FROM workspace_task_runs r WHERE r.task_id=m.task_id
              AND r.state='preparing' AND r.admitted=0
              AND json_type(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.revisedThrough')='integer'))
            OR (o.daily_limit IS NOT NULL AND (SELECT COUNT(*) FROM qq_task_models_v1 used WHERE used.owner_openid=o.owner_openid
              AND used.mode='mixed' AND used.chosen_day=? AND used.provider='astra')
              >=MAX(o.daily_limit-?,CASE WHEN o.daily_limit>=2 THEN 1 ELSE 0 END)))
        ) THEN CASE WHEN ?=1 AND NOT EXISTS(SELECT 1 FROM workspace_task_runs r WHERE r.task_id=m.task_id
          AND json_type(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.earlierDialogueAttempts') IS NOT NULL)
          THEN 'reading' ELSE 'astra' END ELSE 'deepseek' END AS stage
      FROM scope m CROSS JOIN drafts d),
    scope AS MATERIALIZED (
      SELECT task_id,owner_openid,epoch,mode FROM qq_task_models_v1 WHERE task_id=?),
    drafts AS MATERIALIZED (
      SELECT COUNT(*) AS calls,
        COUNT(CASE WHEN json_type(j.value,'$.error')='null'
          AND json_type(j.value,'$.charge.micros')='integer' AND json_extract(j.value,'$.charge.micros')>=0
          AND json_type(j.value,'$.through')='integer'
          AND json_extract(j.value,'$.through')=json_extract(r.snapshot_json,'$.revisedThrough')
          AND json_extract(r.snapshot_json,'$.revisedThrough') BETWEEN 1 AND w.accepted_cursor-1 THEN 1 END) AS confirmed,
        COALESCE(SUM(CASE WHEN json_type(j.value,'$.charge.micros')='integer'
          THEN MAX(0,json_extract(j.value,'$.charge.micros')) ELSE 0 END),0) AS micros
      FROM scope m CROSS JOIN workspace_task_runs r ON r.task_id=m.task_id AND r.epoch=m.epoch AND r.owner_openid=m.owner_openid
        JOIN tasks t ON t.id=m.task_id JOIN context_worksets w ON w.id=t.context_workset_id AND w.current_task_id=t.id
        JOIN json_each(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.earlierDialogueAttempts') j
      WHERE m.mode='mixed' AND r.state='preparing' AND r.admitted=0 AND r.workspace_id IS NULL
        AND json_type(CASE WHEN json_valid(r.snapshot_json) THEN r.snapshot_json END,'$.revisedThrough')='integer'
        AND j.type='object' AND json_extract(j.value,'$.provider')='astra')
    UPDATE qq_task_models_v1 AS m SET provider=COALESCE(provider,
      CASE WHEN (SELECT stage FROM allocation)='astra' THEN 'astra' ELSE 'deepseek' END),
      reason=COALESCE(reason,CASE (SELECT stage FROM allocation) WHEN 'reading' THEN 'reading' WHEN 'joined' THEN 'joined' ELSE ? END),chosen_day=COALESCE(chosen_day,?)
    WHERE task_id=? AND owner_openid=? AND epoch=? AND mode=?
      AND EXISTS(SELECT 1 FROM tasks t JOIN sessions s ON s.id=1 AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch
        JOIN context_worksets w ON w.id=t.context_workset_id AND w.current_task_id=t.id
        WHERE t.id=m.task_id AND t.owner_openid=m.owner_openid AND t.epoch=m.epoch AND t.active=1 AND s.halted=0
          AND t.cancel_requested=0 AND t.lease_token=? AND t.lease_until>? AND w.closed_at IS NULL AND w.accepted_cursor=?)
    RETURNING provider,reason,chosen_day,(SELECT micros FROM drafts) AS draft_micros,
      CASE WHEN provider='astra' THEN (SELECT effort FROM task_reasoning WHERE task_id=?) END AS pinned_effort`)
    .bind(allowance,choice.requested,day,reserve,Number(!!read),task.id,choice.why,day,task.id,task.owner_openid,task.epoch,c.modelMode,task.lease_token,c.now(),ctx.throughCursor,task.id).first();
  if(row?.draft_micros>0){
    spentMicros+=row.draft_micros;
    if(spentMicros>=draftCap)budgetLimited=true;
    if(spentMicros>=SOFT_CAP_MICROS&&choice.dynamicEffort==='xhigh')choice.dynamicEffort='high';
  }
  if(!row&&await c.db.prepare(`SELECT 1 FROM tasks t JOIN context_worksets w ON w.id=t.context_workset_id
      AND w.current_task_id=t.id AND w.owner_openid=t.owner_openid AND w.epoch=t.epoch
    WHERE t.id=? AND t.owner_openid=? AND t.epoch=? AND t.active=1 AND t.state IN ('queued','running') AND t.cancel_requested=0
      AND t.lease_token=? AND t.lease_until>? AND w.closed_at IS NULL AND w.accepted_cursor>?`)
    .bind(task.id,task.owner_openid,task.epoch,task.lease_token,c.now(),ctx.throughCursor).first())return null;
  if(!row)throw Object.assign(new Error('workspace_lease_lost'),{code:'workspace_lease_lost'});
  if(!openJudgment&&dialogue&&!hasMedia&&row.provider==='astra'&&eligibleFiction(rawTurnText,choice.turnFrame)&&!choice.plan.work&&!choice.plan.material&&!choice.plan.clarification)
    await weigh(c,choice.turnFrame);
  c.provider=row.provider;
  const reader=c.modelMode==='mixed'&&row.provider==='deepseek'&&row.reason==='reading';
  const allocation=c.modelMode!=='mixed'?'explicit'
    :['astra_outage','recovery','credit_astra','credit_deepseek','astra_fallback','empty_handoff','joined','reading'].includes(row.reason)?row.reason
    :choice.budgetUnknown?'unavailable':budgetLimited&&row.provider==='deepseek'?'cost'
    :row.provider!==choice.requested?(row.provider==='deepseek'?'quota':'pinned')
    :choice.plan.web||choice.plan.material||hasMedia&&choice.plan.work?'specialist':'dialogue';
  if(parallel&&allocation==='dialogue'&&row.provider==='astra'&&!budgetLimited&&!choice.budgetUnknown
    &&last&&last.no_deepseek!==1&&last.no_astra!==1&&!row.draft_micros&&spentMicros<TIER1_CAP_MICROS
    &&!choice.plan.work&&!choice.plan.clarification&&eligibleFiction(rawTurnText,choice.turnFrame))
    approveReadings(c,task,choice.turnFrame,rawTurnText);
  return {...choice,allocation,provider:row.provider,reason:row.reason,pinnedEffort:row.pinned_effort,reader,spentMicros,
    limited:budgetLimited||(!reader&&c.modelMode==='mixed'&&row.provider==='deepseek'&&choice.requested==='astra'
      &&!['joined','credit_astra','astra_fallback'].includes(row.reason))};
}

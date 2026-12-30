// A present-tense interpretation can be wrong. These observations are local
// to a turn and are never indexed as things either participant actually did.
const cost=/你.{0,10}(?:付出.{0,10}代价|吃了.{0,6}苦|到底有多疼|为.{1,6}(?:受了|牺牲|损失|放弃)|自己.{0,6}(?:难受|委屈)|舍得吗|害怕吗|怕不怕|不害怕吗|不疼吗|其实.{0,6}(?:很怕|舍不得|很期待|很在意|在乎))|你.{0,6}(?:还要|打算|别再|就别)?(?:瞒我|装没事|逞强|嘴硬)|(?:心疼|真担心)你/u;
// A plural pronoun on its own carries no request for a helper. Distinguish
// an offered contribution or a shared challenge from lunch or a date.
const partnership=/(?:有我(?:帮忙|加入|出手|在场)|我.{0,6}(?:帮你|加入|参加|出手|参赛|上阵|搭把手|配合|帮忙|出力|入伙)|算上我)/u;
const outcome=/能|有戏|来得及|成功|把握|有希望|可以|没问题|行吗|会赢|赢得了|办得到|赶得上|赶得及|胜算/u;
const together=/(?:咱俩|咱们|我们|我跟你|我和你).{0,22}(?:赢|取胜|胜算|赶得上|来得及|赶得及|冲进|打败|战胜|做得完|成功|过关|赶完|夺冠|翻盘|拿下|来得及)/u;
const social=/做朋友|在一起吗|谈恋爱|交往|表白|约会|当.{0,4}[男女]朋友|喜欢[你我]|爱[你我]/u;
const enlist=line=>!social.test(line)&&!/(?:不|没|拒绝|不打算|不想|不愿意|别拉我|不是要)(?:再)?(?:帮|加入|出手|参加|入伙|配合)|拒绝|不愿意|别拉我|我没答应/u.test(line)
  &&(partnership.test(line)&&outcome.test(line) || together.test(line)&&/[?？]|能|还可以|可不可以|要不要|真的|有希望/u.test(line));
const craft=/(?:为什么|为啥|干嘛|怎么|选谁|怎么会|凭什么|怎么选).{0,16}(?:主角|配角|反派|主人公|视角|分镜|结局|开头|第一格|最后一格|封面|这(?:一)?页|角色出场)|(?:读者|看漫画的|观众).{0,12}(?:在意|喜欢|想看|想看的|受欢迎|看得懂|能看懂|看出|不买账|认得出|共鸣)|(?:画|写|改|删|选).{0,8}(?:一格|一页|主角|分镜|配角|封面|旁白|视角|结尾|伏笔|开场).{0,12}(?:好吗|为什么|考虑|用意|怎么样|合适|好看)/u;
const infer=/(?:这|那|到底|究竟).{0,5}(?:意味着|说明了|能说明|能证明|代表着|代表了)什么|(?:这|那|难道|所以|是不是).{0,7}(?:就|已经|足以|一定|真能|能|肯定)(?:说明|证明|意味着|代表)|有没有别的(?:可能|解释)|还有.{0,5}(?:哪种|哪些|什么)(?:可能|解释)|(?:线索|现象|征兆|迹象).{0,6}(?:说明|证明|怎么看|怎么解释)/u;
const placedTrust=/(?:我|大家|我们).{0,18}(?:相信|信任|信)你.{0,10}(?:有.{0,6}(?:理由|打算|道理|深意|原因)|不会.{0,6}(?:辜负|丢下|抛下)|心里有数|能办到|能做到|一定行)|(?:我|我们|大家).{0,10}(?:就靠你了|只好靠你了|指望你了|全指望你|可就看你的了|就拜托你了|把希望寄托在你)/u;
const entrusted=line=>placedTrust.test(line)&&!/[?？]|不信|不再|不敢|不相信|没法|不能|从来没|凭什么|也许|未必|信不信|听说|谁信|我怀疑|说过|以前|本来|原以为|以为|当初/u.test(line);
const dismiss=/(?:我|自己|输家|败者|落败|败军之将|手下败将|输了的人|失败者|反派|配角|丑角).{0,18}(?:不配|不值得|没资格|不该再|碍事|扫兴|不必.{0,5}管我|不用管我|打扰|有什么资格|别管我|没我的事|没有我的位置)|(?:我输了|我输啦|我失败了).{0,12}(?:该走|先走|退场|不去了|不参加|别叫我)/u;
const artist=/(?:你|老师|作者|当初|最初).{0,12}(?:为什么|为啥|怎么会|怎么会想到|怎么想到|怎么想起|干嘛|怎么选).{0,15}(?:取材|画|连载|题材|主题|主角|笔名|漫画|题目|写这|写那)|(?:你|老师|漫画).{0,12}(?:作品|连载|漫画|销量|稿费|版税|收入|出道|灵感).{0,8}(?:哪里|怎么样|怎么|多少|为什么|哪儿|够不够|赚了|自由)/u;
const negotiate=/(?:你|咱俩|咱们|我们|给我|给你|五五|三七|四六|六四|七三).{0,12}(?:分成|分账|怎么分|几成|对半|一人一半|讨价还价|开价|抽成|太贵|便宜一点|便宜点)|(?:稿费|版税|报酬|利润|酬劳|奖金|好处).{0,12}(?:怎么分|归谁|对半|各半|给谁|全归|分我|分你|商量|开多少)/u;
const challenged=/(?:你|老师).{0,16}(?:未经|没[经问]|没[有跟]|没[获得]|擅自|偷偷|瞒着|私自|盗用|拿走|藏在|偷偷藏|舍不得|居然会|这么容易|真在意).{0,20}(?:许可|允许|同意|授权|就用|拿|删|看|动|签|信|上当|骗|紧张|喜欢|期待)|(?:我|我们).{0,10}(?:可都|已经|早就|刚才就|全都|一下就|一下子就|刚刚)?(?:看穿你|发现你|听到了|看见了|看到了).{0,9}(?:偷偷|藏|脸红|紧张|舍不得)|被我(?:发现|抓到|看穿|猜中|说中|逮住)(?:了|吧)/u;
const pushback=/(?:你|你们).{0,14}(?:有.{0,4}立场|哪有.{0,4}资格|哪来的底气|冒名顶替|凭什么.{0,5}(?:拒绝|拿|要|让)|凭什么是你|真能做主|不怕.{0,8}拆穿|有什么本事)/u;
const highRisk=/保证.{0,6}(?:收益|安全|一定|无损|不出事)|手术|用药|借贷|投资|转账|医疗|病危|死活|救命|受伤|事故|安全|危险|报警|救援|紧急|密码|合同|授权|发给.{0,8}(?:同事|客户)|实际执行/u;
const literal=/^(?:帮我|转发|搜索|查询|照做|你能帮我查)|(?:翻译|逐字|原文|改写|代写|什么意思|怎么读|字面意思|解释一下)/u;

// Stop at what the utterance supports. "He is inviting a decision" is
// different from "he agreed", as is his guess about her costs from her own.
export function immediate(line) {
  if(!line || literal.test(line) || highRisk.test(line))return null;
  if(challenged.test(line))return 'caught';
  if(craft.test(line))return 'craft';
  if(infer.test(line))return 'inference';
  if(entrusted(line))return 'entrusted';
  if(enlist(line))return 'enlist';
  if(cost.test(line))return 'exposed';
  if(dismiss.test(line))return 'excluded';
  if(artist.test(line))return 'livelihood';
  if(negotiate.test(line))return 'negotiation';
  if(pushback.test(line))return 'standing';
  return null;
}
const readings={
  craft:{stakes:['creation','recognition','curiosity'],trade:['clarity','share'],question:'audience'},
  inference:{stakes:['curiosity','surprise'],trade:['clarity','certainty'],question:'interpretation'},
  entrusted:{stakes:['initiative','closeness'],trade:['expectation','agency','clarity'],question:'responsibility'},
  caught:{stakes:['surprise','dignity'],trade:['clarity','certainty'],question:'surprised'},
  enlist:{stakes:['initiative','closeness'],trade:['certainty','share','care'],question:'participation'},
  exposed:{stakes:['dignity','closeness'],trade:['clarity','care'],question:'disclosure'},
  excluded:{stakes:['initiative','recognition'],trade:['agency','care'],question:'belonging'},
  livelihood:{stakes:['creation','recognition','gain'],trade:['dignity'],question:'craft'},
  negotiation:{stakes:['gain','initiative'],trade:['fairness','friction','share'],question:'terms'},
  standing:{stakes:['initiative','dignity','surprise'],trade:['agency','share'],question:'leverage'}
};
export function pressuresFor(kind){
  const entry=Object.hasOwn(readings,kind)?readings[kind]:null;
  return entry?{motives:[...entry.stakes],consider:[...entry.trade],question:entry.question}:
    {motives:[],consider:[],question:null};
}
export const presentFocus=key=>Object.hasOwn(readings,key);

// A "no" belongs to one request. Relevance is separate from whether that
// specific refusal still stands. An unrelated topic never lifts a boundary.
const domains={
  romance:/谈恋爱|在一起(?:了|吗|吧|呢|呀)?(?=[？！。，,!? ]|$)|交往|告白|表白|做朋友|处对象|男女朋友|男朋友|女朋友|情侣/u,
  affection:/(?:我喜欢你|你喜欢我|我爱你|你爱我|喜欢过我|喜欢过你|动心)(?:了|的|吗|吧|呢|呀|啊)?(?=[？！。，,!? ]|$)/u,
  trust:/信任|信我|信你|相信我|相信你|放心把|放心让/u,
  cooperate:/搭档|合[作画]|帮忙|帮你|帮我|帮着|分工|一起(?:画|做|去|写|完成|准备|交)|赶稿|投稿|画稿|截稿|审稿|排练|一起去|项目|合伙|工作|稿费|合写|参赛|入伙/u,
  privacy:/保密|私信|聊天记录|转发|发出去|传出去|外传|看信|给别人看/u,
  invitation:/约饭|一起吃|出去吃|去玩|电影|请你吃|吃饭|见面|一起玩|一起看/u
};
const refusalTerms=/拒绝|不愿意|不答应|不同意|不能接受|不接受|不喜欢|不想|只想做朋友|不会帮|别再逼|别再劝/u;
export const domainsOf=line=>Object.keys(domains).filter(k=>domains[k].test(line));

export function relevantBoundary(request,reply,other) {
  if(!request.length)return true;
  const clauses=reply.split(/[，。！？,!?\n]/u).filter(t=>refusalTerms.test(t));
  let applies=clauses.flatMap(domainsOf);
  if(!applies.length)applies=domainsOf(reply);
  if(!applies.length)applies=domainsOf(other);
  return !applies.length || applies.some(k=>request.includes(k));
}

// Match the whole original utterance. A request, quotation or question about
// these words must still reach the classifier.
import {intentScript} from './qq-speech.mjs';
const optOut = /^请?你?(?:这(?:一)?条(?:消息)?[，, ]*)?先?(?:别|不要|不用|不必|无需|不需要)回(?:复)?我?(?:这(?:一)?条(?:消息)?)?了?(?:[，, ]*我?还没[说发讲]完)?[。！!.]*$/u;
// Two compatible clauses can form one request to hold the floor.
// Match both parts in full. No capture of dialogue from a quote or of
// unrelated content just because the first clause asked for silence.
const holdFloor=/^(?:请你?|你)?(?:这(?:一)?条(?:消息)?[，, ]*)?先?(?:别|不要|不必|不用|无需|不需要)(?:回复?我?|说话|插话|插嘴|打断我)了?[，,。！!；; ]+(?:(?:先?[等听]我(?:把话)?[发说讲]完了?)(?:[，, ]*你?再(?:回复?我?|说))?|我还没[发说讲]完|下一?条(?:消息)?你?再回复?我?)[啊吧]?[。！!.]*$/u;
const afterFinish=/^(?:请你?|你)?先?等我(?:把话)?[说发讲]完了?[，, ]*你?再回复?我?[吧啊]?[。！!.]*$/u;
const justListen = /^请?你?先?(?:别|不要)(?:说话|插嘴|出声|打断我)[，, ]*(?:先)?(?:听|等)我(?:把话)?[说讲]完[。！!.]*$/u;
// A complete request for silence has no object after the speech verb.
// In particular, do not suppress a question or an objection to *how* she spoke.
const silence=/^(?:请你?|你)?先?(?:什么都|啥都)?(?:别|不要|不用|不必)(?:再|继续|跟我|和我|对我)?(?:说话|讲话|开口|插嘴|出声|打断我|吭声|(?:说|讲)(?:一句话)?|回话)了?[。！!.]*$/u;
const unfinished = /^(?:我(?:要|会)?分(?:几|两|三|多)条发(?:给你)?|我想说的是|我还没[说发讲]完|(?:哎|诶|欸|那个|话说|其实|老实说|说真的|讲真|对了|顺便说|先说个事|先说一下|跟你说(?:个事)?|和你说(?:个事)?|问你(?:个事|一下)?|有个(?:问题|事)|你听我说|虚照)[，,。！!…~～：:\s]*)$/u;
const commandAlias = /^(?:\/|记忆|会话记忆|导出记忆|忘掉记忆|删除记忆|技能|回复耗时|最近花费|新对话|开始新对话|停止|停止回复|帮助|使用帮助|继续|继续阅读|关闭联网|开启联网|自动模式|恢复自动|智能对话|文件处理|代码计算)/u;
const standaloneShort = /^(?:在吗|在不在|人呢|现在呢|干嘛呢|在干嘛|忙吗|忙不忙|早|早安|晚安|你好|哈喽|嗨|好的|好|好呀|好滴|行|行吧|可以|嗯+|哦+|收到|明白|了解|知道了|谢谢|多谢|哈哈+|笑死|拜拜|再见|晚安呀)[！!。~～…\s]*$/u;
const trailingPunct = /(?:[，,、：:；;—]|…|\.{2,})$/u;
const completeQuestion = /(?:是谁|叫什么|是什么|干什么|做什么|说什么|聊什么|为什么|为啥|怎么(?:办|样|了|回事|看|想|说|选|算)?|哪[里儿个些位边样]|多少|几[点个条次天]|对不对|是不是|好不好|行不行|能不能|可不可以|有没有|算不算|会(?:不会)?)/u;
const bareDanglingLead = /^(?:所以(?:说|呢)?|然后(?:呢)?|但是|不过|可是|其实|而且|再说|另外|还有(?:就是)?|就是(?:说)?|那(?:个|么)?|因为|如果(?:说)?|假如|要是|虽然|尽管|毕竟|总之|换句话说|也就是说|我想(?:说的?|问的?)是?|我要说的是?|问题是|重点是|关键是|先听我说|等(?:一?下|会儿?|等)|我还没[说发讲]完|还没打完)[，,、：:；;—…\s]*$/u;
const trailingOpen = /(?:[，,、：:；;—]|…|\.{2,}|(?:但是|不过|然后|而且|因为|所以|如果|假如|要是|就是|只是|结果|没想到))$/u;
const stopOne = /^(?:算了[，, ]*)?(?:(?:这条|这个任务|这件事)?(?:不用做了|别做了)|取消(?:这条|这个任务|这件事)|停止(?:回复)?)[。！!.]*$/u;
const requestResult = /^(?:请)?(?:把)?(?:这条的?)?结果(?:再发|重发)(?:我)?(?:一遍|一次|一下)[。！!.]*$/u;

export function noPrivateReply(text){
  if(typeof text!=='string'||text.length>120)return false;
  const t=intentScript(text.trim()).replace(/^我还没[说发讲]完[，, ]+/u,'');
  return optOut.test(t)||holdFloor.test(t)||afterFinish.test(t)||justListen.test(t)||silence.test(t);
}
export function isPrivateOpener(text) {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (!t || t.length > 60 || commandAlias.test(t) || standaloneShort.test(t)) return false;
  if (/[?？]/u.test(t)) return false;
  if (t.length >= 4 && /(?:吗|么|呢|吧|呗|否)[。！!~～…]*$/u.test(t)) return false;
  if (!trailingPunct.test(t) && completeQuestion.test(t)) return false;
  if (unfinished.test(t) || bareDanglingLead.test(t) || trailingOpen.test(t)) return true;
  const len = Array.from(t).length;
  return len >= 2 && len <= 10 && !/[。！？!?~～\n]/u.test(t);
}
export function isDanglingOpener(text) {
  if (!isPrivateOpener(text)) return false;
  const t = text.trim();
  return bareDanglingLead.test(t) || unfinished.test(t) || trailingPunct.test(t);
}

// A local stop may affect only the immediately preceding undelivered
// input. Reject quotations, examples, negation and questions. A correction
// ("说错了，是周六") still needs the original question.
export function withdrawsPrevious(text){
  if(typeof text!=='string'||text.length>180||/[“”「」『』"'‘’《》？?]|(?:吗|么|呢)(?:[，,。！!\s]|$)/u.test(text))return false;
  const direct=text.trim().replace(/^(?:对不起|抱歉|不好意思|哎呀|哎|啊)[啊啦哈呀]?[，,。！!\s]*/u,'');
  const first=direct.split(/[，,。！!；;\n]/u)[0].trim();
  if(!first||first.length>42)return false;
  const obj=/(?:上|前|那)一?[条句段](?:话|消息)?|(?:刚才|刚刚|上面|前面)(?:我?[讲说发]的)?(?:那?[条句段])?(?:话|消息)?/u;
  if(/^(?:请你?|你)?先?(?:别|不要|不用)(?:再)?(?:看|回|读|理|记|管|转发)(?:我)?(?:上|前)(?:一|面那)?[条句段](?:话|消息)?[了啦吧啊]?$/u.test(first))return true;
  const undo=/(?:发错(?:了人|人|窗口|地方|消息|了)?|发串了|当我没说|撤回|收回)/u;
  if(!undo.test(first))return false;
  if(/^收回[吧了啊]*$/u.test(first))return false;
  const rest=first.replace(undo,'').replace(obj,'');
  return !rest.replace(/不小心|刚才|刚刚|请你|已经|[请我把将就先给想刚一下了啊呀啦吧哈哦\s]/gu,'');
}

// "停止" and /cancel without a quote retain their documented all-jobs meaning.
export function privateTaskControl(text, command, quoted) {
  if (command === '/cancel') return quoted ? 'stop' : null;
  if (stopOne.test(text)) return 'stop';
  if (quoted && command === '/status') return 'status';
  if (quoted && command === '继续') return 'continue';
  if (quoted && (/^\/result(?:\s|$)/.test(command) || requestResult.test(text))) return 'result';
  return null;
}

export const PRIVATE_OPENER_MS = 2500;
export const PRIVATE_DANGLING_MS = 5500;
export function privateOpenerWindowMs(text) {
  if (!isPrivateOpener(text)) return 0;
  return isDanglingOpener(text) ? PRIVATE_DANGLING_MS : PRIVATE_OPENER_MS;
}
export function privateOpenerDelay(text, receivedAt, now) {
  const win = privateOpenerWindowMs(text);
  if (!win) return 0;
  return Math.max(0, Math.ceil((Math.min(receivedAt, now) + win - now) / 1000));
}

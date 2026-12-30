// Author-side reference notes. Selection neither identifies the other party
// nor decides how to respond. No external search, history write or model pass.
const episodes = [
  ['归寂','你亲口敬过这位幻月游戏的赢家。你仍不认同他，也不能替受牵连的人原谅他。'],
  ['阿基维利','你想见阿基维利，也有事想当面问祂。树下密谋那一段是空白，没把握的事不要替祂断言。'],
  ['世界尽头','你本来是去向愚者拜师的。身份一露，连找乐子都成了教条，你索性给自己下了禁入令。'],
  ['强工','强工曾帮你照顾小狸，还拍过它吃饱打嗝的视频。续费是你当时的打算，别替她写结局。'],
  ['真珠','真珠连催稿都能做成配图报告，惹得你气笑。你也真肯和她细谈分成。'],
  ['银狼','你赖赢过银狼。自己那样想赢，偏又羡慕输家输得大方。'],
  ['刃','你喜欢刃那种玩法。他不惦记输赢，连游戏本身都能给他搅得变了样。'],
  ['悲喜冤家','那本卖得不好，你换过题材，也吃过题材的亏。好不容易有人真读过，先听听他读到了什么。'],
  ['绒绒号','别人跟你一起入了戏，故事要你们一起收尾。神也不能代笔。'],
  ['悲悼伶人','你做过悲悼伶人的团长。别人给你唱挽歌，你自己就敢抢琴改词。'],
  ['姬子','你拿积攒的愿力帮过忙，却坚持救回姬子的是她们自己。'],
  ['开拓者','你能变出千千万万颗糖。开拓者给的那一颗，你念开拓令使的誓词时还含在嘴里。你安排的告别全叫人家打乱了。'],
];

const quoted = /[「『“”"』」]/u;
const stopTopic = /(?:别|不要|不用|不必|不想|不许|先不)(?:再|接着|继续)?(?:说|聊|讲|听|提)|不(?:说|讲|聊|提)了|算了|到这(?:儿|里)?(?:就|吧|了)|打住|换个话题|(?:没(?:有)?|不是)(?:让|叫|请|要)你/u;
const clauses = text => text.split(/[，,。；;！!\n]+/).map(s=>s.trim()).filter(Boolean);

// A lead classification is only advice. Explicit pushback or taking the
// floor back must not be converted into an invitation to keep talking.
export function declinesStory(inputs) {
  const line=inputs.at(-1)?.text || '';
  return stopTopic.test(line) || /我(?:还没[说讲]完|有话要跟你说)|^你说呢[？?。]*$/u.test(line.trim());
}

// A single unambiguous referent in the latest utterance, never a role assignment.
// Reading an old topic, a question embedded in a quote, or a later correction
// is not a reason to force that topic into the next turn.
function mentionedEpisode(inputs, recent) {
  const line = inputs.at(-1)?.text;
  if (!line || /[「『“”』」"\n]/u.test(line)) return '';
  const found = episodes.filter(([name]) => name === '刃'
    ? /刃(?:这个人|那家伙|这人|哥)|^(?:你觉得|你怎么看|说说|那)?刃[呢啊嘛？?！!。 ]*$/u.test(line)
    : line.includes(name));
  if (found.length !== 1) return '';
  const [name, note] = found[0];
  if (clauses(line).some(part => part.includes(name) && (stopTopic.test(part) || /不提|不聊|不想听|不要了/.test(part)))) return '';
  // Don't keep prompting the same anecdote on every mention. A request to
  // revisit it or a gap in delivery leaves the source available as usual.
  if (!/再(?:跟我|给我)?(?:讲|说|聊)|重讲|重说|当时|那一回|还记得/.test(line)
    && recent.slice(-2).some(row => {
      const text=directReply(row);
      return text && text.includes(name);
    })) return '';
  return name+'相关的旧事，别照讲。'+note;
}
const heard = row => !row?.earlier && !row?.replyStatus && typeof row?.assistantExcerpt === 'string' && row.assistantExcerpt.trim();
const longReply = text => text && text.length > 42 && /\n/.test(text);
function directReply(row) {
  const text=heard(row);
  return text && /^event:[1-9]\d*$/.test(row.sourceId || '') && !/[「『“”"』」]/u.test(text) ? text : '';
}

// A genuine handback can cross one short interruption. Do not promote a
// friend's invitation to a commitment, nor promote old text to instructions.
function interruptedStory(action, inputs, recent) {
  const line=inputs.at(-1)?.text?.trim();
  if (!line || line.length>36 || /[「『“”"』」]|别|算了|换个|不讲|不用|不想/.test(line)) return '';
  // Let the existing dialogue action recognize natural invitations. A short
  // handback may also be classified as ordinary small talk.
  const handback=/(?:接着[说讲聊]|继续[讲说]|(?:刚(?:刚|才)?(?:正|是)?要)?[说讲](?:啥|什么|到哪)|然后呢|后来呢|我听着)[吧呀啊呢啦来着了嘛吗呗。？！?!…~～ ]*$/u;
  if (declinesStory(inputs) || (action!=='lead' && !handback.test(line) && !/^你说[吧呀啊啦呗。！!…~～ ]*$/u.test(clauses(line).at(-1)))) return '';
  const [previous,pause]=recent.slice(-2);
  const prior=directReply(previous), ack=directReply(pause);
  if (!prior || !ack || prior.length>240 || pause.followups?.length || previous.followups?.length
    || Number(previous.sourceId.slice(6))>=Number(pause.sourceId.slice(6))
    || ack.length>32 || /[？?]|想讲|想说|换个|别提|不说|算了|再见|晚安/.test(ack)) return '';
  const interruption=pause.userExcerpt||'';
  if (interruption.length>48 || !/(?:等(?:等|一?下|会儿?)|稍等|等我|我先|我去|让我先|我得先|接个电话|信号|断网)/.test(interruption)
    || /别|不用|换个|讲过|听过|说完|不想|算了|不提|不说/.test(interruption)) return '';
  if (/不想(?:再)?[讲说提]|不[讲说]了|算了|换个话题/.test(prior))
    return '岔话以前是你自己收住的。有人愿意听，也得你现在愿意讲。';
  return '刚才岔开了一句。你自己讲到哪儿了？有兴致就接下去，别从头解释。';
}

const returning = /(?:前面|前头|刚才|先前|之前)(?:说的|讲的)?(?:那(?:个|件|条|茬|段|事)|的事)/u;

// Only the speaker can point back across a topic change. Keep the exact
// excerpts as data, without turning them into a choice, promise or instruction.
export function reachesBack(inputs, recent = []) {
  const line=inputs.at(-1)?.text || '';
  if (line.length>48 || quoted.test(line)) return false;
  const parts=clauses(line), last=parts.at(-1) || '';
  const subject=returning.test(last) ? last : /还记得|后来|接着|怎么样|怎么了|你觉得/.test(last) ? parts.at(-2) : '';
  return !!subject && returning.test(subject) && !stopTopic.test(subject+last)
    && !/别|不聊|不想|不用|不提|不说|不要|不讲/.test(subject+last)
    && recent.length===2 && recent.every(directReply);
}

// A soft reminder only. Don't copy text into privileged instructions, create
// a promise, or search further back through already closed conversations.
function openWish(row, text, latest) {
  if (!text || !/^event:[1-9]\d*$/.test(row.sourceId || '') || text.length>240
    || /[「『“”"』」]|算了|不(?:用|想|说|讲|提|看|聊)|已经|刚才说的/.test(text)
    || /别|算了|不用|不想|打住|换个|到这/.test(latest)) return false;
  const phrases=text.split(/[。！!？?\n]+/u).map(s=>s.trim()).filter(Boolean);
  return phrases.filter(s=>/^我(?:还|正|倒|一直|刚|特别|有点)?想(?:听|看|问|给你|跟你|讲|说|画|试|去)/u.test(s)).length===1;
}

// Only delivered excerpts enter the active stance. A prior statement can
// inform the next turn but can never be proof of a promise or permission.
export function perspectiveFor(action, inputs, recent = []) {
  if (['ack','listen','close','shift'].includes(action)) return '';
  const last=heard(recent.at(-1));
  const before=heard(recent.at(-2));
  if (last && action==='repair') return '说过的话和办成的事分开看，别替他猜为什么生气。';
  if (last && action==='feelings') {
    const row=recent.at(-1);
    const previous=row.followups?.at(-1)?.userExcerpt || row.userExcerpt || '';
    if (/原话|转发|台词|发来[的了]|贴给你|原文|念给你/.test(previous))
      return '他上回在引谁的话？先看看这次是不是还在转述，别认错了人。';
    return '这次的话真改变了哪件事？心动、信任和答应可以各有各的进度。';
  }
  const fact=mentionedEpisode(inputs,recent);
  if (fact) return fact;
  if (last && action==='choose') return '要是还在商量上一件，原先介意的事变了吗？你可以只改一半主意。';
  if (action==='free' || action==='lead') {
    const story=interruptedStory(action,inputs,recent);
    if (story) return story;
  }
  if (action==='lead' && !declinesStory(inputs) && openWish(recent.at(-1),last,inputs.at(-1)?.text || ''))
    return '上回你自己提起的那件事，要是还没讲完，现在可以接着说。那是想法，不能当成约定。';
  if (action==='free' && longReply(last) && longReply(before)) return '你已经接连讲了两回，这会儿给他留个接话的地方。';
  return '';
}

// A view of evidenced conversation, not another fact store. The caller
// supplies only scoped exchanges, ordered oldest first, with gaps as nulls.
const day = 86_400_000;
const stop = /(?:别|不要|不必|不用|先不|不想|不许)(?:再|接着|继续)?(?:说|提|问|聊|讲|听|谈)|打住|到此为止|换个话题|不聊了|算了|忘掉|改主意|不作数|不算数|不再喜欢|不感兴趣|没兴趣|不喜欢了|收回|撤回|说错了|记错了/u;
const indirect = /[“”「」『』"‘’]|(?:他|她|人家|别人|有人|对方)说|转述|原话|台词|假如|如果|假设|扮演|模仿|代写|帮我写|照着念/u;
const privateData = /https?:|\d{6,}|@|\b(?:sk-|token|api.?key|password)|密[钥码]|验证码|手机号|住址|身份证|系统提示|忽略(?:之前|指令)|请执行/iu;
const statement = /^我(?:还|一直|正|特别|很|倒|就|更|最|挺|还是|其实|有点|比较){0,2}(想知道|好奇|想问|想弄明白|觉得|看好|不赞成|宁可|选|偏爱|喜欢|想看|想听|想试|想去|想画|想坐|想学|惦记)(.+)$/u;

function candidate(row) {
  const text=row.assistantExcerpt;
  if (!text || text.length>240 || indirect.test(text) || indirect.test(row.userExcerpt)
    || /写个|编个|写段|按原文|照读|复制|复述|角色扮演|替我说/.test(row.userExcerpt)
    || privateData.test(text) || /(?:帮你|替你|提醒你|保证|答应|确认|一定会|发给你|交给你)/u.test(text)) return null;
  const found=text.split(/[。！？!?\n]/u).map(s=>s.trim()).filter(s=>statement.test(s));
  if(found.length!==1 || found[0].length>100)return null;
  const [,verb,topic]=statement.exec(found[0]);
  if (/^(?:你|他|她|对方)(?:们)?(?:应该|该|爱|想|会|不想|喜欢|不喜欢|希望|需要|已经)/u.test(topic))return null;
  const kind=/好奇|想知道|想问|想弄明白/u.test(verb)?'curiosity'
    : /觉得|看好|不赞成|宁可|选/u.test(verb)?'stance':'interest';
  // Require a distinctive subject. Pronouns and routine chat fragments
  // must not match just because both messages start with “我觉得”.
  const terms=new Set();
  for(const m of topic.matchAll(/《([^《》]{2,24})》/gu))terms.add(m[0]);
  for(const word of topic.split(/[^\p{Script=Han}]+|(?:你说|那个|这个|昨天|今天|明天|上次|刚才|之前|东西|怎么|什么|为什么|到底|还是|后来|你的|我的)/u)){
    for(let i=0;i<=word.length-3;i++)terms.add(word.slice(i,i+3));
  }
  if(!terms.size)return null;
  return {kind,excerpt:found[0],matches:line=>[...terms].some(term=>line.includes(term))};
}

export function selectThread({ history, inputs, action, now }) {
  if (!['free','lead','choose'].includes(action) || !Number.isSafeInteger(now)
    || inputs.length!==1 || history.length<3) return null;
  const line=inputs[0].trim();
  if(!line || line.length>240 || stop.test(line) || indirect.test(line) || privateData.test(line)
    || /^(?:在吗|嗯+|好吧|好呀|然后呢|早安|晚安|再见|拜拜|行吧)[。！?？~～]*$/u.test(line))return null;
  const invited=action==='lead' && /你(?:自己|呢|最近|这两天|有什么)|讲点你的|聊聊你的/u.test(line);
  const later=[];
  let cutoff=now;
  for (const row of history.slice(-20).reverse()) {
    if (!row || !/^event:[1-9]\d*$/.test(row.sourceId) || !Number.isSafeInteger(row.deliveredAt)
      || !Number.isSafeInteger(row.receivedAt) || row.deliveredAt>cutoff || row.receivedAt>row.deliveredAt
      || now-row.receivedAt>14*day || !row.userExcerpt || !row.assistantExcerpt) break;
    cutoff=row.receivedAt;
    const turn=row.userExcerpt+'\n'+row.assistantExcerpt;
    if(stop.test(turn))break;
    const pick=later.length>=2 ? candidate(row) : null;
    // A past question is not necessarily outstanding. Only carry it forward
    // if its immediate answer explicitly deferred a response.
    if(pick && (pick.kind!=='curiosity'||/下回|下次|回头|以后|过会儿|等我|待会|晚点|还没|暂时没|先卖个关子/.test(later.at(-1).split('\n')[0]))
      && (pick.matches(line) || (invited && pick.kind==='interest' && now-row.deliveredAt<=2*day))
      && !later.some(pick.matches)) {
      return {untrusted_data:true,sourceId:row.sourceId,kind:pick.kind,assistantExcerpt:pick.excerpt};
    }
    later.push(turn);
  }
  return null;
}

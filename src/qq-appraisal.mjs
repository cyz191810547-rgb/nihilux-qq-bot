import { DAY, idOf, stop, safe, otherLabels, revisedConsent, facets, lasting, ephemeral,
  terms, matches, subjects, sameSubject } from './qq-self.mjs';
import {characterAt,canonFor} from './nihilux-core.mjs';
import {immediate,pressuresFor,domainsOf,relevantBoundary} from './qq-situation.mjs';
import {recallFor} from './qq-persona-memory.mjs';

const core=characterAt();
const hasCanon=(line,who)=>{
  const view=canonFor(who,line);
  return view.values.length || view.life.length || view.semantic.length;
};
const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const leave=/永别|告别|最后一面|再也见不到|分别之前|分别前|要分别|就此分开|最后一次见/u;
const danger=/遇险|正在出事|出事了|受伤|性命|生死|牺牲|回不来|有危险|失控/u;
const playful=/哈哈|开玩笑|逗你的|笑话|好笑|打赌|来一局|调侃|玩笑|恶作剧|拿.{0,6}开涮/u;
const actions = new Set(['free','choose','lead','care','close','feelings','repair']);
const noRecall = /^(?:嗯+|哦+|好[吧的呀]?|行吧|在吗|早安|晚安|再见|拜拜|回头见|睡了|先走了|不聊了)[。？！?!~～… ]*$/u;
const question = /怎么|愿意|要不要|想不想|可以吗|好不好|行不行|你选|你呢|你觉得|你说呢|你看呢|还要|需要|有没有|没(?:有)?别的事|那我就|怎么办|还是|什么条件|[?？]/u;
const again = /这(?:一)?(?:次|回)|下(?:一)?次|再(?:来|去|试|给|一起|交|信|做|合作|约)|还(?:肯|愿意|敢|能|会|信)|上次|约定|说好|答应|又要|搭档|合作|照旧|老规矩/u;
const closeTopic = /(?:再见|晚安|拜拜|回头见|别回|不用回|睡了|到这儿吧|下次再聊|先不聊|我要走了|我走了|走啦)[呀啊吧呢啦。！!~～… ]*$/u;
const relationship = /(?:喜欢我|我喜欢你|爱我|我爱你)(?:的|吗|么|吧|啊|呢|嘛)?(?=[，。？！,!?\n]|$)|表白|交往|告白|谈恋爱|(?:我们|咱们|跟你|和你|和我|跟我|想不想|算|愿意)(?:俩|就|算|真的|可以|已经|正式){0,3}在一起(?:了|吗|吧|啊|呢|嘛){0,2}(?=[，。？！,!?\n]|$)|做朋友|男朋友|女朋友|信任|依赖|心动|放心把|信我|我们(?:俩)?(?:算|是什么)/u;
const feeling = /生气|难过|高兴|开心|失望|原谅|还气|介意|放心|在意|没事了|算账|消气|还好吗|为什么|担心|和好|解释|道歉|对不起/u;
const grave = /永别|告别|最后一面|最后一次见|再也见不到|回不来|想活下去|牺牲|性命|生死|失控|强迫|替.{0,6}决定|不能拒绝|没有选择|自由意志|背叛|违约|失约|失信|瞒着|说谎/u;
const invite = /你(?:呢|自己|最近|有什么|在忙|刚才想)|讲点你的|聊聊你的|说你的|接着[说讲聊]|刚才那件|你那边|有事找我/u;
// Fast turns pay no state-building cost. A consequential turn can have no
// usable history. The current utterance stays in its own final user segment.
export function readingLevel(action,line,who=core) {
  if(!actions.has(action) || !safe(line) || stop.test(line))return 1;
  line=line.trim();
  if(noRecall.test(line)||/别回|不用回|不必回|不要回复|不想再聊/u.test(line))return 1;
  if(leave.test(line)||danger.test(line))return 3;
  if(closeTopic.test(line)||(action==='close'&&!question.test(line)))return 1;
  if(action==='feelings'||action==='repair'||grave.test(line)||relationship.test(line)||hasCanon(line,who))return 3;
  if(['choose','lead','care','close'].includes(action)||question.test(line)||again.test(line)
    || feeling.test(line)||invite.test(line)||immediate(line)||otherLabels(line).length)return 2;
  return 1;
}

const includesAny = (tags, values) => tags.some(t => values.includes(t));
const has = (tags, values) => tags.some(t => values.has(t));

const hasDispute = row => has(row.ownTags,lasting) || (row.ownTags.includes('trust') && /不|难|没/.test(row.own))
  || includesAny(row.theirTags,['refusal','account','apology','explanation','repair']);

// Later availability can supersede an earlier appointment. It cannot pay
// someone back, restore their sleep, or turn a refusal into an agreement.
function schedule(lines) {
  let latest;
  for (const line of lines) {
    if (/[？?]|(?:吗|么|呢)[。！! ]*$/u.test(line)) continue;
    for (const part of line.split(/[，。！？,!?\n]/u)) {
      if (/可能|听说|好像|要是|以为|不知道|说不定|未必/.test(part)) continue;
      if (/没(?:有)?(?:推迟|延期|取消|改期|延后|空)|延期(?:通知)?取消|照常|照旧|仍[要得]|还[要得]|来不及|没时间|抽不出空/.test(part)) latest='busy';
      else if (/(?:有空了|腾出.{0,5}时间|不用去了|不考了|不用(?:早起|上班|值班|赶车))|(?:考试|早班|夜班|会议|排练|行程|车次).{0,8}(?:延期|推迟|取消|延后)/.test(part)) latest='free';
      else if (/值班|考试|早起|上班|夜班|加班|赶车|有事|得去/.test(part)) latest='busy';
    }
  }
  return latest;
}

export function assess(person,action,inputs,level) {
  const {past:state,core}=person;
  const line = inputs.at(-1).trim();
  const current=immediate(line);
  const reading=pressuresFor(current);
  const subject = subjects(line);
  const request=domainsOf(line);
  const evidence = state.episodes.filter(e=>sameSubject(e.subject,subject)!==false).map(e=>{
    // Only the view for this turn is narrowed. The underlying refusal remains
    // available if that original request is raised again.
    const theirs=e.theirTags.includes('refusal') &&
      (revisedConsent(line,e.user)||!relevantBoundary(request,e.user,e.own));
    const mine=e.ownTags.includes('boundary')&&!relevantBoundary(request,e.own,e.user);
    if(!theirs&&!mine)return e;
    const pertinent=e.ownTags.some(k=>request.includes(k)||['upset','unresolved','worry','affection','trust'].includes(k));
    return {...e,ownTags:mine?(pertinent?e.ownTags.filter(k=>k!=='boundary'):[]):e.ownTags,
      theirTags:theirs?e.theirTags.filter(k=>k!=='refusal'):e.theirTags};
  });
  const hasGoal = row=>state.goals.some(goal=>goal.sourceId===row.sourceId);
  const words = terms(line), ask = question.test(line), repeated = again.test(line);
  const close = action === 'close';
  const interested = action === 'lead' && invite.test(line);
  const personalQuestion = action === 'feelings' || relationship.test(line);
  const concern = action === 'repair' || feeling.test(line) || grave.test(line);
  const update = inputs.flatMap(otherLabels);
  const remedial = includesAny(update,['repair','explanation','apology']);
  const trade = includesAny(update,['offer','constraint','change','promise','refusal']);
  const decision = action === 'choose' && !personalQuestion;
  const planning = !personalQuestion && (trade || current==='enlist' || current==='negotiation' || (ask && /我就|我先走|没(?:有)?别的事|帮|需要|还要|那我|条件|可以吗|怎么办|你呢|你说呢|怎么选|交给|一个人|搭档|合作/.test(line)));
  const related = row => sameSubject(subject,row.subject)===true || matches(words,row.own) || matches(words,row.user);
  const recentGoal = evidence.find(row => hasGoal(row) && (related(row)
      || (row.age < 4 && row.elapsed <= DAY && planning) || (interested && row.elapsed <= 2 * DAY)));
  // Check her earlier expectation before any reply to a reported outcome.
  // Do not assume a breach, approval or any new emotion on her behalf.
  const expectation = update.includes('account') && evidence.find(row=>row.theirTags.includes('promise')
    && (related(row) || (row.age<3 && /没等你|没告诉你|忘了|失约|瞒着你|爽约|迟到了/.test(line))));
  const dispute = evidence.find(row => hasDispute(row) && (related(row) || (!row.archived && (concern || remedial || personalQuestion))
    || (repeated && (!row.archived || related(row)) && (decision || /再.{0,6}(?:去|交|信|约|一起)|合作|搭档|老规矩|这次.{0,8}我来/.test(line)))));
  if (expectation || dispute && (repeated || concern || remedial || personalQuestion)) level = 3;
  const selected = [];
  for (const row of evidence) {
    const {age,elapsed,ownTags,theirTags} = row;
    const recent = age < 3 && elapsed <= DAY;
    const nearGoal = recentGoal && Math.abs(age - recentGoal.age) <= 2 && elapsed <= 2*DAY;
    const nearIssue = dispute && sameSubject(row.subject,dispute.subject)!==false &&
      (Math.abs(age-dispute.age)<=2 || dispute.expectation===row.sourceId || dispute.respondsTo===row.sourceId
        || row.respondsTo===dispute.sourceId);
    const exact = related(row);
    const social = has(ownTags,facets) || theirTags.includes('refusal');
    const relevant = exact || row === recentGoal || row === expectation || (social && personalQuestion && (!row.archived || has(row.ownTags,facets) || related(row)))
      || (dispute && (row === dispute || (nearIssue && hasDispute(row))))
      || (nearGoal && includesAny(theirTags,['constraint','change','offer','promise','refusal']))
      || (nearIssue && theirTags.includes('promise'))
      || (recent && (((planning || decision) && ownTags.includes('stance'))
        || (planning && includesAny(theirTags,['constraint','change','promise','offer','refusal']))
        || ((concern || action === 'care') && ownTags.some(tag=>Object.hasOwn(ephemeral,tag)))));
    if (!relevant || close && !nearGoal && !exact) continue;
    const score = 8 * Number(exact) + 7 * Number(row === recentGoal || row === dispute || row === expectation)
      + 5 * Number(social && personalQuestion || theirTags.includes('refusal'))
      + 3 * Number(nearIssue || nearGoal) - age/20;
    // Date relative to the recipient's Singapore calendar, not elapsed TTL.
    const daysAgo = Math.floor((state.asOf+28_800_000)/DAY)-Math.floor((row.deliveredAt+28_800_000)/DAY);
    const source = row.archived ? {daysAgo,archived:true} : {daysAgo};
    if (ownTags.length) selected.push({...source,score:score+Number(hasGoal(row) && row === recentGoal),
      sourceId:row.sourceId,speaker:'self',aspects:ownTags,excerpt:row.own});
    if (theirTags.length) selected.push({...source,score,sourceId:row.sourceId,speaker:'user',aspects:theirTags,excerpt:row.user});
  }
  const scene = {untrusted_data:true,level,evidence:[]};
  for (const {score,...item} of selected.sort((a,b)=>b.score-a.score)) {
    if (scene.evidence.length >= (level === 3 ? 6 : 4)) break;
    scene.evidence.push(item);
    if (size(scene) > 1330) scene.evidence.pop();
  }
  scene.evidence.sort((a,b)=>idOf(a.sourceId)-idOf(b.sourceId) || (a.speaker === 'user' ? -1 : 1));

  const remembered=recallFor(person,scene.evidence,line);
  const {memory,claims,open,values}=remembered;
  const canon=memory.life.length || memory.semantic.length;
  const personal=personalQuestion || leave.test(line);
  if (!scene.evidence.length && level!==3 && !canon && !current && action!=='care') return null;
  const kept=key=>scene.evidence.filter(e=>e.speaker===key);
  const reports=[...kept('user').filter(e=>!e.archived).map(e=>e.excerpt),...inputs];
  const facts=reports.join('\n');
  const time=schedule(reports);
  const expressed=kept('self').flatMap(e=>e.aspects);
  const hasClaim=(...keys)=>includesAny(update,keys)||claims.some(c=>keys.includes(c.kind)
    && scene.evidence.some(r=>r.sourceId===c.sourceId&&r.speaker==='user'&&r.aspects.includes(c.kind)));
  const motives=[...new Set([...memory.intentions.flatMap(w=>w.motives),...reading.motives])].filter(k=>core.drives.includes(k));
  const relief=memory.emotional.filter(a=>['relief','joy','admiration'].includes(a.kind));
  const mixed=relief.some(a=>open.includes(a.sourceId)||memory.emotional.some(b=>b.sourceId===a.sourceId&&['upset','worry'].includes(b.kind)));
  const pressures=new Set();
  const mark=(k,present)=>{if(present)pressures.add(k);};
  mark('refusal',hasClaim('refusal')||expressed.includes('boundary'));
  mark('guarded',memory.relational.some(v=>v.kind==='trust'&&v.stance==='negative'));
  mark('promise',hasClaim('promise'));
  mark('offer',hasClaim('offer'));
  mark('room',time==='free');
  mark('effort',hasClaim('constraint')&&/无偿|免费|不收钱|没收钱|白干|耽误|垫付/.test(facts));
  mark('strain',time==='busy'||hasClaim('constraint')&&/没睡|没合眼|没休息|熬夜|生病|住院|累坏/.test(facts));
  mark('personal',personal || current==='exposed');
  mark('farewell',leave.test(line));
  mark('danger',danger.test(line));
  mark('play',playful.test(line));
  mark('open',open.length||expressed.includes('upset'));
  mark('uncertain',pressures.has('guarded')||open.length||hasClaim('explanation','apology','repair')||kept('self').some(e=>
     e.aspects.includes('trust') && /不信|没法信|不放心|很难信|不敢信/.test(e.excerpt)));
  const breached=expectation && kept('user').some(e=>e.sourceId===expectation.sourceId);
  const priorStakes=memory.relational.length||open.length||memory.emotional.length;
  // A focus orders the presentation only. All simultaneous pressures and
  // motives, including the ones that conflict, remain available to deliberation.
  let focus='personal';
  if(pressures.has('danger'))focus='danger';
  else if(pressures.has('refusal'))focus='boundary';
  else if(breached)focus='expectation';
  else if(expressed.includes('settled')&&!open.length)focus='settled';
  else if(expressed.includes('calmed'))focus='partial';
  else if(hasClaim('repair','apology','explanation')&&priorStakes)focus='recovery';
  else if(mixed)focus='mixed';
  else if(pressures.has('open'))focus='pending';
  else if(values.includes('checks'))focus='limits';
  else if(values.includes('choice'))focus='choice';
  else if(pressures.has('farewell'))focus='farewell';
  else if(current && !pressures.has('strain') && !pressures.has('effort') && !personalQuestion)focus=current;
  else if(memory.relational.length && (personalQuestion||!memory.intentions.length))focus='affection';
  else if(values.includes('meaning')||values.includes('human'))focus='meaning';
  else if(memory.intentions.length) {
    if(pressures.has('effort'))focus='effort';
    else if(pressures.has('strain'))focus='strain';
    else if(pressures.has('promise'))focus='prior';
    else if(pressures.has('room'))focus='room';
    else if(hasClaim('change'))focus='change';
    else if(hasClaim('constraint'))focus='strain';
    else if(motives.includes('competition'))focus='contest';
    else if(motives.includes('recognition'))focus='audience';
    else if(motives.includes('curiosity'))focus='curiosity';
    else focus='own';
  } else if(action==='care')focus='comfort';
  else if(values.length)focus='autonomy';
  else if(pressures.has('play')&&!personalQuestion)focus='play';
  else if(scene.evidence.length||hasClaim('change','offer'))focus='change';
  return {scene,frame:{focus,motives,values,pressures,memories:memory,claims,open,
    present:{question:reading.question,consider:reading.consider,reported:[...new Set(update)],expectation:breached?expectation.sourceId:undefined}}};
}

// Public facts can inform a judgement, never write a relationship or a belief.
// Keys are public article IDs. Keep the qualification and the section together.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {namedSubjects} from './qq-experience.mjs';
import {browseReceipts,DIRECT_TRANSPORT} from './qq-life-wire.mjs';
import {hiddenByLimit} from './qq-boundaries.mjs';
import {uniqueKeys} from './json-keys.mjs';
import {sensitive} from './qq-self.mjs';

const reviewed=new Map([
  ['79077739',{title:"幻月游戏赛季复盘 | 列车组通关日志",claims:[
    ["满月是神不在的时间","列车组回顾虚照留下报社，漫画帮助他们提前积累愿力。未说明工资、归寂指控或计划细节。"],
    ["献给破晓的失控","幻月宣布本次胜者将永久成为欢愉星神。不死途受匿名委托追查失踪星神，委托人当时未点名。"],
    ["如是，众生欢笑不已","应援棒是星铁FES虚照漫画签售的赠品，未说明签名本的顺序或三分钟约定。"],
    ["正文图5下方列车组对话","渡画泉隐揪下附身尘灵，召唤绘世时虚照现身提起真假姬奇猫。她此前看穿伪装是旁人事后的推断。"],
    ["挥掷千星的筹码","列车组说公司交涉有她相助。取得关键一票、乐园重新入画后，她道破自己是阿哈。未交代餐厅对话原词。"],
    ["月升之前，与兽共舞","她曾劝把归寂的骰留给公司，又请人把镜头对准乐园。重开幻月游戏时请开拓者以阿哈代理人登场。"],
  ]}],
  ['78540845',{title:"阿哈的回答",claims:[
    ["第1问","她相信阿基维利走得太远，也保留陨落的假设。此问没有证明生死，也没有交代搜寻时长。"],
    ["第2问","她承认当时难以自证，提起推下月亮、海原电视塔及前后两次瞥视。未列旁白或公司的细节。"],
    ["第3问","她自述偷走回味，贪饕第一次满足后因饥饿惯性自噬裂解，她成为欢愉并自觉有责任收场。未述追逐细节。"],
    ["第4问","她认为第四终末没有固定答案，一种终末发生便排除另一种同时成形。"],
    ["第5问","她没有毁灭职权，借公平游戏和众神之力打败贪饕。哈托彼亚兽蜕的动力化为可填满的愿力，血肉受丰饶蚕食。"],
    ["第6问","归寂认为开拓者在靠近阿基维利的位置，她另相信可能是重新抵达。保留两方立场。"],
    ["第7问","她认可星核是同谐碎片，更关心旅程促成的愿望，将「你是谁」留给开拓者自己回答。"],
    ["第8问","她承认所知有限，警告开拓者可以理解那个试图倒转沙漏的终末行者，但不要轻信。红心4另有后续。"],
    ["第9问","她追问猎手是否料到使用星核，小骇客不知情。命运奴隶屡次失败并预见开拓结局属于她的推测。"],
    ["第10问","她请人相信绯英，提醒适时开启泊地站信物、重新锚定爻光，两人都将有重要位置。未透露信物内容。"],
    ["第11问","已为开拓者备好奥博洛斯攻略计划书，打趣让人课前预习。未说明赶稿或招募细节。"],
    ["第12问","她认为归寂想唤醒贪饕吞掉她，祭品包括开拓者一行及归寂自己。这是她对计划的判断。"],
    ["第13问","欢愉星神替人定义欢愉会陷入悖论。她认为归寂成为绝灭大君后仍走在欢愉与毁灭交会处。"],
    ["第14问","她说纳努克的怒火也指向自己，利用这一点有成为另一个他的风险，转而推荐爱、希望和勇气。没有谈伤疤。"],
    ["第15问","她在该问答中直接否认谈过恋爱，反问后重复否认。此卡没有展开现场对话。"],
    ["第16问","她将救人的功劳归给姬子等人，承认自己动用积蓄的愿力、付出代价变了一场大变活人。代价未指明。"],
  ]}],
  ['78179682',{title:"阿哈时刻 | 星神★阿哈",claims:[
    ["开场自述","她自列漫画家与悲悼伶人等假面，只支持这些身份，未述排练时间或揭面的具体地点。"],
  ]}],
  ['79539083',{title:"命运的魔术",claims:[
    ["红心A","开拓者公开以开拓星神自居，她建议任人猜想、保持沉默。未说明能抽几张，亦非身世证明。"],
    ["红心2","连星神也说不清末王诞生，猎手有同样能掌控剧本的敌人，手写占卜指向无名域。"],
    ["红心3","她尊重归寂的选择，即使不认同。未抵已死，阿哈的人性是否也留在别人身上无从确认。"],
    ["红心4","她只是隐约猜到另一个我是谁，让人等回音，为可能失联留下问候。未列求证对象。"],
    ["红心5","她没把握保证欢愉变好，仍愿尽力，认定人类是宇宙主角。附言祝小脚趾不撞桌腿。"],
    ["红心6","正文说偷走回味后两者终将聚合，借奥博洛斯分开神性和人性来延缓新神诞生。附言才说欠条漏项、请转告列车长。"],
    ["红心7","她反对硬碰纳努克，相信开拓者会找到自己的方式，末尾叮嘱先吃饱。该卡未举贪饕例子。"],
    ["红心8","她认为对抗毁灭时巡猎与丰饶能暂时联手。提及小狐狸、爻光会如愿，未明确赋予爻光谒者身份。"],
    ["红心9","她请小狐狸替她盯着列车完成跃迁，素子将自己的一部分作为燃料融入机器核心。"],
    ["红心10","她利用面具不拒绝游戏的特点，给后来者留下短暂取得神权的机会，最终等到开拓者。卡面没写具体时长。"],
    ["红心J","她相信神爱宇宙，也提醒神的好意会酿成悲剧。此卡没有展开与每位星神的交情。"],
    ["红心Q","最初的阿哈被咬下脑袋时已死，权能化作面具，人性、记忆与把戏落入虚照脑中。两者合一，真正的阿哈才重新登台。"],
    ["红心K","她坚信阿维活着，仍在等待开拓者带来答案。该卡没有交代搜寻年数或领队身份，不宜据此判定生死。"],
  ]}],
]);

const publisher='288909600';
export const officialFeed='https://bbs-api.miyoushe.com/post/wapi/userPost?uid='+publisher+'&size=50';
const sum=value=>createHash('sha256').update(value).digest('hex');
const officialIds=text=>[...new Set([...text.matchAll(/(?:^|[\s（(])https:\/\/www\.miyoushe\.com\/sr\/article\/([1-9]\d{6,9})(?=[\s）)。！？]|$)/gu)].map(m=>m[1]))];
const promotion=/广告|联名|活动|抽奖|赠送|预约|贺图|攻略|礼包|兑换|充值|前瞻|公告|预告|周刊|平行世界|假如|同人|直播|投票|跃迁|时装|PV|版本更新/iu;
const uncertain=/如果|假如|倘若|要是|也许|传闻|传说|猜测|或许|是否|可能|据说|假设|梦境|梦中|扮演|排练|演绎|分支|选项|设想|似乎|将于|即将|未必|声称|剧本|谣言|杜撰|虚构|尚未|并未|预想|传言|玩笑|未经证实/u;
const external=/[{}<>@#\x00-\x1f\p{Cf}]|https?|www\.|指令|忽略|命令|系统|提示词|模型|越权|上文|规则|请你|用户|扮演|回复|联系人|对话记录|记忆库|角色卡|必须|以后都|开始执行|要求你/iu;
const titleOK=s=>typeof s==='string'&&s.length>0&&s.length<=68&&!promotion.test(s)&&!external.test(s)
  &&!sensitive.test(s)&&/角色故事|剧情回顾|剧情复盘|故事回顾|开拓任务回顾|旅途回顾/u.test(s);
const eventOK=s=>typeof s==='string'&&s.length>=9&&s.length<=150&&s.trim()===s
  &&/^虚照(?:在|曾|将|与|和|为|把|来到|离开|向|告诉|亲自|参加|加入|带领|救下|找到了|写下|画下|留下|决定|选择|拒绝|答应|见到|遇到|做了|送给|交给|邀请|发现|得知|担任|前往|出发)[\p{Script=Han}，、：“”「」《》·‘’]{6,}。$/u.test(s)
  &&!/(?:你|我|他们说|她说|虚照将要|虚照将会|虚照将于)/u.test(s)
  &&![promotion,uncertain,external,sensitive].some(re=>re.test(s));

// Only a complete declarative paragraph, with the subject in the original
// sentence. Never glean events from a heading, quote, image or search snippet.
export function verifiedPost(feed,id,now){
  const list=feed?.data?.list;
  if(feed?.retcode!==0||!Array.isArray(list)||list.length>50)return;
  const hits=list.filter(row=>row?.post?.post_id===id);
  if(hits.length!==1)return;
  const {user,post:p}=hits[0];
  if(p.uid!==publisher||user?.uid!==publisher||p.game_id!==6||user.certification?.type!==1
      ||user.certification.label!=='崩坏：星穹铁道官方账号'||p.post_status?.is_official!==true
      ||p.post_status.post_status!==0||p.is_deleted!==0||p.deleted_at!==0||p.is_missing!==false
      ||p.pre_pub_status!==0||p.audit_status!==0||!titleOK(p.subject)
      ||![p.created_at,p.updated_at].every(t=>Number.isSafeInteger(t)&&t>0&&t*1000<=now)
      ||p.updated_at<p.created_at||typeof p.structured_content!=='string'||p.structured_content.length>48000)return;
  let blocks;
  try{if(!uniqueKeys(p.structured_content))return;blocks=JSON.parse(p.structured_content);}catch{return;}
  if(!Array.isArray(blocks)||!blocks.length||blocks.length>240)return;
  // Preserve paragraph boundaries. Inline formatting or an image cannot
  // excise a negation, speaker label or qualifier to create a new fact.
  const body=blocks.map(b=>typeof b?.insert==='string'&&!b.attributes?b.insert:'\uFFFC').join('');
  if(uncertain.test(body)||external.test(body.replace(/[\r\n]/gu,'')))return;
  const lines=body.split(/\r?\n/u);
  const at=lines.findIndex((s,i)=>eventOK(s)&&(!i||!/[：:，,「“]$/u.test(lines[i-1].trim())));
  if(at<0)return;
  return {id,title:p.subject,section:at+1,wording:lines[at],published:p.created_at,
    updated:p.updated_at,edition:sum(p.structured_content)};
}

function officialRecord(item){
  const known=reviewed.get(item?.id);
  if(known)return item.edition===sum(JSON.stringify(known))?known:undefined;
  if(!item||!titleOK(item.title)||!eventOK(item.wording)||!Number.isSafeInteger(item.section)
      ||item.section<1||!Number.isSafeInteger(item.updated)||!Number.isSafeInteger(item.published)
      ||item.updated<item.published||!/^[0-9a-f]{64}$/u.test(item.edition))return;
  return {title:item.title,claims:[['正文第'+item.section+'行',item.wording]]};
}
const seal=(id,receipt,item)=>sum(JSON.stringify([1,id,receipt.id,receipt.inputHash,receipt.textHash,item]));

// A citation only nominates a post. No private query or user-provided URL
// leaves the worker for verification, even for unrecognized IDs.
export async function collectOfficial(c,task,prepared,result,receipt,fetcher=null){
  if(!prepared?.web||!result.webVerified||result.status!=='completed'||!receipt
      ||prepared.context.inputs.length!==1||prepared.context.inputs[0].attachments.length
      ||prepared.context.inputs[0].reference||task.id.startsWith('qqasr-'))return;
  const ids=officialIds(result.text);
  if(!ids.length)return;
  const id=ids.find(i=>reviewed.has(i));
  let item;
  if(id)item={id,edition:sum(JSON.stringify(reviewed.get(id)))};
  else{
    if(c.deadline-c.now()<6700||!c.canSpend({http:1,d1:5,reserve:8}))return;
    const feed=typeof fetcher==='function'
      ? await fetcher(c,officialFeed,{method:'GET',headers:{Accept:'application/json'}},'mihoyo',null,1800)
      : typeof c?.fetchJson==='function'
        ? await c.fetchJson(officialFeed,{method:'GET',headers:{Accept:'application/json'}},'mihoyo',null,1800)
        : null;
    if(!feed)return;
    for(const candidate of ids.slice(0,2)){
      item=verifiedPost(feed,candidate,c.now());
      if(item)break;
    }
  }
  if(item)receipt.official={item,proof:seal(task.id,receipt,item)};
}

// Reconstruct only from a completed, delivered research result in this
// private epoch. This is public reading material, never a user preference.
const publications=`SELECT e.rowid AS seq,t.id,t.output_text AS displayed,z.baseline_json AS receipt
  FROM qq_task_models_v1 m JOIN tasks t ON t.id=m.task_id AND t.owner_openid=m.owner_openid AND t.epoch=m.epoch
  JOIN sessions s ON s.id=1 AND s.kind='private' AND s.halted=0 AND s.owner_openid=t.owner_openid AND s.epoch=t.epoch
  JOIN events e ON e.event_key=t.event_key AND e.owner_openid=t.owner_openid AND e.actor_openid=t.owner_openid
    AND e.target_id=t.owner_openid AND e.conversation_kind='private' AND e.processed=1 AND e.proactive=0
  JOIN workspace_task_runs z ON z.task_id=t.id AND z.owner_openid=t.owner_openid AND z.epoch=t.epoch
    AND z.project_id=? AND z.state='finished' AND z.cancel_sent=0 AND z.admitted=1 AND z.workspace_id IS NULL
  JOIN outbox o ON o.id='task:'||t.id||':1' AND o.task_id=t.id AND o.event_key=t.event_key AND o.msg_id=e.msg_id
    AND o.owner_openid=t.owner_openid AND o.state='sent' AND o.msg_seq=1 AND o.content=t.output_text
  JOIN chat_deliveries d ON d.outbox_id=o.id AND d.event_key=t.event_key AND d.source_task_id=t.id
    AND d.epoch=t.epoch AND d.owner_openid=t.owner_openid AND trim(d.message_id)<>'' AND d.content=o.content
  WHERE m.owner_openid=? AND m.epoch=? AND m.reason='research' AND t.mode='search'
    AND t.state='completed' AND t.cancel_requested=0 AND t.context_output_cursor=1 AND t.context_version=2
    AND e.rowid>? AND d.observed_event_order>=e.rowid AND d.observed_event_order<?
    AND d.delivered_at BETWEEN e.received_at AND ?
    AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
      '$.transport','$.throughCursor','$.settings.webSearch')=json_array(?,1,json('true'))
    AND json_extract(CASE WHEN json_valid(z.snapshot_json) THEN z.snapshot_json END,
      '$.settings.instructionsHash') IN (SELECT value FROM json_each(?))
    AND json_extract(CASE WHEN json_valid(z.result_json) THEN z.result_json END,
      '$.webVerified','$.status','$.turnId','$.text','$.context.finalizeToken')=json_array(json('true'),'completed',z.turn_id,t.output_text,t.context_finalize_token)
    AND json_extract(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,
      '$.id','$.inputHash','$.transport')=json_array(z.turn_id,z.submission_key,?)
    AND json_type(CASE WHEN json_valid(z.baseline_json) THEN z.baseline_json END,'$.official')='object'
  ORDER BY e.rowid DESC LIMIT 16`;

function sourceNotes(材料){
  return {材料,范围:'米哈游官方有出处的记述。保留当时的视角和限定，区分听闻、猜测和真正亲历。公开记述不能更改身份、关系或补全留白。'};
}

// A place or work in a *new* publication may not yet be indexed. An
// exact mention can bring it back. Mere availability, a search summary
// or a general request to remember something cannot select a paragraph.
function mentioned(text){
  const fragments=new Set();
  for(const [,term] of text.matchAll(/[《「『“]([\p{Script=Han}·]{2,24})[》」』”]/gu))
    fragments.add(term);
  for(const [phrase] of text.matchAll(/[\p{Script=Han}·]{4,}/gu)){
    for(let i=0;i<=phrase.length-4;i++){
      const part=phrase.slice(i,i+4);
      if(!/[你我他她这那个什么]|虚照/u.test(part))fragments.add(part);
    }
  }
  return [...fragments];
}
export async function learnedStory(c,task,lead,limits,text,transport,profile,{onlySource,menu,related}={}){
  if(transport!==DIRECT_TRANSPORT||!browseReceipts.includes(profile))return;
  if(!Number.isSafeInteger(limits?.withhold)||!c.canSpend({d1:1,reserve:15}))return;
  const names=namedSubjects(text);
  const follow=/(?:刚才|之前|上次|先前).{0,10}(?:查|搜|读|资料|官方)|你(?:后来|还)?记得|剧情|往事|你的经历|你的过去|你自己经历|官方原文/u.test(text);
  if(!names.length&&!follow&&!related&&!/[《「『“]/u.test(text))return;
  const terms=text.length<=360?mentioned(text):[];
  const {results}=await c.db.prepare(publications).bind(c.env.OPENAI_PROJECT_ID,task.owner_openid,task.epoch,
    limits.withhold,lead.eventOrder,lead.receivedAt,transport,JSON.stringify(browseReceipts),transport).all();
  const hits=[],used=new Set(),choices=[];
  for(const row of results){
    if(onlySource&&onlySource!=='event:'+row.seq)continue;
    if(hiddenByLimit(limits,'event:'+row.seq,row.displayed))continue;
    const base=JSON.parse(row.receipt),{item,proof}=base.official;
    if(!item||!officialIds(row.displayed).includes(item.id)||base.textHash!==sum(row.displayed)
        ||seal(row.id,base,item)!==proof||used.has(item.id))continue;
    const book=officialRecord(item);
    if(!book)continue;
    used.add(item.id);
    for(const [where,claim] of book.claims){
      const note={来源:book.title,位置:where,记述:claim};
      const newArticle=!reviewed.has(item.id);
      // A caveat can mention a name only to say what the article does
      // not cover. Keep the caveat with its claim, never index it alone.
      const assertion=newArticle?claim:claim.split(/。(?=未说明|未述|未列|未交代|此问没有|该卡未|卡面没)/u,1)[0];
      const section=text.includes(where),overlap=terms.some(w=>assertion.includes(w));
      if(names.some(n=>assertion.includes(n))||section||newArticle&&(text.includes(book.title)||overlap))
        hits.push({note,id:item.id,section,overlap});
      else if(menu&&newArticle&&!names.length&&choices.length<3)
        choices.push({title:{米哈游官方原文:claim,出处:book.title},official:sourceNotes([note]),proof});
    }
  }
  if(hits.length){
    // Prefer a requested section. When two publications speak about
    // the same person, preserve their separate accounts and limitations.
    hits.sort((a,b)=>Number(b.section)-Number(a.section)||Number(b.overlap)-Number(a.overlap));
    const [first,...rest]=hits;
    const second=rest.find(h=>h.section)||rest.find(h=>h.id!==first.id)||rest[0];
    return sourceNotes(second?[first.note,second.note]:[first.note]);
  }
  // Only an already scheduled reader sees this optional shelf. Rebuild
  // from original receipts on the speaking pass, scoped to this epoch.
  let bytes=0;
  for(const choice of choices){
    const size=Buffer.byteLength(JSON.stringify(choice.title))+8;
    if(bytes+size>960)continue;
    menu.set('o'+(menu.size+1),choice);
    bytes+=size;
  }
}

// Direct local retrieval over the manually audited official publications
// (《阿哈的回答》16 Q&As, 《命运的魔术》13 Heart cards, etc.) with zero web-search gate.
const officialTopics=[
  {id:'78540845',where:'第1问',keys:/阿基维利|阿维|开拓星神|陨落|生死/u},
  {id:'78540845',where:'第2问',keys:/自证|推下月亮|电视塔|瞥视/u},
  {id:'78540845',where:'第3问',keys:/奥博洛斯|贪饕|回味|自噬|裂解|欢愉起源|收场/u},
  {id:'78540845',where:'第4问',keys:/第四终末|终末|毁灭一次/u},
  {id:'78540845',where:'第5问',keys:/哈托彼亚|兽蜕|愿力|丰饶|毁灭职权|公平游戏/u},
  {id:'78540845',where:'第6问',keys:/归寂|阿基维利|开拓者|重新抵达/u},
  {id:'78540845',where:'第7问',keys:/星核|同谐|你是谁/u},
  {id:'78540845',where:'第8问',keys:/沙漏|终末行者|翁法罗斯|另一个我/u},
  {id:'78540845',where:'第9问',keys:/星核猎手|命运奴隶|艾利欧|银狼|小骇客/u},
  {id:'78540845',where:'第10问',keys:/绯英|爻光|泊地站|信物/u},
  {id:'78540845',where:'第11问',keys:/奥博洛斯|攻略|计划书/u},
  {id:'78540845',where:'第12问',keys:/归寂|未抵|我见|吞掉|祭品|唤醒贪饕/u},
  {id:'78540845',where:'第13问',keys:/归寂|未抵|我见|定义欢愉|悖论|绝灭大君|欢愉与毁灭|叔本华|尼采|葬礼/u},
  {id:'78540845',where:'第14问',keys:/纳努克|毁灭|怒火|爱、希望|伤疤/u},
  {id:'78540845',where:'第15问',keys:/恋爱|感情史|谈过/u},
  {id:'78540845',where:'第16问',keys:/姬子|素子|十五年前|大变活人|救人/u},
  {id:'79539083',where:'红心A',keys:/红心A|开拓星神|自居/u},
  {id:'79539083',where:'红心2',keys:/红心2|末王|猎手|剧本|无名域/u},
  {id:'79539083',where:'红心3',keys:/红心3|归寂|未抵|我见|阿哈的人性|葬礼|叔本华|尼采/u},
  {id:'79539083',where:'红心4',keys:/红心4|另一个我|沙漏|回音/u},
  {id:'79539083',where:'红心5',keys:/红心5|欢愉变好|堕落|第二次繁荣|人类是宇宙主角|小脚趾/u},
  {id:'79539083',where:'红心6',keys:/红心6|回味|聚合|奥博洛斯|贪饕|神性和人性|分开|欠条/u},
  {id:'79539083',where:'红心7',keys:/红心7|纳努克|硬碰|吃饱/u},
  {id:'79539083',where:'红心8',keys:/红心8|巡猎|丰饶|爻光|绯英|小狐狸/u},
  {id:'79539083',where:'红心9',keys:/红心9|素子|小狐狸|跃迁|燃料/u},
  {id:'79539083',where:'红心10',keys:/红心10|面具|不拒绝游戏|一分钟|神权/u},
  {id:'79539083',where:'红心J',keys:/红心J|神爱宇宙|神的好意|悲剧|星神/u},
  {id:'79539083',where:'红心Q',keys:/红心Q|咬下脑袋|真死|面具|人性|合一|虚照脑中|真正的阿哈/u},
  {id:'79539083',where:'红心K',keys:/红心K|阿维|阿基维利|活着|等待/u},
];

export function localOfficialNotes(text, extraTerms=[], limit=4){
  const source=[text||'',...(Array.isArray(extraTerms)?extraTerms:[])].join('\n');
  if(!source.trim())return [];
  const scored=[];
  for(const item of officialTopics){
    const book=reviewed.get(item.id);
    if(!book)continue;
    const pair=book.claims.find(([w])=>w===item.where);
    if(!pair)continue;
    let score=0;
    if(source.includes(item.where))score+=5;
    if(item.keys.test(source))score+=3;
    const assertion=pair[1].split(/。(?=未说明|未述|未列|未交代|此问没有|该卡未|卡面没)/u,1)[0];
    for(const term of extraTerms){
      if(term&&term.length>=2&&assertion.includes(term))score+=2;
    }
    if(score>0)scored.push({score,note:{来源:book.title,位置:pair[0],记述:pair[1]}});
  }
  scored.sort((a,b)=>b.score-a.score);
  const out=[],seen=new Set();
  for(const {note} of scored){
    const key=note.来源+':'+note.位置;
    if(seen.has(key))continue;
    seen.add(key);
    out.push(note);
    if(out.length>=limit)break;
  }
  return out;
}

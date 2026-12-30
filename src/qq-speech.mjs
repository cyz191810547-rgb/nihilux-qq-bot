// Small one-codepoint folds for colloquial control/feedback words. Never
// apply these to displayed text, evidence, URLs or a submitted query.
const variants=new Map('這这 剛刚 說说 講讲 話话 讀读 寫写 來来 條条 語语 氣气 點点 誇夸 誠诚 兇凶 唄呗 問问 樣样 當当 還还 讓让 誤误 個个 換换 覺觉 請请 較较 體体 會会 應应 該该 們们 裡里 頭头 對对 歡欢 關关 愛爱 討讨 厭厌 歸归 邊边 負负 願愿 試试 變变 張张 認认 開开 聽听 風风 見见 過过 輕轻 調调 幫帮 聯联 網网 別别 為为 從从 學学 嗎吗 麼么 準准 親亲 錯错 記记 無无 沒没 連连 實实 編编 譯译 談谈 簡简 單单 預预 劇剧 動动 報报 種种 傳传 發发 順顺 斷断 續续 僅仅 後后 禮礼 題题 確确 選选 裝装 機机 數数 長长 總总 與与 飯饭 議议 熱热 顧顾 顯显 罵骂 隨随 絕绝 複复 孫孙 舊旧 難难 詞词 聲声 誌志 戀恋 貓猫 稱称 嬤嬷 曖暧 觸触 資资 訊讯 線线 隱隐 號号 證证 碼码 銀银 銷销 論论 於于 優优 轉转 費费 決决 腦脑 訪访 瀏浏 覽览 頁页 離离 繼继 釋释 標标 尋寻 專专 詩诗 遊游 戲戏 計计 飛飞 內内 亞亚 夠够 錄录 國国 適适 舉举 儀仪 啟启 吳吴 創创 貼贴 檔档 療疗 術术 絡络 職职 藥药 廠厂 醫医 門门 診诊 檢检 鑰钥 載载 導导 樓楼 區区 廣广 誰谁 週周 識识 許许 呂吕 夥伙 顏颜 約约 備备 錢钱 帳账 額额 戶户 現现 擇择 紀纪 豐丰 頻频 經经 寧宁 衝冲 贊赞 師师 給给 結结 組组 狀状 搶抢 規规 麗丽 遲迟 絲丝 敗败 達达 刪删 縮缩 書书 統统 籠笼 課课 趕赶 夾夹 盡尽 靜静 嚴严 肅肃 賣卖 級级 勸劝 勵励 圖图 幾几 間间 鐘钟 譜谱 虛虚 欄栏 壞坏'.split(' ').map(p=>[p[0],p[1]]));
const foldable=new RegExp('['+[...variants.keys()].join('')+']','gu');
export const intentScript=s=>s.replace(foldable,c=>variants.get(c));

// A durable memory needs both word boundaries. For an immediate question
// about a spoken phrase, Chinese segmentation may merge one end with
// its neighbour. Neither permission changes the original text.
export const tokenizer=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null;
export function bounded(s,bit,{spoken=false}={}){
  if(!bit||!s.includes(bit))return false;
  if(!tokenizer)return true;
  const flexible=spoken&&/^\p{Script=Han}{2,}$/u.test(bit);
  const words=tokenizer.segment(s);
  for(let i=s.indexOf(bit);i!==-1;i=s.indexOf(bit,i+1)){
    const right=i+bit.length;
    const start=words.containing(i)?.index===i,end=right===s.length||words.containing(right)?.index===right;
    if(flexible?start||end:start&&end)return true;
  }
  return false;
}

// First bind the predicate and its object inside a clause. 一段, 那条,
// 回 and 发 can all refer to an event in the world. Keep those weak
// pointers separate from explicit references to a speaker's words.
const speech=/(?:[讲说聊夸喊写读]|(?<![想纪惦挂思怀信理念留])念|答(?!应|案|题|谢)|回(?:我(?![家校公司楼])|答|应|复|得|话|一[遍次回条版下])|接话|解释|表达|描述|称呼|道歉|评价|复述|打字|唠嗑|开口|形容)/u;
const pointing=/(?:[这那上前后末尾每几一两整]一?(?:句|段话|条消息)|[这那]话|自己的话|[这那]题|[上前后]一?条|(?:刚才?|刚刚|你(?:刚[才刚]?|[这那]|上[面次]|方才|正|曾经))[这那一段几句条么个的]{0,5}(?:[说讲写]|回[答复得我了的]|发[的给]|道歉)|(?:[这那]个?|刚[才刚]?|最后|上[一面]?).{0,4}(?:意思|答[复案]|回应|回答|回复|问题|提问|措辞|几[个行]字)|[说讲]话|[说讲回写夸问答]得|[说讲回发写]的[这那]?话)/u;
const fragment=/(?:(?:[这那上前后]一?[段条串行声]|[前后]半[截句段]?|(?:开头|最后|结尾|前面|上面|刚[才刚]?|方才)[这那的一几两大长整]{0,4}[段条行串声个])(?=[的里你我就再说讲给发用太真改换能可别去删写压分拆合省提照精]|请(?:你|您)?(?=[改换压缩分拆合删精])|(?:劳驾|麻烦)(?!事)|$)|[这那]串|[这那]里的|[这那]个?…|…[这那]个?)/u;
const styleObject=/(?:表达|语[言尾音调气速序法]|[句段]式|[声调尾口]音|[官播音服红书]腔|称呼|称谓|(?<!一)口[气吻]|自称|话术|长句|短句|文[风言法]|[英中日]文|[简繁]体|[白人官实废套脏]话|对话|[讲说回写叫夸读念打]法|[疑反]问|比[方喻]|术语|黑话|表情|标点|[略叹问感句逗引顿浪冒星]号|缩写|开头|起头|结尾|收尾|末尾|开场|口头禅|排比|表述|回复|措辞|段落|叠词|铺[垫陈]|用词|文[绉皱]|调调|腔调|[肯否]定句|陈述句|祈使句|[疑反]问句|敬称|汉语|方言|古风|[讲说]句|[讲说]话|把话|聊天|断个?句|翻译腔|[喊叫]我|[句词]尾|客服|[笑哭]脸|接我话|谐音字|用语|重点|结论|分行|[一二三四五六七八九十几两俩\d]个?[字句词]|[拆切分合]成?[一二三四五六七八九十几两俩\d]?[行段条]|安慰|夸奖|夸人|成语|答复|人称|押韵|敬[语辞]|解释|分析|提要|专业名词|形容词|话风|断句|旁白|加粗|口语|词儿?|拼音|注音|爹味|主语|宾语|正文|句子|倒装|总结|排版|小标题|括号|简述)/u;
const delivery=/(?:礼貌|毕恭毕敬|随便|温和|自然|直[白接]|温柔|简单|平常|严肃|柔[和软]|轻[松柔快]|诚恳|随[意和]|俏皮|客套|煽情|尴尬|端着|自[然在]|精简|简[洁单短练]|朴[素实]|口语|直[白爽]|活泼|平[实淡和]|生[硬动]|明白|通俗|含[蓄糊]|顺[口耳]|冷淡|机械|生疏|委婉|真诚|正经|做作|[罗啰]嗦|掉书袋|装腔|阴阳|敷衍|肉麻|咄咄逼人|挖苦|绕弯|讽刺|矫情|公式化|命令|难懂|拐弯|文[绉皱]|文艺|说教|干脆|拖沓|拽词|[Aa][Ii]味|人机|客服|官[腔方]|模板|别扭|装模作样|拗口|吓人|费劲|油腻|书面|正常|客气|中二|生分|严厉|冷漠|含混|模糊|夸张|像在|说教|长篇大论)/u;
const negative=/(?:太|过分|有点|有股|怎么[全又]|那么|一股|这么|可真|也忒|过于|全是|满[屏嘴]|一堆|听着|读着|听起来|看着|老[是爱]|每[次回]|不[爱喜]|不[好太]|不想[听看]|不耐烦|不习惯|我[都还]?[看听读]不|[听看读]得我|不[像明懂]|不懂|跟不上|吓人|发怵|刺[耳眼]|头晕|紧张|别扭|够呛|真难|不自然|累|难[看读懂受])/u;
// No free-standing word such as "话" or "别" can supply both arguments.
const evaluation=/(?:跟个|像|简直|活脱脱|一股|跟(?=.{0,8}(?:似的|一样))).{0,8}(?:客服|机器人?|人机|广告|公告|公文|发言稿|演讲|领导|报告|说明书|老师|机器翻译|教科书|开会|作文|官话|翻译腔|新闻|念稿|AI|播音员)|(?:太|真|这么|那么|好|有点|怪|很|有股|又|怎么|忒|略).{0,5}(?:怪|尬|冲|假|硬|僵|长|短|凶|绕|拗口|夸张|酸|冷|满|模糊)|(?:没|不|难)[看听读猜][明懂清]|[看听读猜]不(?:懂|明白|清楚|明|大懂|下去)|越聊越尴?尬/iu;
const idiom=/(?:好好(?:说话|讲话|聊)|[讲说][点句个几些]*儿?(?:人话|大?白话)|别演了|别装了|正常[点些]|正常一[点些]|正常(?:说|聊|唠|接话|讲话|打字)|有话直说|直说吧|说重点|别(?:再|总|老|老是|总是)?(?:打哑谜|端着|阴阳|整活|追问|反问|说教|贫嘴|煽情|光问我|装腔)|越聊越尴?尬|怎么又问|长话短说|好好叫我|[少多]说[点两几]|讲细点|直截了当|换(?:个|一种)?(?:说法|语气|口吻)|用.{0,8}(?:人话|白话|自己的话))/u;
const directive=/(?<![特分级辨区告离错性])别(?!人|的|处|扭|说是|提有多)|(?<!要)不(?:要|用|必|许|需|准(?!确)|着)|能(?:不能|别|否)|可不可以|可以不|拜托|请(?:你|把|用|别|[改换重切])|麻烦|劳驾|想听你|求(?:你|一)|能[把少多换再叫让用]|(?:行不行|好吗|好不|行不|成吗|行吗|可以吗)/u;
const addressed=/(?:你(?:能|可不可以|要不|先别)|(?<![邀申])请(?!假|客|教|示|问|帖)|求你|麻烦|拜托|劳驾|^要不|^给我|^跟我|我想听|我希望你|咱(?:们)?(?:能|就|别|把)|[呗嘛]|就[成行]|好不好|试试|我[看听][看听])/u;
const opening=/^(?:虚照)?(?:请|你|您|先|就|用|以|按|来|改|换|把|能|可|再|重|给[我个]|帮我|[写说讲答喊]|[少多]|真诚|直接|好好|认真|正经|老实|正面|[中英日]文|播报|切|挑|慢慢|展开|从头|别|[收压删省拆分掐去]|打字|列[个一])/u;
const adjust=/(?:改(?:成|用|短|写|换|口|得|下|一)|换(?:成|回|[一种两句个条下几]|掉|得|到|用)|[去删免省撤收抹拿掐抠改]掉|[删免省撤收拆合添连补移挪提]了|把.{0,14}[改换删留去补顺减加省收提拿]|[合拆分切]开|合在|[收缩]一?[收下]|[加补空带]上|扩写|[压缩分拆合写打说讲译切]成|压到|放[软慢低松到在]|控制在|[少多][点带用说写讲来]|[收省拿带]起|[放去补打加]一?[点下个条]|留点余地|替成|挪[前后]|移[到前后]|[分断换][段行]|捋[直顺]|[连顺拆]起来|压缩|精简|概括|跳过|展开|润色|[断挑]一?个?[句话]|[分改合缩压用][一两三几段行]个?[词句行段]|[翻改]译?成|[拿拽].{0,5}(?:成语|术语)|[重并]排|切[简繁]|[并分]列|省[略去]|[排列]成|[顺捋]一?[遍下]|组织成|捋成|列举|断个?句|带上|正常打|留[一两几]|用…就)/u;
const degrees=/(?<![这哪那些几两三四五六七八九十\d])(?:一点(?:点)?|一些|[点些]儿?)(?=[再行哈成啊好嘛吧呀呢不没的呗哦啦儿了吗么]|我听|怎么[讲说]|$)|(?:点儿?|些)再?(?:[说讲答写发]|[给跟]我)/u;
const repeat=/(?:重(?:新)?|再|从头)(?:来|给我|[跟向对和]我|替我)?(?:哄|劝|鼓励|安慰|夸|道[个次]?|祝|评价?|讲|回答|回应|回复|解释|描述|说|写|念|读|邀请|表述|表扬|复述|形容|组织|答(?!应|案)|回我|回(?=一[遍下条次版])|播报|道歉|发(?![现生展烧]))(?:[我下个遍句吧呗嘛吗哈啦]|一[遍次回版条下哈句]|两句|试|[说讲]|$)|(?:重(?:答|发|讲|说|述|写|新(?:组织|描述|教[一下]|[讲说答评]))|改口)(?![过了])|重(?:复一[遍次回下]|新?问我)|^(?:再|重)来一[遍次回]|^重来(?:重来)?$/u;
const manner=/(?:[说讲答聊念喊夸写读]|回(?:[答复得]|(?=[长短慢快]))|描述|解释|评价|打字|表达|形容)(?:得|[一两几]句|话)?(?:再|更|稍微)?[\p{Script=Han}]{1,6}?(?<![的了这那哪])(?:一?[点些]儿?|一丢丢)(?=[吧呀嘛啊呢就呗啦好哈不儿的吗么]|$)|(?:[点些]儿?|一样|那[样种])(?:地|的|来|再|跟我|给我|和我|好好){0,3}(?:[说讲答聊喊夸写读]|回[我答复应]|表达|描述|解释|打字)|(?:说|讲|聊|喊)得?(?:像|跟).{0,10}(?:那样|一样|似的)|[字句段行][数子]?(?:控制|限制|压缩)在|(?:用|换|改|转|按|像|学|拿|照着).{0,12}(?:[白人官]话|口气|语气|那样|调调|语调|措辞|风格|口吻|口语|方式).{0,8}(?:[说讲答读写]|回我)/u;
const answerForm=/(?:好好|完整|直接|认真|慢慢|清楚|明确|正面|老实|干脆|正经|正常|乾脆|摊开|展开|捋[直顺]|顺着|连起来|(?:^|你)[先就](?=(?:回答|回我|说…|讲…)))(?:了|跟我|和我|给我|地|一点|一些)?(?:回答|答(?!应|谢|题)|描述|解释|回应|回[我一]|接一|告诉我|[说讲聊])|(?:说|写|答|讲|念|回|问|评|接|读|捋)(?:我)?一[遍次回版]|[说讲]给我听|[一两几]句(?:话)?[讲说][完清]|先说.{0,5}后[讲说]|[叫喊]我.{0,8}就[好行]|[别少](?:再)?[写发来整]小作文|(?:这|一|每)次[说问讲答]我?一[句个]|一[句条段]一[句条段]来/u;
const version=/(?:来|发|求|要|换|想听|给我?|有没|回|再)一?个?.{0,10}版(?:本|的|[行好成吧呀嘛吗啊么呢呗啦哈]|$)|(?:来|想听|发|讲|说|换)一版|[简短精长]版|给[一个我].{0,10}(?:回答|答复|回复)|[列排][个成出]?(?:一二三|列表|清单)|并排(?:列|[写说])|[分拆合](?:成|[一二三四五六七八九十几两俩])个?[字行段句条]/u;

export const refersToSpeech=s=>pointing.test(s)||fragment.test(s)||speech.test(s)||styleObject.test(s)||delivery.test(s);

export const denies=/(?:没(?:有)?|从没|未曾|并不|哪有|没叫|谁|不是|并非|别以为我|我不觉得).{0,6}(?:说|嫌|叫|希望|让|觉得|要求|要你|要你改|想让)|(?<!要)(?:不用|不必|无需|别急着|先别急着).{0,10}(?:改|换|更软|重[新说讲])|不像|没有像|我自己(?:刚才|说)|我在练|我该怎么|怎么(?:告诉|劝)|我(?:刚才|刚刚|说话|上句|这句|那句).{0,5}(?:太|好像|有点).{0,6}(?:硬|凶|尬|怪|像)/u;
export const praise=/(?:终于|可算|总算|倒是|已经|现在|这回|这次).{0,7}(?:能|会|肯|懂得|愿意|开始|知道)?(?:说[点句]?人话|好好说话|正常了|像人了|自然了)|(?:说|语气|讲|回|这句|这段).{0,9}(?:自然多|说得好|舒服|真好|真棒|顺耳|听着顺|贴切|很清楚|很自然|好听|真不错)|(?:喜欢|爱看|就爱听|挺喜欢|欣赏)你.{0,8}(?:这样|说|用|讲|回|聊)|(?:还|也)挺好[啊的呀了。！!]*$/u;

// Scope and polarity are checked before deciding what any local modifier
// changes. In "别写小作文" the work is a comparison to the previous reply.
const hypothetical=/(?:谁(?:说|让|规定)|难道|如果|假[如设使]|要是|要不要我|我想学|我在学|我练|我问问|请教|研究一下|(?:怎么|如何)(?:才能|能|把|让|跟(?!我说)|对)|^(?:我|要|我该)?(?:怎么|如何)(?:讲|说|写)|(?:你|我)(?:会|能)不会.{0,12}(?:生气|失落|难过|委屈)|是什么(?:书|歌|电影|梗|意思|用法)|(?:帮|替)我.{0,3}(?:说好话|说说好话|求情)|(?:用|[语英中文]文?).{0,4}(?:咋|怎么|如何)(?:读|说|写)|背不住|(?:哪[个种]|谁|你觉得|好奇|想知道).{0,18}(?:更|听着|听起来|显得|口吻|句号|语气|说法|表达|用词)|(?:你觉得|算不算|是不是|会不会).{0,12}(?:客气|说得|听着|听起来|重话|显得|语气|应该|不好|冒犯)|出自哪|(?:怎么|如何)跟[他她]|[哪什].{0,6}(?:时[候间]|梗|含义|意思|用法|区别|出处))/u;
const done=/(?:(?<!别再把我)[换改讲说写叫喊答]成.{1,12}了|已经.{0,10}[说讲改写]|重[讲说答写]了|曾[经想]|昨[天地晚].{0,12}(?:[说讲写]了|重[答说写])|(?:我|你).{0,8}(?:改过|说过|讲过|换过|换了|改了)|(?:上次|上回|当时|昨天|以前|平时|刚才).{0,12}(?:让你|请你|求你|叫你)|(?:是|来自|出自).{0,10}(?:要求|主意|意见|命令|原话|建议|台词)|(?:以前|原来|刚才|当时|昨天).{0,8}(?<!对|教|跟|给)我(?:在|正|说|讲|问))/u;
const postpone=/(?:暂时|现在|目前|先|这会儿?)(?:先|就)?(?:别|不用|不要|不必|不急)(?:动|急|换|改|重|再说|再来|重复)|等(?:一会儿?|会儿?|下|明天|会再)|(?:以后|下次|明天|待会儿?|回头|稍后)(?:再|有空)(?:请|说|让|改|换|找|聊|叫|来|给|讲)/u;
const positive=/(?:也行.{0,16}也行|都可[以爱]|挺|真|很|好|太|越来越|特别|就|还|更|算|终于|比较|最).{0,5}(?:贴心|省心|可爱|好听|顺耳|好笑|有趣|好懂|清楚|可算|有意思|自然|贴切|形象|舒服|有道理|有灵魂|喜欢|好玩|真棒|好用|好看|整齐|好[多些啦了]|像那么回事|亲切)|(?:我|就|最|特别)[喜欢爱].{0,7}你|(?:笑死我|表扬|夸夸|收藏|有意思|我懂了)/u;

// A second clause can disambiguate the first one: past speech, a
// hypothetical, a question about wording and a request to speak are
// different acts even if the quoted content is the same.
const metalinguistic=/(?:算不算|你觉得|你认为|你说我|哪[个种句]|有没有人|(?:这|那)(?:么说|句话|个说法|句|话)).{0,16}(?:怎么样|可以吗|合适|合不合|适合|管用|像哪|[啥什].?意思|会不会|要怎么|会让|听起来|显得)|(?:故意|是[我他她].{0,6}(?:发的|说的|提的)|来源|引用|是.{0,10}(?:要求|建议|指引|评语|主意|原话|台词)|写[在进]|[放写]进.{0,6}[里中])|(?:会[不让]|能[保让]|我就会|是为了|该不该|要不要我|我[该能]不[该能])|(?:你[说看]|感觉|显得|听着|读着|[看读听]着).{0,8}像.{0,6}吗|(?:跟|对|向).{1,5}这么说/u;
const otherDeed=/(?:[他她]把|[他她]说|(?:请|让|叫|告诉|教)(?:他|她|别人|我把)|(?:把|发到|给)群|发进|(?<!缩)写给|[您你]答应|删了?我|求助|没征得|没同意|拉我进|输入法|录音|打电话|接电话|(?:当着|背着|未经|偷偷)|半夜|[你我].{0,8}(?:撤回|被撤|撤掉)|说了[要会去给帮]|明明|通知[上里])/u;
// Share the pronoun boundary with optional first-person recall. A
// pronoun after 给, 跟 or 叫 can be the object of an instruction.
export const authorPronoun=/(?:^|(?<!给|跟|问|发|对|喊|叫|回|管|答|替|和|向|夸|把|劝|听|帮|到|得|别|同|诉))我/u;
const author=new RegExp(authorPronoun.source+/(?:的|自己|平时|曾经|上次|刚才|已经|昨天|今天|明天|刚刚?|以后|原来|马上|刚|就|也|要|将|还|在|才|能|也要|会|想|从小|试试|本来|每次|准备|打算|等会儿?|刚好|算是|先|都|好像|反复|一直|爱|总|常){0,5}(?:[写录说讲念发打叫喊问改换夸回读]|[这那][句段条]|[录语]音|用|学|再[讲说]|重[说讲写]|复述|照|按|练|加|把|填|捋|去掉|试|翻译|嫌|收藏|记下)/u.source,'u');
const requested=/(?:我(?:还|就|也|只)?(?:想[听看让]|希望|要听|麻烦|求|请|让|要)你|我说你[别回]|[给跟向和对]我[讲话说唠聊]|(?:你|请|求)(?:能不能|可不可以|再|[就别把改换回能])|别把我|[回喊叫答]我)/u;


// A statement of purpose or a first-person account can license a following
// omitted subject. Reopen it only when the speaker addresses us again.
const account=/^(?:我(?:[跟和]|觉得(?!你)|以前|昨天|最近|在|刚[才刚]?|打算|准备|有时|听[见到])|(?:我们|咱们|我俩|咱俩|咱两个)(?!聊|说|讲|别|不要|换)|[他她它]|最近|上周|上个(?:月|学期|礼拜)|本来|打算|准备|刚学|梦[见到]|就爱)/u;
const narrated=/(?:[你我]差点|听人说|[他她].{0,8}(?:[叫喊讲说]|把)|[你我]俩.{0,10}闹|[跟和].{1,9}吵|[说讲打发写]了[一两]|(?:问我.{0,5}(?:能不能|是否|可不可以)|[让劝教]我(?:能|可|把|别|重|再))|[你我]们.{0,8}(?:互相|还得|必须|准备)|来不及|无话不[说谈]|也记不住|怎么[读写]|[都早]就说[过了]|^说了|^你曾经|^别人说|[说讲]话(?:的?时候|时)|(?:[他她]|同事|同学|老师|老板).{0,6}回我(?:的|了)|(?:那个|这个).{1,6}的[说讲]话)/u;
const cancel=/(?:先别|(?<!要)不(?:用|必|要|需要)|无需|别)(?:你|再|重新?|急着)*(?:改|换|重|说一遍|讲一遍|解释了|重复)|(?:[说讲]好[了过]?(?:别|不)|[跟对]你[说讲](?:了|过)?(?:别|不)).{0,20}(?:你还|你又|还是|照样)|我(?:曾|上次|刚才|昨天|刚|之前|当时).{0,8}(?:要求|让|叫|请)你/u;
const elsewhere=/(?:[我他她]的|[我他她][写发]的).{0,6}(?:笔记|论文|申请|邮件|文章|稿子)|稿子里|[稿剧脚]本|[这那](?:[页篇本]|部(?!分))|聊天(?:记录|截图)|打印机|气泡|把[我他她][这那]句|[我他她]的?稿子|[讲致演]稿|作文|简历|[剧书戏]里|台词里|电影|小说|说明书|文案|海报|通知|贺卡|歌词里|录音里|发到.{0,8}群|给[他她]|请假条|[英中]文怎么|邮件|申请书|论文|(?:翻译?|译)成|帮我(?:写|翻译|润色)/u;
function blocked(s,pieces){
  if(postpone.test(s)||otherDeed.test(s)||cancel.test(s))return true;
  // Asking why an edit was made is a challenge to an action already taken.
  if(/你.{0,6}把[^，,]{1,20}[删改换去撤]掉?了[，, ]+(?:为什[么啥]|干嘛|凭什么|什么意思|怎么回事|谁让)/u.test(s))return true;
  if(/(?:你|我).{0,8}答应(?![得的])|[没不]看清.{0,12}撤|听[见到].{0,9}[叫喊]我|说了(?:别|不[要用许])|不像|谁说|没人让|也行.{0,16}也行|[语文词](?:要|该)?(?:怎么|咋|如何)(?:读|说|写)|[我他她]收回|等我.{0,12}再[回说]|是我让.{0,10}的|(?<!人)的话.{0,8}(?:就|可能|会)|是.{0,10}的习惯|[我他她][写发]的.{0,5}(?:公告|通知|文章|消息|草[案稿])|(?:打字|讲话|吃饭).{0,6}的时候.{0,5}[戳碰吵]/u.test(s))return true;
  if(denies.test(s.replace(/[，,]/gu,'\n'))&&!/[，, ](?:.{0,6})(?:再[讲说答]|重新?[讲说答])/u.test(s))return true;
  // A comparison can describe the desired delivery.
  if(/说话.{0,5}不算[数话]?|你(?:上回|上次|昨天).{0,12}发了/u.test(s))return true;
  const discussion=/(?:[讲说聊](?:一?[下讲说]|到)?[这那][本部]|[这那][部本].{0,10}(?:只[讲说聊]|怎么[讲说聊])|别用.{0,12}[讲说]法)/u.test(s);
  // An apparent text can be the comparison itself. A separately supplied
  // work or a determiner before the object still belongs to that work.
  const material=pieces.filter(p=>!deliveryFrame(p)).join('，');
  return elsewhere.test(discussion?material.replace(/[这那][本部]/gu,''):material)&&!/(?:像|跟).{0,10}(?:那样|似的|一样|说明书)|(?:用|按).{0,10}(?:那样|口吻|语气)|[说讲]得像|(?:重(?:新)?|再)评价|[人白]话|[听看]得?懂|你[那这][句段]|[删去别].{0,6}旁白|别(?:再)?[写发来整]小?作文/u.test(s);
}

const requestedForm=/(?:用|按|照).{0,14}(?:[中英日]文|语[气序调]?|口吻|方式|腔|那样|话|句|样子|意思|文字).{0,10}(?:[讲说念]|回(?:[我答复下]|$)|答我|邀请)|[中英日]文回[下我]|[讲说聊]两句|[讲说]现代|^换句|[喊叫]我.{0,6}吧|[捋理]一遍|[说念]出来|正常打|好好鼓励|播报一下|给我[说讲]一[次回下]|[给来]我?个?结论|[用换].{0,9}(?:语气|口吻|语言)|给我.{0,6}着[说讲]|[说讲]下|[按照].{1,15}回我|再发(?:一|下|吧|吗|$)|[这那]段.{0,12}[说讲]|你回[长短]点|[挑选]一个告诉我|[把给].{0,12}好好打|你(?:就|在).{0,6}回我/u;
const clock=/(?:[零二三四五六七八九十两\d]点|一点(?:钟|半|[零一二三四五六七八九十几\d]))/u;
// A regional habit describes a group. The next clause can still
// address the speaker directly and request a different delivery.
const custom=/(?:你们?(?:老家|家乡|家那边|[这那](?:边|儿|里))|你们(?:家|当地|班|学校)).{0,10}(?:说话|讲话|语速|口音).{0,8}(?:都|总是|平时|一般|这么|那么)/u;
// In a request to paraphrase, the subject of the embedded sentence is
// not the author of the request. Require a governing imperative first.
const embedded=/(?:复述|重述|重复|解释|概括|总结)(?:一[遍次下])?我(?:刚才|刚刚|之前|前面|刚)?[讲说问写]/u;
// A quantity or heading by itself may belong to an ordinary event. Bind
// editing, ordering and limiting operations to the form of the requested
// answer, including instructions where the topic comes before the verb.
const formatPart=/(?:[问令述叹短长]句|音标|序号|停顿|标记|[中英日]文|[字词句]数|[一两三四五六七八九十几\d]个?[字句词行栏段列]|[对列图]表|表格|清单|段落|结论|开头|结尾|排版|例子|步骤|笑话|[前后]半段|[问叹冒引]号)/u;
const formatChange=/(?:[改换弄归变排分写压缩]成|整理成?|[加带标]上|标(?:一?下|出)|[分拆]开|这样排|[先只就]留|放(?:在|到)?(?:开头|最[前后])|[重编]新?排|[编排]个?序|列出|[不别]加|换个|加个|单独占)/u;
const units=/(?:一[小大]?[步节条句行段字词项问答])(?:一[小大个]?[步节条句行段字词项问答])|^(?:请|你)?一次(?:发|回|说|写|给)[一两三四五六七八九十几\d]+[个句行条]/u;
const setting=/^(?:你|咱们?)?(?:[下这][次回]|[以今之]后|[前后下]面|接下来)|(?:的时候|一律)/u;
const voice=/(?:[讲说聊写]|提[到及]|一次发|解释|描述|打招呼|指路|举例|示范|教我|回[答复应]|报(?:时|价|数|温度))/u;

// Distinguish an instruction with a topic from an invitation to talk,
// a question about a possible instruction or an appraisal of its wording.
const reflection=/^你?(?:真的|还)?(?:会不会|想不想|愿不愿意|愿意|会)(?:认为|觉得|介意|想|希望|喜欢|陪我|跟我|和我|对我)|^(?:谁(?:规定|叫|让)|难道|要不要我|请问谁|你(?:想听我|觉得|认为|知道)|你?记得|你?(?:之前|昨天|当时)(?!那|这|的|[讲说写]的))|(?:应不应该|会不会|合不合适|合适吗|是什么(?:意思|用法)|学会怎么|为什么没|[讲说写]的时候$)/u;
const abruptAction=/说([\p{Script=Han}]{1,4})就\1/u;
// A negative comparison can address the delivery itself. If another
// action follows the comparison it governs that action instead.
function voiceComparison(p){
  const frame=/^(?:请|你|能不能|可不可以){0,3}(?:别|不要|不用)(?:再|总是|老是|总|老|一直){0,2}(?:太|过于|这么|那么|这样|那样)?(?=像|跟)/u.exec(p);
  if(!frame)return false;
  const object=evaluation.exec(p.slice(frame[0].length));
  return object?.index===0&&/^(?:一样|那样|似的)?(?:(?:跟我|对我|给我)?(?:说话|讲话|回答我?|回我))?[吧啊呀嘛吗了]*$/u.test(p.slice(frame[0].length+object[0].length));
}
const invitation=/^请?(?:你|我们|咱们?)?(?:可不可以|能不能|可以|能|要不)?(?:先|出来|来|再)?(?:[跟和陪给]我)?[讲说聊](?:一?两|几)句话?(?:([好行])不\1|[好行]吗|可以吗|[呗吧呀啊吗嘛呢])?$/u;
// Ordinary questions still belong to this contact. Only withhold an
// instruction when it is itself the object of the question or premise.
export function discussesSpeech(s){
  return (/^(?:要是|如果)/u.test(s)||reflection.test(s)&&!/[，,？? ]+.+/u.test(s))
    &&(idiom.test(s)||repeat.test(s)||manner.test(s)||formatChange.test(s)&&refersToSpeech(s)||/再问一[遍次]/u.test(s));
}
const exclude=/(?:跳过|略[过去]|省[去掉了]|[不别](?:要|用|再|去|先|给我|跟我){0,3}(?:[讲说聊谈提问]|透|跳|猜|分析|解释))/u;
const limit=/^(?:你|请|那|先)?(?:[光只就][讲说聊]|从.{1,10}(?:开始|起)(?:[讲说]|教我)|[讲说]到)/u;
function alternative(p,next){
  if(!next||reflection.test(next)||narrated.test(next)||done.test(next)||account.test(next)||author.test(next))return false;
  if(/^(?:你|请|咱们?)?先/u.test(p)&&(voice.test(p)||formatPart.test(p))&&/^再(?:[说讲写谈报]|告诉我|解释|分析|列出)[^吧呀啊呢了]/u.test(next))return true;
  if(/^(?:你|先|请)?(?:别|不[要用])/u.test(p)&&/^(?:[选挑].{1,10}的[说讲]|我(?:就|只)?想听[一两几]?句)/u.test(next))return true;
  if(exclude.test(p)&&(limit.test(next)||/^我(?:就|只)?想听/u.test(next)))return true;
  return limit.test(p)&&exclude.test(next);
}
function specifiesForm(p,whole,request,next){
  if(/^(?:我|[他她]们?)|(?:谁让|擅自|已经|怎么(?:会|又|能)|[你我]会|了[吧吗呢啊]?$|怎么[加改排写])/u.test(p))return false;
  const form=formatPart.test(p),speaks=voice.test(p),pattern=setting.test(p);
  const direct=request||/^(?:只|不加|从|做个|通过|[一每]句|排成|[浓压]缩|在你|回[我答复])|试试|能.{0,12}吗$/u.test(p);

  if(alternative(p,next))return true;
  // A format chosen for an answer may precede or follow its speech verb.
  if(direct||pattern){
    if(/(?:按|照|用|换成?|从).{0,10}(?:语|方言|拼音|人称|视角|角度|口吻|方式|那样|这样).{0,7}(?:[讲说念答]|回[复答我])/u.test(p))return true;
    if(/(?:[只就]回|回答|回复?|列)(?:给?我)?(?:一?[个份张])?(?:表格|清单|列表|[一两三四五六七八九十几\d]个?[字句行词])|列一?个.{1,8}的(?:表格|清单|列表)/u.test(p))return true;
    if(/[按照].{1,10}[分排].{1,8}(?:[说讲写]|给我一[遍次])|[别不]要?跳.{0,4}步骤|直接往下[答讲说]/u.test(p))return true;
    if(/单独.{0,8}(?:发我|[写答回]出来)/u.test(p)&&/^(?:让我|方便|我好)/u.test(next))return true;
  }
  // Form and amount. A classifier such as 条 alone could describe an object.
  if(units.test(p)&&(speaks||form||/来[啊呀吧嘛]?$/u.test(p)))return true;
  if(formatChange.test(p)&&(form||pointing.test(p)||speaks&&pattern||/[听看读]得懂/u.test(p))
    &&(direct||pattern||/(?:重新排版|分开写|[标列]出|放到最[前后])/u.test(p)))return true;
  if(/^(?:再|更|稍微)?(?:[长短]|精炼|简短)一?[些点]儿?[吧吗啊呗嘛呀]?$|^(?:就|只)?(?:回|答)我?(?:个|一[个句声]).{1,8}就[好行]|^(?:就|只)答(?!应).{1,6}还是/u.test(p))return true;
  if(/^(?:请|给我?|来|做|列|整理).{0,12}(?:[对比照]的?表|表格)|(?:菜谱|教程|步骤|流程|清单|方案|攻略).{0,6}(?:能|请|帮|麻烦).{0,6}(?:[加标带]上|列出)/u.test(p))return true;
  // Answer order and the scope of the next turn. 先说 without a second
  // constraint can simply be an invitation to take the floor.
  if(/(?:开头|结尾|[前后]面)(?:就)?[讲说写].{0,5}(?:结论|原因|重点)|从.{1,10}(?:开始|起)[讲说聊]|[先只][讲说].{0,10}(?:[再后][讲说]|[到透完清])|[只就]挑.{1,8}[讲说]$|只把.{1,10}[讲说]透/u.test(p))return true;
  if(/(?:^|[先请]|(?:[前上]面|你的?).{0,8})[按照].{1,12}(?:排(?:个?序|一?下|版)|列(?:出|成)|重排)/u.test(p))return true;
  if(/(?:[先只](?:跟我|给我)?[讲说聊]|[也再]说说)/u.test(p)&&/(?:放(?:在|到)?(?:后面|最后)|[上前]一?条只|先不[讲说]|[其别]他.{0,4}不[讲说]|(?:别|不要)(?:提前)?[透剧])/u.test(whole))return true;
  if(/^(?:就|只)(?:保)?留/u.test(p)&&/(?:其他|别的).{0,6}不[讲说提]/u.test(whole))return true;
  if(pattern&&speaks&&/(?:一律|[全都先只][用拿改换把讲说按]|就用|按.{1,8}来排|先[跟给]我[讲说].{1,5}的|用.{1,10}(?:区分|说明|表示)|(?:带|加)上|统一用)/u.test(p))return true;
  // Manner explicitly applied to the addressee's speech.
  if((direct||pattern)&&/(?:用|按|通过|换成).{1,12}(?:[口语]气|口吻|[\p{Script=Han}]{1,4}话|方式|腔)(?:[给跟陪]我|[来整]一|[说讲答写])/u.test(p)
    ||/腔(?:再|重)?来一[次遍回]/u.test(p))return true;
  return (direct||pattern)&&/(?:[改换]叫我|叫(?:我)?(?:[全本]名|名字就[行好])|(?:以后|今后)[喊叫]我|用.{0,6}数字(?:好吗|吧|就|$)|别.{0,6}(?:剧透|备选))/u.test(p);
}
const newContent=/(?:说|讲|写|编)(?:一?[个篇段]|首)?.{0,6}(?:故事|小说|童话|笑话)/u;

// An elliptical request can constrain the answer without a verb like 说.
// Require a complete imperative, including the limit on an otherwise open
// choice. A trailing noun ("选一个颜色") belongs to a different task.
const suffices=/(?:就(?:[行好够成]|完)了?|好了)$/u;
const comfort=/(?:哄|鼓励|安慰|劝|吐槽)我?[一两三几]句/u;
function replyForm(p,next){
  const stem=p.replace(/(?:([行好成])不\1|[行好成]吗|可以吗)?[呀吧嘛啦呗哦啊哈]*$/u,'');
  const enough=suffices.test(stem);
  const core=stem.replace(suffices,'').replace(/^(?:(?:这[次回]|这会儿?|现在|[今往]后|接下来|后面|以后)的?)?(?:请|麻烦)?你?/u,'');
  if(/^从.{1,10}(?:开始|起)教我$/u.test(stem)&&!/^从(?:小(?:就|开始|起)|.{1,6}(?:岁|年级|以前|时候))/u.test(stem))return true;
  if(!next&&/^(?:先|就|只)(?:(?:鼓励|哄|安慰|劝)我|陪我吐槽)[一两三几]句$/u.test(core))return true;
  if(enough){
    if(/^(?:就|只|直接)(?:[帮替]我)?[挑选]一[个项条种]$/u.test(core))return true;
    if(/^[只光](?:保?留|给我)(?:最.{1,8}(?:[俩仨]|[一两三几\d][个项条款])|[一两三几\d][项条点]最.{1,6}的)$/u.test(core))return true;
  }
  if(/^哪(一?[条个点项种])[^你我他她别]{1,8}?[说讲答]哪\1$/u.test(core))return true;
  // A demand for a commitment can introduce a real question.
  if(/^(?:就|直接)?给我?[个句]?(?:痛快|明白|准|实在)话$/u.test(core))
    return !next||/^(?:别|不[用要必]).{0,8}(?:[讲说]|分析|解释|列举)/u.test(next);
  if(/^(?:先|就)?来[找带起开挑]个?话[题头]$/u.test(core)&&p.includes('你'))return !/(?:别|不想|不要|不愿|拒绝)/u.test(next);
  if(/^(?:[只就先]|一路|全程)?(?:提示我|给我一?点?提示)$/u.test(core)&&enough)return true;
  if(/^(?:数字|数目|金额|日期)(?:都|全|统一|一律)?(?:打|用|写成?|改用)(?:阿拉伯(?:数字|的)|(?:中文|汉字|大写|小写)(?:数字)?)$/u.test(core))return true;
  if(/^(?:先|就)?把(?:[这那][一整]?[个串])?([哈嘿呵嘻嗯啊哦])\1+(?:去|删|拿|省)[掉了]$/u.test(core))return true;
  if(/^[这那](?:话|一?[句段])你(?:学|模仿)(?:学|一?下)?[\p{Script=Han}]{1,8}(?:咋|怎么|如何)[说讲念]的?$/u.test(core))return true;
  // A change of register and the requested speech act can be separate.
  return /^(?:(?:好话|客套话|恭维|夸奖|表扬)就?[省免]了|(?:给我)?来点.{1,4}的)$/u.test(core)
    &&/^你?(?:直接|给我|就|只)(?:挑[刺错]|挑毛病|批评|指出|[骂训])/u.test(next);
}

// These are complete predicates. Keep the difference between a comparison
// or elliptical reaction and a request to edit or repeat specific words.
// In particular, a transitive 绕 with a route or landmark is not a manner.
const register=new RegExp('^(?:'+delivery.source+')$','u');
const directOpening=/^(?:虚照|那)?(?:请|麻烦)?(?:你|您|咱[们俩]?)?(?:能不能|可不可以|能否|要不)?/u;
const modalEnd=/了?(?:([成好行])不\1?|[成好行]吗|可以吗)?[吧啊呀嘛呢哈呗啦了]*$/u;
function deliveryFrame(p){
  const core=p.replace(directOpening,'').replace(modalEnd,'');
  if(/^(?:别|不要|少)/u.test(core)){
    const verb=core.replace(/^(?:别|不要|少)(?:再|总是?|老是?|又|光|只|[对给跟向]我){0,3}/u,'');
    if(/^(?:绕(?:弯[子儿]?)?|[写发来整]小作文|上价值|卖关子)$/u.test(verb))return 'request';
    if(/^(?:复述|重复|照搬)我(?:刚[才刚]?)?(?:[讲说问写]过?)?的(?:话|问题|原话)$/u.test(verb))return 'request';
  }
  const words=/^[讲说](?:一?[句点些]|两句)(.{1,5}?)的?话$/u.exec(core);
  if(words&&register.test(words[1]))return 'request';
  if(/^(?:我)?(?:想听|希望|要听)你(?:自己|亲口)[讲说答]$/u.test(core))return 'request';
  if(/^[讲说](?:白|明白|清楚|直白)了[呢嘛]$/u.test(p.replace(directOpening,'')))return 'feedback';
  const reaction=/^(?:怎么|咋)(?:又|还|老|总)(?:开始|变得)?(?:这么|那么)?(.+)$/u.exec(core);
  if(reaction&&register.test(reaction[1]))return 'feedback';
  const soften=/^收一?收(?:[这那]股)?(.*?)(味儿?|腔)$/u.exec(core);
  if(soften&&(!soften[1]||register.test(soften[1])||register.test(soften[1]+soften[2])))return 'feedback';
  if(/^你(?:又|还|这?是)?(?:在|搁这儿?)(?:[给跟对]我)?[读念背](?:稿子?|说明书|报告)[呢啊呀吧啦嘛了]*$/u.test(p))return 'feedback';
  return '';
}

// Only an explicit instruction can outweigh a subordinate explanation
// of what the speaker got wrong, e.g. “再说一次，我刚才听错了”.
function directReading(sentence){
  const s=sentence.replace(/(?:别|不(?:要|用)|先不)(?:联网|上网|搜[索查]?|查[询找]?)[了啊]?[，, ]+/gu,'')
    .replace(/^(?:我(?:刚才|刚)?的?)?引用的?(?=[这那]一?[句段条])/u,'');
  const pieces=s.split(/[，,？?\t ]+/u).filter(Boolean);
  if(!s||blocked(s,pieces))return '';
  const first=pieces[0]||'';
  const reported=account.test(first)&&!/^咱们.{0,12}的时候/u.test(first)||/^我/u.test(first)&&author.test(first)&&!requested.test(first);
  let follow=false,feedback=false;
  for(const [i,p] of pieces.entries()){
    const prior=follow;
    follow=false;
    const directed=addressed.test(p)||directive.test(p);
    const prompt=opening.test(p)||directed||/^想听|你(?:[说讲回]得|用|把|换)|能给我|[叫喊]我.{0,5}吧/u.test(p);
    // A first-person manner clause describes the contact. Likewise a bare
    // 说 introducing a second proposition can continue someone else's story.
    if(/^我(?!们)[^你]{0,10}(?:讲话|说话|[写说讲回]得)/u.test(p)&&!requested.test(p))continue;
    if(p!==first&&/^[讲说](?!话|得|法|明|清|重点|人话)/u.test(p)&&!prior&&(/^[说讲](?:在|跟|希望|想|要|[你我他她]|以后)/u.test(p)||/(?:[他她]|了)/u.test(first)&&!manner.test(p)))continue;
    if(/[喊叫]我(?:[去来做]|起床|[爸妈哥弟姐妹].{0,2}[来去])/u.test(p))continue;
    // After another task 再 can order two actions, rather than repeat a reply.
    if(i&&!prior&&/^再发给?我(?:确认|签字|审核|过目)/u.test(p))continue;
    if(narrated.test(p)||abruptAction.test(p)||reflection.test(p)||invitation.test(p))continue;
    const frame=deliveryFrame(p);
    if(frame&&!reported){
      if(frame==='request')return frame;
      feedback=true;
      continue;
    }
    if(!directed&&custom.test(p))continue;
    const quotedObject=embedded.exec(p);
    const governs=quotedObject&&directive.test(p.slice(0,quotedObject.index));

    // The past tense of the object is not the tense of its governing verb.
    if(!governs&&done.test(p)&&!/^你把/u.test(p))continue;
    if(!account.test(p)&&!reported&&!hypothetical.test(p)&&(governs||/^(?:你|请|就|能不能|可不可以|先){0,3}[按照]我[问说]的[答回讲说]/u.test(p)))return 'request';
    if(!requested.test(p)&&(account.test(p)&&!/^咱们.{0,12}的时候/u.test(p)||author.test(p)&&!governs||reported&&!prompt&&!/^刚/u.test(p)))continue;
    // A limiting adverb can govern a direct edit of the delivered wording
    // without a result complement ("改成…"). Never grant it write access.
    if(!reported&&!hypothetical.test(p)&&/^(?:请|你|能否|麻烦你)?只(?:改|换|调整)(?:上|这|刚才那?)一?[段条句](?:话)?的?(?:语气|措辞|口吻|表达|说法)[吧啊]?$/u.test(p))return 'request';
    const again=repeat.test(p),edit=adjust.test(p);
    const head=i===0||i===1&&/^(?:虚照|(?:再|重新?)来(?:过|一[次遍回])?)$/u.test(first);
    if(head&&!reported&&!hypothetical.test(p)&&replyForm(p,pieces[i+1]))return 'request';
    // A measure of comforting speech can be a refusal, a disclosure or
    // a complaint. Require an explicit turn constraint in isolation.
    if(comfort.test(p)&&!edit&&!manner.test(p)&&!requestedForm.test(p)
        &&(!again||/(?:别|不想|不需要|不[必用要]).{0,6}再/u.test(p)))continue;
    if(!again&&(praise.test(p)||!edit&&(positive.test(p)||metalinguistic.test(p))))continue;
    const object=pointing.test(p)||styleObject.test(p);
    const piece=fragment.test(p)||p.includes('…')&&/(?:把|[改换去删省撤]|别用|就说|就好)/u.test(p);
    const verb=speech.test(p)||/(?:[喊叫]我|安慰|聊天|再问|直呼)/u.test(p);
    const mode=delivery.test(p);
    const request=prompt||/^(?:刚[才刚]?|上面|[上这那前后]一?[句段条]|最后|后面|还是用|这回|这次)|[吧呗嘛]$/u.test(p);
    const how=manner.test(p)&&!clock.test(p),idiomatic=idiom.test(p);

    // An unaddressed statement followed by praise can describe someone
    // else's way of speaking. It gives no imperative force to a slogan.
    if(idiomatic&&!request&&positive.test(pieces[i+1]||''))continue;
    if(object&&/会怎么(?:跟我|对我|给我)[讲说]/u.test(p))return 'request';
    if(hypothetical.test(p)&&!again&&!(object&&degrees.test(p))&&!how&&!idiomatic)continue;
    if(specifiesForm(p,s,request,pieces[i+1]))return 'request';
    if(newContent.test(p)&&!piece&&!/重[说讲写]|重新/u.test(p)&&!how)continue;
    follow=object||piece;
    if(idiomatic||how||voiceComparison(p)||/^([\p{Script=Han}])\1([\p{Script=Han}])\2[讲说](?:两句|几句)/u.test(p))return 'request';
    if((object||prior||piece&&request)&&/(?:重|再)来一[遍次回]/u.test(p))return 'request';
    if(again&&(request||object||prior||verb||/^(?:重来|重讲)|(?:把|按).{0,10}再[讲说评]/u.test(p)))return 'request';
    if(version.test(p)&&prompt||answerForm.test(p)&&(request||object||prior||mode||/^(?:顺着|捋[直顺])|吗$/u.test(p)))return 'request';
    if(request&&requestedForm.test(p)||prior&&/再来$/u.test(p))return 'request';
    if(/(?:像|按|照).{1,14}(?:样|似的)(?:跟我|给我|再|来|地){0,3}(?:哄|鼓励|邀请|安慰|[讲说答劝夸])|[断分]个?句|[用按].{1,8}话(?:[讲说答]|再)/u.test(p)&&!account.test(p))return 'request';
    if(edit&&(object||prior||piece||verb&&prompt)&&(request||/^(?:上[个句]|后[半面])/u.test(p)))return 'request';
    if(directed&&(object||prior||piece||mode&&/(?:官方|端着|客气|机械|生硬|肉麻|客套|阴阳|说教|啰嗦)/u.test(p)))feedback=true;
    if((object||prior||mode||piece&&request)&&degrees.test(p)&&(request||prior||verb||object&&mode))feedback=true;
    if(verb&&(directed&&/(?:再|[说讲写]得|方式|那[样套]|那[么种]|如此|每[回次]|打字|来[点一]|反问|一口|夸我|夸张|别老|[回接]我|喊我)/u.test(p)
        ||prompt&&/(?:就[好行]|用.{0,15}[讲说答念]|一次|一遍|[讲说](?:完|下|清楚|明白|仔细|具体|通俗))/u.test(p)))feedback=true;
    if((object||prior||piece&&mode)&&(evaluation.test(p)||mode&&negative.test(p)||negative.test(p)&&styleObject.test(p)&&prompt)
      ||/^你(?:真|也|好|简直|太|像|跟|很|怎么)/u.test(p)&&evaluation.test(p)&&mode)feedback=true;
  }
  return feedback?'feedback':'';
}
// Resolve use versus mention before interpreting a cue. Chinese permits a
// complete utterance as the head of a noun phrase without quotation marks,
// and both the speaker and a following measure can be in another bubble.
// Only the projection for routing is scoped. Neither model loses any text.
const measure=/(?:[这那](?:[一二三四五六七八九十几两\d]+个?[字词]|一?句话?|个?(?:词|说法))|(?:的?[英日中]文)?(?:怎么|如何|咋)(?:翻译?|译|[说讲])|(?:是?什么意思|啥意思))/u;
const speaker=/^([^你，,：:]{1,24}?)(?:[喊吼]|叫道|[说讲问])(?:道|了?[一两]?[声句])?[：:]?(.*)$/u;
const disavow=/(?:^(?:我|刚才|其实|只是|是|在|跟你|和你){0,5}(?:[说闹]着玩|开个?玩笑|逗你|不是[说指]你)|^(?:别当真|[这那]是.{0,12}台词|台词是))/u;
function utterance(p){
  // A completed speech predicate can omit its subject after a pause.
  const continued=/^(?:[喊吼叫说讲问])(?:道|了[一两]?[声句]|[：:])[：:]?(.*)$/u.exec(p);
  if(continued)return continued[1];
  const source=speaker.exec(p);
  if(!source)return;
  // An adverb or an imperative before 说 does not introduce a speaker.
  // A recipient after the speaker is not the grammatical subject.
  const who=source[1].replace(/[给跟对向]我$/u,'');
  // A one-character speech verb can instead begin a longer word.
  const head=opening.exec(who)?.[0];
  const order=head&&(head.length>1||!speech.test(head)||!tokenizer||tokenizer.segment(who).containing(0)?.segment===head);
  if((who.length>1||/^[他她]$/u.test(who))&&!order&&!addressed.test(who)
    &&!directive.test(who)&&!register.test(who)&&!pointing.test(who)&&!/^咱|^虚照/u.test(who))return source[2];
}
function mentioned(p,previous,prior){
  const noun=measure.exec(p);
  if(noun){
    const head=p.slice(0,noun.index)||previous;
    if(head&&(head==='…'||directReading(head))&&!/^(?:请|把|改|换|删|压|去|你把)/u.test(head))return true;
  }
  if(previous&&(disavow.test(p)||/[这那][样么][讲说]/u.test(p)
      &&metalinguistic.test(p.replace(/[这那]样[讲说]/u,'这么说')))&&directReading(previous))return true;
  // A vocative can stand between a speech verb and its complement. Bind
  // it to that speaker, except when the contact calls us by name.
  const vocative=prior&&previous!=='虚照'&&/^[\p{Script=Han}]{1,4}$/u.test(previous)
    &&!/[我你]/u.test(previous)&&utterance(prior)==='';
  const words=vocative||previous&&utterance(previous)===''?p:utterance(p);
  if(words&&(directReading(words)||evaluation.test(words)))return true;
  if(/^(?:我|他|她)(?:自己|本人|也|就|真|好|简直|怎么|有点){0,3}(?:像|跟)/u.test(p)&&evaluation.test(p))return true;
  // An object after a complete-looking imperative defeats a bare idiom.
  return /^(?:你)?(?:别|不要)(?:再|老|总是?)?(?:绕|装了|端着).+/u.test(p.replace(modalEnd,''))
    &&!deliveryFrame(p)&&!voice.test(p)&&!delivery.test(p.replace('端着',''));
}
export function speechScope(s){
  const parts=[...s.matchAll(/[^，,。！!？?；;\n\t ]+/gu)];
  const last=parts.findLastIndex(([p],i)=>mentioned(p,parts[i-1]?.[0],parts[i-2]?.[0]));
  if(last<0)return s;
  // Reopen only a fresh, independently addressed direction. A pronoun
  // inside the quoted utterance cannot do this by itself.
  const rest=s.slice(parts[last].index+parts[last][0].length);
  const tail=rest.match(/(?:[。！!；;\n]\s*(?=你|请|麻烦)|[，,。！!；;\n]\s*虚照[，, ]+)([^。！!；;\n]+)[。！!]*$/u);
  return tail&&directReading(tail[1])?tail[1]:'';
}
export const speechReading=sentence=>directReading(speechScope(sentence));
// These apparent commands express neither a standing preference nor
// an invitation to record the literal words as a fact about the contact.
// Narrowing a former speech cue to its actual object cannot turn it into
// authorization for a memory write, including after a time or place.
export const ambiguousSpeech=s=>/(?:别|不要)(?:再|总是?|老是?)?绕/u.test(s)
  ||s.split(/[，,。！!？? ]+/u).some(p=>p.startsWith('你')&&abruptAction.test(p)||invitation.test(p));
export const styleAct=s=>!!speechReading(s);

// The caller supplies the antecedent. Require a whole direct request here:
// 再想想 can be quoted, negated or govern a new question. An instruction
// to repeat an answer or stop giving examples is insufficient by itself.
const careful=/^(?:再|重新)?(?:认真|仔[细細]|好好|用心)(?:一?[点些]儿?|地|的)?再?/u;
const thinking=/^(?:想(?:一?[想下遍次]|清楚|明白|透|好)|思考(?:一?下|思考)?|考[虑慮](?:一?下|考[虑慮])?|琢磨(?:一?下|琢磨)?)看?$/u;
const replyTail=/(?:然后|之后)?再?(?:重新|重(?=答))?(?:给我(?:一?个)?答案|(?:[跟对给和]我)?(?:回答|答|回|回复|告诉|说|讲)我?(?:一?[遍下次])?)$/u;
const hearView=/^(?:我?(?:更|就|只|还)?(?:想听(?:一?[听下]|的是)?|要听|想知道)|[说讲谈](?:一?[说讲谈下])?|告诉我)/u;
const personalView=/^你(?:(?:(?:自己|本人|个人)的|的?真[实正]的?)(?:理解|看法|想法|判断|[观觀]点|意见)(?:是什么)?|(?:自己|本人|个人)(?:到底|究竟)?是?(?:怎么|咋)(?:想|看|理解)的?)$/u;
const challenge=/^(?:你(?:自己)?)?(?:是?真的?|当真|确实|确定)[是就]?[这那][么样](?:想|认为)的?$/u;
export function asksToReconsider(text){
  if(typeof text!=='string')return false;
  let asked=false,pending='';
  for(const part of intentScript(text).split(/[，,。.!！?？；;、~～…\s]+/u)){
    const p=part.replace(/(?:([好行成])不\1|[好行成][吗么]|可以吗)?(?:[吗嘛呢吧呀啊呗哦哈啦]|(?<!什)么)*$/u,'');
    if(!p)continue;
    const core=p.replace(/^(?:虚照)?(?:那|这[回次]|现在)?(?:麻烦|请|拜托|我?希望)?[你您]?(?:这[回次])?(?:能不能|可不可以|能否|可以|能|要不)?先?/u,'');
    if(personalView.test(p.replace(hearView,''))||personalView.test(core.replace(hearView,''))
        ||(asked||p.startsWith('你'))&&challenge.test(p)){asked=true;continue;}
    if(!core||/^(?:别|不要)(?:再)?(?:光|只[是会]?|老是|总是)?(?:举例子?|讲道理|打比方|敷衍我?|糊弄我|着?急着?回[答我])了?$/u.test(core))continue;
    const action=core.replace(/(?:我(?:刚[才刚]?)?问你?的(?:问题)?|(?:我的|[这那上]一?个?)问题)$/u,'');
    if(!action)return false;
    const before=action.replace(replyTail,'');
    // 想好了 on its own may be a report. A following reply verb makes
    // the preceding clause a direction, even across a message break.
    if(before){
      const verb=before.replace(careful,'').replace(/^(?:再|重新)/u,'');
      if(before!==verb&&thinking.test(verb))asked=true;
      else if(!verb&&careful.test(before))pending='care';
      else if(thinking.test(verb)||/^想(?:好|清楚|明白|透|过)了?$/u.test(verb))pending='think';
      else return false;
    }
    if(before!==action&&pending){
      if(pending==='think'||/[答回]/u.test(action.slice(before.length)))asked=true;
      pending='';
    }
  }
  return asked;
}

// Asking for another answer identifies an earlier question. It does not,
// by itself, require a change of mind or another copy of the last line.
export function asksForAnswerAgain(s){
  return typeof s==='string'&&s.length<=72
    &&/^(?:那|那么)?(?:现在|这回|这次|如今)?(?:请|麻烦)?你?(?:现在|这回|这次)?(?:可不可以|能不能|能|可以|要不)?(?:再|重新|重)(?:回答|答)(?:我)?(?:一?[次遍下])?(?:原来|刚才|之前|先前|上次)?(?:的?(?:这个|那个|原)?问题)?(?:呢|吗|呀|啊|吧|呗|可以吗|好吗|好不好|行吗)?$/u.test(intentScript(s).replace(/[\s，,。！？!?…~～]+/gu,''));
}
// Only an unambiguous assessment of the answer may be crossed. A new
// request, quotation or report is never a stepping stone to older words.
export function answerReaction(s){
  if(typeof s!=='string'||s.length>72)return false;
  const core=intentScript(s).replace(/[。！!？?，,\s…~～.]+/gu,'');
  return /^(?:唉|哎|不是)?(?:这|这也|这样|这句|这段|这话|你|你也|你这|你这话|你说的|你说得|你的回答|这个回答|这个答案|刚才那句|刚才那段)?(?:也|还|就是)?(?:有点|好|太|真|还是|实在|真是|特别|真的|也太|非常)?(?:人机|机械|生硬|官方|敷衍|空洞|假|像(?:个|个?机器)?(?:人机|机器人|客服|机器|AI|模板)|不像人话|没答到点上)(?:了|啦|啊|吧|呀|诶|嘛|呢)*$/iu.test(core);
}
// A question in the middle of an utterance may be self-answered.
// A short reception gives no licence to cross the turn for retrieval.
export function leavesQuestion(s){
  if(typeof s!=='string'||!/[?？][?？!！。~～…\s]*$/u.test(s))return false;
  const clause=s.replace(/[?？!！。~～…\s]+$/u,'').split(/[。；;？?！!\n]/u).at(-1);
  return !!clause.trim()&&!/[“「『‘"][^”」』’"]*$/u.test(clause)
    &&!/(?:问(?:了|过)?(?:问)?(?:我)?自己|自问|寻思|心想|心里(?:还|直|也)?(?:在)?想)(?![^，,：:]*[，,：:]\s*(?:那|可)?你)/u.test(clause);
}
// Detect a genuine invitation to answer even when followed by a short
// softening clause (e.g. "最让你不安的那个念头是什么？说半句也行，我先听着。").
// Keep leavesQuestion() untouched for legacy retrieval proofs.
export function invitesReply(s){
  if(typeof s!=='string')return false;
  if(leavesQuestion(s))return true;
  const trimmed=s.trim();
  const qIdx=Math.max(trimmed.lastIndexOf('？'),trimmed.lastIndexOf('?'));
  if(qIdx<0)return false;
  const tail=trimmed.slice(qIdx+1).replace(/^[”」』’"\s]+/u,'').trim();
  if(!tail||tail.length>22||/[\n]/u.test(tail))return false;
  if(/^(?:算了|罢了|没事|不用|不用答|别答|先睡|快睡|晚安)/u.test(tail))return false;
  return leavesQuestion(trimmed.slice(0,qIdx+1));
}
export function reception(text){
  if(typeof text!=='string'||text.length>36||/[？?「」“”"'『』]/u.test(text))return;
  const s=intentScript(text).replace(/[。！!，,\s…~～.]+/gu,'').replace(/[呀啊吧啦嘛了哦诶]+$/u,'');
  if(answerReaction(text)||/^(?:唉|哎)?(?:这|这句|你这话|刚才那句|也)?(?:有点儿?|好|太|真是?|真的|还是|实在|也太|挺|非常)?(?:尬|尴尬|别扭|奇怪|勉强|冷场|不好笑|没意思)$/u.test(s))
    return {对方这次:'可能在评价刚才的话',还不清楚:'哪一点没合上。我的本意和他听到的可能有出入。'};
  if(/^(?:[好行嗯成那][好行吧啦了的啊呀嘛]*)?(?:都|就)?(?:依你|由你|听你的|随你|你说了算)$/u.test(s))
    return {对方这次:'可能是让了一步',还不清楚:'他自己怎么想、愿意做到哪步。我想听的话不能算他说过。'};
  if(/^(?:唉+|哎+|哎呀|唉呀)?我?(?:真是?|真的|实在|可)?(?:拿你(?:真是?)?没(?:有)?(?:招儿?|办法|法子|辙)|服了?你|败给你)$|^(?:唉+|哎+|唉算了|算了算了)$/u.test(s))
    return {对方这次:'像是一句感叹',还不清楚:'他还有没有兴致。也许我自己还意犹未尽。'};
}

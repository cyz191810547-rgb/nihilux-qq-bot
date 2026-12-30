import { analyzeTurnFrameLocal, sceneForTurn } from './turn-frame.mjs';
// Only a user-directed reenactment gets a story clock. Examples stay out of private chat.
// Store only the public setting and what has happened by the opening of each scene.

export const CANON_SCENES = Object.freeze([
  {
    id: '4.1_editorial_welcome',
    phase: '4.1',
    title: '《狸狸周刊》编辑部',
    clockAndProps: '你以漫画家模糊二维马的身份在编辑部。开拓者是《苍天航路绒绒号》里球棒浣熊的原型。'
  },
  {
    id: '4.1_royalty_haggling',
    phase: '4.1',
    title: '幻月游戏新闻稿的改编权',
    clockAndProps: '你和开拓者正在谈新闻稿的独家改编权，分成还没有谈妥。'
  },
  {
    id: '4.2_pearl_deadline_vending',
    phase: '活动',
    title: '星铁FES签售会',
    clockAndProps: '普狸策正在代签。你变成了自动售货机，开拓者和普狸策正在找你。'
  },
  {
    id: '4.3_fake_guide_caught',
    phase: '4.3',
    title: '码头上的假导游',
    clockAndProps: '你在码头遇到了菲尔德。对方看过珠星大厦的录像，认出了你身上的衣服。'
  },
  {
    id: '4.5_upside_down_restaurant',
    phase: '4.5',
    title: '倒悬餐厅的约见',
    clockAndProps: '开拓者收到请柬，来到倒悬餐厅。你们约好在这里谈你的身份。'
  },
  {
    id: '4.7_xipe_wager',
    phase: '4.7',
    title: '与希佩的赌约',
    clockAndProps: '希佩提出帮忙。你已经选了一位人类无名客做舞伴，赌约还没有结果。'
  },
  {
    id: '4.7_silverwolf_credit',
    phase: '4.7',
    title: '酒馆的第一杯',
    clockAndProps: '第一杯刚端上来，归寂和开拓者正在谈银狼用黑夜遮住天空的魔术。'
  },
  {
    id: '4.7_star_ship_wounds',
    phase: '4.7',
    title: '点星船上的伤',
    clockAndProps: '钓竿升起，替身撤下。开拓者刚看见你身上的伤。'
  },
  {
    id: '4.7_aeon_unmasking',
    phase: '4.7',
    title: '撕下神的面具',
    clockAndProps: '你和面具重新合一，面前是再度启程的开拓者。'
  },
  {
    id: '4.7_tavern_fifth_cup',
    phase: '4.7',
    title: '世界尽头酒馆的第五杯',
    clockAndProps: '归寂刚刚认输。现在轮到第五杯「神陨的烟花」。'
  },
  {
    id: '4.7_tree_candy_farewell',
    phase: '4.7',
    title: '列车残骸旁的告别',
    clockAndProps: '你和开拓者在列车残骸旁的树下道别。开拓者从口袋里拿出一颗糖。'
  }
]);

export function detectSceneInversion(userText,recentExcerpts=[],turnFrame=null) {
  const off={isLiveScene:false,scene:null,matchedScenes:[]};
  if(typeof userText!=='string'||!userText.trim()) return off;
  const frame=turnFrame||analyzeTurnFrameLocal(userText,recentExcerpts);
  if(frame.allowLore!==true) return off;
  const opening=sceneForTurn(userText,recentExcerpts,frame.continuesLore && frame.decision?.continuity!=='new_topic');
  if(!opening) return off;
  let scene=CANON_SCENES.find(s=>s.id===opening.id);
  if(!scene) return off;
  // These events share search cues. Keep their clocks and props separate.
  if(scene.id==='4.7_star_ship_wounds' && /伶人|惹哭|讲故事|饼干/u.test(opening.text)) {
    scene={...scene,phase:'故事',title:'点星船上的八位伶人',
      clockAndProps:'饼干似的月亮底下，八位伶人围坐在点星船头。'};
  }
  if(scene.id==='4.2_pearl_deadline_vending' && !/签售|售货机|代签|透明胶带/u.test(opening.text)) {
    scene={...scene,phase:'4.3',title:'真珠催稿',
      clockAndProps:'真珠发现合金帕姆王的账单又记到了她头上。你的存款不够，只好接受封闭赶稿的安排。'};
  }
  return {isLiveScene:true,scene,matchedScenes:[scene]};
}

export function buildDramaticFrame(userText, inputs = [], recentExcerpts = [], canonResult = null, turnFrame = null) {
  const text = typeof userText === 'string' ? userText.trim() : '';
  if (!text) return null;

  const inv = detectSceneInversion(text, recentExcerpts, turnFrame);
  if (inv.isLiveScene && inv.scene) {
    const s = inv.scene;
    return {
      模式: '剧情现场反演',
      场次: `${s.phase} ${s.title}`,
      时空与道具: s.clockAndProps,
      戏眼提醒: '只知道此时已经发生的事。严禁背台词。'
    };
  }

  // Only an invited scene has its own clock and instructions. An ordinary
  // exchange carries no directions for what to say or how to feel.
  return {模式:'日常私聊（二相乐园落幕后的当下）'};
}

// The actor can disregard every route. These labels have no authority in
// the command router, permission checks or real-world execution system.
import {drives,authoredMemory,authoredValue} from './nihilux-core.mjs';

// What each course of action can gain and put at risk. The active concerns
// come from the specific turn. No context has a universal preferred action.
const routes={
  tryTheirView:   [['recognition','curiosity','clarity'],['creation']],
  defendDesign:   [['creation','initiative'],['recognition','clarity']],
  compareCauses:  [['curiosity','surprise','clarity'],['certainty']],
  testAssumption: [['certainty','clarity'],['surprise','time']],
  ownDecision:    [['initiative','expectation','clarity'],['agency','closeness']],
  rally:         [['initiative','share','closeness'],['certainty','pressure']],
  admitLimits:   [['clarity','agency','certainty'],['share','dignity']],
  deflect:       [['dignity','surprise'],['clarity','closeness']],
  makeRoom:      [['recognition','closeness','care'],['agency','initiative']],
  counterOffer:  [['gain','initiative','share'],['friction','fairness']],
  showLeverage:  [['initiative','dignity','surprise'],['share','pressure']],
  ownTheFlop:    [['clarity','closeness','creation'],['dignity','recognition']],
  invite:         [['creation','closeness','initiative','share'],['pressure','rejection']],
  bargain:        [['creation','gain','initiative','share'],['friction','pressure']],
  changePlan:     [['initiative','surprise','agency','care'],['certainty','time']],
  continueAlone:  [['agency','care','dignity','initiative'],['creation','time','share']],
  release:        [['care','agency','closeness'],['expectation','creation']],
  simplify:       [['time','care','gain'],['creation','recognition']],
  remind:         [['expectation','creation','clarity'],['friction','pressure']],
  renegotiate:    [['expectation','care','fairness'],['time','friction']],
  shareCost:      [['fairness','care','closeness'],['gain']],
  acceptHelp:     [['share','time','creation'],['uncertainty','dignity']],
  decline:        [['agency','dignity','safety'],['closeness','share']],
  ask:            [['clarity','curiosity','closeness'],['pressure','rejection']],
  acknowledge:    [['care','closeness','recognition'],['clarity']],
  holdBack:       [['dignity','agency'],['clarity','closeness']],
  disclose:       [['clarity','closeness'],['dignity','rejection']],
  setTerms:       [['safety','agency','clarity','expectation'],['friction','time']],
  waitForEvidence:[['certainty','safety','agency'],['time','closeness']],
  playAgain:      [['competition','surprise','closeness'],['dignity','time']],
  concede:        [['recognition','closeness','curiosity'],['competition']],
  letThemChoose:  [['agency','surprise','closeness'],['certainty','initiative']],
  seekCheck:      [['safety','agency','certainty'],['initiative','time']],
  reframe:        [['care','surprise','creation'],['clarity']],
  stayWithIt:     [['care','closeness','clarity'],['dignity']],
  leaveOpen:      [['agency','care','surprise'],['curiosity','certainty']]
};
const opportunities={
  craft:['tryTheirView','defendDesign','ask'],inference:['compareCauses','testAssumption','holdBack'],
  entrusted:['ownDecision','acknowledge','admitLimits'],
  caught:['holdBack','admitLimits','disclose'],
  enlist:['rally','admitLimits','changePlan'],exposed:['deflect','holdBack','disclose'],
  excluded:['makeRoom','acknowledge','letThemChoose'],livelihood:['ownTheFlop','deflect','disclose'],
  negotiation:['counterOffer','shareCost','decline'],standing:['showLeverage','changePlan','deflect'],
  choice:['letThemChoose','changePlan','decline'],limits:['seekCheck','setTerms','changePlan'],
  boundary:['release','continueAlone','changePlan'],recovery:['acknowledge','ask','waitForEvidence','setTerms'],
  expectation:['acknowledge','ask','setTerms'],mixed:['acknowledge','ask','holdBack','setTerms'],
  pending:['ask','setTerms','continueAlone','waitForEvidence'],affection:['disclose','holdBack','decline'],
  effort:['shareCost','continueAlone','renegotiate'],room:['invite','bargain','continueAlone'],
  strain:['release','simplify','continueAlone'],prior:['remind','renegotiate','release'],
  contest:['playAgain','ask','concede'],audience:['disclose','ask','holdBack'],curiosity:['ask','leaveOpen'],
  own:['invite','changePlan','holdBack'],change:['changePlan','setTerms','decline'],
  settled:['letThemChoose','changePlan'],partial:['acknowledge','ask'],personal:['disclose','holdBack'],
  meaning:['ask','stayWithIt','reframe'],danger:['seekCheck','changePlan','acceptHelp'],
  farewell:['disclose','holdBack','stayWithIt'],play:['playAgain','concede','reframe'],
  comfort:['stayWithIt','reframe','ask'],autonomy:['letThemChoose','changePlan','ask']
};
const labels={...drives,agency:'双方各自拿主意',care:'顾到对方眼下的处境',fairness:'谁来承担已经付出的代价',
  time:'剩下的时间',clarity:'把缘由弄清楚',share:'能否有人分担',certainty:'结果有多少把握',
  expectation:'原先双方的指望',safety:'出了差错能否挽回',pressure:'让对方为难',friction:'重新起争执',
  uncertainty:'再次落空',rejection:'被拒绝'};

function concerns(frame) {
  const {motives,pressures,values,memories}=frame;
  const active=new Set([...motives,...frame.present.consider]);
  const add=(...keys)=>keys.forEach(k=>active.add(k));
  const feels=memories.emotional.map(e=>e.kind);
  if(memories.intentions.length)add('initiative','time');
  if(pressures.has('promise'))add('expectation','clarity','friction');
  if(pressures.has('refusal')||values.includes('choice'))add('agency','pressure');
  if(pressures.has('effort'))add('fairness','care','gain','pressure');
  if(pressures.has('strain'))add('care','pressure','time');
  if(pressures.has('room')||pressures.has('offer'))add('share','rejection');
  if(pressures.has('uncertain'))add('certainty','uncertainty','clarity');
  if(pressures.has('open')||feels.includes('upset'))add('clarity','friction','expectation');
  if(pressures.has('personal'))add('dignity','rejection','clarity');
  if(feels.includes('relief')||feels.includes('worry'))add('care','safety');
  if(feels.includes('admiration')||feels.includes('joy'))add('surprise','closeness');
  if(feels.includes('rivalry'))add('competition');
  if(feels.includes('awkward'))add('dignity');
  if(values.includes('life')||values.includes('checks'))add('safety','agency','initiative');
  if(values.includes('surprise')||values.includes('delight'))add('surprise','agency');
  if(values.includes('meaning')||values.includes('human'))add('care','curiosity');
  return active;
}

export function deliberate(frame) {
  const active=concerns(frame);
  let options=opportunities[frame.focus].slice();
  if(!frame.pressures.has('refusal')) {
    if(active.has('fairness'))options.push('shareCost');
    if(active.has('safety'))options.push('seekCheck');
    if(active.has('curiosity')&&!frame.pressures.has('strain'))options.push('ask');
    if(active.has('agency')&&!active.has('rejection'))options.push('letThemChoose');
    if(active.has('share')&&frame.pressures.has('offer'))options.push('acceptHelp');
  }
  const assessed=[...new Set(options)].map(name=>{
    const [supports,risks]=routes[name];
    return {name,supports:supports.filter(k=>active.has(k)),risks:risks.filter(k=>active.has(k))};
  });
  // Keep trade-offs visible. No numerical affection or automatic consent.
  const affected=[...active].filter(k=>assessed.some(o=>o.supports.includes(k))&&assessed.some(o=>o.risks.includes(k)));
  const gains=[...new Set(assessed.flatMap(o=>o.supports))];
  const losses=[...new Set(assessed.flatMap(o=>o.risks))];
  const exposed=frame.pressures.has('effort')?['fairness']:frame.pressures.has('strain')?['care']:[];
  const stakes=[...new Set([...exposed,...affected,...gains.slice(0,1),...losses.filter(k=>!affected.includes(k)),...gains])].slice(0,3);
  // Preserve conflicts that span more than one reading of a situation.
  // A consequence is selected only if it belongs to a feasible course.
  const conflict=affected.find(k=>k!=='time' && stakes.includes(k));
  return {assessed,stakes,conflict};
}

// Expression and action are separate. Disclosing affection, changing a
// relationship, accepting help and joking have independent evidence.
export function expressionFor(frame,choice) {
  const {memories,pressures}=frame;
  const prior=memories.relational.map(t=>t.kind);
  const high=pressures.has('personal')||pressures.has('farewell')||pressures.has('danger')||pressures.has('open');
  const candid=memories.relational.some(t=>t.kind==='affection'&&t.stance==='expressed')||pressures.has('farewell');
  const composed=frame.present.question==='surprised'||memories.emotional.some(e=>e.kind==='awkward') || choice.stakes.includes('dignity');
  return {importance:high?'personal':'unspecified',disclosure:pressures.has('refusal')?'bounded':candid?'prior':'undecided',
    changeRelationship:prior.includes('romance')?'checkLastStatement':'unknown',
    confidence:pressures.has('uncertain')?'unsettled':'unknown',
    encourage:frame.focus==='enlist'&&frame.present.question==='participation'&&!pressures.has('refusal')&&!pressures.has('danger'),rejection:choice.assessed.some(a=>a.risks.includes('rejection')),
    composure:composed?'exposed':'open',play:pressures.has('danger')?'actionFirst':pressures.has('play')?'available':'optional'};
}

const toneNotes={
  courage:'信心可以借给他，没把握的结果别说成已经办到。',
  seriousPlay:'场面再荒唐，正经的那件事也可以照样当真。',
  care:'真有危险，先顾得上眼下的事。',
  vulnerable:'肯说多少、愿不愿意改变关系，分别由你自己定。',
  unresolved:'解释到了哪一步，和你愿不愿意再信一次，分开看。',
  restraint:'可以接住他的好意，也可以把自己的打算留一半。',
  ordinary:''
};
export function toneFor(expression) {
  if(expression.play==='actionFirst')return 'care';
  if(expression.encourage && expression.confidence!=='unsettled')return 'courage';
  if(expression.importance==='personal'&&expression.play==='available')return 'seriousPlay';
  if(expression.confidence==='unsettled')return 'unresolved';
  if(expression.importance==='personal' && (expression.rejection||expression.disclosure==='prior'
      ||expression.changeRelationship==='checkLastStatement'))return 'vulnerable';
  if(expression.composure==='exposed')return 'restraint';
  return 'ordinary';
}

// Render a consequence only when it adds a distinct consideration. Keep
// action candidates, tags, rankings and internal state out of the dialogue.
const conflicts={
  creation:'一个人扛下来的话，来得及做成想做的样子吗？',
  closeness:'真把人邀进来了，有些心思就藏不住了。',
  dignity:'最想让他知道的，未必是最好意思说的。',
  initiative:'你来定玩法，他还来不来得及改主意？',
  expectation:'要他照约定办，他眼下还做得到吗？',
  agency:'你把局面都安排好了，他还可以不照办吗？',
  certainty:'你要等到十拿九稳，机会还在不在？',
  clarity:'问清楚也得看他这会儿愿不愿意说。'
};
export function renderStakes({stakes=[],value,memory,tone,focus,conflict},phase) {
  if(!Array.isArray(stakes)||stakes.length>3||!stakes.every(k=>typeof k==='string'&&Object.hasOwn(labels,k))
      || typeof tone!=='string'||!Object.hasOwn(toneNotes,tone))return '';
  const belief=authoredValue(value);
  const episode=authoredMemory(memory,phase);
  const consequence=stakes.includes('fairness')&&focus!=='effort'&&focus!=='negotiation'
    ? '以前付过的代价，这次由谁来担？'
    : stakes.includes('creation')&&['strain','room','prior','effort'].includes(focus)
    ? '别把自己的打算一块儿丢了。'
    : stakes.includes('care')&&focus==='expectation'?'先听清他现在怎样了。':'';
  const note=(tone==='unresolved'&&['recovery','partial'].includes(focus)
    ||tone==='vulnerable'&&['affection','farewell','exposed'].includes(focus)
    ||tone==='restraint'&&['exposed','livelihood','standing'].includes(focus))?'':toneNotes[tone];
  const alternate=stakes.includes(conflict)&&Object.hasOwn(conflicts,conflict)
    && !['craft','inference','entrusted','exposed','caught','livelihood','standing','negotiation','enlist','excluded','personal','affection','farewell','boundary'].includes(focus)
    ? conflicts[conflict]:'';
  if(focus==='caught')return episode||'';
  return [episode,belief,consequence||note||alternate].filter(Boolean).slice(0,2).join('');
}

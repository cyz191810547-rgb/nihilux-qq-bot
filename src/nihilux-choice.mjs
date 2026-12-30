// Evidence about a choice is local to the exact question and commitment.
// The clock and the provider are deliberately not evidence of preference.
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const keyOf=p=>hash([p.after,p.at,p.idea]);
const bound=48; // recent evidence window, not a personality threshold
const labels=new Set(['free','forced','absent','unclear','unobserved','limited','primed']);
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/u.test(s);
const probability=x=>Number.isFinite(x)&&x>=0&&x<=1;
export function validDecisions(rows,doc){
  if(rows===undefined)return true;
  if(!Array.isArray(rows)||rows.length>bound)return false;
  const seen=new Set();
  for(const row of rows){
    if(!row||typeof row!=='object')return false;
    const {id,act,state,proof,p,y,...rest}=row;
    if(!digest(id)||!digest(proof)||!Number.isSafeInteger(act)||act<doc.from||act>doc.through
       ||Object.keys(rest).length||!labels.has(state)||seen.has(id+':'+act))return false;
    if((p!==undefined||y!==undefined)&&!(state==='free'&&probability(p)&&typeof y==='boolean'))return false;
    seen.add(id+':'+act);
  }
  return true;
}
export function decisionsOf(old,cmp){
  const rows=[...(old??[])];
  if(!cmp?.refs||!cmp.questions?.length)return rows;
  const answers=new Map((cmp.assessments||[]).map(x=>[x.q+':'+x.act,x]));
  // Each actual act is scored once. The next page may show it again
  // to understand a reply. That is not another choice.
  for(const [act,r] of cmp.refs){
    if(!r.t.fresh||!act)continue;
    const proof=hash([r.t.orders,r.t.bot]);
    for(const [i,trial] of cmp.questions.entries()){
      const q=i+1,{idea}=trial;
      if(!idea.when||r.t.at<=trial.at||!r.t.orders.every(n=>n>trial.after))continue;
      const id=keyOf(trial);
      if(rows.some(x=>x.id===id&&x.act===r.t.order))continue;
      const answer=answers.get(q+':'+act);
      const state=trial.primed?'primed':!r.allowed.includes(q)?'limited':answer?.state??'unobserved';
      const row={id,act:r.t.order,state,proof};
      if(state==='free'&&idea.check&&probability(idea.chance)&&typeof answer?.outcome==='boolean'){
        row.p=idea.chance;row.y=answer.outcome;
      }
      rows.push(row);
    }
  }
  return rows.slice(-bound);
}
export function recordOf(rows,trial){
  if(!rows?.length)return;
  const id=keyOf(trial),records=rows.filter(r=>r.id===id);
  if(!records.length)return;
  const summary={};
  for(const r of records)summary[r.state]=(summary[r.state]||0)+1;
  // Only disclose variability to the author. The sealed proposition,
  // probability and direction remain unavailable as cues for behaviour.
  const scored=records.filter(r=>typeof r.y==='boolean');
  if(scored.length)summary.measured=scored.length;
  if(new Set(scored.map(r=>r.y)).size>1)summary.varied=true;
  return summary;
}
// A sealed question belongs to the observer even on an unrelated day.
// Keep all its trials in the original denominator. In the author's view
// only, a demonstrated non-occasion can recede without losing the trial.
// Neither silence nor a failed observer creates a finding about a choice.
export function foreground(decisions,trial,assessments){
  if(trial.primed||!trial.idea.when)return true;
  if(assessments.some(r=>r.state==='free'||r.state==='forced'))return true;
  if(assessments.length&&assessments.every(r=>r.state==='absent'))return false;
  const record=recordOf(decisions,trial);
  return !record?.absent||!!(record.free||record.forced);
}
// Counts only. A full ledger can contain zero independently scorable
// choices, or many entries concerning a single question.
export function choiceWindow(d){
  const rows=d?.decisions;
  if(!rows?.length)return;
  return {records:rows.length,questions:new Set(rows.map(x=>x.id)).size,
    measured:rows.filter(x=>x.state==='free'&&typeof x.y==='boolean'&&probability(x.p)).length};
}
// Diagnostic only. Score forecasts against future free choices, never
// evaluate on the same turn as the commitment. The adaptive reference
// uses only earlier answers to that same question in the retained window.
export function scores(rows=[]){
  const past=new Map();
  let measured=0,free=0,loss=0,reference=0;
  for(const r of [...rows].sort((a,b)=>a.act-b.act)){
    if(r.state!=='free')continue;
    free++;
    if(typeof r.y!=='boolean')continue;
    const h=past.get(r.id)??{n:0,yes:0};
    const y=Number(r.y);
    reference+=((h.yes+1)/(h.n+2)-y)**2;loss+=(r.p-y)**2;
    measured++;h.yes+=y;h.n++;past.set(r.id,h);
  }
  return {recorded:rows.length,free,measured,...(measured?{brier:loss/measured,rolling:reference/measured}:{})};
}


export {keyOf as decisionKey};

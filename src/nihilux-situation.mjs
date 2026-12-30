// One private encounter. No global current user, no write to the fact
// store. The adapters may finish in any order. The only public product is
// the existing speaker projection. All coordinates die with this turn.
import {createHash} from 'node:crypto';
const id=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const coordinates=new WeakMap();
// Only a narrow projection obtained for this exact encounter can cross
// an unresolved reference. A spread copy of an older private context,
// even one claiming to have an authored snapshot, has no such standing.
const independent=new WeakMap();
export function standaloneContext(scope,empty,view){
  const result={...empty,...view};
  independent.set(result,{scope:scope??null,view});
  return result;
}
function standalone(scope,original){
  const entry=independent.get(original);
  return {closedThrough:original?.closedThrough,...(entry?.scope===(scope??null)?entry.view:{})};
}
export const threadStamp=text=>id(['thread61',text]);
export const threadGuide=`
thread 是你对尚未说完的事的暂时理解。sequence.threadSeen 标明当时见过。自己原以为怎样，听完还有什么在意的？可用一句话改写 thread，存疑、不抄台词、不记他人隐私或安排行动。null 放下，省略沿用。`;
const dot=(a,b)=>{
  let n=0;
  for(let i=0;i<a.length;i++)n+=a[i]*b[i];
  return Math.min(1,n);
};
// A rendering has exactly one authorized original. Never index a withheld
// outlook, an unresolved question, a prediction, or the private rationale.
export function conditions(doc,page,legacy=false){
  // A reflection on a single memory is just as contingent as one from
  // two episodes. Old receipts distinguish only the latter.
  const byLine=new Map((doc.learning45??[]).filter(l=>!legacy||l.contrast).map(l=>[l.line,l.contrast??[]]));
  if(!byLine.size||!doc.development?.attention)return [];
  return page.view.flatMap((text,k)=>{
    const outlook=page.bearing?.views[k]??k+1,line=doc.outlook[outlook-1];
    const contrast=line&&byLine.get(id(line));
    return contrast?[{text,row:{perspective:k+1},outlook,contrast,origins:page.origins?.get(k+1)??[]}]:[];
  });
}
// The token goes in a receipt, never in the language model input. Replay
// against the exact current page; a new occupant cannot inherit a source.
export function subset(doc,page,slots,build,legacy=false){
  const derived=conditions(doc,page,legacy);
  if(!derived.length||!Array.isArray(slots)||slots.length>derived.length||
    !slots.every((s,i)=>(!i||s>slots[i-1])&&derived.some(d=>d.row.perspective===s)))return;
  const held=new Set(derived.map(d=>d.row.perspective));
  const view=page.view.filter((_,i)=>!held.has(i+1)||slots.includes(i+1));
  const stable=build({...page,view});
  if(!stable)return;
  const indices=slots.map(s=>page.bearing?.views[s-1]??s);
  stable.key=id(['situation60',stable.key,indices,derived.map(d=>[d.outlook,d.contrast])]);
  stable.situated=slots.slice();
  return stable;
}
export function saveCoordinates(scores,parts,rows,vectors){
  coordinates.set(scores,{parts,rows,vectors});
}
// The background is estimated from this person's admitted alternatives.
// Compare direction against that background and find the split which best
// separates two groups, using the query itself as the upper reference.
// Equal, generally weak matches carry no preference. No fixed top-k, no
// global cosine pass mark. Wire budgets are still enforced downstream.
function separate(rows,background){
  if(!rows.length)return [];
  const values=[background,...rows.map(r=>r.score).filter(x=>x>background),1].sort((a,b)=>a-b);
  let first=values.length,loss=Infinity,sum=0,squares=0;
  const total=values.reduce((a,b)=>a+b,0),energy=values.reduce((a,b)=>a+b*b,0);
  for(let i=1;i<values.length;i++){
    const x=values[i-1];
    sum+=x;squares+=x*x;
    if(x===values[i])continue;
    const residual=(squares-sum*sum/i)+(energy-squares-(total-sum)**2/(values.length-i));
    if(residual<=loss){loss=residual;first=i}
  }
  return rows.filter(x=>x.score>=values[first]&&(x.score>background||x.score===1));
}
// One-way correspondence between a verified question and the author's
// previously chosen outlook. No stakes, forecasts or other memories
// participate, even in the estimate of background similarity.
export function groundedViews(scores){
  const page=coordinates.get(scores);
  if(!page)return [];
  coordinates.delete(scores);
  const {parts,rows,vectors}=page;
  if(parts.length!==1||rows.some(x=>!x.row.perspective))return [];
  const ranked=rows.map(({row},i)=>({slot:row.perspective,score:dot(vectors[0],vectors[i+1])}));
  const values=ranked.map(r=>r.score).sort((a,b)=>a-b);
  const background=values.length>1?Math.max(0,values[Math.floor((values.length-1)/2)]):0;
  // A cluster of indistinguishable associations adds no information.
  if(values.length>1&&values[0]===values.at(-1))return [];
  return separate(ranked,background).map(r=>r.slot);
}
const supports=(c,orders)=>c.contrast.some(phase=>phase.some(group=>
  group.length===orders?.length&&group.every((n,i)=>orders[i]===n)));
const positive=n=>Math.max(0,n);
// Query and context are separate witnesses, never substitute the previous
// exchange for the user's present words. Corroboration is geometric:
// an unrelated current cue supplies no support for an older subject.
const together=(a,b)=>Math.max(a,Math.sqrt(positive(a)*positive(b)));
function reading(rows,parts,vectors,contexts,conditions){
  const coord=new Map(rows.map(({row},i)=>[row,vectors[parts.length+i]]));
  const meanings=conditions.filter(c=>coord.has(c.row));
  const thread=rows.find(r=>r.row.thread);
  // A tentative interpretation by the author is a possible reaction,
  // never an observation. It must not move the baseline, corroborate
  // a memory, rank another candidate or define the current subject.
  const alternatives=rows.filter(r=>!r.row.thread);
  const interests=alternatives.filter(r=>!r.row.perspective);
  const weights=new Map();
  let thought;
  const cues=parts.map((part,j)=>{
    const v=vectors[j],ctx=contexts.get(part.event);
    const raw=new Map(rows.map(({row})=>[row,dot(v,coord.get(row))]));
    // Estimate the common component on both readings. Otherwise a
    // short ambiguous reply raises its own noise floor and blocks the
    // very context that separates the two senses.
    const empirical=[...alternatives.map(({row})=>raw.get(row)),...(ctx?alternatives.map(({row})=>dot(ctx,coord.get(row))):[])].sort((a,b)=>a-b);
    // The lower median includes unchosen alternatives, not author's
    // priority. Two alternatives alone cannot estimate common language.
    const baseline=empirical.length>2?positive(empirical[Math.floor((empirical.length-1)/2)]):0;
    // A reading supported by the old context alone cannot win. Conversely,
    // evidence against one of two tied senses should reduce its weight.
    const local=row=>ctx?Math.sqrt(positive(raw.get(row))*positive((raw.get(row)+dot(ctx,coord.get(row)))/2)):raw.get(row);
    // A continuity label alone never identifies which exchange carried
    // on. Ask whether the new utterance supports the reading on its own,
    // and whether it still does in its actual context.
    const score=local;
    if(thread&&separate([{score:Math.min(raw.get(thread.row),score(thread.row))}],baseline).length)
      thought=thread.text;
    const active=separate(meanings.map(c=>({c,score:score(c.row)})),baseline);
    for(const {c,score:s} of active)weights.set(c,Math.max(weights.get(c)??0,s));
    return {event:part.event,active,baseline,score};
  });
  // Reorder only an already authorized and receipt-verified neighbourhood.
  // The archive cannot see the authored words or vectors. A previous
  // experience can change which interpretation is considered in return.
  const order=(batch,after=()=>[])=>{
    if(!weights.size)return batch;
    const relevance=t=>Math.max(0,...[...weights].map(([c,s])=>[t,...after(t)].some(row=>supports(c,row.orders))?s:0));
    return [...batch].sort((a,b)=>relevance(b)-relevance(a));
  };
  function finish(episodes){
    const witnessed=meanings.filter(c=>episodes.some(ns=>supports(c,ns)));
    const offers=new Set([...witnessed,...weights.keys()]);
    const matches=new Map(interests.map(({row})=>[row,null]));
    for(const {event,active,score,baseline} of cues){
      // An archive hit can restore the history of a view. It is not
      // independent evidence for wanting its old outcome again. Only a
      // view also supported by this turn can carry a motive forward.
      const angles=new Set(active.map(x=>x.c));
      const authored=new Map();
      for(const {c,score} of active)for(const i of c.origins??[])authored.set(i,Math.max(authored.get(i)??0,score));
      const pool=interests.map(({row})=>{
        let strength=score(row);
        for(const angle of angles)strength=Math.max(strength,together(score(row),dot(coord.get(angle.row),coord.get(row))));
        return {row,score:strength};
      });
      const chosen=new Set(separate(pool,baseline));
      for(const hit of pool){
        // Explicit, active authorship survives a change of vocabulary.
        // It recalls a motive and never grants a self-initiated act.
        const {row}=hit,arose=!row.relation&&authored.has(row.i);
        if(!arose&&!chosen.has(hit))continue;
        const strength=arose?Math.max(hit.score,authored.get(row.i)):hit.score;
        if(!matches.get(row)||strength>matches.get(row).score)
          matches.set(row,{score:strength,event});
      }
    }
    const slots=conditions.filter(c=>!c.constant&&offers.has(c)).map(c=>c.row.perspective);
    return {slots,independentReading:witnessed.some(c=>weights.has(c)),matches,thought};
  }
  return {order,finish};
}
// A capability scoped to a single foreground preparation. Never put it
// in a receipt or the shared task. No waits, no second model invocation.
export const reflectionGuide=`
encounters 给出确实先后送达的两轮，0 是 earlier。先后不保证因果。你原想做什么，实际怎么回应，对方怎样接的？哪怕改了话题，这段相处可能令你换个想法，想试点原来没想过的事，也可以毫无关系。只留下自己的体会或疑问，不给对方定性。可交 weave 数组 [{"via":["pair1"],"view":"自己的体会及适用情境","open":"可省，尚不确定之处","i":0,"present":true}]。pair1 指 encounters 的第一个来回，一项只引一组。i 为原 outlook 编号，0 新增，present 为真才把新增体会交给以后的自己按情境联想。心愿另在 here 自己决定。与 discovery、observation、其他 outlook 改写分开。`;
// Build an evidence capability, not a second transcript. A pair cannot
// be spliced across a missing bubble, a concurrent input or a restricted
// message. These are only opportunities to revise personal meaning.
export function transitions(payload,previous,material){
  const arcs=[],proofs=new Map();
  for(const [i,t] of material.entries()){
    const prev=i?material[i-1]:previous;
    const full=x=>x?.other&&x?.me;
    if(!prev||!t.fresh||!prev.complete||!t.complete||prev.readOnly||t.readOnly||
       !prev.spokenBy||!t.spokenBy||t.heardAfter!==prev.order||prev.orders.at(-1)+1!==t.order||
       !(prev.delivered<t.at)||!full(i?payload.turns[i-1]:payload.earlier)||!full(payload.turns[i]))continue;
    arcs.push([i,i+1]);
    proofs.set('pair'+arcs.length,{pair:[prev.orders,t.orders]});
  }
  return {arcs,proofs};
}
export function newSituation(scope={}){
  const contexts=new Map();
  const resolveSubject=scope.resolveSubject!==false;
  let pending,closed=false,implicit=false,model;
  const understand=()=>{
    if(!pending||closed)return;
    const {parts,rows,vectors}=coordinates.get(pending.scores);
    return model??=reading(rows,parts,vectors,contexts,[...pending.draft.derived,...(pending.draft.constant??[])]);
  };
  return Object.freeze({
    resolveSubject,
    contextualize(queries,vectors){
      if(closed||!resolveSubject)return;
      model=undefined;
      let i=0;
      for(const q of queries){
        i++;
        if(q.scene)contexts.set(q.event??-1,vectors[i++]);
      }
    },
    stage(draft,scores,base){
      if(closed||!resolveSubject||pending||!coordinates.has(scores))return;
      pending={draft,scores,base};
    },
    // If the same lived meaning independently came to mind, do not
    // duplicate it with a transcript. This route handles only ambient
    // recall. Explicit recall and a witnessed qualification stay intact.
    order(batch,after){return understand()?.order(batch,after)??batch},
    implicit(){return implicit},
    decide(original,episodes=[]){
      if(!resolveSubject)return standalone(this,original);
      if(closed)return original;
      const state=understand();
      closed=true;
      if(!pending)return original;
      const {draft,scores,base}=pending;
      pending=null;
      coordinates.delete(scores);
      const {matches,slots,independentReading,thought}=state.finish(episodes);
      model=undefined;
      contexts.clear();
      const decision=draft.read(matches,draft.derived.length?slots:undefined,!!thought);
      implicit=!!decision?.stable?.situated&&independentReading&&episodes.length===1;
      return decision?{...base,...decision,...(thought?{thread:thought}:{}),
        privateTexts:[...base.privateTexts,...decision.privateTexts,...(thought?[thought]:[])]}:base;
    }
  });
}

// Single junction for full conversations and the detached (e.g. photo,
// ASR or study) reader. A detached observation can inform judgment at the
// final speaker, without opening the diary, old dialogue or private wishes.
// Provider projection happens AFTER situational relevance is settled.
export function resolveEncounter({situation,initialSubject,candidate,shared,outlookOnly,authored,postCaptureReply,includeCanon,deep},distinctPrivate){
  const detached=situation?.resolveSubject===false||independent.has(initialSubject);
  if(detached){
    candidate=undefined;
    outlookOnly=outlookOnly||authored&&!shared;
  }
  let notes;
  const subjectCtx=detached?standalone(situation,initialSubject):
    situation?situation.decide(initialSubject,candidate?.episodes):initialSubject;
  if((!shared||outlookOnly)&&subjectCtx&&Array.isArray(subjectCtx.privateTexts)){
    const stable=subjectCtx.stable?.authored===true
      ?(authored||outlookOnly)&&!postCaptureReply&&subjectCtx.stable:!includeCanon&&subjectCtx.stable;
    // Attention is disposable. It can share a stable prefix but can never
    // create one or expand the read-only outlook. Keep it off the audit wire.
    const moment=authored&&stable?.authored&&!outlookOnly&&subjectCtx.fields;
    const selected=moment?.此刻想到的事,backgroundCare=moment?.曾在意的事,personal=moment?.与这件事有关的另一层心思;
    const current=Array.isArray(selected)&&selected.length,backgroundOnly=Array.isArray(backgroundCare)&&backgroundCare.length;
    const attention=current||backgroundOnly?{
      ...(current?{此刻想到的事:selected}:{}),
      ...(backgroundOnly?{曾在意的事:backgroundCare}:{}),
      ...(Array.isArray(personal)&&personal.length?{与这件事有关的另一层心思:personal}:{})}:undefined;
    const thread=authored&&stable?.authored&&!outlookOnly&&!postCaptureReply&&subjectCtx.thread;
    const fields=subjectCtx.subjectMeta||thread?{...(subjectCtx.subjectMeta?{主体近况:subjectCtx.subjectMeta}:{}),...(thread?{我暂时的理解:thread}:{}),...attention}:attention;
    if(stable||fields)notes={
      snapshot:stable,...(thread?{thread}:{}),attention,indices:authored&&stable?.authored?subjectCtx.indices:undefined,
      initiative:attention&&stable?.authored?subjectCtx.initiative:undefined,
      fields:deep&&stable?{...stable.fields,...fields}:fields,
      stable:!deep&&stable||undefined,privateTexts:subjectCtx.privateTexts,outlookOnly:!!outlookOnly};
  }

  const evidence=candidate&&!situation?.implicit()?candidate:undefined;
  if(evidence){
    const {past}=evidence;
    const words=[past.当时双方的原话,...(past.紧接着的往来?[past.紧接着的往来]:[]),...(past.后续往来??[])];
    notes={...notes,fields:{...notes?.fields,往事旁证:past},
      privateTexts:[...(notes?.privateTexts||[]),past.范围,...words.flatMap(q=>[q.对方,q.虚照]).filter(distinctPrivate)]};
  }
  return {subjectCtx,notes,evidence};
}

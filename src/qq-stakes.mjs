import { spokenSubject } from './nihilux-actor.mjs';

// A course of action, its intended result and what makes that result
// worthwhile to her can end independently. This operation has no vocabulary
// for selecting a new course. It only removes commitments she can no longer
// presume and preserves the part of the desire she still has.
// The server preserves the identity of each unfinished end even when
// the original method has gone away. 未定项 is never a model-writeable key.
export function endsOf(note){
  if(note?.kind==='决定'&&note.aim)return {aim:note.aim,personal:note.personal};
  if(note?.kind!=='愿望'||!note.text)return null;
  if(note.未定项==='personal')return {personal:note.text};
  if(note.未定项==='aim')return {aim:note.text,personal:note.personal};
  return null;
}

export function validOutcome(c,v){
  const ends=new Set();
  for(const k of ['got','missed'])if(Object.hasOwn(c,k)){
    if(!Array.isArray(c[k])||!c[k].length||c[k].length>2)return false;
    for(const field of c[k]){
      if(ends.has(field)||!['aim','personal'].includes(field)||v&&!endsOf(v)?.[field])return false;
      ends.add(field);
    }
  }
  return true;
}

export function remaining(v,c){
  const resolved=new Set([...(c.got||[]),...(c.missed||[])]);
  const aim=resolved.has('aim')?null:v.aim;
  const personal=resolved.has('personal')?null:v.personal;
  return {aim,personal,reconsider:!!c.instead||!aim};
}

// A new observation may close one end or overturn a premise. Record the
// actor's reading, never a fact about the other person or a paid cost.
export function reviseCourse(note,change){
  const {aim,personal,reconsider}=remaining(note,change);
  if(!aim&&!personal)return null;
  if(!reconsider){
    const {personal:old,...keep}=note;
    return keep;
  }
  return {kind:'愿望',text:aim||personal,未定项:aim?'aim':'personal',...(aim&&personal?{personal}:{}),
    ...(aim&&note.due?{due:note.due}:{})};
}

// Every explicit result is bound to its own speaker and receipt. This
// fold is ephemeral. The append-only receipts remain the authority.
export function observeCourse(item,event,learn,lost){
  const ends=endsOf(item.note);
  if(!ends||learn&&!validOutcome(learn,item.note))return null;
  const initial=item.course?.initial||item.note;
  const evidence=[...(item.course?.evidence||[])];
  const report=learn?{source:event.sourceId,听见:learn.saw,
    ...(learn.got?{自认如愿:learn.got.map(k=>ends[k])}:{}),
    ...(learn.missed?{自认错过:learn.missed.map(k=>ends[k])}:{})}:null;
  if(report)evidence.push(report);
  const instead=!!lost||item.note.kind==='愿望';
  const note=reviseCourse({...item.note,...ends},{...learn,instead});
  if(note)return {note,course:{initial,evidence},report};
  const result={start:item.sourceId,end:event.sourceId,当时的做法:initial.text,...(initial.cost?{当时愿付:initial.cost}:{})};
  if(evidence.length===1)result.听见=evidence[0].听见;
  else result.依据=evidence;
  for(const k of ['自认如愿','自认错过']){
    const items=evidence.flatMap(e=>e[k]||[]);
    if(items.length)result[k]=[initial.aim,initial.personal].filter(s=>items.includes(s));
  }
  // The two result lists lose the identity of each end when one went
  // well and the other did not. Retain her own stated reason, not an
  // inference from what she or the contact said afterwards. The words
  // must already belong to the outcome, including split reports.
  const settled=[...(result.自认如愿||[]),...(result.自认错过||[])];
  if(initial.aim&&initial.personal&&initial.aim!==initial.personal&&settled.length===2
      &&settled.includes(initial.aim)&&settled.includes(initial.personal))
    result.当时另有所盼=initial.personal;
  return {result};
}
export const resultSources=row=>[row.start,...(row.依据?.map(e=>e.source)||[row.end])];

// Appraise only the already admitted evidence. Compare *separate* ends.
// Getting the job done can coexist with missing what she wanted from it.
// No inference below authorises recall or promotes an impression to a fact.
export function beforeSpeaking(view,topic,question){
  const current=(view.心事||[]).filter(n=>!n.stage||n.stage==='临近'||n.stage==='还在');
  const effects=[];
  const compare=(effect,row,pending)=>{
    if(!row)return;
    const met=!!row.自认如愿?.length,lost=!!row.自认错过?.length;
    const premise=row.前提已不再采用;
    if(!met&&!lost&&!premise)return;
    const result=met&&lost?'有得有失':met?'有如愿的部分':lost?'有落空的部分':'尚无结果';
    const stake=row.当时另有所盼;
    const ends=stake&&[...(row.自认如愿||[]),...(row.自认错过||[])];
    const state=s=>row.自认如愿?.includes(s)?'如愿':'落空';
    const meaning=ends?.length===2&&ends.includes(stake)&&ends[0]!==ends[1]
      ?{事情:state(ends.find(s=>s!==stake)),私愿:state(stake)}:null;
    effects.push({所据:effect,结果:result,...meaning,...(premise?{原办法:'依据已撤回'}:{}),
      ...(pending?{还没定:pending}:{}),...(row.当时愿付?{代价:'只知当时愿付'}:{})});
  };
  compare('当时的取舍',view.当时的取舍);
  // Compare only reported outcomes. A dated feeling keeps its own stage
  // in the original note. A consideration is not a desire to pursue it.
  for(const n of current){
    const ends=endsOf(n);
    const pending=ends?.personal&&ends.aim?'目的和私愿':ends?.personal?'私愿':ends?.aim?'目的':undefined;
    compare(n.id,n.改观,pending);
  }
  // Use only her own delivered words which survived all view restrictions.
  // Being the next message is not proof she was answering this question.
  const history=view.旧话||[],previous=[];
  const intact=q=>q&&!q.仅作引语&&!q.对方后来纠正了&&q.我&&!history.some(r=>r.对方后来纠正了===q.source);
  // Two bare “怎么看” questions can share a word while referring to
  // different things. Leave those as ordinary quotes if all we have
  // is the shared frame. Do not infer a stance from her choice of words.
  const vague=s=>/怎么看(?!待)/u.test(s);
  const original=topic&&history.findLast(q=>intact(q)&&spokenSubject(q.他)===topic
    &&(!vague(question)||!vague(q.他)||history.some(r=>intact(r)&&r.答的是===q.source)));
  if(original){
    previous.push(original.source);
    for(const next of history)if(intact(next)&&next.答的是===original.source)previous.push(next.source);
  }
  if(!effects.length&&!previous.length)return;
  // The original judgements are hers. Do not invent a new struggle or
  // identify the other person's reaction from punctuation or a phrase.
  return {...(effects.length?{对照:effects}:{}),...(previous.length?{同题旧答:previous}:{})};
}

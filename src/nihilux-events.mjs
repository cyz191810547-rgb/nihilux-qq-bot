// Turn-scoped interpretations. An event here is a reading of an utterance,
// never a new fact, authority to act or evidence of someone's agreement.
// Nothing is added to a serialized route, cache entry or receipt.
import {sensitive} from './qq-self.mjs';

const byDecision=new WeakMap();
const empty=Object.freeze([]);
const parties=new Set(['user','self','both','other','unknown']);
const modes=new Set(['direct','negated','hypothetical','reported','corrected','unknown']);
const times=new Set(['past','now','future','unknown']);

function scoped(frame,text) {
  const page=byDecision.get(frame?.decision);
  return page&&frame.planner?.status==='ok'&&page.raw===text&&frame.rawText===text
    &&frame.referent==='present_dyad'&&!frame.allowLore?page:null;
}

// Offset uses JS indices into the exact joined turn. Bubble numbers count
// LF-delimited segments, not external QQ event IDs or delivery receipts.
export function turnEvents(frame,text) {
  return scoped(frame,text)?.events??empty;
}

// No opinion is different from a rejected reading. A rejected set must
// never give the raw turn more authority than the original scoped set.
export function invalidEvents(frame,text) {
  return scoped(frame,text)?.invalid===true;
}

// A legacy consumer must not turn the first proposition into a judgment
// about all the others. Upgraded readers use turnEvents directly.
export function turnMeaning(frame,text) {
  return scoped(frame,text)?.single??null;
}

function field(s) {
  return typeof s==='string'&&s.length<=36&&s.trim()===s
    &&/[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(s)
    &&!/[\p{C}\p{Zl}\p{Zp}{}\[\]]/u.test(s)&&!sensitive.test(s.normalize('NFKC'));
}

// The extractor uses the same evidence test against its own original
// statement. A verified index is still not proof that its gloss is true.
export function locate(raw,tuple) {
  if(typeof raw!=='string'||sensitive.test(raw.normalize('NFKC'))||!Array.isArray(tuple)||(tuple.length!==4&&tuple.length!==5))return;
  const [span,about,who,mode,when='unknown']=tuple;
  if(!field(span)||!field(about)||!parties.has(who)||!modes.has(mode)||!times.has(when))return;
  const offset=raw.indexOf(span);
  if(offset<0||offset!==raw.lastIndexOf(span))return;
  const bubble=raw.slice(0,offset).split('\n').length-1;
  return Object.freeze({span,about,who,mode,when,offset,bubble});
}

// Treat a set of related claims as one atomic reading. An unlocatable
// correction must not leave the proposition it corrected standing alone.
export function locateEvents(raw,parts) {
  if(!Array.isArray(parts)||!parts.length)return empty;
  const tuples=Array.isArray(parts[0])?parts:[parts];
  if(tuples.length>4)return empty;
  const events=Array.from(tuples,row=>locate(raw,row));
  if(events.some(e=>!e))return empty;
  events.sort((a,b)=>a.offset-b.offset);
  for(let i=1;i<events.length;i++){
    const prev=events[i-1];
    if(events[i].offset<prev.offset+prev.span.length)return empty;
  }
  return Object.freeze(events);
}

// Called only after a valid route and a unique-key JSON envelope.
export function bindTurnEvents(plan,parts,raw,unique=true) {
  if(!plan?.decision||plan.allowLore||plan.referent!=='present_dyad'
     ||['greeting','closure'].includes(plan.speechAct)||typeof raw!=='string'
     ||raw.length>1440||byDecision.has(plan.decision))return;
  if(unique&&(parts==null||Array.isArray(parts)&&!parts.length))return;
  const events=unique?locateEvents(raw,parts):empty;
  if(!events.length){
    byDecision.set(plan.decision,{raw,events,single:null,invalid:true});
    return;
  }
  const {span,about,who,mode}=events[0];
  const single=events.length===1?Object.freeze({span,about,who,mode}):null;
  byDecision.set(plan.decision,{raw,events,single});
}

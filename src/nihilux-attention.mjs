import {tokenizer} from './qq-speech.mjs';
import {speakerPage} from './nihilux-bearing.mjs';
import {angles} from './qq-explore.mjs';
import {turnEvents,invalidEvents} from './nihilux-events.mjs';
// An attention index is written in the author's own words. Its cues are
// retrieval aids, never directions to the speaker or evidence about a user.
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const clean=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\p{Cf}\s]/gu,'');
export function overlaps(value,source){
  const a=clean(value),b=clean(source);
  if(!a||!b)return false;
  if(a.includes(b)||b.includes(a))return true;
  // Detect near copies with a small insertion/deletion or a changed ending.
  if(Math.min(a.length,b.length)<6)return false;
  const [short,long]=a.length<b.length?[a,b]:[b,a];
  let common=0;
  for(let i=1;i<short.length;i++)if(long.includes(short.slice(i-1,i+1)))common++;
  return common/(short.length-1)>=0.8;
}
export const validAttention=(a,lines,ok)=>Array.isArray(a)&&bytes(a)<=3500&&new Set(a.map(p=>p?.i)).size===a.length
  &&a.every(p=>p&&Object.keys(p).every(k=>['i','cue','stake'].includes(k))&&Number.isSafeInteger(p.i)
    &&p.i>=1&&p.i<=lines.length&&ok(p.cue)&&(p.stake===undefined||ok(p.stake)));
export function indexOfPage(old,prior,lines,edits,ok){
  const mapped=new Map();
  const unchanged=prior.length===lines.length&&prior.every((line,i)=>line===lines[i]);
  for(const entry of old?.attention||[]){
    const line=prior[entry.i-1],i=unchanged?entry.i:lines.indexOf(line)+1;
    // Reordering must not silently move an index across duplicate lines.
    // It can be re-authored explicitly below.
    if(i&&(unchanged||prior.indexOf(line)===prior.lastIndexOf(line)&&i===lines.lastIndexOf(line)+1))
      mapped.set(i,{...entry,i});
  }
  const retained=[...mapped.values()];
  if(validAttention(edits,lines,ok)){
    if(!edits.length)mapped.clear();
    for(const e of edits)mapped.set(e.i,e);
  }
  const a=[...mapped.values()];
  return validAttention(a,lines,ok)?a:validAttention(retained,lines,ok)?retained:[];
}
function features(text,width){
  const keys=new Set();
  for(const part of text.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u)){
    let first='',previous='';
    for(const ch of part){
      if(previous&&width!==3)keys.add(previous+ch);
      if(first&&width!==2)keys.add(first+previous+ch);
      first=previous;
      previous=ch;
    }
  }
  return keys;
}
// A meaningful word can be longer than the local n-grams. Preserve its
// whole form for a semantic comparison without joining separate words.
function terms(text){
  const keys=features(text);
  if(tokenizer)for(const x of tokenizer.segment(text.normalize('NFKC').toLowerCase())){
    if(x.isWordLike&&x.segment.length>3)keys.add(x.segment);
  }
  return keys;
}
// Whole words let an experience keep its subject while its purpose
// changes. The index is local: no private excerpts or extra model calls.
// Cache the boundary set for the current turn, never across people.
function boundaries(text){
  const s=text.normalize('NFKC').toLowerCase();
  if(!tokenizer)return ()=>true;
  let spans;
  return part=>{
    if(!spans)spans=tokenizer.segment(s);
    for(let pos=s.indexOf(part);pos>=0;pos=s.indexOf(part,pos+1)){
      const end=pos+part.length;
      if(spans.containing(pos)?.index===pos&&(end===s.length||spans.containing(end)?.index===end))return true;
    }
    return false;
  };
}
// Each authored expression is a unit, not a bag of overlapping character
// pairs. A two-character ending can be the whole subject of a longer
// description. An interior pair needs context, even when the segmenter
// calls it a word. Never assemble context from two different expressions.
function cueMatches(cue,query,whole,unsegmented){
  const hits=new Set();
  for(const phrase of cue.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u)){
    if(Array.from(phrase).length<2)continue;
    if(unsegmented){
      // Without word segmentation only exact, delimited expressions
      // are evidence. A permissive boundary fallback is not a match.
      if(unsegmented.has(phrase))hits.add(phrase);
      continue;
    }
    const boundary=boundaries(phrase);
    for(const key of features(phrase)){
      if(!query.has(key))continue;
      if(Array.from(key).length===2&&!phrase.endsWith(key))continue;
      if(boundary(key)&&whole(key))hits.add(key);
    }
    // A compound may have no internal word boundary at all.
    if(Array.from(phrase).length>=3&&whole(phrase))hits.add('='+phrase);
  }
  return hits;
}
// Legacy callers inspect the literal index, including its old wire format.
// A live speaker receives a separate projection. A clue may find material
// to consider, but can never make it a current motive or an agreement.
export function attend(doc,lines,message,frame,before){
  return select(doc,lines,message,frame,before,false);
}
export function speakerAttention(doc,lines,message,frame,before,page,matches){
  return select(doc,lines,message,frame,before,true,page,matches);
}

// Build once for this revision. One current wish, its author's own reading
// and any explicit change of mind occupy a single slot. The observation
// that prompted the change stays private and is never a search key.
function associations(d,originals,{live,wording,ties},rank,speaking,interpreted){
  const index=new Map(d.attention.map(e=>[e.i,e]));
  const notes=[];
  for(const [j,line] of live.entries()){
    // A withdrawn entry cannot even crowd out a surviving association.
    if(!line)continue;
    const i=j+1,changed=line!==originals[j],entry=!changed&&index.get(i);
    const gloss=speaking&&wording?.wishes[j];
    const tie=interpreted&&ties.get(i);
    const prose=interpreted&&gloss?'':line;
    // Retain the author's own circumstance boundary for raw notes. A
    // fragment in the middle of a sentence cannot break a tie between
    // identical cues. An independent gloss is a separate reading.
    const evidence=entry?features(prose+' '+(entry.stake||''),3):interpreted?terms(prose):features(prose);
    notes.push({i,line,priority:rank.get(i)??live.length,
      evidence,words:boundaries(prose),cue:entry?.cue,expression:interpreted&&entry&&prose,
      meaning:gloss&&{keys:interpreted?terms(gloss):features(gloss),whole:boundaries(gloss)},
      earlier:changed&&{keys:features(originals[j]),whole:boundaries(originals[j])},
      change:tie&&{keys:terms(tie.text),whole:boundaries(tie.text)}});
  }
  return {notes,count:live.length};
}

// Compare each proposition independently. No two different speakers,
// quotations or adjacent bubbles can jointly manufacture a unique hit.
function consult({notes,count},context,event){
  const query=event?terms(context):features(context),whole=boundaries(context);
  const unsegmented=tokenizer?null:new Set(context.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const grounded=event&&(tokenizer?boundaries(event.span):k=>event.span.normalize('NFKC').toLowerCase().includes(k));
  const matches=[],postings=new Map();
  for(const {i,line,priority,evidence,words,meaning,earlier,cue,change,expression} of notes){
    const hits=new Set();
    for(const k of evidence)if(query.has(k)&&(Array.from(k).length>2||words(k)&&whole(k)))hits.add(k);
    if(cue)for(const key of cueMatches(cue,query,whole,unsegmented))hits.add(key);
    if(expression)for(const key of cueMatches(expression,query,whole,unsegmented))hits.add(key);
    if(meaning)for(const k of meaning.keys){
      if(query.has(k)&&meaning.whole(k)&&whole(k)&&(!unsegmented||unsegmented.has(k)))hits.add(k);
    }
    // The old situation may still find its successor. Its anchor has to
    // be in this very proposition, not a second person's quoted remark.
    const fresh=hits.size>0;
    if(earlier)for(const k of earlier.keys){
      if(query.has(k)&&earlier.whole(k)&&whole(k)&&(!grounded||grounded(k)))hits.add(k);
    }
    // An author can recognize the same reason on a new occasion.
    // Traverse an explicit link in either direction, without inferring
    // links to unrelated entries or treating her earlier view as a fact.
    const independent=hits.size>0;
    let linked=false;
    if(change)for(const k of change.keys){
      if(query.has(k)&&change.whole(k)&&whole(k)&&(!unsegmented||unsegmented.has(k))){hits.add(k);linked=true}
    }
    if(!hits.size)continue;
    const explains=new Set(hits);
    if(cue)for(const k of features(cue))if(query.has(k))explains.add(k);
    for(const k of explains){
      if(!postings.has(k))postings.set(k,new Set());
      postings.get(k).add(i);
    }
    const priorOnly=earlier&&independent&&!fresh&&event&&['self','both'].includes(event.who)&&event.mode==='direct';
    matches.push({i,line,priority,hits,independent,priorOnly,linked});
  }
  const relevant=[];
  for(const {i,line,priority,hits,independent,priorOnly,linked} of matches){
    const sets=[...hits].map(k=>postings.get(k));
    const smallest=sets.reduce((a,b)=>a.size<=b.size?a:b);
    if([...smallest].some(n=>n!==i&&sets.every(s=>s.has(n))))continue;
    const score=sets.reduce((v,s)=>v+Math.log((1+count)/s.size),0);
    relevant.push({i,line,score,priority,independent,priorOnly,linked});
  }
  relevant.sort(compare);
  return {relevant,matched:matches.length>0};
}
function compare(a,b){
  return b.score-a.score||a.priority-b.priority||(a.line<b.line?-1:a.line>b.line?1:0);
}
// The semantic result supersedes only the exact descriptors it saw.
// A wish, an associated reflection and a former motive are separate
// descriptors. Selecting any of them still resolves one live revision.
function semanticGroups(matches,events,{live,ties},rank){
  const groups=new Map();
  for(const [row,v] of matches){
    const {i,relation}=row;
    if(!live[i-1]||relation&&!ties.has(i)||!Number.isFinite(v?.score)
       ||!Number.isSafeInteger(v.event)||v.event<(events.length?0:-1)||v.event>=events.length)continue;
    const key=v.event===-1?0:v.event;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({i,line:live[i-1],semantic:true,score:v.score,independent:!relation,priority:rank.get(i)??live.length});
  }
  return groups;
}
function select(doc,lines,message,frame,before,speaking,page,matches){
  const d=doc.development;
  if(!d?.attention||!lines?.length||typeof message!=='string')return;
  const events=speaking?turnEvents(frame,message):[];
  const originals=lines;
  page??=speakerPage(doc,originals);
  const {bearing:b,wording,ties}=page;
  lines=page.live;
  const rank=new Map(d.front.indices.map((i,j)=>[i,j]));
  const local=()=>{
    const source=associations(d,originals,page,rank,speaking,events.length>0);
    return events.length?events.map(e=>consult(source,e.about,e)):
      [consult(source,message.slice(0,4096)+' '+angles(frame,message).join(' '))];
  };
  let groups;
  if(speaking&&invalidEvents(frame,message)){
    groups=[];
  }else if(speaking&&matches instanceof Map){
    const semantic=semanticGroups(matches,events,page,rank);
    const wishes=new Set(),links=new Set();
    for(const {i,relation} of matches.keys())(relation?links:wishes).add(i);
    const incomplete=lines.some((line,j)=>line&&(!wishes.has(j+1)||ties.has(j+1)&&!links.has(j+1)
      ||line!==originals[j]&&events.some(e=>e.who==='self'||e.who==='both')));
    // Use all local notes to detect ambiguity, then select only
    // unvisited evidence. Never compare lexical weights to cosine.
    const fallback=incomplete?local():[];
    groups=Array.from({length:events.length||1},(_,j)=>{
      const relevant=(semantic.get(j)??[]).sort(compare);
      for(const hit of fallback[j]?.relevant??[]){
        if(relevant.some(x=>x.i===hit.i))continue;
        const independent=hit.priorOnly||hit.independent&&!wishes.has(hit.i);
        if(independent||hit.linked&&!links.has(hit.i))relevant.push({...hit,independent});
      }
      return {relevant,matched:relevant.length>0};
    });
  }else groups=local();
  // Give each recognized event a chance before secondary associations
  // compete for room. Repetition adds neither votes nor new priorities.
  const first=groups.flatMap(g=>g.relevant.slice(0,1));
  const rest=groups.flatMap(g=>g.relevant.slice(1)).sort((a,b)=>a.semantic===b.semantic?compare(a,b):a.semantic?-1:1);
  const relevant=[...first,...rest];
  const independent=new Set(relevant.filter(t=>t.independent).map(t=>t.i));
  // A single author-nominated interest can come to mind unprompted.
  // A list is a set of priorities, not a request to replay its first row.
  const open=!['repair','close'].includes(frame?.decision?.continuity)&&!['feedback','closure'].includes(frame?.speechAct);
  // Bearing has a durable selection of views, but its explicit start
  // (including zero) controls that turn alone. An older one must not
  // veto a newly authored carry on a later page.
  const currentBearing=b&&doc.bearing47.after===doc.through;
  const start=open&&before===doc.through+1&&(currentBearing?b.start:
    (speaking||!groups.some(g=>g.matched))&&rank.size===1&&(d.initiatedAt??doc.through)===doc.through&&d.front.indices[0]);
  const candidates=relevant.map(x=>x.i);
  if(start&&lines[start-1]){
    // A sole initiative is independent of any lexical or semantic match.
    if(speaking)candidates.unshift(start);
    else candidates.push(start);
  }
  // Only the author's own initiative may occupy '此刻想到的事' on the
  // live wire. All other entries are past interests, never a proposed
  // next line. The speaker sees their complete meaning next to the real
  // exchange. A rendering too long to fit cannot reveal its raw source.
  const indices=[],privateTexts=[],current=[],past=[],changes=[];
  const displayed=new Set();
  const fields=()=>({
    ...(current.length?{此刻想到的事:current}:{}),
    ...(past.length?{曾在意的事:past}:{}),
    ...(changes.length?{与这件事有关的另一层心思:changes}:{})
  });
  for(const i of new Set(candidates)){
    const line=lines[i-1];
    if(!line)continue;
    const text=wording?.wishes[i-1]??line;
    if(displayed.has(text)||bytes([...current,...past,text])>720)continue;
    const group=!speaking||i===start?current:past;
    group.push(text);
    // A reverse link is meaningful only as a whole. If its explanation
    // does not fit, do not send the detached wish in its place.
    const tie=ties.get(i);
    if(tie){
      changes.push({第几件:indices.length+1,想法:tie.text});
      if(bytes(fields())>1000){
        changes.pop();
        if(i!==start&&!independent.has(i)){group.pop();continue}
      }
    }
    if(changes.length&&bytes(fields())>1000){group.pop();continue}
    displayed.add(text);
    indices.push(i);
    if(text!==line||clean(text).length>=12)privateTexts.push(text);
    if(tie&&changes.at(-1)?.第几件===indices.length&&
      (tie.text!==tie.original||clean(tie.text).length>=8))privateTexts.push(tie.text);
  }
  if(!indices.length)return;
  for(const a of [current,past,changes])if(a.length)privateTexts.push(JSON.stringify(a));
  return {indices,fields:fields(),privateTexts,...(speaking?{initiative:current.length?indices[0]:0}:{})};
}

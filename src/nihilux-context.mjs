// Two independent coordinates of a conversation: where the words came
// from, and what has happened to the person quoting them. Never infer the
// latter from the character's own answer, or assume they have a common cause.
import {Buffer} from 'node:buffer';
import {referencedTurn} from './nihilux-referenced-turn.mjs';

const origins=new WeakMap(),records=new WeakMap();
export function bindCitation(resolved,task,lead,order){
  origins.set(resolved,{task,lead,order,display:JSON.stringify(resolved.display)});
}

// A citation may carry a point of view, but cannot open someone else's
// history. Accept only the original handle for this task and this boundary.
export function verifiedCitation(quoted,task,lead,limits){
  const record=origins.get(quoted);
  return !!record&&limits?.suppressed instanceof Set&&Number.isSafeInteger(limits.withhold)
    &&record.task===task&&record.lead===lead&&quoted.limits===limits
    &&Number.isSafeInteger(record.order)&&record.order>limits.withhold&&record.order<lead.eventOrder
    &&!limits.suppressed.has(record.order)&&record.display===JSON.stringify(quoted.display);
}
// Freeze the graph BEFORE the stricter routing and write views are built.
// Its identity never leaves the worker. We cannot rehydrate from client text
// or let a stale delivery authorize access to another conversation.
export function keepContactWindow(task,lead,rows){
  const key={};
  records.set(key,{task,lead,rows:rows.map(r=>({...r}))});
  return key;
}

// Use each person's messages at their original times. A crossed delivery
// changes what the user could have heard, not what they typed. No assistant
// utterance from this secondary window is ever promoted to a message.
export function contactFrame(handle,{task,lead,limits,quoted,allowHistory,active,read,time,permitted}){
  const grant=records.get(handle);
  if(!grant||!Number.isSafeInteger(lead?.receivedAt)||!Number.isSafeInteger(lead.eventOrder)||grant.task!==task||grant.lead!==lead||!(limits?.suppressed instanceof Set)
      ||!Number.isSafeInteger(limits.withhold)||lead.eventOrder<=limits.withhold)return;
  const {rows}=grant;
  const direct=!!lead.reference;
  let pivot,at=0,index=-1,reference;
  if(direct){
    const r=origins.get(quoted);
    if(!verifiedCitation(quoted,task,lead,limits))return;
    pivot=r.order;
    reference=quoted.display;
  }else{
    // A classifier may miss a second attempt to convey the same idea.
    // Only an independently recorded, unresolved preceding turn may
    // bridge that uncertainty. A plain topic switch cannot.
    if(!allowHistory||allowHistory==='dependent'&&!rows[0]?.dependentTurn)return;
    // A topic label can change in the middle of a single human purpose.
    // Only follow the most recent verified edge. A second, earlier quote
    // cannot override it or revive a missing link.
    index=rows.findIndex(r=>r.reference);
    if(index<0)return;
    // The quote itself has a separate receipt. Everything linking that
    // receipt to this turn must also be visible in the same session.
    let cursor=lead;
    for(const row of rows.slice(0,index)){
      if(!read(row)||row.topicStart&&!row.linksEarlier||row.event_order+row.through!==cursor.eventOrder
          ||row.nextOrder!=null&&row.nextOrder!==cursor.eventOrder||row.arrived>cursor.receivedAt
          ||cursor.receivedAt-row.arrived>active)return;
      cursor={eventOrder:row.event_order,receivedAt:row.arrived};
    }
    const last=rows[index],next=index?{eventOrder:rows[index-1].event_order,receivedAt:rows[index-1].arrived}:lead;
    if(!permitted(last.input_text)||lead.receivedAt-last.arrived>active)return;
    const ref=referencedTurn(last,next,limits)?.当时引用;
    if(!ref)return;
    reference={说话者:ref.说话者,文字:ref.文字};
    pivot=Number(ref.source.slice(6));
    at=last.arrived;
  }
  if(!Number.isSafeInteger(pivot)||pivot<=limits.withhold||pivot>=lead.eventOrder||!permitted(reference.文字))return;
  const pos=rows.findIndex(r=>r.event_order===pivot),source=rows[pos];
  if(pos<=index||pos<0||!source||source.arrived>lead.receivedAt||lead.receivedAt-source.arrived>86400000||!read(source))return;
  if(reference.说话者==='对方'?source.input_text!==reference.文字
      :reference.说话者!=='虚照'||!source.pages?.some(p=>p.text===reference.文字))return;

  // Two short slices around the original speech act and its reuse. No
  // walk over arbitrary history, no permissions on either side of a gap.
  function slice(from,until,next){
    const chosen=[];
    let bytes=0;
    for(let i=from;i<Math.min(until,from+6);i++){
      const row=rows[i];
      if(!row||row.event_order+row.through!==next.eventOrder||row.nextOrder!=null&&row.nextOrder!==next.eventOrder
          ||row.arrived>next.receivedAt||next.receivedAt-row.arrived>active
          ||lead.receivedAt-row.arrived>86400000)break;
      const lines=read(row);
      if(!lines)break;
      const cost=Buffer.byteLength(JSON.stringify(lines))+48;
      if(bytes+cost>1800)break;
      bytes+=cost;
      chosen.unshift({source:'event:'+row.event_order,时间:time(row.arrived),对方:lines});
      next={eventOrder:row.event_order,receivedAt:row.arrived};
    }
    return chosen;
  }
  const before=slice(pos+1,rows.length,{eventOrder:pivot,receivedAt:source.arrived});
  // Keep the speech act a reply was made to, even when the quoted reply
  // cannot be interpreted on its own. No guessed target or old prompt.
  // The utterance must have reached QQ before the quoted person spoke.
  const partner=rows[pos+1],pages=partner?.pages;
  if(direct&&reference.说话者==='对方'&&before.length&&partner?.scoped&&!partner.late
      &&!partner.failed&&!partner.unconfirmed&&pages?.length&&partner.event_order+partner.through===pivot
      &&pages.every((p,i)=>Number.isSafeInteger(p.receipt)&&p.receipt>0&&p.order===pivot-1&&
        Number.isSafeInteger(p.at)&&p.at>=(pages[i-1]?.at??partner.arrived)&&p.at<=source.arrived
        &&permitted(p.text))&&permitted(pages.map(p=>p.text).join(''))){
    const pair={...before.at(-1),随后虚照实际发出:pages.map(p=>p.text)};
    if(Buffer.byteLength(JSON.stringify([...before.slice(0,-1),pair]))<=1800)before[before.length-1]=pair;
  }
  const after=slice(index+1,pos,index<0?lead:{eventOrder:rows[index].event_order,receivedAt:at});
  // A solitary unrelated new exchange has no demonstrated link to a
  // historical correction. The live speaker can see the immediate context
  // when the quote arrives, without relaying that aside forever.
  if(!direct&&after.length===1&&rows[index+1].topicStart&&!rows[index+1].linksEarlier)after.length=0;
  if(!before.length&&!after.length)return;
  return {before,after,reference,source:'event:'+pivot,at:time(source.arrived),direct};
}

// No previously generated answer or self-authored interpretation from the
// other interval can claim to explain this person. The current original
// and any foreground corrections are always presented last.
export function projectContact(frame,meta){
  if(!frame)return;
  const shown=new Set();
  function scan(x){
    if(!x||typeof x!=='object')return;
    if(x.source&&x.对方)shown.add(x.source);
    for(const v of Object.values(x))scan(v);
  }
  scan(meta);
  const before=frame.before.filter(q=>!shown.has(q.source));
  const after=frame.after.filter(q=>!shown.has(q.source));
  if(!before.length&&!after.length)return;
  const cited=frame.direct||meta.近期往来?.原话?.some(p=>p.当时引用?.source===frame.source)
    ||shown.has(frame.source);
  const dialogue=before.some(q=>q.随后虚照实际发出);
  meta.对方的前后文={
    说明:dialogue?'按时间对照双方原话。虚照当时说过什么，只说明她当时说过，不能替对方证明用意，也不能授权。':'按时间对照他自己的原话。旧话的时间以当时为准。前后可能有关，也可能无关。只供理解，没有授权。',
    ...(before.length?{原来那句话之前:before}:{}),
    原话时间:frame.at,
    ...(!cited?{他后来引用过:frame.reference}:{}),
    ...(after.length?{再提起前:after}:{})
  };
  return {direct:frame.direct,prior:before.length,current:after.length};
}

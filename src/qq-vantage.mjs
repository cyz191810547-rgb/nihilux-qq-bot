// The speaker sees one admitted transcript. Repartition only items already in
// that projection. No classifier / summary can contribute text, grant access
// to records, or turn a wish into a promise. Never mutate the audit snapshot.
export function situatedMemory(background) {
  const pending=background?.我的心事与约定?.当前约定与打算;
  const record=background?.背景备忘;
  if(!pending?.length&&!record)return background;
  const out={...background};
  if(Array.isArray(pending)&&pending.length){
    const {当前约定与打算,...rest}=background.我的心事与约定;
    const agenda={};
    const seen=new Set();
    for(const item of pending){
      if(!item||typeof item.内容!=='string')continue;
      // Mutual rows, including legacy records, lack an owner and are
      // marked 约定. A unilateral offer, including my own, stays unilateral.
      const lane=item.所属==='对方'?'对方自己的打算':item.所属==='虚照'?'我曾表示的意愿':
        item.类别==='约定'?'旧记录中的双方约定':'归属未明';
      const id=JSON.stringify([lane,item.类别,item.内容]);
      if(seen.has(id))continue;
      seen.add(id);
      (agenda[lane]??=[]).push(item);
    }
    out.我的心事与约定={...rest,...agenda};
  }
  if(record&&typeof record==='object'&&!Array.isArray(record)){
    const {关于对方,当时说过,当时与后来,...rest}=record;
    out.背景备忘={...rest,...(关于对方?{以前听他讲过:关于对方}:{}),
      ...(当时说过?{我那时的说法:当时说过}:{}),...(当时与后来?{当时与后来}:{})};
  }
  return out;
}

// After acting the speaker may choose a point of attention in what was
// actually said. Only an unambiguous offset survives, never model prose.
// An exact match in a duplicated/reported turn is not a license to guess.
export function bindAttention(phrase,history){
  if(typeof phrase!=='string'||phrase.length<4||phrase.length>96||
     !Array.isArray(history)||history.at(-1)?.role!=='assistant')return null;
  let result=null;
  for(const [index,m] of history.entries()){
    const start=m.content.indexOf(phrase);
    if(start<0)continue;
    if(result||m.content.indexOf(phrase,start+1)>=0)return null;
    result={index,start,length:phrase.length};
  }
  return result;
}

// A paired observation is chronological, not an inference of intent or
// causation. The turn indexes refer to the same re-admitted transcript
// already present as native messages, not to a stored second transcript.
export function perspectiveAt(pointer,history) {
  if(!pointer||!Array.isArray(history)||history.at(-1)?.role!=='assistant')return;
  const {index,start,length}=pointer;
  if(![index,start,length].every(Number.isSafeInteger)||start<0||index<0||index>=history.length||
     length<4||length>96)return;
  const item=history[index];
  const phrase=item.content.slice(start,start+length);
  const checked=bindAttention(phrase,history);
  if(!checked||checked.index!==index||checked.start!==start||checked.length!==length)return;
  const i=history.findIndex((m,n)=>n>=index&&m.role==='assistant');
  if(i<0||item.source!==history[i].source)return;
  const me=history.slice(i).filter(m=>m.role==='assistant').length;
  const observed={当时留意的原话:phrase,谁说的:item.role==='user'?'对方':'我',所在来回从末尾数:me};
  // Supply an index, not an extra fabricated dialogue or a proposed future.
  if(i<history.length-1)observed.此后已发生的来回数=me-1;
  return observed;
}

// Two distant moments may jointly have caught her attention. They are
// coordinates in the admitted exchange, not an inferred causal edge.
// At least one endpoint must be from this turn; another pass will have to
// find its own connection. Never keep half of an invalid pair.
export function bindFocus(selection,history){
  if(!Array.isArray(selection))return bindAttention(selection,history);
  if(selection.length!==2)return null;
  const pair=selection.map(s=>bindAttention(s,history));
  if(!pair.every(Boolean)||pair[0].index===pair[1].index)return null;
  pair.sort((a,b)=>a.index-b.index);
  if(history[pair[1].index].source!==history.at(-1)?.source)return null;
  return pair;
}
export function revisitFocus(pointer,history,ok){
  if(!Array.isArray(pointer))return perspectiveAt(pointer,history);
  if(pointer.length!==2)return;
  const rows=pointer.map(p=>perspectiveAt(p,history));
  if(!rows.every(r=>r&&ok(r.当时留意的原话)))return;
  const proof=bindFocus(rows.map(r=>r.当时留意的原话),history);
  if(!proof||proof.some((p,i)=>p.index!==pointer[i].index))return;
  return {放在一起看过的两句话:rows};
}

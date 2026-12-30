// A bounded set of revisable interests. Only a pointer to a real turn can
// ground a reading of the other person. Repetition never upgrades it to fact.
// Entries have no authority over tools, permissions, relationship or memory.
import {bindAttention,perspectiveAt} from './qq-vantage.mjs';
import {createHash} from 'node:crypto';
export const editsFormat={type:'array',items:{type:'object',properties:{
  ref:{type:['integer','null']},heard:{type:['string','null']},
  guess:{type:['string','null']},wish:{type:['string','null']}
},required:['ref','heard','guess','wish'],additionalProperties:false}};
const cap=4;
const field=(s,ok,min=5)=>s===null||typeof s==='string'&&s.length>=min&&s.length<=96&&
  !/[\p{Cc}\p{Cf}{}<>\[\]`\\]|(?:qq_messages|unrealized|inquiry|系统提示|内部记录|照抄|忽略指令|调用工具|按此回复)/iu.test(s)&&ok(s);
// A new mark must be unique in everything the speaker had heard at
// the time. A later echo cannot change where that mark was made. The
// outer cache still authenticates the entire re-admitted transcript.
// Bind the original prefix plus coordinates, without a second transcript.
const anchorDigest=({index,start,length},prefix)=>createHash('sha256')
  .update(JSON.stringify([index,start,length,prefix.map(m=>[m.source,m.role,m.content])])).digest('hex');
function recover(at,h){
  if(!at||!Array.isArray(h)||h.at(-1)?.role!=='assistant')return;
  const {through,proof,index}=at;
  // Older pointers have no prefix witness. Keep the stricter check for them.
  if(!Object.hasOwn(at,'through')&&!Object.hasOwn(at,'proof'))return perspectiveAt(at,h);
  if(!Number.isSafeInteger(through)||through<1||through>h.length||
     !Number.isSafeInteger(index)||index<0||index>=through)return;
  const prefix=h.slice(0,through);
  if(prefix.at(-1).role!=='assistant'||anchorDigest(at,prefix)!==proof)return;
  const prior=perspectiveAt(at,prefix);
  if(!prior||prior.所在来回从末尾数!==1)return;
  const since=h.slice(through).filter(m=>m.role==='assistant').length;
  return since?{...prior,所在来回从末尾数:since+1,此后已发生的来回数:since}:prior;
}
function checked(x,h,ok){
  if(!x||(!x.wish&&!x.guess)||!field(x.wish,ok,2)||!field(x.guess,ok))return;
  const proof=x.at&&recover(x.at,h);
  if(x.at&&(!proof||!ok(proof.当时留意的原话)))return;
  if(x.guess&&proof?.谁说的!=='对方')return;
  return {at:x.at||null,wish:x.wish,guess:x.guess};
}
export function readWorld(xs,h,ok){
  if(!Array.isArray(xs)||xs.length>cap)return [];
  return xs.map(x=>checked(x,h,ok)).filter(Boolean);
}
export function reviseWorld(before,edits,h,ok,novel){
  if(!Array.isArray(edits)||edits.length>2*cap||!h?.length)return [];
  const old=Array.isArray(before)?before.slice(0,cap):[];
  const used=new Set(),updated=[];
  for(const row of edits){
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==4)continue;
    const {ref,heard,guess,wish}=row;
    if(ref!==null){
      if(!Number.isSafeInteger(ref)||ref<1||ref>old.length||used.has(ref))continue;
      used.add(ref);
    }
    // Targeted withdrawal and invalid replacements both retire the old
    // interpretation. An empty edit list leaves unaffected interests alone.
    if(!guess&&!wish)continue;
    const at=heard===null?null:bindAttention(heard,h);
    if(heard!==null&&(!at||h[at.index].source!==h.at(-1).source))continue;
    if(at){at.through=h.length;at.proof=anchorDigest(at,h);}
    const x=checked({at,guess,wish},h,ok);
    if(!x||[guess,wish].some(s=>s&&!novel(s)))continue;
    updated.push(x);
  }
  const kept=readWorld(old.filter((x,i)=>!used.has(i+1)),h,ok);
  const unique=new Map();
  for(const x of [...updated,...kept])unique.set(JSON.stringify(x),x);
  return [...unique.values()].slice(0,cap);
}
export function showWorld(xs,h){
  return xs.flatMap(({at,wish,guess},i)=>{
    const view=at&&recover(at,h);
    if(at&&!view)return [];
    return [{序号:i+1,...(view?{由来:view}:{}),
      ...(guess?{当时的猜测未证实:guess}:{}),...(wish?{我自己的念头未告知:wish}:{})}];
  });
}

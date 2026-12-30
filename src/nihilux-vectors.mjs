// A numerical semantic space shared by independent, permission-scoped pages.
// Public passages have an independent index. An admitted private memory can
// keep coordinates only on its own row. Personal reflections are transient.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {turnEvents,invalidEvents} from './nihilux-events.mjs';
import {sensitive} from './qq-self.mjs';
import {saveCoordinates} from './nihilux-situation.mjs';
import {boundAI} from './nihilux-binding.mjs';
const model='@cf/baai/bge-m3',dims=1024;
const turns=new WeakMap();
function ready(c,text){
  return typeof c?.env?.AI?.run==='function'&&typeof text==='string'&&text.trim()&&text.length<=650
    &&!sensitive.test(text.normalize('NFKC'))&&(!c.now||!c.deadline||c.deadline-c.now()>8500);
}
function unit(v){
  if(v?.length!==dims)throw Error('vector dimension');
  let ss=0;
  for(let i=0;i<dims;i++)ss+=v[i]*v[i];
  if(!Number.isFinite(ss)||ss<=0)throw Error('invalid vector');
  const out=new Float32Array(dims),inv=1/Math.sqrt(ss);
  for(let i=0;i<dims;i++)out[i]=v[i]*inv;
  return out;
}
function cos(a,b){
  let n=0;for(let i=0;i<dims;i++)n+=a[i]*b[i];
  return Math.min(n,1);
}
async function encode(c,text,historical){
  if(!text.length)return [];
  let timer;
  try{
    const r=await Promise.race([boundAI(c,model,{text},historical),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('vector timeout')),2000)})]);
    if(r?.data?.length!==text.length)throw Error('incomplete embeddings');
    return r.data.map(unit);
  } finally {clearTimeout(timer)}
}
// Per invocation only. Coalesce simultaneous encodings without ever putting
// a private phrase in a shared cache, D1 metadata, a trace, or a prompt.
async function lookup(c,keys,historical=false){
  let cache=turns.get(c);
  if(!cache){cache=new Map();turns.set(c,cache)}
  const missing=[...new Set(keys.filter(s=>!cache.has(s)))];
  if(missing.length){
    if(c.canSpend&&!c.canSpend({http:1,reserve:9}))throw Error('budget');
    const pending=encode(c,missing,historical);
    missing.forEach((s,i)=>cache.set(s,pending.then(a=>a[i])));
  }
  return await Promise.all(keys.map(s=>cache.get(s)));
}
const byScore=(a,b)=>b.score-a.score;
const fingerprint=text=>createHash('sha256').update(model+'\n'+text).digest('hex');
function persisted({text,row}){
  if(typeof row?.retrieval_vector!=='string')return;
  const [hash,data,extra]=row.retrieval_vector.split('.');
  if(extra!==undefined||!data||hash!==fingerprint(text))return;
  const buf=Buffer.from(data,'base64');
  if(buf.length!==dims)return;
  try{return unit(new Int8Array(buf.buffer,buf.byteOffset,dims))}catch{return undefined}
}
// A compare-and-set, never a second source of truth. The original read
// scope and row revision must still hold even when inference was slow.
async function save(c,owner,epoch,rows,computed){
  if(!c.db?.batch||c.env.ADMIN_ONLY!=='1'||!owner||!Number.isSafeInteger(epoch))return 0;
  const ops=[];
  for(const {row,text} of rows){
    if(!(row?.layer==='user_dyad'||row?._fromV2&&row.parties!=='mutual')||!row.id||!computed.has(text))continue;
    const table=row.layer?'nihilux_memory_v2':'nihilux_intents_v2';
    const bytes=Int8Array.from(computed.get(text),v=>Math.max(-127,Math.min(127,Math.round(v*800))));
    const value=fingerprint(text)+'.'+Buffer.from(bytes.buffer).toString('base64');
    ops.push(c.db.prepare(`UPDATE ${table} SET retrieval_vector=? WHERE id=? AND owner_openid=? AND epoch=?
      AND status=? AND updated_at=? AND content=? AND retrieval_meaning IS ? AND evidence_orders_json=?
      AND retrieval_vector IS ? AND EXISTS (SELECT 1 FROM sessions WHERE id=1 AND owner_openid=? AND epoch=?
        AND target_id=owner_openid AND halted=0 AND kind='private')`)
      .bind(value,row.id,owner,epoch,row.status??'active',row.updated_at,row.content,row.retrieval_meaning??null,
        row.evidence_orders_json,row.retrieval_vector??null,owner,epoch));
  }
  if(!ops.length||c.canSpend&&!c.canSpend({d1:ops.length,reserve:9}))return 0;
  const results=await c.db.batch(ops);
  return results.reduce((n,r)=>n+(r.meta?.changes??0),0);
}
export async function privateIndex(c,rows,scope,query=[],sync=false,historical=false){
  const known=rows.map(persisted);
  const missing=rows.filter((_,i)=>!known[i]);
  const fresh=await lookup(c,[...query,...missing.map(x=>x.text)],historical);
  const computed=new Map(missing.map(({text},i)=>[text,fresh[i+query.length]]));
  let changed=0;
  if(missing.length&&scope&&c.env?.ADMIN_ONLY==='1'&&(sync||typeof c.ctx?.waitUntil==='function')){
    const put=save(c,scope.owner,scope.epoch,missing,computed);
    if(sync)changed=await put;
    else c.ctx.waitUntil(put.catch(()=>0));
  }
  return {changed,vectors:[...fresh.slice(0,query.length),...rows.map((x,i)=>known[i]||computed.get(x.text))]};
}
export async function semanticPage(c,frame,text,rows,scope,geometryOnly=false){
  if(!ready(c,text)||!Array.isArray(rows)||rows.length>64||invalidEvents(frame,text))return null;
  if(!rows.length)return new Map();
  if(rows.some(x=>!x?.row||typeof x.text!=='string'||!x.text.trim()||x.text.length>240||sensitive.test(x.text.normalize('NFKC'))))return null;
  const events=turnEvents(frame,text);
  const parts=events.length?events.map((e,event)=>({event,query:e.span+'。'+e.about})):[{event:-1,query:text}];
  try {
    const {vectors}=await privateIndex(c,rows,scope,parts.map(p=>p.query));
    // The encounter works directly with all admitted coordinates.
    // Never pre-cut its viewpoints or wishes with the fact lookup floor.
    if(!scope&&geometryOnly){
      const page=new Map();
      saveCoordinates(page,parts,rows,vectors);
      return page;
    }
    const strongest=new Map();
    // Compare against the rest of this same page. A generally high match
    // to every entry carries little evidence about any particular one.
    for(let j=0;j<parts.length;j++){
      const who=events[parts[j].event]?.who;
      const ranked=[];
      for(const [k,{row,owner}] of rows.entries()){
        // The wrong speaker must not set the winner, margin or median
        // before the matching stage even sees an authorized candidate.
        if(row.perspective||row.thread)continue;
        if(owner&&who&&(who==='unknown'||who==='other'||who!=='both'&&who!==owner))continue;
        ranked.push({row,score:cos(vectors[j],vectors[k+parts.length])});
      }
      if(!ranked.length)continue;
      ranked.sort(byScore);
      const lead=ranked[0].score,median=ranked[ranked.length>>1].score;
      const floor=Math.max(.56,lead-.065,ranked.length>=5?Math.min(.70,median+.062):0);
      for(const {row,score} of ranked.slice(0,4)){
        if(score<floor)break;
        const old=strongest.get(row);
        if(!old||score>old.score)strongest.set(row,{score,event:parts[j].event});
      }
    }
    const scores=new Map([...strongest].sort((a,b)=>byScore(a[1],b[1])));
    if(!scope)saveCoordinates(scores,parts,rows,vectors);
    return scores;
  }catch{return null}
}

export function packedCosine(query,bytes,offset=0){
  if(offset+512>bytes.length)throw Error('short vector');
  let dot=0,n=0;
  for(let i=0;i<512;i++){
    const v=bytes[offset+i],a=(v>>>4)-7,b=(v&15)-7;
    dot+=query[i*2]*a+query[i*2+1]*b;
    n+=a*a+b*b;
  }
  return n?dot/Math.sqrt(n):0;
}
function rank(pages,q){
  const best=new Map();
  for(const {vectors} of pages)for(const [id,offset,code] of JSON.parse(vectors)){
    const score=packedCosine(q,Buffer.from(code,'base64'));
    if(score>(best.get(id)?.score??0))best.set(id,{id,offset,score});
  }
  return [...best.values()].sort(byScore);
}
function shortlist(list,n,broad=false){
  if(!list.length)return [];
  const floor=broad?Math.max(.45,list[0].score-.16):Math.max(.48,list[0].score-.08,Math.min(.7,list[list.length>>1].score+.07));
  return list.slice(0,n).filter(x=>x.score>=floor);
}
const publicResults=new WeakMap();
export async function publicPage(c,text){
  if(!ready(c,text)||!c.db?.prepare||c.canSpend&&!c.canSpend({d1:2,http:1,reserve:8}))return null;
  const prev=publicResults.get(c);
  if(prev?.text===text)return prev.value;
  const value=(async()=>{
    const [[query],head]=await Promise.all([lookup(c,[text]),c.db.prepare(
      'SELECT bucket,vectors FROM nihilux_public53 WHERE bucket IN (-2,-1)').all()]);
    const seeds=head.results.find(x=>x.bucket===-1);
    if(!seeds)return null;
    const b=Buffer.from(seeds.vectors,'base64');
    if(b.length!==144*512)return null;
    const ids=Array.from({length:144},(_,i)=>({i,score:packedCosine(query,b,512*i)}))
      .sort(byScore).slice(0,4).map(x=>x.i);
    const rows=await c.db.prepare('SELECT vectors FROM nihilux_public53 WHERE bucket IN (?,?,?,?)').bind(...ids).all();
    const episodes=shortlist(rank(head.results.filter(x=>x.bucket===-2),query),26,true);
    const sources=shortlist(rank(rows.results,query),10);
    return {episodes,sources};
  })().catch(()=>null);
  publicResults.set(c,{text,value});
  return value;
}

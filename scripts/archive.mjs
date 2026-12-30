import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { episodeIndex } from '../src/canon-retrieve.mjs';

const dir=fileURLToPath(new URL('../.local/archive/',import.meta.url));
const genres=new Set(['对白','文本表','阅读物','技能','语音','语音文本']);
function requireValue(test,reason){ if(!test) throw Error(reason); }
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const hash=s=>createHash('sha256').update(s).digest('hex');
const parse=file=>readFileSync(resolve(dir,file),'utf8').split(/\r?\n/).filter(s=>s.trim()).map((s,i)=>{
  try{return JSON.parse(s);}catch{throw Error(file+' invalid JSON at record '+(i+1));}
});
const save=(file,contents)=>writeFileSync(resolve(dir,file),contents,{flag:'wx',mode:0o600});

export function prepare(rows){
  const sql=[], seen=new Set(), inputs=[];
  function push(kind,id,offset,text){
    const key=hash(JSON.stringify([kind,id,offset,text]));
    inputs.push({key,kind,id,offset,text});
  }
  for(const [i,r] of rows.entries()){
    const check=msg=> 'record '+(i+1)+' '+msg;
    requireValue(r && Object.keys(r).sort().join(',')==='body,label,medium,source_id',check('unexpected fields'));
    const {source_id:id,medium,label,body}=r;
    requireValue(typeof id==='string' && /^v?\d{1,20}$/.test(id) && !seen.has(id),check('invalid or duplicate ID'));
    seen.add(id);
    requireValue(genres.has(medium) && typeof label==='string' && (label.trim() || medium==='文本表')
      && typeof body==='string' && body.trim() && !/[\0]/.test(label+body),check('invalid source'));
    const insert='INSERT INTO nihilux_archive13_47(source_id,medium,label,body) VALUES ('+
      [id,medium,label,body.trim()].map(quote).join(',')+');';
    requireValue(Buffer.byteLength(insert)<95000,check('too large, split into smaller sources'));
    sql.push(insert);
    const text=body.trim();
    for(let offset=0;offset<text.length;){
      if(offset && /[\udc00-\udfff]/.test(text[offset]))offset++;
      const chunk=text.slice(offset,offset+400).toWellFormed();
      if(chunk.trim())push('source',id,offset,label+' '+chunk);
      if(offset+400>=text.length)break;
      offset+=320;
    }
  }
  for(const [id,text] of episodeIndex())push('episode',id,0,text);
  return {sql,inputs};
}

function unit(data){
  requireValue(Array.isArray(data) && data.length===1024 && data.every(Number.isFinite),'expected a 1024-dimensional embedding');
  const n=Math.hypot(...data);
  requireValue(n>0 && Number.isFinite(n),'invalid embedding norm');
  return data.map(d=>d/n);
}
function pack(v){
  const result=Buffer.alloc(512), max=Math.max(...v.map(Math.abs));
  const q=x=>Math.round(x/max*7)+7;
  for(let i=0;i<512;i++)result[i]=(q(v[2*i])<<4)|q(v[2*i+1]);
  return result;
}
export function buildIndex(inputs,vectors){
  const map=new Map(vectors.map(({key,vector})=>[key,vector]));
  requireValue(map.size===inputs.length && map.size===vectors.length,'incomplete or duplicate vectors');
  const items=inputs.map(item=>({...item,v:unit(map.get(item.key))}));
  const sources=items.filter(x=>x.kind==='source');
  requireValue(sources.length>0,'supply at least one public passage');
  // Deterministic representative vectors. The runtime visits four of 144 buckets.
  const seeds=Array.from({length:144},(_,i)=>sources[Math.floor(i*sources.length/144)].v);
  const groups=new Map([[-2,[]]]);
  for(const {kind,id,offset,v} of items){
    let bucket=-2;
    if(kind==='source'){
      let best=-Infinity;
      for(const [i,seed] of seeds.entries()){
        let dot=0;
        for(let j=0;j<1024;j++)dot+=v[j]*seed[j];
        if(dot>best){best=dot;bucket=i;}
      }
    }
    if(!groups.has(bucket))groups.set(bucket,[]);
    groups.get(bucket).push([id,offset,pack(v).toString('base64')]);
  }
  const statement=(bucket,page,s,n)=>'INSERT INTO nihilux_public53(bucket,page,part,vectors,items) VALUES ('+
    [bucket,page,0,quote(s),n].join(',')+');';
  const sql=[statement(-1,0,Buffer.concat(seeds.map(pack)).toString('base64'),144)];
  for(const [bucket,hits] of groups){
    for(let i=0;i<hits.length;i+=64){
      const page=hits.slice(i,i+64);
      sql.push(statement(bucket,i/64,JSON.stringify(page),page.length));
    }
  }
  requireValue(sql.every(l=>Buffer.byteLength(l)<100000),'statement too large');
  return sql;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  mkdirSync(dir,{recursive:true});
  const {sql,inputs}=prepare(parse('sources.jsonl'));
  if(process.argv[2]==='--index'){
    const result=buildIndex(inputs,parse('vectors.jsonl'));
    save('index.sql',result.join('\n')+'\n');
    console.log({indexPages:result.length});
  }else{
    requireValue(!process.argv[2],'unknown option');
    requireValue(sql.length>0,'empty source file');
    requireValue(!existsSync(resolve(dir,'inputs.jsonl')),'inputs.jsonl already exists');
    save('sources.sql',sql.join('\n')+'\n');
    save('inputs.jsonl',inputs.map(v=>JSON.stringify(v)).join('\n')+'\n');
    console.log({sources:sql.length,inputs:inputs.length});
  }
}

// Public archive only. Transposed Bloom postings: each of 2,048 slices
// records a bit for every document in a 512-document primary-key page.
// Hash collisions add candidates. Only the original instr/ranking can accept one.
import {Buffer} from 'node:buffer';

const SIZE=512, WIDTH=SIZE/8, SHARDS=16, SLICES=128, BYTES=WIDTH*SLICES;
const clear='UPDATE nihilux_archive25_state SET generation=generation+1,pages=0,high=NULL,done=0 WHERE id=1';
export const archiveDDL25=Object.freeze([
  `CREATE TABLE IF NOT EXISTS nihilux_archive25_state (
    id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL, pages INTEGER NOT NULL,
    high TEXT, done INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    guards TEXT NOT NULL CHECK(json_valid(guards))
  )`,
  `CREATE TABLE IF NOT EXISTS nihilux_archive25_ids (
    page INTEGER PRIMARY KEY, generation INTEGER NOT NULL, ids TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS nihilux_archive25_bits (
    shard INTEGER NOT NULL, page INTEGER NOT NULL, generation INTEGER NOT NULL,
    bits BLOB NOT NULL CHECK(typeof(bits)='blob' AND length(bits)=${BYTES}),
    PRIMARY KEY(shard,page)
  ) WITHOUT ROWID`,
  ...['INSERT','UPDATE','DELETE'].map(op=>
    `CREATE TRIGGER IF NOT EXISTS nihilux_archive25_${op.toLowerCase()} AFTER ${op} ON nihilux_archive13_47 BEGIN ${clear}; END`)
]);

// Never normalize the literal. JS UTF-16 is used on both sides, including
// surrogate pairs. Split n-grams do not matter because exact matching follows.
function hash(s,i){
  let x=(s.charCodeAt(i)<<16)|s.charCodeAt(i+1);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
function add(parts,s,index){
  const byte=index>>>3,mask=1<<(index&7);
  for(let i=0;i+1<s.length;i++){
    const h=hash(s,i),p=parts[h&15];
    p[((h>>>4)&127)*WIDTH+byte]|=mask;
    p[((h>>>11)&127)*WIDTH+byte]|=mask;
    p[((h>>>18)&127)*WIDTH+byte]|=mask;
  }
}
function writePage(rows){
  const parts=Array.from({length:SHARDS},()=>new Uint8Array(BYTES));
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(typeof r.body!=='string'||typeof r.label!=='string'){
      // Long or unusual data stays in every posting: never truncate a search.
      const mask=1<<(i&7);
      for(const p of parts)for(let b=i>>>3;b<BYTES;b+=WIDTH)p[b]|=mask;
    }else{
      add(parts,r.body,i);
      add(parts,r.label,i);
    }
  }
  return parts;
}
// Verify the three actual source triggers using rowid seeks. This is a
// constant subquery in both snapshots, independent of result cardinality.
// Losing a receipt or changing a trigger requires a fresh generation.
const definitions=archiveDDL25.slice(-3).map(s=>s.replace(' IF NOT EXISTS',''));
const checked=`EXISTS(SELECT 1 FROM nihilux_archive25_state a WHERE a.id=1
  AND (SELECT count(*) FROM json_each(a.guards) g CROSS JOIN sqlite_schema t
    ON t.rowid=CAST(g.key AS INTEGER) AND t.type='trigger' AND t.sql=g.value)=3)`;
const readState=`SELECT generation,pages,high,done,${checked} AS valid FROM nihilux_archive25_state WHERE id=1`;
const register=`INSERT INTO nihilux_archive25_state(id,generation,pages,high,done,updated_at,guards)
  SELECT 1,1,0,NULL,0,?1,json_group_object(rowid,sql) FROM sqlite_schema
  WHERE type='trigger' AND sql IN (?2,?3,?4) HAVING count(*)=3
  ON CONFLICT(id) DO UPDATE SET generation=generation+1,pages=0,high=NULL,done=0,
    updated_at=excluded.updated_at,guards=excluded.guards
  WHERE generation=?5 AND NOT ${checked}`;
const schemaDenied=e=>/(?:no such table: (?:main\.)?sqlite_schema|no such column: (?:t\.)?rowid|sqlite_(?:schema|master).*prohibited|not authorized|SQLITE_AUTH)/i.test([e?.message,e?.cause?.message].join(' '));
const safe=s=>`CASE WHEN typeof(${s})='text' AND length(CAST(${s} AS BLOB))<=1024 AND instr(${s},char(0))=0 THEN ${s} END AS ${s}`;
const pageSql=`SELECT ${safe('source_id')},${safe('label')},${safe('body')} FROM nihilux_archive13_47`;
const commitGuard='EXISTS(SELECT 1 FROM nihilux_archive25_state WHERE id=1 AND generation=?1 AND pages=?2 AND done=0)';
// D1 accepts five compound SELECT terms. Keep all sixteen BLOBs and
// the cursor in a single guarded batch. VALUES is not a compound SELECT.
const tuples=Array.from({length:SHARDS},(_,i)=>'('+i+',?'+(i+3)+')').join(',');
const saveBits=`INSERT INTO nihilux_archive25_bits(shard,page,generation,bits)
  WITH parts(part,data) AS (VALUES ${tuples})
  SELECT part,?2,?1,data FROM parts WHERE ${commitGuard}
  ON CONFLICT(shard,page) DO UPDATE SET generation=excluded.generation,bits=excluded.bits`;
const saveIds=`INSERT INTO nihilux_archive25_ids(page,generation,ids)
  SELECT ?2,?1,?3 WHERE ${commitGuard}
  ON CONFLICT(page) DO UPDATE SET generation=excluded.generation,ids=excluded.ids`;
const advance=`UPDATE nihilux_archive25_state SET pages=pages+?3, high=?4, done=?5, updated_at=?6
  WHERE id=1 AND generation=?1 AND pages=?2 AND done=0 RETURNING pages,done`;

// Only the signed maintenance path installs DDL or calls this function.
// Discard the page on a race with another builder or a source mutation.
export async function buildArchive25(db,now=Date.now()){
  let s;
  try{
    s=await db.prepare(readState).first();
    if(!s?.valid){
      await db.prepare(register).bind(now,...definitions,s?.generation??-1).run();
      s=await db.prepare(readState).first();
    }
  }catch(e){
    if(!schemaDenied(e))throw e;
    return {indexed:0,done:false,unguarded:true};
  }
  if(!s?.valid)return {indexed:0,done:false,unguarded:true};
  if(s.done)return {indexed:0,pages:s.pages,done:true};
  const get=s.pages
    ?db.prepare(pageSql+' WHERE nihilux_archive13_47.source_id>? ORDER BY nihilux_archive13_47.source_id LIMIT '+SIZE).bind(s.high)
    :db.prepare(pageSql+' ORDER BY nihilux_archive13_47.source_id LIMIT '+SIZE);
  const rows=(await get.all()).results;
  if(!Array.isArray(rows)||rows.some(r=>typeof r.source_id!=='string'))throw Error('archive25_invalid_page');
  const pending=[],key=[s.generation,s.pages];
  if(rows.length){
    const bits=writePage(rows);
    pending.push(db.prepare(saveBits).bind(...key,...bits.map(p=>p.buffer)),
      db.prepare(saveIds).bind(...key,JSON.stringify(rows.map(r=>r.source_id))));
  }
  pending.push(db.prepare(advance).bind(...key,rows.length?1:0,rows.length?rows.at(-1).source_id:s.high,rows.length<SIZE?1:0,now));
  const saved=await db.batch(pending);
  if(saved.some(x=>x.success===false))throw Error('archive25_batch_failed');
  const state=saved.at(-1)?.results?.[0];
  return state?{indexed:rows.length,pages:state.pages,done:!!state.done}:{indexed:0,raced:true};
}

// The database returns just 3 x 64 bytes per probed bigram/page, as hex.
// Only an OR of cue hits can qualify. Extra scoring words do not gate recall.
const slices=`SELECT s.generation,s.pages,s.high,b.page,q.key AS ord,
  ${[1,2,3].map(n=>`hex(substr(b.bits,json_extract(q.value,'$[${n}]'),${WIDTH}))`).join('||')} AS hits
  FROM nihilux_archive25_state s CROSS JOIN json_each(?) q
  CROSS JOIN nihilux_archive25_bits b ON b.shard=json_extract(q.value,'$[0]') AND b.page<s.pages AND b.generation=s.generation
  WHERE s.id=1 AND s.pages BETWEEN 1 AND 128 AND ${checked} LIMIT 1281`;
function probe(cues){
  const entries=[],groups=[];
  for(const cue of cues){
    const positions=cue.length===2?[0]:[0,cue.length-2];
    const group=[];
    for(const pos of positions){
      const h=hash(cue,pos);
      group.push(entries.length);
      entries.push([h&15,1+((h>>>4)&127)*WIDTH,1+((h>>>11)&127)*WIDTH,1+((h>>>18)&127)*WIDTH]);
    }
    groups.push(group);
  }
  return {entries,groups};
}
function reduce(rows,entries,groups){
  const state=rows?.[0];
  if(!state||typeof state.high!=='string'||!Number.isSafeInteger(state.generation)
    ||!Number.isInteger(state.pages)||state.pages<1||state.pages>128||rows.length!==entries.length*state.pages)return null;
  const bits=Array.from({length:state.pages},()=>[]);
  for(const r of rows){
    const page=bits[r.page];
    if(!page||!Number.isInteger(r.ord)||r.ord<0||r.ord>=entries.length||page[r.ord]
       ||typeof r.hits!=='string'||r.hits.length!==WIDTH*6)return null;
    const buf=Buffer.from(r.hits,'hex');
    if(buf.length!==WIDTH*3)return null;
    for(let j=0;j<WIDTH;j++)buf[j]&=buf[j+WIDTH]&buf[j+2*WIDTH];
    page[r.ord]=buf;
  }
  const matches={};
  let count=0;
  for(let page=0;page<bits.length;page++){
    const buckets=bits[page],indexes=[];
    for(let i=0;i<WIDTH;i++){
      let union=0;
      for(const group of groups)union|=buckets[group[0]][i]&buckets[group.at(-1)][i];
      if(!union)continue;
      for(let bit=0;bit<8;bit++)if(union&(1<<bit))indexes.push(i*8+bit);
    }
    count+=indexes.length;
    // For dense postings a sequential exact scan can cost less than
    // thousands of JSON lookups. This never discards lower-ranked rows.
    if(count*3>SIZE*state.pages)return null;
    if(indexes.length)matches[page]=indexes;
  }
  const json=JSON.stringify(matches);
  if(json.length>56000)return null;
  return {json,state};
}

// Recheck the generation inside the second snapshot. If it changed, ignore
// postings and run the exact query from the beginning. If a builder advanced,
// the unindexed tail as of the first read is still examined in full.
function narrowed(stmt,result){
  const {json,state}=result,n=stmt.values.length;
  const candidates='?'+(n+1),generation='?'+(n+2),cut='?'+(n+3),pages='?'+(n+4);
  const valid=`${checked} AND EXISTS(SELECT 1 FROM nihilux_archive25_state WHERE id=1 AND generation=${generation} AND pages>=${pages}
    AND (SELECT count(*) FROM nihilux_archive25_ids WHERE page<${pages} AND generation=${generation})=${pages})`;
  const source=` FROM (
    SELECT d.source_id,d.medium,d.label,d.body
    FROM json_each(${candidates}) j
    CROSS JOIN nihilux_archive25_ids p ON p.page=CAST(j.key AS INTEGER) AND p.generation=${generation}
    CROSS JOIN json_each(j.value) m
    CROSS JOIN nihilux_archive13_47 d ON d.source_id=json_extract(p.ids,'$['||m.value||']')
    WHERE (SELECT ok FROM valid25)
    UNION ALL
    SELECT source_id,medium,label,body FROM nihilux_archive13_47
    WHERE source_id>=CASE WHEN (SELECT ok FROM valid25) THEN ${cut} ELSE '' END
      AND (source_id>${cut} OR NOT (SELECT ok FROM valid25))
  ) WHERE `;
  return {sql:`WITH valid25 AS (SELECT ${valid} AS ok) `+stmt.sql.replace(' FROM nihilux_archive13_47 WHERE ',source),
    values:[...stmt.values,json,state.generation,state.high,state.pages]};
}
async function execute(db,stmt){
  const q=db.prepare(stmt.sql);
  return (await (stmt.values.length?q.bind(...stmt.values):q).all()).results||[];
}
// A direct key or medium lookup needs one statement. Otherwise the worst
// case is a probe, a rejected narrowed statement and one exact fallback.
export function archiveCalls25(stmt){
  if(!stmt)return 0;
  if(!stmt.cues?.length||stmt.sql.includes(" WHERE medium=")||!stmt.sql.includes(' FROM nihilux_archive13_47 WHERE ')
     ||stmt.cues.some(t=>typeof t!=='string'||t.length<2||/[\ud800-\udfff]/u.test(t)))return 1;
  return 3;
}
export async function readArchive25(db,stmt){
  if(archiveCalls25(stmt)===1)return execute(db,stmt);
  try{
    const {entries,groups}=probe(stmt.cues);
    const rows=(await db.prepare(slices).bind(JSON.stringify(entries)).all()).results;
    const result=reduce(rows,entries,groups);
    if(result)return await execute(db,narrowed(stmt,result));
  }catch(e){
    // Quota, connection, billing and timeout failures must not start a scan.
    if(!schemaDenied(e)&&!/no such (?:table|column): [^\n]*nihilux_archive25|syntax error|no such function: (?:json_each|json_extract|hex|substr)/i.test(String(e?.message)+' '+String(e?.cause?.message)))throw e;
  }
  return execute(db,stmt);
}

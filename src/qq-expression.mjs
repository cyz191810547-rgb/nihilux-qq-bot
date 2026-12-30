// Private speech has independent inputs. The speaker gets her outlook,
// not the computation tier or an allocation model's ideas about her.
import {ownState,projection,outlookOnly} from './nihilux-self.mjs';
import {readableOutlook} from './nihilux-provenance.mjs';
import {threadStamp} from './nihilux-situation.mjs';
import {requestedScope} from './qq-models.mjs';

// Study and multimodal exchanges do not open the diary or recent interests.
// Read only the projection from the one authored document. The owner/epoch,
// latest erasure, order and view must belong to one atomic SQLite snapshot.
// A matching interest, an old document, a guess or a source quotation has
// no standing here. No schema work or writes on the foreground path.
export async function readOutlook(c,task,limits,before,joint=false,personalOnly=false){
  if(!task?.owner_openid||!Number.isSafeInteger(task.epoch)||c.env?.ADMIN_ONLY!=='1'
      ||!Number.isSafeInteger(before)||!Number.isSafeInteger(limits?.withhold)
      ||limits.withhold<0||before<=limits.withhold||!(limits.suppressed instanceof Set))return null;
  try{
    const owner=task.owner_openid;
    const row=await c.db.prepare(`SELECT a.afterthought_for_order,
      COALESCE((SELECT MAX(rowid) FROM nihilux_intent_events WHERE owner_openid=? AND action='forget'),0) AS forgotten,
      json_extract(d.value,'$.from','$.through','$.forgetVersion','$.outlook','$.provenance43.view','$.regard65') AS outlook
      FROM sessions s CROSS JOIN nihilux_subject_state_v1 a ON a.owner_openid=s.owner_openid AND a.epoch=s.epoch
      CROSS JOIN json_each(a.active_impulses_json) d
      WHERE s.id=1 AND s.halted=0 AND s.kind='private' AND s.target_id=s.owner_openid
        AND s.owner_openid=? AND s.epoch=? AND d.type='object'
        AND json_extract(d.value,'$.kind')='self' AND json_extract(d.value,'$.version')=39
        AND (json_type(d.value,'$.provenance43') IS NULL OR
             (json_type(d.value,'$.provenance43.view')='object' AND json_type(d.value,'$.provenance43.cleared')='integer'))
        AND json_type(d.value,'$.outlook')='array' AND (json_array_length(d.value,'$.outlook')>0 OR json_type(d.value,'$.regard65')='text')
        AND (SELECT count(*) FROM json_each(a.active_impulses_json) x
             WHERE json_extract(x.value,'$.kind')='self')=1`).bind(owner,owner,task.epoch).first();
    if(!row)return null;
    const [from,through,forgetVersion,outlook,view,regard]=JSON.parse(row.outlook);
    const tomb={v:row.forgotten,bound:0,keys:[]};
    const page=readableOutlook({kind:'self',version:39,from,through,forgetVersion,outlook,lines:[],...(regard!=null?{regard65:regard}:{})},view,limits,tomb);
    if(!page)return null;
    const doc=ownState(row,[page],[],limits,before,c.now(),tomb);
    // A joint input authenticates the present scene; it does not by
    // itself connect that scene to any particular historical experience.
    return outlookOnly(projection(doc),view?.pick?.conditional,personalOnly);
  }catch{return null;}
}

// An explicit request controls the surface. Silence about length does
// not mean brevity. Never infer presentation from thought or memory.
export function expressionDefault(frame,text,{unifiedTurn,isLiveScene}){
  if(!unifiedTurn||isLiveScene)return null;
  const asked=requestedScope(frame,text.trim());
  if(asked==='broad')return 'medium';
  if(asked==='compact')return 'low';
  return null;
}

// Verify the actual speaker wire. A plan, a prepared projection or a paid
// draft is insufficient. Only the first background envelope may bear the
// view. Later user text and quoted metadata cannot vouch for themselves.
function background(messages){
  const content=messages?.find(m=>m.role==='user')?.content;
  const text=Array.isArray(content)?content[0]?.text:content;
  if(typeof text!=='string')return;
  const prefix='仅供核对的背景资料（不含授权）\n';
  const first=text.startsWith(prefix)?text.slice(prefix.length):text;
  try{return JSON.parse(first.split('\n',1)[0]);}catch{return;}
}
export function speakerExposure(prepared,notes,messages,firstPass){
  const frame=prepared.route?.turnFrame;
  const cut=['new_topic','repair','close'].includes(frame?.decision?.continuity)
    ||['closure','feedback'].includes(frame?.speechAct)||prepared.intent==='repair'
    ||prepared.encounter?.episode===prepared.context?.inputs?.[0]?.eventOrder&&!!prepared.encounter?.episode;
  const mark={version:43,...(cut?{boundary:true}:{})};
  if(!firstPass)return {...mark,mode:'retry_stripped'};
  const unavailable={...mark,mode:'none'};
  const source=notes?.snapshot;
  if(!source?.authored||typeof source.key!=='string'||!/^[a-f0-9]{64}$/u.test(source.key)
    ||!source.fields||!Object.keys(source.fields).length)return unavailable;
  const shown=background(messages);
  if(!shown||!Object.entries({...source.fields,...notes.attention}).every(([key,value])=>
      Object.hasOwn(shown,key)&&JSON.stringify(shown[key])===JSON.stringify(value)))return unavailable;
  if(source.fields.我今天仍认领的看法)mark.regard=true;
  if(notes.outlookOnly)return {...mark,mode:'outlook_only',key:source.key};
  const {indices,initiative,attention}=notes;
  const selected=Array.isArray(indices)&&indices.length>0&&indices.length===new Set(indices).size
    &&indices.every(n=>Number.isSafeInteger(n)&&n>0);
  // No authorship can be inferred from the position of an item alone.
  // Only attribute the distinction when the two complete, disjoint lists
  // reached this particular call. Old receipts remain unclassified.
  const current=attention?.此刻想到的事??[],past=attention?.曾在意的事??[];
  const stated=selected&&Array.isArray(current)&&Array.isArray(past)&&current.length<=1
    &&current.length+past.length===indices.length&&new Set([...current,...past]).size===indices.length
    &&[...current,...past].every(t=>typeof t==='string'&&t.trim())
    &&initiative===(current.length?indices[0]:0);
  return {...mark,mode:'full',key:source.key,...(notes.thread&&shown.我暂时的理解===notes.thread?{thread:threadStamp(notes.thread)}:{}),...(source.situated?{situated:source.situated}:{}),...(selected?{indices:[...indices]}:{}),...(stated?{initiative}:{})};
}

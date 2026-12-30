// An encounter has only public speech as its output. Reflection is a
// different consumer of verified events, independent of the speaker.
import {resumeEncounter,rememberEncounter,bridgeEncounter} from './nihilux-resume.mjs';
import {takeReadings} from './qq-explore.mjs';
import {echoesFrame} from './qq-prospect.mjs';

export function liveDialogue(env,{route,unifiedTurn,unquoted,isLiveScene,web,inputs,task,pictures,photo,deep}){
  return env?.QQ_ACTOR_ENGINE!=='annotated'&&env?.QQ_STANCE_MODE!=='1'
    &&env?.QQ_PROSPECT_MODE!=='withhold'&&route?.provider==='astra'&&unifiedTurn&&unquoted&&!isLiveScene
    &&!web&&!deep&&!route.reader&&!route.plan.material&&!route.plan.work&&!route.plan.webRestricted
    &&!pictures&&!photo&&!task.id.startsWith('qqasr-')&&!route.turnFrame?.allowLore
    &&inputs.every(i=>!i.attachments?.length&&!i.reference);
}

// The existing public conversation may inform this moment. Disposable
// readings can affect what is said but never become another stored belief.
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function acceptedSnapshot(stable){
  if(typeof stable?.key!=='string'||!/^[a-f0-9]{64}$/u.test(stable.key)||!object(stable.fields))return;
  try{
    const fields=JSON.parse(JSON.stringify(stable.fields));
    if(object(fields)&&Object.keys(fields).length)return {key:stable.key,fields,revision:stable.revision};
  }catch{}
}
export async function openEncounter(c,task,prepared,ordinary,wider,profile,notes,admit,replayable=admit){
  const readings=prepared.encounter.explore?takeReadings(prepared.input,{grounded:true})
      .filter(x=>admit(x.basis)&&admit(x.possibility)):[];
  const stable=acceptedSnapshot(notes?.stable),temporary={...notes?.fields};
  if(readings.length) temporary.另有几种未证实的读法=readings.map(x=>({原话只作定位:x.basis,尚未发生的可能:x.possibility}));
  const fields={...stable?.fields,...temporary};
  const privateTexts=[...(notes?.privateTexts||[]),...readings.map(x=>x.possibility)];
  const personal=Object.keys(temporary).length>0;
  const candidate=wider||ordinary;
  // An annotation may consult only an already-authorized clean prefix.
  // No secondary memory, directives, quotes or private material to blend.
  const bridgeable=personal&&prepared.link?.previous
    &&Object.keys(candidate.background).every(k=>k==='当前时间'||k==='时区')
    &&candidate.history.every(m=>replayable(m.content))
    &&candidate.current.every(m=>replayable(m.content));
  // Tentative contact-only context belongs to this invocation. The next
  // turn must independently reconstruct the public exchange from receipts.
  const state=!prepared.encounter.localCut&&!prepared.encounter.nearby&&(notes?.stable==null||stable)&&(!personal||bridgeable)
    ?await resumeEncounter(c,task,prepared,candidate,profile,personal,stable):null;
  const view=state?.input&&wider?wider:ordinary;
  return {
    state,view,readings,firstNotes:personal||stable?{fields}:null,echoNotes:{privateTexts},
    leaked:text=>echoesFrame([text])||/(?:个人经历中的另一条路|我上回改变的主意|当时没走的路|只属于过去的判断)\s*[：:=]/u.test(text),
    async finish({a,state,view,body,result,firstPass,allowCache=true}){
      a.encounter=true;
      if(prepared.encounter.episode)a.episodeFrom=prepared.encounter.episode;
      if(prepared.encounter.nearby)a.adjacentGroups=prepared.encounter.nearby;
      // Attribution of exposure only. A delivered receipt is still required
      // before an independent review can consider this public response.
      if(!firstPass||a.contextRejected||result?.status!=='completed'||!body?.id||result.turnId!==body.id)return;
      if(stable)a.participant=stable.key;
      if(!allowCache||!state||state.input&&!a.contextAccepted)return;
      if(personal){
        if(bridgeable&&replayable(result.text)
            &&await bridgeEncounter(c,prepared,view,state,result))a.contextBridged=true;
      }else a.contextSaved=await rememberEncounter(c,prepared,view,state,body,result);
    }
  };
}

// An episode is an interval of the verified transcript, not a new memory.
// Selecting a new present may narrow speech; it NEVER expands retrieval,
// writes preferences, overrides recall or discards the source history.
export function presentInterval({decision,frame,recent,lead,independent,lines,recall=false,shift=false}){
  if(shift)return lead.eventOrder;
  if(recall||frame?.allowLore||frame?.referent!=='present_dyad'
      ||decision?.materials?.some(m=>m==='memory'||m==='commitments'))return;
  // Beginning a new interval requires positive evidence. Keeping one just
  // needs the same verified receipt. An absent/failed classifier cannot
  // re-open a whole earlier conversation or silently merge two episodes.
  if(independent&&frame.planner?.status==='ok'&&decision?.continuity==='new_topic'
      &&!decision.materials?.includes('recent'))return lead.eventOrder;
  const edge=recent[0],from=edge?.episodeFrom;
  if(decision&&!['continue','clarify'].includes(decision.continuity)
     ||!edge?.turnId||edge.unconfirmed||edge.failed||edge.missed||edge.reference||edge.media||edge.webReply
     ||!Number.isSafeInteger(from)||from<1||from>edge.event_order||edge.event_order>=lead.eventOrder
     ||lines?.at(-1)?.source!=='event:'+edge.event_order)return;
  return from;
}
export function localLines(lines,from){
  if(!from||!lines)return lines;
  return lines.filter(t=>Number(t.source?.slice(6))>=from);
}

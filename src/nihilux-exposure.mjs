// This proof concerns what reached the accepted speaker call. It is never a
// claim that a thought caused the reply, was adopted, or reached the user.
import {createHash} from 'node:crypto';
import {uniqueKeys} from './json-keys.mjs';
import {DIRECT_TRANSPORT,speakerReceipts} from './qq-life-wire.mjs';
import {MODEL,DEEPSEEK_MODEL} from './qq-model-policy.mjs';

// observationPage already bounds recent roots r and joins z by task, owner
// and epoch. Check the pin by its primary key in that same snapshot. Never
// return a prompt, private text, user ID or an earlier attempt from this SQL.
export const speakerEvidenceSQL=`
  CASE WHEN z.admitted=1 AND z.state='finished' AND z.workspace_id IS NULL AND z.cancel_sent=0
    AND z.error_code IS NULL AND z.items_done=1 AND z.artifacts_done=1
    AND length(z.submission_key)=64 AND z.submission_key NOT GLOB '*[^0-9a-f]*' AND trim(z.project_id)<>''
    AND r.task_error IS NULL AND r.context_version=2 AND r.through>=1 AND r.allocated>0
    AND r.context_finalize_token IS NOT NULL AND r.wk IS NOT NULL
    AND json_valid(z.result_json) AND json_valid(z.snapshot_json) AND json_valid(z.baseline_json)
  THEN CASE WHEN
    json_extract(z.snapshot_json,'$.contextVersion','$.transport','$.throughCursor',
      '$.route.provider','$.settings.model','$.settings.webSearch') IN (
        json_array(2,'${DIRECT_TRANSPORT}',r.through,'astra','${MODEL}',json('false')),
        json_array(2,'${DIRECT_TRANSPORT}',r.through,'deepseek','${DEEPSEEK_MODEL}',json('false')))
    AND json_extract(z.baseline_json,'$.transport','$.inputHash','$.id','$.tools')
      =json_array('${DIRECT_TRANSPORT}',z.submission_key,z.turn_id,0)
    AND json_extract(z.result_json,'$.backend','$.status','$.errorCode','$.text','$.toolItems','$.files',
      '$.context.worksetId','$.context.finalizeToken','$.context.attemptedCursor',
      '$.context.consumedCursor','$.context.submittedCursor','$.turnStatus','$.turnId',
      '$.dialogueAttempts[#-1].id','$.dialogueAttempts[#-1].provider','$.dialogueAttempts[#-1].error')
      =json_array('${DIRECT_TRANSPORT}','completed',NULL,r.sent,json('[]'),json('[]'),r.wk,
        r.context_finalize_token,r.through,r.through,r.through,'completed',z.turn_id,z.turn_id,
        json_extract(z.snapshot_json,'$.route.provider'),NULL)
    -- Rejection of the previous native context is compatible only with
    -- an independently receipted clean retry. It cannot attest to a view.
    AND (COALESCE(json_extract(z.result_json,'$.dialogueAttempts[#-1].contextRejected'),0)=0
      OR (json_type(z.result_json,'$.dialogueAttempts[#-1].contextRejected')='true'
        AND json_extract(z.snapshot_json,'$.route.provider')='astra'
        AND json_extract(z.result_json,'$.dialogueAttempts[#-1].exposure.mode')='retry_stripped'
        AND json_type(z.baseline_json,'$.exposureHash')='text'))
    AND EXISTS(SELECT 1 FROM qq_task_models_v1 m WHERE m.task_id=r.tid AND m.owner_openid=z.owner_openid
      AND m.epoch=z.epoch AND m.mode=json_extract(z.snapshot_json,'$.route.mode')
      AND m.provider=json_extract(z.snapshot_json,'$.route.provider') AND m.recovery=0
      AND m.mode IN ('mixed',m.provider))
  THEN json_array(z.project_id,json_extract(z.snapshot_json,'$.settings.instructionsHash'),
    json_extract(z.baseline_json,'$.textHash'),json_extract(z.snapshot_json,'$.route.provider'),z.turn_id,
    CASE WHEN json_type(z.result_json,'$.dialogueAttempts[#-1].exposure') IS NULL THEN NULL
         WHEN json_type(z.result_json,'$.dialogueAttempts[#-1].exposure')='object'
          AND json_type(z.result_json,'$.dialogueAttempts[#-1].error')='null'
          AND json_extract(z.result_json,'$.context.version','$.context.verifiedSubmittedCursor',
            '$.dialogueAttempts[#-1].through')=json_array(2,r.through,r.through)
          AND COALESCE(json_extract(z.result_json,'$.provider'),'astra')=json_extract(z.snapshot_json,'$.route.provider')
         THEN json_extract(z.result_json,'$.dialogueAttempts[#-1].exposure')
         ELSE 0 END,
     z.submission_key,json_extract(z.baseline_json,'$.exposureHash'))
  END END AS speaker_receipt`;

const hash=/^[a-f0-9]{64}$/u;
function validEvidence(e){
  if(!e||e.version!==43||e.boundary!==undefined&&e.boundary!==true
    ||Object.keys(e).some(k=>!['version','boundary','mode','key','indices','initiative','situated','thread','regard'].includes(k)))return false;
  if(e.thread!==undefined&&(e.mode!=='full'||typeof e.thread!=='string'||!hash.test(e.thread)))return false;
  if(e.situated!==undefined&&(e.mode!=='full'||!Array.isArray(e.situated)||e.situated.length>256||!e.situated.every((x,i)=>Number.isSafeInteger(x)&&x>0&&(!i||x>e.situated[i-1]))))return false;
  if(e.regard!==undefined&&(e.regard!==true||!['full','outlook_only'].includes(e.mode)))return false;
  if(e.initiative!==undefined&&(e.mode!=='full'||!Array.isArray(e.indices)
      ||e.initiative!==0&&e.initiative!==e.indices[0]))return false;
  if(e.mode==='none'||e.mode==='retry_stripped')return e.key===undefined&&e.indices===undefined;
  if(!['full','outlook_only'].includes(e.mode)||typeof e.key!=='string'||!hash.test(e.key))return false;
  const ids=e.indices;
  return ids===undefined||e.mode==='full'&&Array.isArray(ids)&&ids.length>0&&ids.length===new Set(ids).size
    &&ids.every(i=>Number.isSafeInteger(i)&&i>0);
}

// Call only after observationPage has matched all allocated QQ bubbles.
// Legacy receipts retain speaker attribution but provide no new exposure.
// An invalid new receipt cannot fall back to a weaker legacy indication.
export function confirmedSpeaker(t,project){
  if(!t?.allocated||t.broken||t.skip||t.legacy||typeof t.sent!=='string'
    ||typeof t.speakerReceipt!=='string'||t.speakerReceipt.length>4096)return null;
  try{
    const record=JSON.parse(t.speakerReceipt);
    if(!Array.isArray(record)||record.length!==8||!uniqueKeys(t.speakerReceipt))return null;
    const [origin,profile,digest,provider,id,exposure,submission,seal]=record;
    if(!origin||project&&origin!==project||!speakerReceipts.includes(profile)
      ||typeof id!=='string'||!(provider==='astra'?/^resp_[A-Za-z0-9_-]{1,240}$/u.test(id):
        provider==='deepseek'&&/^ds:[A-Za-z0-9_-]{1,160}$/u.test(id))
      ||createHash('sha256').update(t.sent).digest('hex')!==digest)return null;
    if(exposure===null&&seal===null)return {provider};
    if(!validEvidence(exposure)||!hash.test(submission)
      ||createHash('sha256').update(JSON.stringify([submission,id,exposure])).digest('hex')!==seal)return null;
    return project?{provider,exposure}:{provider};
  }catch{return null;}
}

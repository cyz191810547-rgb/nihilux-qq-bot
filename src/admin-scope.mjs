import {first} from './state.mjs';

// The private administrator is the account previously bound to session 1.
// Never infer authority from a display name, QQ group role, mention or message body.
export const adminOnly=env=>env?.ADMIN_ONLY==='1';
const primary=`a.id=1 AND a.kind='private' AND length(a.owner_openid) BETWEEN 1 AND 128
  AND a.owner_openid NOT GLOB '*[^A-Za-z0-9_-]*' AND (a.target_id IS NULL OR a.target_id=a.owner_openid)`;
const original=`ev.owner_openid=a.owner_openid AND ev.conversation_kind='private'
  AND ev.actor_openid=a.owner_openid AND (ev.target_id=a.owner_openid OR ev.target_id IS NULL)
  AND ev.event_key='c2c:'||a.owner_openid||':'||ev.msg_id AND ev.proactive=0 AND ev.processed=1`;

const privateActor=route=>route?.kind==='private'&&route.actor===route.owner&&route.target===route.owner;
// In the queue path the original event and its authority must agree in the same read.
export function queueEventScope(env,route){
  if(!adminOnly(env))return '1';
  return privateActor(route)?`EXISTS(SELECT 1 FROM sessions a WHERE (${primary}) AND (${original}))`:'0';
}

export async function adminRoute(c,route,existing,repair=false){
  if(!adminOnly(c.env))return true;
  if(!privateActor(route))return false;
  const s=existing??await first(c,'SELECT id,kind,owner_openid,target_id FROM sessions WHERE id=1');
  if(!s||s.id!==1||s.kind!=='private'||s.owner_openid!==route.owner||
      (s.target_id!=null&&s.target_id!==route.owner))return false;
  if(repair&&s.target_id==null){
    const fixed=await first(c,"UPDATE sessions SET target_id=owner_openid WHERE id=1 AND kind='private' AND owner_openid=? AND target_id IS NULL RETURNING id",[route.owner]);
    if(!fixed)return false;
  }
  return true;
}

// Each predicate is attached to the actual claim, not just to the dispatcher.
function scopedTask(env,alias,includeExport,allowResetCleanup){
  if(!adminOnly(env))return '1';
  if(!['tasks','t'].includes(alias))throw Error('invalid task scope');
  // Reset advances the epoch before the queue can cancel the previous execution.
  // Only the original, explicitly stopped private task can receive that cleanup.
  const cleanup=allowResetCleanup?`OR (ev.event_key=${alias}.event_key AND ${alias}.cancel_requested=1
      AND ${alias}.epoch>=1 AND ${alias}.epoch<a.epoch)`:'';
  // The original private event always starts with c2c:. For a local export
  // strip its single prefix on the task side, leaving ev.event_key indexable.
  // Retain the exact forward equality below, including the stricter reset rule.
  const lookup=includeExport?`AND ev.event_key=CASE WHEN ${alias}.event_key GLOB 'memory-export:*'
    THEN substr(${alias}.event_key,length('memory-export:')+1) ELSE ${alias}.event_key END`
    :`AND ev.event_key=${alias}.event_key`;
  return `EXISTS(SELECT 1 FROM sessions a JOIN events ev ON ev.owner_openid=a.owner_openid
    WHERE (${primary}) AND (${original}) AND a.owner_openid=${alias}.owner_openid ${lookup}
    AND ((a.epoch=${alias}.epoch AND (ev.event_key=${alias}.event_key ${includeExport?"OR 'memory-export:'||ev.event_key="+alias+'.event_key':''}))
      ${cleanup}))`;
}
export const taskScope=(env,alias,includeExport=false)=>scopedTask(env,alias,includeExport,false);
export const processingScope=(env,alias,includeExport=false)=>scopedTask(env,alias,includeExport,true);
export async function taskAllowed(c,id){
  return !adminOnly(c.env)||!!await first(c,`SELECT t.id FROM tasks t WHERE t.id=? AND ${processingScope(c.env,'t')}`,[id]);
}
export function outboxScope(env,alias){
  if(!adminOnly(env))return '1';
  if(!['outbox','o'].includes(alias))throw Error('invalid delivery scope');
  // Manual /result pages and files can have no outbox.task_id. Verify each
  // source, including cached media, against the recipient before every claim.
  return `EXISTS(SELECT 1 FROM sessions a JOIN events ev ON ev.owner_openid=a.owner_openid
    LEFT JOIN outbox_pages page ON page.outbox_id=${alias}.id
    LEFT JOIN outbox_files media ON media.outbox_id=${alias}.id
    LEFT JOIN generated_files file ON file.id=media.file_id
    LEFT JOIN tasks source ON source.id=COALESCE(${alias}.task_id,page.task_id,file.task_id)
    WHERE (${primary}) AND (${original}) AND a.owner_openid=${alias}.owner_openid
    AND ev.event_key=${alias}.event_key AND ev.msg_id=${alias}.msg_id
    AND ((${alias}.task_id IS NULL AND page.outbox_id IS NULL AND media.outbox_id IS NULL)
      OR (source.owner_openid=a.owner_openid AND source.epoch=a.epoch
        AND (page.outbox_id IS NULL OR page.task_id=source.id)
        AND (media.outbox_id IS NULL OR (file.task_id=source.id AND file.state<>'workspace_internal'))
        AND (source.event_key LIKE 'c2c:%' OR (source.event_key LIKE 'memory-export:c2c:%'
          AND ${alias}.task_id=source.id AND source.cancel_requested=0)))))`;
}

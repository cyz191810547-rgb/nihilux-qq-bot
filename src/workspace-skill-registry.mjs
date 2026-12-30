import { Buffer } from 'node:buffer';
import { fetchJson, first, rows, run, stmt, RemoteError } from './state.mjs';
import { INLINE_SKILLS, SKILLS_VERSION } from './workspace-skills.mjs';

const OPENAI = 'https://api.openai.com/v1';
const SETUP_WINDOW_MS = 24000;
const skillId = value => typeof value === 'string' && /^skill_[A-Za-z0-9_-]{1,58}$/.test(value);
const versionPin = value => typeof value === 'string' && /^[1-9][0-9]{0,15}$/.test(value);

/** Trusted deployment configuration only; never consume a user's inline skill payload. */
export function workspaceSkillReferences(env) {
  const value = env?.WORKSPACE_SKILL_REFERENCES;
  if (value === undefined || value === null || value === '') return [];
  if (typeof value !== 'string' || value.length > 4096) throw new RemoteError('workspace_skill_references_invalid');
  let references;
  try { references = JSON.parse(value); } catch { throw new RemoteError('workspace_skill_references_invalid'); }
  if (!Array.isArray(references) || references.length !== INLINE_SKILLS.length
    || references.some(reference => !reference || typeof reference !== 'object' || Array.isArray(reference)
      || Object.keys(reference).sort().join(',') !== 'skill_id,type,version'
      || reference.type !== 'skill_reference' || !skillId(reference.skill_id) || !versionPin(reference.version))
    || new Set(references.map(reference => reference.skill_id)).size !== references.length) {
    throw new RemoteError('workspace_skill_references_invalid');
  }
  return references.map(({ skill_id, version }) => ({ type: 'skill_reference', skill_id, version }));
}

const knownPack = row => INLINE_SKILLS.find(skill => skill.name === row.name);
const sourceArgs = row => [row.name, SKILLS_VERSION];
function errorCode(error, fallback) {
  return typeof error?.code === 'string' && /^[a-z0-9_]{1,70}$/.test(error.code)
    ? `workspace_skill_${error.code}` : fallback;
}

async function registrations(c) {
  const saved = await rows(c, 'SELECT * FROM workspace_skill_registrations WHERE source_version=?', [SKILLS_VERSION]);
  return INLINE_SKILLS.map(skill => saved.find(row => row.name === skill.name));
}

async function outcome(c) {
  const saved = await registrations(c);
  if (saved.some(row => !row)) throw new RemoteError('workspace_skill_registry_invalid');
  const ready = saved.filter(row => row.state === 'ready');
  if (ready.some(row => !skillId(row.skill_id) || !versionPin(row.skill_version))
    || new Set(ready.map(row => row.skill_id)).size !== ready.length) throw new RemoteError('workspace_skill_registry_invalid');
  const blocked = saved.find(row => row.state === 'upload_unknown');
  const pending = saved.find(row => row.state !== 'ready');
  return { state: blocked ? 'blocked' : pending ? 'pending' : 'ready', sourceVersion: SKILLS_VERSION,
    references: pending ? [] : ready.map(row => ({ type: 'skill_reference', skill_id: row.skill_id, version: row.skill_version })),
    readyCount: ready.length, totalCount: INLINE_SKILLS.length,
    ...(blocked || pending ? { pendingSkill: (blocked || pending).name } : {}),
    ...((blocked || pending)?.error_code ? { errorCode: (blocked || pending).error_code } : {}) };
}

function matchesPack(body, pack) {
  return body?.name === pack.name && body.description === pack.description;
}

async function verify(c, headers, row) {
  const pack = knownPack(row);
  try {
    if (!skillId(row.skill_id)) throw new RemoteError('registration_id_invalid');
    // A known ID with a truncated create response is reconciled using GET, never another POST.
    if (!versionPin(row.skill_version)) {
      const skill = await fetchJson(c, `${OPENAI}/skills/${encodeURIComponent(row.skill_id)}`, { headers });
      if (skill?.object !== 'skill' || skill.id !== row.skill_id || !matchesPack(skill, pack)
        || !versionPin(skill.latest_version) || !versionPin(skill.default_version)) throw new RemoteError('registration_metadata_invalid');
      await run(c, `UPDATE workspace_skill_registrations SET skill_version=?,error_code=NULL,updated_at=?
        WHERE name=? AND source_version=? AND state='verify_pending' AND skill_id=?`,
      [skill.latest_version, c.now(), ...sourceArgs(row), row.skill_id]);
      row = { ...row, skill_version: skill.latest_version };
    }
    const ready = await fetchJson(c,
      `${OPENAI}/skills/${encodeURIComponent(row.skill_id)}/versions/${encodeURIComponent(row.skill_version)}`, { headers });
    if (ready?.object !== 'skill.version' || typeof ready.id !== 'string' || !ready.id || ready.id.length > 256
      || ready.skill_id !== row.skill_id || ready.version !== row.skill_version || !matchesPack(ready, pack)) {
      throw new RemoteError('registration_version_invalid');
    }
    await run(c, `UPDATE workspace_skill_registrations SET state='ready',error_code=NULL,updated_at=?
      WHERE name=? AND source_version=? AND state='verify_pending' AND skill_id=? AND skill_version=?`,
    [c.now(), ...sourceArgs(row), row.skill_id, row.skill_version]);
  } catch (error) {
    await run(c, `UPDATE workspace_skill_registrations SET error_code=?,updated_at=?
      WHERE name=? AND source_version=? AND state='verify_pending'`,
    [errorCode(error, 'workspace_skill_verification_failed'), c.now(), ...sourceArgs(row)]);
  }
}

/** At most one creation per call; every uncertain creation remains non-replayable. */
export async function registerWorkspaceSkills(c, headers) {
  const setup = { ...c, deadline: Math.min(c.deadline ?? Infinity, c.now() + SETUP_WINDOW_MS) };
  await c.db.batch(INLINE_SKILLS.map(skill => stmt(c, `INSERT OR IGNORE INTO workspace_skill_registrations
    (name,source_version,state,updated_at) VALUES (?,?,'planned',?)`, [skill.name, SKILLS_VERSION, c.now()])));
  // A crashed POST cannot be repeated. Concurrent invocations leave an in-flight upload alone.
  await run(c, `UPDATE workspace_skill_registrations SET state='upload_unknown',error_code='workspace_skill_upload_interrupted',updated_at=?
    WHERE source_version=? AND state='uploading' AND updated_at<=?`, [c.now(), SKILLS_VERSION, c.now() - SETUP_WINDOW_MS]);
  const initial = await outcome(c);
  if (initial.state === 'ready' || initial.state === 'blocked') return initial;
  const saved = await registrations(c);
  if (saved.some(row => row.state === 'upload_unknown' || row.state === 'uploading')) return outcome(c);
  const pending = saved.find(row => row.state === 'verify_pending');
  if (pending) {
    await verify(setup, headers, pending);
    return outcome(c);
  }
  const next = saved.find(row => row.state === 'planned');
  if (!next || setup.deadline - c.now() < 1500) return outcome(c);
  const claimed = await first(c, `UPDATE workspace_skill_registrations SET state='uploading',error_code=NULL,updated_at=?
    WHERE name=? AND source_version=? AND state='planned' AND skill_id IS NULL RETURNING *`,
  [c.now(), ...sourceArgs(next)]);
  if (!claimed) return outcome(c);
  const pack = knownPack(claimed);
  const form = new FormData();
  form.set('files', new Blob([Buffer.from(pack.source.data, 'base64')], { type: 'application/zip' }), `${pack.name}.zip`);
  const uploadHeaders = new Headers(headers);
  uploadHeaders.delete('Content-Type');
  let created;
  try {
    created = await fetchJson(setup, `${OPENAI}/skills`, { method: 'POST', headers: uploadHeaders, body: form });
  } catch (error) {
    const notCreated = error.code === 'pump_deadline_exhausted' || error.status === 429;
    await run(c, `UPDATE workspace_skill_registrations SET state=?,error_code=?,updated_at=?
      WHERE name=? AND source_version=? AND state IN ('uploading','upload_unknown') AND skill_id IS NULL`,
    [notCreated ? 'planned' : 'upload_unknown', errorCode(error, 'workspace_skill_upload_unknown'), c.now(), ...sourceArgs(claimed)]);
    return outcome(c);
  }
  if (!skillId(created?.id)) {
    await run(c, `UPDATE workspace_skill_registrations SET state='upload_unknown',error_code='workspace_skill_upload_unconfirmed',updated_at=?
      WHERE name=? AND source_version=? AND state IN ('uploading','upload_unknown') AND skill_id IS NULL`,
    [c.now(), ...sourceArgs(claimed)]);
    return outcome(c);
  }
  const metadataValid = created.object === 'skill' && matchesPack(created, pack)
    && versionPin(created.latest_version) && versionPin(created.default_version);
  // Save the known native ID before any GET or metadata recovery can fail.
  await run(c, `UPDATE workspace_skill_registrations SET state='verify_pending',skill_id=?,skill_version=?,error_code=?,updated_at=?
    WHERE name=? AND source_version=? AND state IN ('uploading','upload_unknown') AND skill_id IS NULL`,
  [created.id, metadataValid ? created.latest_version : null,
    metadataValid ? null : 'workspace_skill_registration_metadata_invalid', c.now(), ...sourceArgs(claimed)]);
  if (metadataValid) await verify(setup, headers, { ...claimed, skill_id: created.id, skill_version: created.latest_version });
  return outcome(c);
}

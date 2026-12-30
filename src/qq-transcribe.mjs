import { hasDeepSeek } from './qq-models.mjs';
import { MAX_FILE_BYTES, trustedQQFileUrl } from './files.mjs';
import { downloadFileBytes } from './model-files.mjs';
import { fetchJson, maintenanceEnabled, RemoteError } from './state.mjs';

const API = 'https://api.openai.com/v1/audio/transcriptions';
const fail = code => { throw new RemoteError(code); };

function privateHeaders(env, headers) {
  let source;
  try { source = new Headers(headers); } catch { fail('voice_unavailable'); }
  const org = source.get('openai-organization');
  if (env.ADMIN_ONLY !== '1' || env.CONTEXT_RUNTIME_VERSION !== '2' || maintenanceEnabled(env)
    || !env.OPENAI_API_KEY || !env.OPENAI_PROJECT_ID
    || source.get('authorization') !== `Bearer ${env.OPENAI_API_KEY}`
    || source.get('openai-project') !== env.OPENAI_PROJECT_ID
    || env.OPENAI_API_KEY === env.OPENAI_PUBLIC_API_KEY || env.OPENAI_PROJECT_ID === env.OPENAI_PUBLIC_PROJECT_ID
    || (org && org !== env.OPENAI_ORG_ID)) fail('voice_unavailable');
  // The runtime supplies the multipart boundary. Do not copy any QQ headers.
  return new Headers({ Authorization: source.get('authorization'), 'OpenAI-Project': source.get('openai-project'),
    ...(org ? { 'OpenAI-Organization': org } : {}) });
}

// Check the RIFF container and complete audio frames. Ancillary chunks may be
// present and odd-length payloads have one padding byte outside their length.
function validWave(bytes, deep=false) {
  if (bytes.length < 44 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.readUInt32LE(4) !== bytes.length - 8
    || bytes.toString('latin1', 8, 12) !== 'WAVE') return false;
  let frameSize = 0, audio = false, rateHz=0, frames=0;
  for (let pos = 12; pos < bytes.length;) {
    if (pos + 8 > bytes.length) return false;
    const name = bytes.toString('latin1', pos, pos + 4), length = bytes.readUInt32LE(pos + 4), start = pos + 8;
    pos = start + length + (length % 2);
    if (pos > bytes.length) return false;
    if (name === 'fmt ') {
      if (frameSize || length < 16 || (length !== 16 && (length < 18 || bytes.readUInt16LE(start + 16) + 18 > length))) return false;
      let codec = bytes.readUInt16LE(start);
      const channels = bytes.readUInt16LE(start + 2), rate = bytes.readUInt32LE(start + 4);
      const byteRate = bytes.readUInt32LE(start + 8), bits = bytes.readUInt16LE(start + 14);
      frameSize = bytes.readUInt16LE(start + 12);
      if (codec === 0xfffe) {
        // WAVEFORMATEXTENSIBLE stores the actual format in a subtype GUID.
        if (length < 40 || bytes.readUInt16LE(start + 16) < 22 || bytes.readUInt16LE(start + 18) > bits
          || bytes.toString('hex', start + 28, start + 40) !== '00001000800000aa00389b71') return false;
        codec = bytes.readUInt32LE(start + 24);
      }
      if(deep && (codec!==1 || bits!==16 || channels>2 || ![8000,16000,22050,24000,32000,44100,48000].includes(rate)))return false;
      rateHz=rate;
      const supported = (codec === 1 && [8, 16, 24, 32].includes(bits)) || (codec === 3 && [32, 64].includes(bits))
        || ((codec === 6 || codec === 7) && bits === 8);
      if (!supported || !channels || !rate || frameSize !== channels * bits / 8 || byteRate !== rate * frameSize) return false;
    } else if (name === 'data') {
      if (!frameSize || audio || !length || length % frameSize !== 0) return false;
      frames+=length/frameSize;
      audio = true;
    }
  }
  return audio && (!deep || frames<=rateHz*120);
}

/** Engine only. The caller owns the durable, single-use submission claim. */
export async function transcribeQQ(c, wavUrl, headers, claim) {
  const deep=['mixed','deepseek'].includes(c.modelMode);
  if(deep && (!hasDeepSeek(c.env) || maintenanceEnabled(c.env)))fail('voice_unavailable');
  const auth = deep ? null : privateHeaders(c.env, headers);
  let bytes;
  try { bytes = await downloadFileBytes(c, trustedQQFileUrl(wavUrl, { voice: true }), deep ? 8*1024*1024 : MAX_FILE_BYTES, {}, 'voice'); }
  catch (error) {
    fail(['file_size_limit', 'file_empty'].includes(error?.code) ? 'voice_audio_invalid' : 'voice_unavailable');
  }
  if (!validWave(bytes,deep)) fail('voice_audio_invalid');
  const form = new FormData();
  if (!deep) form.set('model', 'gpt-transcribe');
  form.set('file', new Blob([bytes], { type: 'audio/wav' }), 'voice.wav');
  if (c.deadline - c.now() < 1500) fail('voice_unavailable');
  let claimed;
  try { claimed = await claim(); } catch { fail('voice_claim_lost'); }
  if (claimed !== true) fail('voice_claim_lost');
  const uploadHeaders = deep ? {Authorization:'Bearer '+c.env.DEEPSEEK_API_KEY} : privateHeaders(c.env, auth);
  // A WAV can take over 10 s even on success. Use spare time only if the
  // classification and receipt still have 6 s, never replay an uncertain POST.
  const timeoutMs = Math.min(16_000, Math.max(10_000, c.deadline - c.now() - 6_000));
  let result;
  try { result = await fetchJson(c, deep ? 'https://api.deepseek.com/v1/tools/asr' : API, { method: 'POST', headers: uploadHeaders, body: form }, deep?'deepseek':'openai', null, timeoutMs); }
  catch (error) {
    const rejected = (error?.status >= 400 && error.status < 500 && error.status !== 408)
      || (!error?.status && error?.code === 'pump_deadline_exhausted');
    fail(rejected ? 'voice_unavailable' : 'voice_transcription_unknown');
  }
  if (typeof result?.text !== 'string') fail('voice_transcription_unknown');
  if (!result.text.trim()) fail('voice_empty');
  if (result.text.length > 3000) fail('voice_too_long');
  return result.text.trim();
}

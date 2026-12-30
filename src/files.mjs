import { Buffer } from 'node:buffer';
import { RemoteError, first, rows, stmt, textLimit } from './state.mjs';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_MESSAGE_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_OUTPUT_FILE_BYTES = 4 * 1024 * 1024;
export const FILE_RETENTION_MS = 7 * 24 * 3600_000;
export const FILE_CHUNK_BYTES = 256 * 1024;
const TYPES = {
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', tsv: 'text/tab-separated-values',
  json: 'application/json', xml: 'application/xml', html: 'text/html', css: 'text/css',
  py: 'text/x-python', js: 'application/javascript', mjs: 'application/javascript', ts: 'application/typescript',
  c: 'text/x-c', cpp: 'text/x-c++', h: 'text/x-c', java: 'text/x-java', sql: 'application/sql',
  yaml: 'text/yaml', yml: 'text/yaml', log: 'text/plain', tex: 'text/x-tex', sh: 'text/x-shellscript',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
};

export function safeFilename(value, fallback = 'file.txt') {
  const basename = String(value || '').replace(/\\/g, '/').split('/').pop()
    .replace(/[\u0000-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"|?*]/g, '_').trim();
  return textLimit(basename || fallback, 160);
}

export function fileMime(filename) {
  const extension = String(filename).split('.').pop().toLowerCase();
  return Object.hasOwn(TYPES, extension) ? TYPES[extension] : null;
}

export function trustedQQFileUrl(value, { voice = false } = {}) {
  if (typeof value !== 'string' || value.length > 4096) throw new RemoteError('file_url_invalid');
  let url;
  try { url = new URL(value.startsWith('//') ? `https:${value}` : value); }
  catch { throw new RemoteError('file_url_invalid'); }
  // Only signed QQ attachment metadata may reach this function, never a URL extracted from chat text.
  const host = url.hostname.toLowerCase();
  const voiceCdn = voice && host === 'qqbot.ugcimg.cn' && url.pathname.startsWith('/uservoice/')
    && /\.wav$/i.test(url.pathname) && !/%(?:2f|5c|25)/i.test(url.pathname);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')
    || !(voiceCdn || host === 'multimedia.nt.qq.com.cn'
      || ['qq.com', 'qpic.cn'].some(domain => host === domain || host.endsWith(`.${domain}`)))) {
    throw new RemoteError('file_source_unsupported');
  }
  url.hash = '';
  return url.toString();
}

// Only new, explicitly typed QQ voice events can be transcribed. Never
// interpret an arbitrary file name or a URL in the message as an audio source.
export function privateVoiceSource(attachments, sentAt, now, preferCaption=false) {
  if (!Array.isArray(attachments) || attachments.length !== 1 || attachments[0]?.content_type !== 'voice') return null;
  const file = attachments[0];
  const unavailable = { content_type: 'voice', transcription: 'unavailable' };
  if (!Number.isFinite(sentAt) || !Number.isFinite(now) || sentAt < now - 3_600_000 || sentAt > now + 60_000
    || (file.size != null && (!Number.isSafeInteger(Number(file.size)) || Number(file.size) <= 0 || Number(file.size) > MAX_FILE_BYTES))) return unavailable;
  const nativeText=typeof file.asr_refer_text==='string'?file.asr_refer_text.trim():'';
  if(preferCaption && nativeText && nativeText.length<=3000)
    return {content_type:'voice',transcription:'pending',asr_refer_text:nativeText};
  if (typeof file.voice_wav_url === 'string' && file.voice_wav_url.trim()) {
    try {
      return { content_type: 'voice', transcription: 'pending', voice_wav_url: trustedQQFileUrl(file.voice_wav_url, { voice: true }) };
    } catch { return unavailable; }
  }
  const caption = typeof file.asr_refer_text === 'string' ? file.asr_refer_text.trim() : '';
  return caption && caption.length <= 3000
    ? { content_type: 'voice', transcription: 'pending', asr_refer_text: caption } : unavailable;
}

// Both QQ's signed caption and an Engine transcription must pass the same
// checks. Call only after command handling. Speech cannot grant permission.
const spokenControl = /^(?:\/|(?:停止(?:回复)?|新对话|开始新对话|取消这条|导出记忆|关闭联网|开启联网|允许私有|批准私有|拒绝私有)(?:[。！!\s]|$))/u;
export function spokenMessage(caption, speech) {
  if (typeof speech !== 'string' || !speech.trim()) throw new RemoteError('voice_empty');
  if (speech.length > 3000) throw new RemoteError('voice_too_long');
  if (spokenControl.test(speech.trim())) throw new RemoteError('voice_control');
  return [caption, '（语音转写）' + speech.trim()].filter(Boolean).join('\n');
}

export function normalizeAttachments(attachments) {
  if (attachments === undefined || attachments === null) return [];
  if (!Array.isArray(attachments) || attachments.length > 4) throw new RemoteError('file_count_limit');
  let total = 0;
  return attachments.map((file, index) => {
    if (!file || typeof file !== 'object') throw new RemoteError('file_metadata_invalid');
    const url = trustedQQFileUrl(file.url);
    const type = typeof file.content_type === 'string' ? file.content_type.split(';')[0].toLowerCase() : '';
    const images = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
    const imageExt = Object.hasOwn(images, type) ? images[type] : undefined;
    const filename = safeFilename(file.filename || file.file_name, imageExt ? `图片${index + 1}.${imageExt}` : `附件${index + 1}`);
    const mime = fileMime(filename);
    if (!mime) throw new RemoteError('file_type_unsupported');
    const size = file.size === undefined || file.size === null ? null : Number(file.size);
    if (size !== null && (!Number.isSafeInteger(size) || size <= 0)) throw new RemoteError('file_metadata_invalid');
    if (size > MAX_FILE_BYTES) throw new RemoteError('file_size_limit');
    total += size || 0;
    if (total > MAX_MESSAGE_FILE_BYTES) throw new RemoteError('file_total_limit');
    return { index, url, filename, mime, size };
  });
}

export function attachmentStatements(c, taskId, attachments) {
  return attachments.map(file => stmt(c, `INSERT OR IGNORE INTO input_files
    (task_id,file_index,filename,mime,source_url,declared_size,created_at)
    SELECT id,?,?,?,?,?,? FROM tasks WHERE id=?`,
  [file.index, file.filename, file.mime, file.url, file.size, c.now(), taskId]));
}

export async function artifactBytes(c, artifactId) {
  const file = await first(c, `SELECT * FROM generated_files WHERE id=? AND state='ready' AND expires_at>?`, [artifactId, c.now()]);
  if (!file) throw new RemoteError('file_expired');
  const chunks = await rows(c, 'SELECT chunk_index,data FROM file_chunks WHERE file_id=? ORDER BY chunk_index', [artifactId]);
  const bytes = Buffer.concat(chunks.map(x => Buffer.from(x.data)));
  if (bytes.length !== file.size || chunks.some((x, i) => x.chunk_index !== i)) throw new RemoteError('file_cache_incomplete');
  return { ...file, bytes };
}

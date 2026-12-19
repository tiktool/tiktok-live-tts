export const DEFAULTS = Object.freeze({
  user: '',
  key: '',
  voice: '',
  rate: 1,
  readName: true,
  blocked: '',
  maxLen: 200,
});

export const LIMITS = Object.freeze({
  rate: [0.5, 2],
  maxLen: [20, 500],
  queueCap: 20,
  listCap: 30,
  retries: 6,
});

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function cleanUser(v) {
  return String(v ?? '').trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 24);
}

export function normalize(raw = {}) {
  const s = { ...DEFAULTS, ...raw };
  const rate = Number(s.rate);
  const maxLen = Number(s.maxLen);
  return {
    user: cleanUser(s.user),
    key: String(s.key ?? '').trim().slice(0, 200),
    voice: String(s.voice ?? '').slice(0, 200),
    rate: Number.isFinite(rate) ? clamp(rate, ...LIMITS.rate) : DEFAULTS.rate,
    readName: s.readName === true || s.readName === '1' || s.readName === 1,
    blocked: String(s.blocked ?? '').slice(0, 1000),
    maxLen: Number.isFinite(maxLen) ? clamp(Math.round(maxLen), ...LIMITS.maxLen) : DEFAULTS.maxLen,
  };
}

export function parseHash(hash) {
  const p = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  if (!p.has('u') && !p.has('k')) return null;
  return normalize({
    user: p.get('u') ?? '',
    key: p.get('k') ?? '',
    voice: p.get('v') ?? '',
    rate: p.get('r') ?? DEFAULTS.rate,
    readName: p.has('n') ? p.get('n') === '1' : DEFAULTS.readName,
    blocked: p.get('b') ?? '',
    maxLen: p.get('m') ?? DEFAULTS.maxLen,
  });
}

export function buildHash(settings) {
  const s = normalize(settings);
  const p = new URLSearchParams();
  p.set('u', s.user);
  p.set('k', s.key);
  if (s.voice) p.set('v', s.voice);
  p.set('r', String(s.rate));
  p.set('n', s.readName ? '1' : '0');
  if (s.blocked) p.set('b', s.blocked);
  p.set('m', String(s.maxLen));
  return p.toString();
}

export function blockedList(str) {
  return String(str ?? '')
    .split(/[,\n]/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
}

export function isBlocked(text, list) {
  const t = String(text ?? '').toLowerCase();
  return list.some((w) => t.includes(w));
}

export function capLength(text, max) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).trimEnd() : t;
}

export function prepareSpeech(text, settings) {
  const noLinks = String(text ?? '').replace(/https?:\/\/\S+/gi, 'link');
  return capLength(noLinks, settings.maxLen);
}

export function spokenName(uniqueId) {
  return String(uniqueId ?? '').replace(/[._]+/g, ' ').trim();
}

export function pushCapped(arr, item, cap) {
  const next = [...arr, item];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

export function buildWsUrl(user, key) {
  return `wss://api.tik.tools?uniqueId=${encodeURIComponent(user)}&apiKey=${encodeURIComponent(key)}`;
}

export function retryDelay(attempt) {
  return Math.min(30000, 2000 * 2 ** attempt);
}

// Close codes observed from the live socket, see README.
export function closeInfo(code) {
  switch (code) {
    case 4401:
      return { msg: 'That key was not accepted. Check the key and try again.', retry: false };
    case 4404:
      return { msg: 'That user is not live right now.', retry: true };
    case 4005:
      return { msg: 'The live ended or restarted.', retry: true };
    default:
      return { msg: 'Connection lost.', retry: true };
  }
}

export function chatFromMessage(raw) {
  let m;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || m.event !== 'chat' || !m.data) return null;
  if (m.data.replay === true) return null;
  const comment = typeof m.data.comment === 'string' ? m.data.comment : '';
  const uniqueId = typeof m.data.user?.uniqueId === 'string' ? m.data.user.uniqueId : '';
  if (!comment.trim()) return null;
  return { comment, uniqueId };
}

export const NO_VOICES_MSG = 'This browser has no voices. Open this page in Chrome or Edge.';

export function voiceProblem(voiceCount, speechSupported) {
  return speechSupported && voiceCount > 0 ? '' : NO_VOICES_MSG;
}

// Only proof of a working stream resets the retry counter. A liveStatus or ping must not,
// otherwise a user who is not live is retried forever.
export function resetsRetries(event) {
  return event === 'roomInfo' || event === 'chat';
}

export function speakTimeoutMs(text, rate) {
  const r = Number(rate) > 0 ? Number(rate) : 1;
  const ms = 5000 + (String(text ?? '').length * 150) / r;
  return Math.min(180000, Math.max(8000, Math.round(ms)));
}

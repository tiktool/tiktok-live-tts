import {
  parseHash, buildHash, normalize, blockedList, isBlocked, prepareSpeech, spokenName,
  pushCapped, buildWsUrl, retryDelay, closeInfo, chatFromMessage, voiceProblem, resetsRetries, speakTimeoutMs, LIMITS,
} from './tts.js';

const STORE = 'tiktok-live-tts.settings';
const $ = (id) => document.getElementById(id);
const el = {
  user: $('user'), key: $('key'), voice: $('voice'), rate: $('rate'), rateOut: $('rateOut'),
  readName: $('readName'), blocked: $('blocked'), maxLen: $('maxLen'),
  start: $('start'), stop: $('stop'), retry: $('retry'), copy: $('copy'), link: $('link'),
  status: $('status'), voiceNote: $('voiceNote'), list: $('list'), enable: $('enable'), panel: $('panel'), test: $('test'),
};

const fromHash = parseHash(location.hash);
let settings = fromHash ?? loadStored();
let ws = null;
let attempt = 0;
let retryTimer = 0;
let wantOpen = false;
let queue = [];
let speakTimer = 0;
let current = null;

function loadStored() {
  try {
    return normalize(JSON.parse(localStorage.getItem(STORE) || '{}'));
  } catch {
    return normalize({});
  }
}

function readForm() {
  return normalize({
    user: el.user.value, key: el.key.value, voice: el.voice.value, rate: el.rate.value,
    readName: el.readName.checked, blocked: el.blocked.value, maxLen: el.maxLen.value,
  });
}

function writeForm(s) {
  el.user.value = s.user;
  el.key.value = s.key;
  el.rate.value = String(s.rate);
  el.rateOut.textContent = s.rate.toFixed(1) + 'x';
  el.readName.checked = s.readName;
  el.blocked.value = s.blocked;
  el.maxLen.value = String(s.maxLen);
}

function say(text, kind = '') {
  el.status.textContent = text;
  el.status.className = kind;
}

function fillVoices() {
  const voices = speechSynthesis.getVoices();
  const keep = el.voice.value || settings.voice;
  el.voice.replaceChildren();
  const def = document.createElement('option');
  def.value = '';
  def.textContent = 'Browser default';
  el.voice.append(def);
  for (const v of voices) {
    const o = document.createElement('option');
    o.value = v.name;
    o.textContent = `${v.name} (${v.lang})`;
    el.voice.append(o);
  }
  el.voice.value = voices.some((v) => v.name === keep) ? keep : '';
  checkVoices();
}

let voicesChecked = false;
function checkVoices() {
  const supported = 'speechSynthesis' in window;
  const count = supported ? speechSynthesis.getVoices().length : 0;
  if (!voicesChecked && !count) return;
  const msg = voiceProblem(count, supported);
  el.voiceNote.textContent = msg;
  el.voiceNote.hidden = !msg;
}

function addRow(uniqueId, comment) {
  const li = document.createElement('li');
  const who = document.createElement('b');
  who.textContent = uniqueId || 'viewer';
  const txt = document.createElement('span');
  txt.textContent = ' ' + comment;
  li.append(who, txt);
  el.list.prepend(li);
  while (el.list.children.length > LIMITS.listCap) el.list.lastElementChild.remove();
}

function speakNext() {
  if (current || !queue.length) return;
  const text = queue.shift();
  const u = new SpeechSynthesisUtterance(text);
  const voice = speechSynthesis.getVoices().find((v) => v.name === settings.voice);
  if (voice) u.voice = voice;
  u.rate = settings.rate;
  const finish = () => {
    if (u !== current) return;
    clearTimeout(speakTimer);
    current = null;
    speakNext();
  };
  u.onend = finish;
  u.onerror = (e) => {
    if (u !== current) return;
    if (e.error === 'not-allowed') {
      clearTimeout(speakTimer);
      current = null;
      queue = [text, ...queue].slice(0, LIMITS.queueCap);
      el.enable.hidden = false;
      return;
    }
    finish();
  };
  current = u;
  speakTimer = setTimeout(() => {
    if (u !== current) return;
    speechSynthesis.cancel();
    finish();
  }, speakTimeoutMs(text, settings.rate));
  speechSynthesis.speak(u);
}

function enqueue(text) {
  queue = pushCapped(queue, text, LIMITS.queueCap);
  speakNext();
}

function onChat(raw) {
  const c = chatFromMessage(raw);
  if (!c) return;
  if (isBlocked(c.comment, blockedList(settings.blocked))) return;
  const body = prepareSpeech(c.comment, settings);
  if (!body) return;
  addRow(c.uniqueId, body);
  enqueue(settings.readName && c.uniqueId ? `${spokenName(c.uniqueId)} says ${body}` : body);
}

function connect() {
  clearTimeout(retryTimer);
  el.retry.hidden = true;
  say(attempt ? `Reconnecting (try ${attempt} of ${LIMITS.retries})` : 'Connecting', 'info');
  ws = new WebSocket(buildWsUrl(settings.user, settings.key));
  const mine = ws;
  mine.onopen = () => say('Connected. Waiting for chat.', 'ok');
  mine.onmessage = (e) => {
    let ev = '';
    try {
      const m = JSON.parse(e.data);
      ev = m.event;
      if (resetsRetries(ev)) attempt = 0;
      if (ev === 'liveStatus' && m.data && m.data.live === false) say('That user is not live yet. Waiting.', 'info');
      if (ev === 'roomInfo') say('Live. Reading chat.', 'ok');
    } catch {
      return;
    }
    if (ev === 'chat') onChat(e.data);
  };
  mine.onclose = (e) => {
    if (mine !== ws) return;
    ws = null;
    if (!wantOpen) return;
    const info = closeInfo(e.code);
    if (!info.retry) {
      wantOpen = false;
      setRunning(false);
      say(info.msg, 'err');
      return;
    }
    if (attempt >= LIMITS.retries) {
      wantOpen = false;
      setRunning(false);
      say(`${info.msg} Gave up after ${LIMITS.retries} tries.`, 'err');
      el.retry.hidden = false;
      return;
    }
    say(`${info.msg} Trying again soon.`, 'err');
    retryTimer = setTimeout(connect, retryDelay(attempt));
    attempt += 1;
  };
}

function setRunning(on) {
  el.start.hidden = on;
  el.stop.hidden = !on;
}

function start() {
  settings = readForm();
  if (!settings.user || !settings.key) {
    say('Enter your TikTok username and your tik.tools key.', 'err');
    return;
  }
  if (!fromHash) localStorage.setItem(STORE, JSON.stringify(settings));
  attempt = 0;
  wantOpen = true;
  setRunning(true);
  window.speechSynthesis?.cancel();
  connect();
}

function stop() {
  wantOpen = false;
  clearTimeout(retryTimer);
  if (ws) ws.close();
  ws = null;
  queue = [];
  current = null;
  clearTimeout(speakTimer);
  window.speechSynthesis?.cancel();
  setRunning(false);
  say('Stopped.', 'info');
}

el.start.addEventListener('click', start);
el.stop.addEventListener('click', stop);
el.retry.addEventListener('click', start);
el.enable.addEventListener('click', () => {
  el.enable.hidden = true;
  speakNext();
});
document.addEventListener('click', () => {
  if (!el.enable.hidden) {
    el.enable.hidden = true;
    speakNext();
  }
});
el.rate.addEventListener('input', () => {
  el.rateOut.textContent = Number(el.rate.value).toFixed(1) + 'x';
});
el.test.addEventListener('click', () => {
  settings = readForm();
  window.speechSynthesis?.cancel();
  const u = new SpeechSynthesisUtterance('This is how chat will sound.');
  const v = speechSynthesis.getVoices().find((x) => x.name === settings.voice);
  if (v) u.voice = v;
  u.rate = settings.rate;
  speechSynthesis.speak(u);
});
el.copy.addEventListener('click', async () => {
  const s = readForm();
  if (!s.user || !s.key) {
    say('Fill in the username and key first.', 'err');
    return;
  }
  const url = `${location.origin}${location.pathname}#${buildHash(s)}`;
  el.link.value = url;
  el.link.hidden = false;
  el.link.select();
  try {
    await navigator.clipboard.writeText(url);
    say('Start link copied. It contains your key: do not show it on stream or share it.', 'info');
  } catch {
    say('Copy the link from the box. It contains your key: do not show it on stream or share it.', 'info');
  }
});
window.addEventListener('pagehide', () => {
  wantOpen = false;
  clearTimeout(retryTimer);
  if (ws) ws.close();
});

if ('speechSynthesis' in window) {
  speechSynthesis.addEventListener('voiceschanged', fillVoices);
  fillVoices();
}
writeForm(settings);
if ('speechSynthesis' in window) fillVoices();
setTimeout(() => { voicesChecked = true; checkVoices(); }, 3000);
if (fromHash) {
  if (settings.user && settings.key) start();
}

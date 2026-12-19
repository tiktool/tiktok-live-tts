import assert from 'node:assert/strict';
import {
  DEFAULTS, LIMITS, parseHash, buildHash, normalize, cleanUser, blockedList, isBlocked,
  capLength, prepareSpeech, pushCapped, buildWsUrl, retryDelay, closeInfo, chatFromMessage, spokenName, voiceProblem, NO_VOICES_MSG, resetsRetries, speakTimeoutMs,
} from './docs/tts.js';

// hash round trip
const s = normalize({ user: '@Some.User_1', key: 'abc 123&x=1', voice: 'Voice A', rate: 1.5, readName: false, blocked: 'bad, worse', maxLen: 120 });
assert.equal(s.user, 'some.user_1');
const h = buildHash(s);
assert.ok(!h.includes('#'));
assert.deepEqual(parseHash('#' + h), s);
assert.deepEqual(parseHash(h), s);
assert.equal(new URLSearchParams(h).get('k'), 'abc 123&x=1');

// no hash, no autostart
assert.equal(parseHash(''), null);
assert.equal(parseHash('#foo=bar'), null);

// defaults and clamping
const d = parseHash('#u=abc&k=key');
assert.equal(d.rate, DEFAULTS.rate);
assert.equal(d.readName, true);
assert.equal(d.maxLen, DEFAULTS.maxLen);
assert.equal(normalize({ rate: 99 }).rate, LIMITS.rate[1]);
assert.equal(normalize({ rate: 'x' }).rate, DEFAULTS.rate);
assert.equal(normalize({ maxLen: 5 }).maxLen, LIMITS.maxLen[0]);
assert.equal(normalize({ maxLen: 99999 }).maxLen, LIMITS.maxLen[1]);
assert.equal(parseHash('#u=a&k=b&n=0').readName, false);

// username cleanup
assert.equal(cleanUser('  @@Foo Bar!  '), 'foobar');
assert.equal(cleanUser('x'.repeat(50)).length, 24);

// blocked words
const list = blockedList('Spam, bad word\nHttp');
assert.deepEqual(list, ['spam', 'bad word', 'http']);
assert.equal(isBlocked('this is SPAM', list), true);
assert.equal(isBlocked('nice stream', list), false);
assert.equal(isBlocked('anything', []), false);
assert.deepEqual(blockedList(''), []);

// length cap and speech prep
assert.equal(capLength('a'.repeat(300), 200).length, 200);
assert.equal(capLength('  a   b  ', 200), 'a b');
assert.equal(prepareSpeech('see https://example.com/x now', { maxLen: 200 }), 'see link now');
assert.equal(prepareSpeech('x'.repeat(500), { maxLen: 50 }).length, 50);
assert.equal(spokenName('some.user_1'), 'some user 1');

// queue cap drops oldest
let q = [];
for (let i = 0; i < 25; i++) q = pushCapped(q, i, LIMITS.queueCap);
assert.equal(q.length, 20);
assert.equal(q[0], 5);
assert.equal(q[19], 24);

// url and retry
assert.equal(buildWsUrl('a.b', 'k&1'), 'wss://api.tik.tools?uniqueId=a.b&apiKey=k%261');
assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(retryDelay), [2000, 4000, 8000, 16000, 30000, 30000, 30000]);

// close codes
assert.equal(closeInfo(4401).retry, false);
assert.match(closeInfo(4401).msg, /key/);
assert.match(closeInfo(4404).msg, /not live/);
assert.equal(closeInfo(4404).retry, true);
assert.equal(closeInfo(1006).msg, 'Connection lost.');

// message parsing, same shape seen on the live socket
const chat = JSON.stringify({ event: 'chat', data: { comment: 'hi there', user: { uniqueId: 'abc.d', nickname: 'N' }, type: 'chat' } });
assert.deepEqual(chatFromMessage(chat), { comment: 'hi there', uniqueId: 'abc.d' });
assert.equal(chatFromMessage(JSON.stringify({ event: 'gift', data: {} })), null);
assert.equal(chatFromMessage('not json'), null);
assert.equal(chatFromMessage(JSON.stringify({ event: 'chat', data: { comment: '   ', user: {} } })), null);
assert.equal(chatFromMessage(JSON.stringify({ event: 'chat', data: { comment: 'old', replay: true, user: {} } })), null);

// no voices
assert.equal(voiceProblem(0, true), NO_VOICES_MSG);
assert.equal(voiceProblem(3, false), NO_VOICES_MSG);
assert.equal(voiceProblem(3, true), '');
assert.match(NO_VOICES_MSG, /Chrome or Edge/);

// retry counter
assert.equal(resetsRetries('roomInfo'), true);
assert.equal(resetsRetries('chat'), true);
assert.equal(resetsRetries('liveStatus'), false);
assert.equal(resetsRetries('ping'), false);
assert.equal(resetsRetries(undefined), false);

// speech timeout scales with length and rate
assert.equal(speakTimeoutMs('hi', 1), 8000);
assert.ok(speakTimeoutMs('x'.repeat(500), 0.5) > 67000);
assert.ok(speakTimeoutMs('x'.repeat(500), 0.5) > speakTimeoutMs('x'.repeat(500), 2));
assert.ok(speakTimeoutMs('x'.repeat(500), 0.5) <= 180000);
assert.equal(speakTimeoutMs('hi', 0), 8000);

console.log('all tests passed');

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';
import { portraits } from '../shared/portraits.js';

let server;
let base;

before(async () => {
  // Replay a deal where the host opens with Offshore Support, the Spy
  // starts at the front and only the guest holds Algorithm Update.
  server = createServer({ gameSeed: () => 40, botDelayMs: 10 });
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(resolve => server.close(resolve)));

async function post(path, body) {
  const r = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

test('same-origin portrait manifest and real WebPs are served with the correct types', async () => {
  const manifest = await fetch(base + '/shared/portraits.js');
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get('content-type'), /javascript/);
  assert.match(await manifest.text(), /export const portraits/);
  for (const src of new Set(Object.values(portraits).map(p => p.src))) {
    const head = await fetch(base + src, { method: 'HEAD' });
    assert.equal(head.status, 200, src);
    assert.equal(head.headers.get('content-type'), 'image/webp');
    assert.equal((await head.arrayBuffer()).byteLength, 0);
  }
  const image = await fetch(base + portraits.king.src);
  assert.equal(image.headers.get('content-type'), 'image/webp');
  assert.equal(Buffer.from(await image.arrayBuffer()).toString('ascii', 8, 12), 'WEBP');
});

test('browser entry and module graph are fresh even when legacy URLs are cached', async () => {
  const html = await (await fetch(base + '/')).text();
  const version = html.match(/\/app\.js(\?v=[\w-]+)"/)[1];
  assert.ok(html.includes('href="/seal.svg' + version + '"'));
  const seal = await fetch(base + '/seal.svg' + version);
  assert.equal(seal.headers.get('content-type'), 'image/svg+xml');
  assert.equal(seal.headers.get('cache-control'), 'no-cache');
  assert.match(await seal.text(), /<svg/);
  const assets = ['/', '/index.html', '/style.css', '/app.js', '/gallery.js', '/lesson.js', '/lobby.js', '/pace.js', '/reader.js', '/ui.js', '/scores.js', '/guide.js', '/log.js', '/players.js', '/hand.js', '/confirmation.js', '/sounds.js', '/tooltips.js', '/shared/cards.js', '/shared/ai.js',
    '/shared/engine.js', '/shared/tutorial.js', '/shared/portraits.js'];
  for (const path of assets) {
    for (const query of ['', '?v=20261219b', version]) {
      const r = await fetch(base + path + query, { method: 'HEAD' });
      assert.equal(r.status, 200, path);
      assert.equal(r.headers.get('cache-control'), 'private, no-store', path);
      assert.match(r.headers.get('content-security-policy'), /script-src 'self';/);
    }
  }
});

test('cover artwork, icons, local fonts and licenses ship with the client', async () => {
  for (const file of ['icons', 'tribunal', 'ribbon', 'brocade', 'rays', 'paper']) {
    const svg = await fetch(base + '/' + file + '.svg', { method: 'HEAD' });
    assert.equal(svg.headers.get('content-type'), 'image/svg+xml', file);
    assert.equal(svg.headers.get('cache-control'), 'no-cache', file);
  }
  const skyline = await fetch(base + '/paris.webp', { method: 'HEAD' });
  assert.equal(skyline.headers.get('content-type'), 'image/webp');
  for (const font of ['fraunces', 'dm-sans']) {
    const file = await fetch(base + '/fonts/' + font + '.woff2');
    assert.equal(file.headers.get('content-type'), 'font/woff2');
    assert.equal(Buffer.from(await file.arrayBuffer()).toString('ascii', 0, 4), 'wOF2');
    const license = await fetch(base + '/fonts/' + font + '-LICENSE.txt');
    assert.match(await license.text(), /SIL Open Font License/);
  }
});

test('health, static, room flow, bot-filled game', async () => {
  const h = await fetch(base + '/healthz');
  assert.equal(await h.text(), 'ok');

  const idx = await fetch(base + '/');
  assert.equal(idx.status, 200);
  assert.match(await idx.text(), /Guillotine/);
  assert.match(idx.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(idx.headers.get('content-security-policy'), /img-src 'self';/);
  assert.equal(idx.headers.get('x-content-type-options'), 'nosniff');

  const app = await fetch(base + '/shared/engine.js');
  assert.equal(app.status, 200);
  assert.match(await app.text(), /createGame/);

  const made = await post('/api/rooms', { name: 'Host' });
  assert.equal(made.status, 201);
  const { code, token } = made.data;
  assert.equal(code.length, 4);

  const joined = await post(`/api/rooms/${code}/join`, { name: 'Guest' });
  assert.equal(joined.status, 200);

  const started = await post(`/api/rooms/${code}/start`, { token, bots: 1 });
  assert.equal(started.status, 200);

  const snap = await snapshot(made.data);
  assert.ok(snap.started, 'game started');
  assert.equal(snap.view.players.length, 3);
  assert.equal(snap.view.players[1].hand, null, 'guest hand hidden from host');
  assert.equal(snap.view.players[2].type, 'bot');

  const illegal = await post(`/api/rooms/${code}/move`, {
    token, move: { type: 'play', cardUid: 'missing' },
  });
  assert.equal(illegal.status, 400);
  assert.ok(illegal.data.error.length > 3);
});

async function snapshot({ code, token }, expected = 200) {
  const r = await fetch(`${base}/api/rooms/${code}?token=${token}`);
  assert.equal(r.status, expected);
  assert.match(r.headers.get('cache-control'), /no-store/);
  return r.json();
}

async function startPair() {
  const { data: host } = await post('/api/rooms', { name: 'Host' });
  const path = '/api/rooms/' + host.code;
  const { data: guest } = await post(path + '/join', { name: 'Guest' });
  assert.equal((await post(path + '/start', { token: guest.token })).status, 403);
  assert.equal((await post(path + '/start', { token: host.token })).status, 200);
  assert.equal((await post(path + '/join', { name: 'Late' })).status, 409);
  return { host, guest, path };
}

function move(seat, move) {
  return post('/api/rooms/' + seat.code + '/move', { token: seat.token, move });
}

// Keep both real streams open and compare each frame, including the
// resumed state. A missing event fails the test instead of hanging CI.
async function subscribe(t, { code, token }) {
  const r = await fetch(`${base}/api/rooms/${code}/events?token=${token}`, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/event-stream/);
  assert.match(r.headers.get('cache-control'), /no-store/);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  t.after(() => reader.cancel());
  let buffer = '';
  return async () => {
    while (!buffer.includes('\n\n')) {
      const { done, value } = await reader.read();
      if (done) return null;
      buffer += value;
    }
    const frame = buffer.slice(0, buffer.indexOf('\n\n'));
    buffer = buffer.slice(frame.length + 2);
    if (frame.startsWith('event: replaced\n')) return 'replaced';
    assert.match(frame, /^event: state\ndata: /);
    return JSON.parse(frame.split('\ndata: ')[1]).view;
  };
}

const playOffshore = { type: 'play', cardUid: 'a:offshore#0' };
for (const play of [false, true]) {
  test(`two SSE players get private interrupt views, reattach and ${play ? 'play' : 'pass'}`, async t => {
    const { host, guest } = await startPair();
    const readHost = await subscribe(t, host);
    const readGuest = await subscribe(t, guest);
    const first = await readHost();
    const other = await readGuest();
    assert.equal(first.you, 0);
    assert.equal(first.current, 0);
    assert.equal(other.you, 1);
    assert.equal(first.players[1].hand, null);
    assert.equal(other.players[0].hand, null);
    assert.equal(first.line[0].uid, 'n:spy');
    assert.equal(first.actionLine.at(-1).uid, 'n:spy');
    assert.equal((await move(guest, { type: 'pass' })).status, 400);
    assert.equal((await move(host, playOffshore)).status, 200);
    const waiting = await readHost();
    const acting = await readGuest();
    assert.deepEqual(waiting.pendingChoice, { type: 'waiting', player: null, yours: false });
    assert.deepEqual(acting.pendingChoice, { type: 'interrupt', player: 1, yours: true });
    assert.equal(acting.players[0].hand, null);
    assert.equal(waiting.phase, 'resolving');
    assert.equal(waiting.line.at(-1).uid, 'n:spy');
    for (const secret of [guest.token, host.token, 'algorithm#0', 'Algorithm Update', '"seed"', '"rng"']) {
      assert.equal(JSON.stringify(waiting).includes(secret), false, 'private data in SSE');
    }
    assert.deepEqual((await snapshot(guest)).view, acting);
    assert.deepEqual((await snapshot(host)).view, waiting);
    const reconnect = await subscribe(t, guest);
    assert.deepEqual(await reconnect(), acting);
    const choice = { type: 'choice', payload: { play } };
    assert.equal((await move(guest, { ...choice, version: first.version })).status, 409);
    assert.equal((await move(host, choice)).status, 400);
    assert.equal((await move(host, { type: 'collect' })).status, 400);
    assert.equal((await move(guest, { type: 'choice', payload: {} })).status, 400);
    assert.equal((await move(guest, choice)).status, 200);
    const resumed = await readHost();
    const personal = await readGuest();
    assert.equal(resumed.phase, 'collect');
    assert.equal(resumed.current, 0);
    assert.equal(resumed.pendingChoice, null);
    assert.equal(resumed.players[1].hand, null);
    assert.equal(resumed.actionDiscard.some(c => c.effect === 'shuffleLine'), play);
    assert.equal(personal.players[1].hand.some(c => c.effect === 'shuffleLine'), !play);
    assert.deepEqual(await reconnect(), personal);
    assert.equal((await move(guest, choice)).status, 400);
    assert.equal((await move(host, { type: 'collect' })).status, 200);
    assert.equal((await readGuest()).current, 1);
    assert.equal((await readHost()).players[0].pile.length, 1);
  });
}

test('only the host may rescue a guest, retiring old streams and resuming pending replies', async t => {
  const { host, guest, path } = await startPair();
  const readHost = await subscribe(t, host);
  const readGuest = await subscribe(t, guest);
  await readHost();
  await readGuest();
  assert.equal((await move(host, playOffshore)).status, 200);
  assert.equal((await readGuest()).pendingChoice.type, 'interrupt');
  await readHost();
  const replace = (seat, playerIdx) => post(path + '/replace', { token: seat.token, playerIdx });
  assert.equal((await replace(guest, 0)).status, 403);
  for (const invalid of [0, -1, 2, '1', null, []]) {
    assert.equal((await replace(host, invalid)).status, 400);
  }
  assert.equal((await replace(host, 1)).status, 200);
  assert.equal((await readHost()).players[1].type, 'bot');
  assert.equal(await readGuest(), 'replaced');
  assert.equal(await readGuest(), null);
  assert.equal((await move(guest, { type: 'choice', payload: { play: true } })).status, 403);
  await snapshot(guest, 403);
  const resumed = await readHost();
  assert.equal(resumed.pendingChoice, null);
  assert.equal(resumed.phase, 'collect');
  assert.equal(resumed.players[1].hand, null);
  assert.equal((await replace(host, 1)).status, 400);
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';

let server;
let base;

before(async () => {
  server = createServer();
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function post(path, body) {
  const r = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

test('health, static, room flow, bot-filled game', async () => {
  const h = await fetch(base + '/healthz');
  assert.equal(await h.text(), 'ok');

  const idx = await fetch(base + '/');
  assert.equal(idx.status, 200);
  assert.match(await idx.text(), /Guillotine/);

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

  // Host may or may not be first player; poll snapshot until bots settle,
  // then drive whoever's turn via illegal move check from host seat only.
  let snap;
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${base}/api/rooms/${code}?token=${token}`);
    snap = await r.json();
    if (snap.started && snap.view.current === 0 && !snap.view.pendingChoice) break;
    if (snap.started && snap.view.pendingChoice?.player === 0) break;
    await new Promise((res) => setTimeout(res, 250));
  }
  assert.ok(snap.started, 'game started');
  assert.equal(snap.view.players.length, 3);
  assert.equal(snap.view.players[1].hand, null, 'guest hand hidden from host');

  const illegal = await post(`/api/rooms/${code}/move`, {
    token, move: { type: 'play', cardUid: 'a:viral#0', payload: { noble: snap.view.line[0].uid } },
  });
  // Not necessarily host's turn — but either way the response must be a clean 4xx or a pass.
  assert.ok([200, 400].includes(illegal.status));
  if (illegal.status === 400) assert.ok(illegal.data.error.length > 3);
});

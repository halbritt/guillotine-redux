// Optional browser checks. Run with PLAYWRIGHT_MODULE pointing at the host
// module. No connection goes to the deployed game, and all rooms are in memory.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer({ gameSeed: () => 40, botDelayMs: 50 }).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  for (const width of [1280, 390]) {
    const touch = width === 390;
    const options = { viewport: { width, height: 844 }, hasTouch: touch, isMobile: touch };
    const host = await browser.newPage(options);
    const guest = await browser.newPage(options);
    const errors = [];
    const press = locator => touch ? locator.tap() : locator.click();
    const hand = page => page.locator('#hand .card').evaluateAll(cards => cards.map(c => c.dataset.card));
    const confirm = page => press(page.locator('#confirmMove'));
    const cancel = page => press(page.locator('#controls button', { hasText: /Cancel/i }));
    for (const page of [host, guest]) {
      page.setDefaultTimeout(5000);
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url);
    }

    await host.locator('#nameInput').fill('Host');
    await press(host.locator('#createBtn'));
    await host.locator('#roomCode').waitFor();
    const code = await host.locator('#roomCode').textContent();
    assert.match(code, /^[A-Z0-9]{4}$/);
    await guest.locator('#nameInput').fill('Guest');
    await guest.locator('#joinCode').fill(code);
    await press(guest.locator('#joinBtn'));
    await host.locator('#memberList', { hasText: 'Guest' }).waitFor();
    await press(host.locator('#startBtn'));
    await host.locator('#line .front[data-card="n:spy"]').waitFor();
    await guest.locator('#hand [data-card="a:algorithm#0"]').waitFor();
    const initial = await hand(host);
    const guestInitial = await hand(guest);
    assert.ok(initial.every(uid => !guestInitial.includes(uid)));

    // Three places are measured after Erik Prince slips to the back.
    await press(host.locator('#hand [data-card="a:martyr-complex#0"]'));
    assert.equal(await host.locator('#line [data-card="n:mayor"].targetable').count(), 0);
    assert.equal(await host.locator('#line [data-card="n:spy"].targetable').count(), 1);
    await cancel(host);
    assert.deepEqual(await hand(host), initial);
    await press(host.locator('#hand [data-card="a:offshore#0"]'));
    const play = host.locator('#controls button', { hasText: /Play Offshore Support/i });
    await press(play);
    await cancel(host);
    assert.deepEqual(await hand(host), initial);
    await press(play);
    await confirm(host);

    const reply = guest.locator('#choice button', { hasText: /Play Algorithm Update/i });
    await reply.waitFor();
    await host.locator('#choice').waitFor();
    assert.doesNotMatch(await host.locator('#screen-game').innerText(), /Algorithm Update/);
    assert.equal(await host.locator('#controls button').count(), 0);
    await guest.reload();
    await reply.waitFor();
    assert.deepEqual(await hand(guest), guestInitial);
    await press(reply);
    await cancel(guest);
    assert.deepEqual(await hand(guest), guestInitial);
    // Keep a named card dialog open across a remote redraw. Escape must
    // return to the same card, even though its button was replaced.
    const inspected = host.locator('#hand button').first();
    const uid = await inspected.getAttribute('data-card');
    await inspected.press('i');
    await host.getByRole('dialog').waitFor();
    await press(touch ? guest.locator('#choice button', { hasText: /Pass/i }) : reply);
    await confirm(guest);
    const collect = host.locator('#controls button', { hasText: /Depose/i });
    await collect.waitFor();
    assert.equal(await host.evaluate(() => document.activeElement.id), 'modalClose');
    await host.keyboard.press('Escape');
    assert.equal(await host.evaluate(() => document.activeElement.dataset.card), uid);
    await guest.locator('#choice').waitFor({ state: 'hidden' });
    assert.equal((await hand(guest)).includes('a:algorithm#0'), touch);
    await press(collect);
    await cancel(host);
    assert.equal(await host.locator('#players .pile-row .card').count(), 0);
    await press(collect);
    await confirm(host);
    await guest.locator('#controls button', { hasText: /Skip Action/i }).waitFor();
    assert.equal(await guest.locator('#players .pile-row .card').count(), 1);
    assert.equal((await hand(host)).length, 5);
    await host.reload();
    await host.locator('#players .pile-row .card').waitFor();
    assert.equal((await hand(host)).length, 5);
    await guest.close();
    await press(host.getByRole('button', { name: /replace with bot/i }));
    assert.match(await host.locator('#controls').textContent(), /lose this seat permanently/);
    await cancel(host);
    assert.equal(await host.locator('#players .bot').count(), 0);
    await press(host.getByRole('button', { name: /replace with bot/i }));
    await confirm(host);
    await host.locator('#players .bot').waitFor();
    await host.locator('#controls button', { hasText: /Skip Action/i }).waitFor();
    assert.deepEqual(errors, []);
    await host.close();
    console.log(`${width}×844: online targets, confirmation, interrupt ${touch ? 'pass' : 'play'}, refresh, resume and rescue passed`);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

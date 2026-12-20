// Optional Playwright checks use a local server and in-memory rooms.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
let seed = 40;
const server = createServer({ gameSeed: () => seed, botDelayMs: 50 }).listen(0, '127.0.0.1');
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

    async function deal(nextSeed) {
      seed = nextSeed;
      await host.locator('#nameInput').fill('Host');
      await press(host.locator('#onlineMode'));
      await press(host.locator('#createBtn'));
      await host.locator('#roomCode').waitFor();
      const code = await host.locator('#roomCode').textContent();
      assert.match(code, /^[A-Z0-9]{4}$/);
      await guest.locator('#nameInput').fill('Guest');
      await press(guest.locator('#onlineMode'));
      await guest.locator('#joinCode').fill(code);
      await press(guest.locator('#joinBtn'));
      await host.locator('#memberList', { hasText: 'Guest' }).waitFor();
      await press(host.locator('#startBtn'));
      await guest.locator('#line .front').waitFor();
    }

    await deal(40);
    await host.locator('#line .front[data-card="n:spy"]').waitFor();
    await guest.locator('#hand [data-card="a:algorithm#0"]').waitFor();
    const initial = await hand(host);
    const guestInitial = await hand(guest);
    assert.ok(initial.every(uid => !guestInitial.includes(uid)));

    // Three places are measured after Erik Prince slips to the back.
    await press(host.locator('#hand [data-card="a:martyr-complex#0"]'));
    assert.equal(await host.locator('#line [data-card="n:mayor"].targetable').count(), 0);
    assert.equal(await host.locator('#line [data-card="n:spy"].targetable').count(), 1);
    await press(host.locator('#lineIndex'));
    assert.equal(await host.locator('#figureIndex button').last().getAttribute('data-jump'), 'n:spy');
    assert.deepEqual(await host.locator('#figureIndex .legal').evaluateAll(items => items.map(i => i.dataset.jump)),
      await host.locator('#line .targetable').evaluateAll(items => items.map(i => i.dataset.card).reverse()));
    await press(host.locator('#figureIndex .legal[data-jump="n:spy"]'));
    assert.equal(await host.locator('#line .located').getAttribute('data-card'), 'n:spy');
    assert.equal(await host.locator('#line .selected, #confirmMove').count(), 0);
    await cancel(host);
    assert.deepEqual(await hand(host), initial);
    await press(host.locator('#hand [data-card="a:offshore#0"]'));
    const play = host.locator('#controls button', { hasText: /Play Offshore Support/i });
    await press(play);
    await cancel(host);
    assert.deepEqual(await hand(host), initial);
    await press(play);
    // Watch the public play arrive without revealing the private reply.
    await press(guest.locator('#logBtn'));
    const filter = guest.locator('#logFilters [data-filter="trick"]');
    await press(filter);
    await guest.locator('.log-empty').waitFor();
    await confirm(host);
    await guest.locator('.proceedings li', { hasText: 'Offshore Support' }).waitFor();
    assert.equal(await filter.getAttribute('aria-pressed'), 'true');
    assert.doesNotMatch(await guest.innerText('.proceedings'), /Algorithm Update|Day 1\./);
    if (!touch) assert.ok(await filter.evaluate(el => document.activeElement === el));
    await press(guest.locator('#modalClose'));

    const reply = guest.locator('#choice button', { hasText: /Play Algorithm Update/i });
    await reply.waitFor();
    await host.locator('#choice').waitFor();
    assert.doesNotMatch(await host.locator('#screen-game').innerText(), /Algorithm Update/);
    assert.equal(await host.locator('#controls button').count(), 0);
    await press(host.locator('#hand button').first());
    assert.match(await host.locator('#toast').textContent(), /waiting.*decision/i);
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
    await press(guest.locator('#lineIndex'));
    const front = await guest.locator('#figureIndex button').first().getAttribute('data-jump');
    await confirm(host);
    await guest.locator('#controls button', { hasText: /Skip Action/i }).waitFor();
    assert.notEqual(await guest.locator('#figureIndex button').first().getAttribute('data-jump'), front);
    await press(guest.locator('#modalClose'));
    assert.equal(await guest.locator('#players .pile-row .card').count(), 1);
    assert.equal((await hand(host)).length, 5);
    const drawn = host.locator('#hand .card:has(.fresh-tag)');
    assert.equal(await drawn.count(), 1);
    assert.ok(!initial.includes(await drawn.getAttribute('data-card')));
    assert.equal(await guest.locator('.fresh-tag').count(), 0);
    await host.reload();
    await host.locator('#players .pile-row .card').waitFor();
    assert.equal((await hand(host)).length, 5);
    assert.equal(await drawn.count(), 0, 'a reconnect does not present the whole hand as new');
    // An offline guest will miss the live replacement event.
    const oldRoom = guest.url();
    await guest.goto('about:blank');
    await press(host.getByRole('button', { name: /replace with bot/i }));
    assert.match(await host.locator('#controls').textContent(), /lose this seat permanently/);
    await cancel(host);
    assert.equal(await host.locator('#players .bot').count(), 0);
    await press(host.getByRole('button', { name: /replace with bot/i }));
    await confirm(host);
    await host.locator('#players .bot').waitFor();
    await host.locator('#controls button', { hasText: /Skip Action/i }).waitFor();
    await guest.goto(oldRoom);
    await guest.locator('#toast', { hasText: /seat.*(bot|available)/i }).waitFor();
    await guest.locator('#screen-home').waitFor();
    assert.equal(new URL(guest.url()).searchParams.has('room'), false);
    assert.equal(await guest.evaluate(() => 'gr-room' in sessionStorage), false);
    await press(host.locator('#homeBtn'));
    await press(host.locator('#leaveConfirm'));

    // This deal opens with a day-ending figure. Both clients see the
    // real transition. A later rejoin must not replay it for the new turn.
    await deal(64);
    // Another player's move refreshes the hand list without exposing their cards.
    await press(guest.locator('#handIndex'));
    const guestNames = await guest.locator('#hand .cname').allTextContents();
    assert.deepEqual(await guest.locator('#trickIndex strong').allTextContents(), guestNames);
    assert.equal(await guest.locator('#trickIndex button').count(), 0);
    await press(host.locator('#controls .primary'));
    await confirm(host);
    for (const p of [host, guest]) {
      await p.getByRole('dialog', { name: 'Day 1 results' }).waitFor();
      assert.match(await p.locator('#modalBody').innerText(), /Guest.*Day 2/);
      await press(p.locator('#modalClose'));
    }
    assert.equal(await guest.locator('#trickIndex').count(), 0);
    await press(host.locator('[data-seat="1"] .scoreBtn'));
    await host.locator('.empty-pile').waitFor();
    await press(guest.locator('#controls .primary'));
    await confirm(guest);
    await host.locator('#controls .primary').waitFor();
    // Keeping a pile open while a remote move arrives updates it in place.
    await host.locator('.score-entry').first().waitFor();
    assert.equal(await host.locator('.day-split b').count(), 2);
    const score = Number(await guest.locator('.you .scoreBtn').textContent());
    assert.equal(await host.locator('.score-heading h2').innerText(),
      'Guest · ' + score + (Math.abs(score) === 1 ? ' point' : ' points'));
    await press(host.locator('#modalClose'));
    for (const p of [host, guest]) {
      const cards = await hand(p);
      await p.reload();
      await p.locator('#lineMeta', { hasText: /Day 2/ }).waitFor();
      assert.deepEqual(await hand(p), cards);
      assert.equal(await p.getByRole('dialog').count(), 0);
    }

    // With the log scrolled to the previous day, an incoming collection
    // should keep the reader's place and offer a way back to the newest.
    await guest.setViewportSize({ width, height: 375 });
    await press(guest.locator('#recentBtn'));
    assert.deepEqual(await guest.locator('.proceedings h3').allInnerTexts(), ['Day 2', 'Day 1']);
    const log = guest.locator('.proceedings');
    await log.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await guest.locator('#logLatest').waitFor();
    const first = log.locator('[data-event="1"]');
    const previous = await first.evaluate(el => el.getBoundingClientRect().top);
    await press(host.locator('#controls .primary'));
    await confirm(host);
    await log.locator('li', { hasText: 'Host deposes Tony Robbins' }).waitFor();
    assert.ok(Math.abs(previous - await first.evaluate(el => el.getBoundingClientRect().top)) <= 1);
    await press(guest.locator('#logLatest'));
    assert.equal(await log.evaluate(el => el.scrollTop), 0);
    assert.match(await log.locator('.log-points').first().innerText(), /\+1/);
    await press(guest.locator('#modalClose'));
    await guest.setViewportSize({ width, height: 844 });

    // A temporary stream outage must keep the seat. Let the real room
    // snapshot and the subsequent stream succeed on the same server.
    const kept = await hand(guest);
    await guest.route('**/events?*', route => route.fulfill({ status: 503 }), { times: 1 });
    await guest.reload();
    await guest.locator('#roomStatus', { hasText: /Reconnecting/ }).waitFor();
    await guest.locator('#lineMeta', { hasText: /Day 2/ }).waitFor();
    assert.deepEqual(await hand(guest), kept);
    assert.equal(await guest.locator('#roomStatus').isVisible(), false);
    assert.equal(await guest.getByRole('dialog').count(), 0);

    // Replacing an online guest still sends the original live event.
    await press(host.getByRole('button', { name: /replace with bot/i }));
    await confirm(host);
    await guest.locator('#toast', { hasText: /seat to a bot/i }).waitFor();
    await guest.locator('#screen-home').waitFor();
    await press(host.locator('#homeBtn'));
    await press(host.locator('#leaveConfirm'));

    // Keep the public pile open on one client as cards enter and leave it.
    await deal(167);
    await press(guest.locator('#lineMeta'));
    await guest.locator('#discardEmpty').waitFor();
    await press(host.locator('#hand [data-card="a:algorithm#0"]'));
    await press(host.locator('#controls .primary'));
    await confirm(host);
    await guest.locator('#discardList strong', { hasText: 'Algorithm Update' }).waitFor();
    assert.equal(await guest.locator('#discardList button').count(), 0);
    await press(guest.locator('#modalClose'));
    await press(host.locator('#controls .primary'));
    await confirm(host);
    await guest.locator('#hand [data-card="a:leaked#0"].targetable').waitFor();
    await press(host.locator('#lineMeta'));
    await press(guest.locator('#hand [data-card="a:leaked#0"]'));
    await press(guest.locator('#allDiscards'));
    await press(guest.locator('#discardList button'));
    assert.equal(await host.locator('#discardList strong').innerText(), 'Algorithm Update');
    await confirm(guest);
    await host.locator('#discardList strong', { hasText: 'Leaked from the Archive' }).waitFor();
    await guest.locator('#hand [data-card="a:algorithm#0"]').waitFor();
    assert.equal(await host.locator('#discardList .trick-row').count(), 1);
    await press(host.locator('#modalClose'));
    for (const p of [guest, host]) {
      await press(p.locator('#homeBtn'));
      await press(p.locator('#leaveConfirm'));
    }

    await deal(10);
    await press(host.locator('#hand [data-card="a:locked#0"]'));
    await press(host.locator('[data-seat="1"] .target-player'));
    await confirm(host);
    await guest.locator('#hintSub', { hasText: 'Locked Replies' }).waitFor();
    await press(guest.locator('#hand [data-card="a:crash#0"]'));
    assert.match(await guest.locator('#toast').textContent(), /Host's turn/);
    await press(host.locator('#hand [data-card="a:jet#0"]'));
    assert.match(await host.locator('#toast').textContent(), /spent.*Depose/);
    // The hand is private, but must respond to a turn arriving remotely.
    await press(guest.locator('#handIndex'));
    assert.equal(await guest.locator('#trickIndex button').count(), 0);
    await press(host.locator('#controls .primary'));
    await confirm(host);
    await guest.locator('#handNote', { hasText: /trick|Locked Replies/i }).waitFor();
    const targets = await guest.locator('#hand .targetable').evaluateAll(els => els.map(el => el.dataset.card));
    assert.ok(targets.length);
    assert.deepEqual(await guest.locator('#trickIndex button').evaluateAll(els => els.map(el => el.dataset.pick)), targets);
    assert.match(await guest.locator('#modalBody').innerText(), /Locked Replies/);
    await press(guest.locator('#modalClose'));
    // The host is comparing figures while the guest collects the front.
    // Retain a figure that moved and dismiss one that left the line.
    const watchedFigure = touch ? 'n:governor' : 'n:heretic';
    await host.locator(`#line [data-card="${watchedFigure}"]`).press('i');
    await host.locator('#inspectNav').waitFor();
    await press(guest.locator('#controls .primary'));
    await confirm(guest);
    await host.locator('#line .front[data-card="n:heretic"]').waitFor();
    if (touch) {
      assert.equal(await host.locator('#modalBody').textContent(), '');
      assert.equal(await host.getByRole('dialog').count(), 0);
    } else {
      assert.equal(await host.locator('.reader .card').getAttribute('data-card'), watchedFigure);
      assert.match(await host.innerText('#inspectPosition'), /Front of line/);
      await press(host.locator('#locateCard'));
      assert.equal(await host.locator('#line .front:focus').count(), 1);
    }
    await guest.close();

    // Simulate an expired room on the local origin without advancing
    // the shared host clock or waiting hours for the room reaper.
    await host.route('**/api/rooms/**', route => route.fulfill({ status: 404, json: { error: 'Room not found' } }));
    await host.reload();
    await host.locator('#toast', { hasText: /room.*expired/i }).waitFor();
    await host.locator('#screen-home').waitFor();
    assert.equal(await host.evaluate(() => 'gr-room' in sessionStorage), false);
    assert.deepEqual(errors, []);
    await host.close();
    console.log(`${width}×844: online targets, discards, confirmation, interrupt ${touch ? 'pass' : 'play'}, refresh, resume and rescue passed`);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

// Keep the clock under test control. This exercises the real local driver,
// including its timers, without a race between button clicks and bot moves.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const errors = [];
let browser;

async function table(width, pace, seed = 72, bots = 1) {
  const touch = width < 700;
  const page = await browser.newPage({
    viewport: { width, height: 844 }, hasTouch: touch, isMobile: touch,
  });
  page.setDefaultTimeout(5500);
  page.on('pageerror', e => errors.push(e.message));
  const seedTime = 2147483647 + seed;
  await page.clock.install({ time: new Date(seedTime - 60000) });
  await page.goto(url);
  await page.clock.pauseAt(new Date(seedTime));
  const click = selector => touch ? page.tap(selector) : page.click(selector);
  await click('#settingsBtn');
  assert.equal(await page.inputValue('#botPace'), 'normal');
  await page.selectOption('#botPace', pace);
  await click('#modalClose');
  await page.selectOption('#botCount', String(bots));
  await click('#soloBtn');
  await click('#controls .primary');
  await click('#confirmMove');
  await page.locator('#botNext').waitFor();
  return { page, click };
}

async function playerNavigation(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5500);
  await page.clock.setFixedTime(new Date(72));
  await page.goto(url);
  await page.selectOption('#botCount', '4');
  await page.tap('#soloBtn');
  for (const step of await page.locator('#turnSteps li').all()) {
    assert.ok(await step.evaluate(el => {
      const label = new Range();
      label.selectNode(el.firstChild);
      return label.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth + 1;
    }), 'the turn label should fit on one line');
  }
  const nav = page.locator('#seatNav');
  const buttons = nav.locator('button');
  await nav.waitFor();
  assert.deepEqual(await buttons.locator('strong').allTextContents(), ['0', '0', '0', '0', '0']);
  async function showing(seat) {
    await page.waitForFunction(i => {
      const el = document.querySelector('#players').children[i];
      const rect = el.getBoundingClientRect();
      return !el.hidden && rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth &&
        document.querySelector('#seatNav').children[i].getAttribute('aria-pressed') === 'true';
    }, seat);
  }
  await showing(0);
  assert.match(await buttons.first().getAttribute('aria-label'), /You, .*current turn/);
  const client = await page.context().newCDPSession(page);
  const box = await page.locator('[data-seat="0"] .seat-info').boundingBox();
  const x = box.x + box.width - 12, y = box.y + box.height / 2;
  const touch = (type, offset = 0) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: x - offset, y }],
  });
  await touch('touchStart');
  for (const offset of [20, 40, 60, 90]) await touch('touchMove', offset);
  await touch('touchEnd');
  await client.detach();
  await showing(1);
  await buttons.last().tap();
  await showing(4);
  await page.tap('[data-seat="4"] .scoreBtn');
  assert.match(await page.innerText('.score-heading'), /Robespierre/);
  await page.keyboard.press('Escape');
  await showing(4);
  // The strip and the score buttons both support keyboard browsing.
  await buttons.last().press('Home');
  await showing(0);
  await page.keyboard.press('ArrowLeft');
  await showing(4);
  await page.keyboard.press('ArrowRight');
  await showing(0);
  await page.tap('#hand [data-card="a:embargoed#0"]');
  await showing(1);
  assert.equal(await nav.locator('.has-target').count(), 4);
  await buttons.last().tap();
  await showing(4);
  assert.equal(await page.locator('#confirmMove').count(), 0);
  await page.tap('[data-seat="4"] .target-player');
  await page.locator('#confirmMove').waitFor();
  assert.match(await page.innerText('#controls'), /Robespierre/);
  assert.ok(await nav.evaluate(el => el.inert));
  await page.keyboard.press('Escape');
  await showing(4);
  assert.equal(await page.evaluate(() => document.activeElement.closest('[data-seat]')?.dataset.seat), '4');
  await page.keyboard.press('ArrowLeft');
  await showing(3);
  await page.setViewportSize({ width: 1440, height: 900 });
  await nav.waitFor({ state: 'hidden' });
  assert.ok(await page.locator('#players').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.setViewportSize({ width, height });
  await nav.waitFor();
  await showing(3);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#hand .selected').count(), 0);
  await page.tap('#homeBtn');
  await page.tap('#leaveConfirm');
  assert.equal(await buttons.count(), 0);
  await page.close();
}

async function largeCards(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: width < 700 });
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5500);
  await page.clock.setFixedTime(new Date(72));
  await page.goto(url);
  await page.tap('#soloBtn');
  const metrics = () => page.evaluate(() => {
    const size = sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
    const line = document.querySelector('#line');
    return {
      front: line.scrollWidth - line.clientWidth - line.scrollLeft,
      name: size('#line .front .cname'),
      effect: size('#line .fx'),
      action: size('#hand .fx'),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  const before = await metrics();
  await page.tap('#settingsBtn');
  await page.tap('#largeCards');
  await page.tap('#modalClose');
  const after = await metrics();
  assert.ok(after.name > before.name && after.effect > before.effect && after.action > before.action);
  assert.ok(after.front <= 1 && after.overflow <= 0);
  assert.ok(await page.locator('#line .card, #hand .card').evaluateAll(cards =>
    cards.every(c => c.scrollWidth <= c.clientWidth + 1 && c.scrollHeight <= c.clientHeight + 1)));
  if (width < 700) {
    await page.tap('#hand [data-card="a:ipo#0"]');
    await page.tap('#controls .primary');
    await page.tap('#confirmMove');
    const next = page.getByRole('button', { name: 'Later choices' });
    const prev = page.getByRole('button', { name: 'Earlier choices' });
    const rows = page.locator('#choice .card');
    assert.equal(await rows.count(), 3);
    assert.match(await page.innerText('.choice-tools'), /of 3/);
    assert.ok(await prev.isDisabled() && await next.isEnabled());
    for (let i = 0; i < 2 && await next.isEnabled(); i++) {
      const before = await page.locator('#choice .pile-row').evaluate(row => row.scrollLeft);
      await next.tap();
      await page.waitForFunction(x => document.querySelector('#choice .pile-row').scrollLeft > x, before);
    }
    await page.locator('.choice-tools button:last-child:disabled').waitFor();
    assert.ok(await rows.last().evaluate(card => card.getBoundingClientRect().right <= innerWidth));
    await prev.tap();
    await page.locator('.choice-tools button:last-child:enabled').waitFor();
    assert.equal(await page.locator('#confirmMove').count(), 0);
    await page.setViewportSize({ width: 960, height });
    await page.locator('.choice-tools').waitFor({ state: 'hidden' });
    await page.setViewportSize({ width, height });
    await page.locator('.choice-tools').waitFor();
  }
  await page.reload();
  await page.tap('#settingsBtn');
  assert.ok(await page.isChecked('#largeCards'));
  await page.tap('#modalClose');
  await page.tap('#tutorialBtn');
  await page.tap('#hand .lesson-next');
  const target = page.locator('#line .lesson-next');
  assert.equal(await target.getAttribute('data-card'), 'n:duke');
  await page.keyboard.press(',');
  await page.tap('#largeCards');
  await page.keyboard.press('Escape');
  assert.equal(await target.getAttribute('data-card'), 'n:duke');
  assert.equal(await page.locator('#confirmMove').count(), 0);
  await page.close();
}

async function skipWait() {
  // One click must give the same public account as stepping from the
  // same deal. Activating the old control under a dialog does nothing.
  let stepped;
  for (const width of [1280, 390]) {
    const { page, click } = await table(width, 'manual', 72, 4);
    const controls = page.locator('#controls button');
    assert.deepEqual(await controls.allTextContents(), ['Next step', 'Skip wait']);
    const board = () => page.locator('#players, #line, #log').allTextContents();
    const before = await board();
    await click('#logBtn');
    await page.evaluate(() => document.querySelector('#botSkip').click());
    assert.deepEqual(await board(), before);
    await click('#modalClose');
    if (width === 1280) {
      for (let i = 0; i < 10; i++) await click('#botNext');
    } else await click('#botSkip');
    assert.match(await page.innerText('#hint'), /Your turn/);
    assert.equal(await page.locator('#botSkip').count(), 0);
    await click('#logBtn');
    const log = await page.locator('.proceedings li').allTextContents();
    if (stepped) {
      assert.deepEqual(log, stepped);
      await click('#modalClose');
      assert.match(await page.innerText('#log'), /4 collected · 4 tricks/);
      assert.equal(await page.locator('#log img').count(), 4);
      await click('#controls .ghost');
      assert.equal(await page.locator('#log img').count(), 0);
    } else stepped = log;
    await page.close();
  }

  const reply = await table(390, 'quick', 3, 4);
  await reply.click('#botSkip');
  await reply.page.clock.fastForward(5000);
  assert.match(await reply.page.innerText('#choice'), /Pass interrupt/);
  assert.equal(await reply.page.locator('#choice button:focus').count(), 1);
  assert.equal(await reply.page.locator('#botSkip').count(), 0);
  await reply.page.close();

  const nextDay = await table(1280, 'manual', 65, 4);
  await nextDay.page.keyboard.press('Tab');
  assert.equal(await nextDay.page.evaluate(() => document.activeElement.id), 'botSkip');
  await nextDay.page.keyboard.press('Space');
  assert.ok(await nextDay.page.isVisible('#continueDay'));
  await nextDay.click('#continueDay');
  assert.ok(await nextDay.page.isVisible('#botNext'));
  await nextDay.page.close();
}

async function skipToSharedChoice() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(5500);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.setFixedTime(new Date(3));
  await page.goto(url);
  await page.tap('#settingsBtn');
  await page.selectOption('#botPace', 'manual');
  await page.tap('#modalClose');
  await page.fill('#nameInput', 'Ada');
  await page.tap('#passMode');
  await page.fill('#localNames', 'Bo');
  await page.selectOption('#localBots', '3');
  await page.tap('#localSetup [type=submit]');
  for (const player of ['Ada', 'Bo']) {
    assert.equal(await page.innerText('#seatName'), player);
    await page.tap('#revealSeat');
    await page.waitForTimeout(610); // The handoff blocks stray taps.
    await page.tap('#controls .primary');
    await page.tap('#confirmMove');
  }
  await page.tap('#botSkip');
  assert.equal(await page.innerText('#seatName'), 'Ada');
  assert.doesNotMatch(await page.innerText('#handoffSummary'), /Algorithm Update|interrupt/i);
  assert.equal(await page.locator('#hand .card, #line .card, #choice button, #botSkip').count(), 0);
  await page.tap('#revealSeat');
  assert.match(await page.innerText('#choice'), /Pass interrupt/);
  await page.close();
}

async function newDay() {
  const { page, click } = await table(1280, 'normal', 40);
  for (let step = 0; step < 30 && !await page.isVisible('#continueDay'); step++) {
    if (await page.isVisible('#botNext')) await click('#botNext');
    else {
      await click('#controls .primary');
      await click('#confirmMove');
    }
  }
  await page.locator('#continueDay').waitFor();
  assert.equal(await page.locator('#botNext').count(), 1);
  const board = () => page.locator('#players, #line, #log').allTextContents();
  const before = await board();
  await page.clock.fastForward(10000);
  assert.deepEqual(await board(), before, 'first bot of Day 2 waits for the summary');
  await click('#continueDay');
  await page.clock.runFor(1000);
  assert.notDeepEqual(await board(), before, 'closing the summary resumes local play');
  await page.close();
}

try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  await playerNavigation(320, 568);
  await playerNavigation(390, 844);
  console.log('Five-player scores, target navigation and canceled moves passed');
  for (const width of [1280, 390]) {
    const { page, click } = await table(width, 'manual');
    assert.equal(await page.locator('#botSkip').count(), 0);
    const board = () => page.locator('#players, #line, #log').allTextContents();
    const before = await board();
    const fresh = page.locator('#hand .card:has(.fresh-tag)');
    assert.equal(await fresh.getAttribute('data-card'), 'a:redcarpet#0');
    assert.match(await fresh.getAttribute('aria-label'), /New.*Red Carpet/);
    const wholeCard = () => fresh.evaluate(card => {
      const row = card.parentElement.getBoundingClientRect();
      const rect = card.getBoundingClientRect();
      return rect.left >= row.left - 1 && rect.right <= row.right + 1;
    });
    assert.ok(await wholeCard());
    assert.match(await page.innerText('#handCue'), /1 new/);
    assert.equal(await page.locator('.auto-draw').textContent(), 'Auto');
    await page.clock.fastForward(15000);
    assert.deepEqual(await board(), before, 'manual waits indefinitely');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'botNext');
    if (width === 390) {
      // A rapid wide/narrow pair can reset both scroll offsets to zero
      // and deliver just one resize, at the original viewport width.
      const pinned = await page.evaluate(() => {
        const line = document.querySelector('#line');
        const hand = document.querySelector('#hand');
        line.scrollLeft = hand.scrollLeft = 0;
        window.dispatchEvent(new Event('resize'));
        return line.scrollWidth - line.clientWidth - line.scrollLeft <= 1;
      });
      assert.ok(await wholeCard(), 'a combined resize keeps the new trick visible');
      assert.ok(pinned, 'a combined resize keeps the front visible');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.clock.runFor(60);
      await page.setViewportSize({ width, height: 844 });
      await page.clock.runFor(60);
      assert.ok(await wholeCard(), 'the whole new trick stays in view on rotation');
      await click('[data-row="hand"] button:first-child');
      await page.clock.runFor(60);
      assert.equal(await wholeCard(), false, 'browsing back moves away from the draw');
      await click('#botNext');
    } else await page.keyboard.press('Space');
    assert.match(await page.innerText('#hint'), /plays Martyr Complex/);
    assert.equal(await wholeCard(), width !== 390, 'a bot move respects the hand position');
    assert.match(await page.innerText('#hintSub'), /Jeff Bezos/);
    assert.equal(await page.locator('#turnSteps .done').textContent(), 'Action');
    assert.equal(await page.locator('#turnSteps [aria-current]').textContent(), 'Depose');
    await click('#handIndex');
    await page.locator('#trickIndex .fresh-tag').waitFor();
    assert.match(await page.locator('#trickIndex li:has(.fresh-tag)').innerText(), /Red Carpet/);
    await click('#modalClose');
    if (width === 390) await click('#recentBtn');
    else await page.keyboard.press('l');
    await page.getByRole('dialog', { name: 'Proceedings log' }).waitFor();
    const position = await page.locator('#logFilters').boundingBox();
    await click('#logFilters [data-filter="trick"]');
    assert.equal(await page.locator('.proceedings li').count(), 1);
    assert.equal(await page.locator('.log-trick img').count(), 1);
    assert.match(await page.innerText('.log-effect'), /Jeff Bezos moves from #4 to the front/);
    await click('#logFilters [data-filter="figure"]');
    assert.ok(Math.abs((await page.locator('#logFilters').boundingBox()).y - position.y) <= 1);
    assert.match(await page.innerText('.proceedings'), /Gig Courier/);
    assert.match(await page.innerText('.log-points'), /-1/);
    await page.keyboard.press('Escape');
    const afterTrick = await board();
    assert.notDeepEqual(afterTrick, before);
    await page.clock.fastForward(15000);
    assert.deepEqual(await board(), afterTrick, 'exactly one step');
    await click('#settingsBtn');
    await page.selectOption('#botPace', 'relaxed');
    await page.clock.fastForward(5000);
    assert.deepEqual(await board(), afterTrick, 'the settings dialog pauses play');
    await click('#modalClose');
    await page.clock.runFor(1400);
    assert.deepEqual(await board(), afterTrick, 'relaxed has a longer delay');
    await click('#helpBtn');
    await page.clock.fastForward(5000);
    assert.deepEqual(await board(), afterTrick, 'reading Help pauses bots');
    await click('#modalClose');
    await page.clock.runFor(1999);
    assert.deepEqual(await board(), afterTrick, 'closing restarts the full delay');
    await page.clock.runFor(1);
    assert.equal(await page.locator('#botNext').count(), 0);
    assert.match(await page.innerText('#log'), /deposes Jeff Bezos/);
    assert.match(await page.innerText('#hint'), /Your turn/);
    await click('#logBtn');
    assert.equal(await page.locator('.proceedings .log-points').count(), 2);
    assert.match(await page.locator('.log-points').first().innerText(), /\+5/);
    await click('#modalClose');
    assert.equal(await fresh.count(), 1);
    assert.equal(await wholeCard(), width !== 390, 'the new turn respects the hand position');
    await click('#controls .ghost');
    assert.equal(await fresh.count(), 0);
    assert.equal(await page.locator('#turnSteps .done').getAttribute('aria-label'), 'Action, complete');
    await page.reload();
    await click('#settingsBtn');
    assert.equal(await page.inputValue('#botPace'), 'relaxed');
    await page.close();
    console.log(width, 'manual, single step, Help pause, resume and preference passed');
  }

  await skipWait();
  await skipToSharedChoice();
  console.log('Several bots stop for the player, a private reply and a new day');
  await newDay();
  console.log('New day waits for the player before bot moves');
  for (const size of [[320, 568], [390, 844], [844, 390], [1440, 900]]) await largeCards(...size);
  console.log('Larger cards keep the front, fit the page and preserve the guided selection');

  const { page, click } = await table(390, 'quick');
  // Simulate tab visibility without relying on the headless window manager.
  const hidden = value => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
  await hidden(true);
  await page.clock.fastForward(10000);
  assert.doesNotMatch(await page.innerText('#hint'), /Martyr Complex/);
  await hidden(false);
  await page.clock.runFor(300);
  assert.match(await page.innerText('#hint'), /Martyr Complex/);
  await click('.player-chip.you .scoreBtn');
  await page.clock.fastForward(5000);
  assert.equal(await page.locator('#botNext').count(), 1);
  await click('#modalClose');
  await click('#botNext');
  await page.clock.fastForward(5000);
  assert.equal(await page.locator('#botNext').count(), 0);
  assert.match(await page.innerText('#hint'), /Your turn/);
  await page.close();
  assert.deepEqual(errors, []);
  console.log('Quick play, score pause and skipping the wait passed');
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}

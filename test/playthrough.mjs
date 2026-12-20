// Complete local games using real user input and an ordinary seeded deal.
// Only the initial clock is fixed. No move, response or asset is stubbed.
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
let browser;

async function play(mixed, rematch) {
  const width = mixed ? 390 : 1280;
  const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: mixed, hasTouch: mixed });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.setFixedTime(new Date(mixed ? 195 : 72));
  const press = target => mixed ? target.tap() : target.click();
  const click = selector => press(page.locator(selector).first());
  await page.goto(url);
  await page.locator('#nameInput').fill('Lin');
  if (mixed) {
    await click('#passMode');
    await page.locator('#localNames').fill('Jules');
    await page.locator('#localBots').selectOption('1');
    await click('#localSetup [type=submit]');
  } else {
    await page.locator('#botCount').selectOption('1');
    await click('#soloBtn');
  }
  const counts = { reveals: 0, replies: 0, days: 0, collections: 0 };
  const next = [
    '#revealSeat:visible', '#modal:visible', '#choice button:visible',
    '.target-player:visible', '#choice:visible ~ .hand-wrap .targetable:visible',
    '#controls .primary:visible',
  ].join(', ');
  for (let step = 0; step < 175; step++) {
    await page.locator(next).first().waitFor();
    const choice = await page.evaluate(() => {
      const $ = s => document.querySelector(s);
      if (!$('#handoff').hidden) return 'reveal';
      if (!$('#modal').hidden) return $('#modalTitle').textContent;
      if ($('#confirmMove')) return 'confirm';
      if ($('#choice button')) return 'interrupt';
      if ($('.target-player')) return 'mascot';
      if (!$('#choice').hidden && $('#hand .targetable')) return 'discard';
      if ($('#controls .primary')) return 'collect';
      return 'wait';
    });
    if (choice === 'Final scores') break;
    if (/Day [12] results/.test(choice)) {
      counts.days++;
      const totals = await page.locator('.standings li').allInnerTexts();
      assert.equal(totals.length, mixed ? 3 : 2);
      for (const total of totals) assert.match(total, /-?\d+ total\s+[+-]?\d+ today/);
      await click('#continueDay');
    } else if (choice === 'reveal') {
      assert.equal(await page.locator('#hand .card, #line .card, #players .card, #choice button, #log li, #modalBody *').count(), 0);
      assert.equal(await page.locator('#srLive').textContent(), '');
      counts.reveals++;
      const who = await page.locator('#handoffTitle').innerText();
      await click('#revealSeat');
      const mine = await page.locator('.player-chip.you .p-name').textContent();
      assert.ok(who.endsWith(mine));
      // Wait out the 600 ms handoff guard before a committing input.
      await page.waitForTimeout(620);
    } else if (choice === 'interrupt') {
      counts.replies++;
      const reply = page.getByRole('button', { name: 'Play Algorithm Update' });
      await press(reply);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#confirmMove').count(), 0);
      await press(reply);
    } else if (choice === 'mascot') {
      await click('.target-player');
    } else if (choice === 'discard') {
      await click('#hand .targetable');
    } else if (choice === 'confirm') {
      assert.ok(await page.locator('#consequence').innerText());
      await click('#confirmMove');
    } else if (choice === 'collect') {
      counts.collections++;
      await click('#controls .primary');
    }
  }
  await page.getByRole('dialog', { name: 'Final scores' }).waitFor();
  assert.equal(counts.days, 2);
  const results = await page.locator('.score-table tbody tr').evaluateAll(rows =>
    rows.map(row => Array.from(row.cells).slice(1).map(c => Number(c.textContent))));
  if (mixed) {
    assert.ok(counts.reveals >= 20);
    assert.equal(counts.replies, 1);
    assert.deepEqual(results, [[10, 33], [10, 33], [13, 19]]);
    assert.match(await page.locator('#modalBody').innerText(), /share the win/);
    assert.equal(await page.locator('#hand .card').count(), 0);
    await page.setViewportSize({ width: 320, height: 568 });
    assert.ok(await page.locator('.score-table th').evaluateAll(headers => headers.every(header => {
      const range = document.createRange();
      range.selectNodeContents(header);
      return range.getClientRects().length === 1;
    })), 'column labels should fit at 320px');
    assert.ok(await page.locator('.modal-card').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.setViewportSize({ width, height: 844 });
  } else assert.equal(results.length, 2);
  await click('.winner button');
  await page.getByRole('dialog', { name: 'Score pile' }).waitFor();
  const split = await page.locator('.day-split b').allTextContents();
  assert.equal(split.length, 3);
  assert.equal(split.reduce((total, n) => total + Number(n), 0), results[0][1]);
  const totals = await page.locator('.score-group h3 .num').allTextContents();
  assert.equal(totals.reduce((total, n) => total + Number(n), 0), results[0][1]);
  assert.equal(await page.locator('#scoreContents .hand').count(), 0);
  if (mixed) await click('#returnResults');
  else await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Final scores' }).waitFor();
  assert.ok(await page.locator('.winner button').first().evaluate(el => el === document.activeElement));
  await page.keyboard.press('Escape');
  await click('#controls .primary');
  await page.getByRole('dialog', { name: 'Final scores' }).waitFor();
  if (rematch) {
    await page.clock.setFixedTime(new Date(40));
    await click('#rematchBtn');
    if (mixed) {
      await page.locator('#revealSeat').waitFor();
      assert.equal(await page.locator('#modalBody *, #hand .card, #line .card').count(), 0);
      await click('#revealSeat');
    }
    assert.match(await page.locator('#lineMeta').innerText(), /Day 1/);
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:spy');
    assert.equal(await page.locator('#hand .card').count(), 5);
    assert.deepEqual(await page.locator('.player-chip .p-name').allTextContents(),
      mixed ? ['Lin', 'Jules', 'Madame Defarge'] : ['Lin', 'Madame Defarge']);
    assert.ok((await page.locator('.scoreBtn').allTextContents()).every(n => n === '0'));
    await click('#homeBtn');
    await click('#leaveConfirm');
  } else await click('#againBtn');
  await page.locator('#soloBtn').waitFor();
  assert.equal(await page.locator('#hand .card').count(), 0);
  assert.deepEqual(errors, []);
  console.log(width, mixed ? 'mixed' : 'solo', counts, results);
  await page.close();
}
try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  await Promise.all([play(true, true), play(false, false), play(false, true)]);
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

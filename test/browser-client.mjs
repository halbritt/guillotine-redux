import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });

try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390 });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    if (process.env.PORTRAIT_FIXTURE) {
      await page.route('**/shared/portraits.js', async route => {
        const body = await readFile(process.env.PORTRAIT_FIXTURE, 'utf8');
        await route.fulfill({ contentType: 'text/javascript', body });
      });
      await page.route('**/portraits/*.webp', async route => {
        const basename = new URL(route.request().url()).pathname.split('/').pop();
        try {
          const body = await readFile(new URL('../public/portraits/' + basename, 'file://' + process.env.PORTRAIT_FIXTURE));
          await route.fulfill({ contentType: 'image/webp', body });
        } catch { await route.abort(); }
      });
    }
    const click = async locator => width === 390 ? locator.tap() : locator.click();
    await page.goto(url);
    if (process.env.PORTRAIT_FIXTURE) {
      const portrait = page.locator('#showcase [data-card="n:king"] img');
      await portrait.waitFor();
      assert.ok(await portrait.getAttribute('alt'));
      await page.waitForFunction(() => document.querySelector('#showcase [data-card="n:king"] img').naturalWidth > 0);
    }
    await click(page.locator('#tutorialBtn'));
    await page.locator('#line .front').waitFor();
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:martyr');
    const front = await page.locator('#line .front').boundingBox();
    assert.ok(front.y >= 0 && front.y < 844 && front.x + front.width <= width);
    if (width === 1280) await page.keyboard.press('2');
    else await click(page.locator('#hand [data-card="a:posted#0"]'));
    await click(page.locator('#line [data-card="n:duke"]'));
    await click(page.getByRole('button', { name: '2', exact: true }));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:martyr');
    await click(page.getByRole('button', { name: '2', exact: true }));
    await click(page.locator('#confirmMove'));
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:duke');
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.getByRole('button', { name: 'Skip Action (S)' }).waitFor();
    assert.equal(await page.locator('#hand .card').count(), 5);
    await click(page.getByRole('button', { name: 'Skip Action (S)' }));
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.getByRole('button', { name: 'Skip Action (S)' }).waitFor();
    await click(page.getByRole('button', { name: 'Skip Action (S)' }));
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.getByRole('dialog', { name: 'Day 1 results' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByText('Practice complete.', { exact: false }).waitFor();

    await click(page.locator('#homeBtn'));
    await page.locator('#localNames').fill('Second Seat');
    await click(page.getByRole('button', { name: 'Play on this device' }));
    await page.locator('#revealSeat').waitFor();
    assert.equal(await page.locator('#hand .card').count(), 0);
    await click(page.locator('#revealSeat'));
    await page.locator('#hand .card').first().waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.locator('#revealSeat').waitFor();
    assert.equal(await page.locator('#hand .card').count(), 0);
    assert.equal(await page.locator('#log li').count(), 0);
    await click(page.locator('#revealSeat'));
    const seatLabel = await page.locator('.player-chip.you .p-name').textContent();
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.locator('#revealSeat').waitFor();
    assert.equal(await page.locator('#hand .card').count(), 0);
    await click(page.locator('#revealSeat'));
    assert.notEqual(await page.locator('.player-chip.you .p-name').textContent(), seatLabel);
    await page.keyboard.press('h');
    await page.getByRole('dialog', { name: 'How to play' }).waitFor();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'replayTutorial');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    await click(page.locator('#homeBtn'));

    await page.locator('#nameInput').fill('Host Player');
    await click(page.locator('#createBtn'));
    await page.locator('#roomCode').waitFor();
    const code = await page.locator('#roomCode').textContent();
    const guest = await browser.newPage({ viewport: { width, height: 844 } });
    await guest.goto(url);
    await guest.locator('#nameInput').fill('Guest Player');
    await guest.locator('#joinCode').fill(code);
    await guest.locator('#joinBtn').click();
    await page.getByText('Guest Player', { exact: true }).waitFor();
    await click(page.locator('#startBtn'));
    await guest.locator('#hand .card').first().waitFor();
    await page.locator('#hand .card').first().waitFor();
    const handIds = p => p.locator('#hand .card').evaluateAll(cards => cards.map(card => card.dataset.card));
    const hostHand = await handIds(page);
    const guestHand = await handIds(guest);
    assert.equal(hostHand.length, 5);
    assert.equal(guestHand.length, 5);
    assert.ok(guestHand.every(id => !hostHand.includes(id)));
    await guest.reload();
    await guest.locator('#hand .card').first().waitFor();
    assert.deepEqual(await handIds(guest), guestHand);
    await guest.close();
    const interrupt = await browser.newPage({ viewport: { width, height: 844 } });
    interrupt.setDefaultTimeout(6500);
    await interrupt.route('**/shared/engine.js', route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        export * from '/shared/engine.js?fixture=original';
        import { createGame as regularGame } from '/shared/engine.js?fixture=original';
        export function createGame(options) {
          const state = regularGame(options);
          state.current = 0;
          state.line = ['n:martyr', 'n:regent', 'n:duke'];
          state.players[0].hand = ['a:buybacks#0'];
          state.players[1].hand = ['a:algorithm#0'];
          return state;
        }`,
    }));
    await interrupt.goto(url);
    await interrupt.locator('#localNames').fill('Interrupt Seat');
    await interrupt.getByRole('button', { name: 'Play on this device' }).click();
    await interrupt.locator('#revealSeat').click();
    await interrupt.locator('#hand [data-card="a:buybacks#0"]').click();
    await interrupt.locator('#controls button', { hasText: 'Play Fountain' }).click();
    await interrupt.locator('#confirmMove').click();
    await interrupt.getByRole('heading', { name: 'Pass the device to Interrupt Seat' }).waitFor();
    assert.equal(await interrupt.locator('#hand .card').count(), 0);
    await interrupt.locator('#revealSeat').click();
    await interrupt.getByRole('button', { name: 'Pass interrupt' }).click();
    await interrupt.locator('#confirmMove').click();
    await interrupt.getByRole('heading', { name: 'Pass the device to Citoyen Anonyme' }).waitFor();
    assert.equal(await interrupt.locator('#hand .card').count(), 0);
    await interrupt.locator('#revealSeat').click();
    await interrupt.locator('#controls button', { hasText: 'Depose' }).waitFor();
    await interrupt.close();

    assert.deepEqual(errors, []);
    await page.close();
    console.log(`${width}×844: guided day, cancel/confirm, collection/draw, local privacy, private interrupt/pass/resume, modal keyboard and two-client online refresh passed`);
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

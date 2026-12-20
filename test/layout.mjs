// Exercise the actual table in any locally installed Playwright engines.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const playwright = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engines = process.argv.slice(2);
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;

async function check(engine) {
  assert.ok(['chromium', 'firefox', 'webkit'].includes(engine), 'Unknown browser ' + engine);
  const browser = await playwright[engine].launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 }, hasTouch: true, isMobile: engine !== 'firefox',
    });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(new Date(72));
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await page.tap('#settingsBtn');
    await page.tap('#largeCards');
    await page.tap('#modalClose');
    await page.tap('#tutorialBtn');

    // WebKit and Firefox can reserve the smaller card width for a flex row,
    // clipping the back figure even with plenty of space beside the decks.
    const row = page.locator('#line');
    assert.equal(await row.locator('.card').count(), 6);
    assert.ok(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.ok(await page.locator('[data-row="line"]').isHidden());

    await page.reload();
    await page.selectOption('#botCount', '1');
    await page.tap('#soloBtn');
    await page.tap('#hand [data-card="a:embargoed#0"]');
    const settle = () => page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    const setSize = async (width, height = 844) => {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
      // Read after layout and the next resize observer delivery.
      await settle();
    };
    const resize = async (width, height) => {
      await setSize(width, height);
      assert.ok(await row.evaluate(el => el.scrollWidth - el.clientWidth - el.scrollLeft <= 1));
      assert.equal(await page.locator('#hand .selected').getAttribute('data-card'), 'a:embargoed#0');
      assert.equal(await page.locator('#confirmMove').count(), 0);
      const tabs = await page.isVisible('#seatNav');
      assert.match(await page.innerText('#hint'), tabs ? /marked score/ : /highlighted player/);
    };
    await resize(320);
    await page.tap('#quickHand');
    await page.locator('#trickIndex').waitFor();
    await resize(1440);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'handIndex');
    await resize(320);
    await page.tap('#seatNav button:last-child');
    for (const width of [390, 320, 844, 320]) {
      await resize(width);
      const visible = await page.locator('.player-chip:visible').evaluateAll(els => els.map(el => el.dataset.seat));
      assert.deepEqual(visible, width === 320 ? ['1'] : ['0', '1']);
    }
    // The line moves next to the scores on short landscape screens.
    for (const [width, height] of [[568, 320], [844, 390], [844, 768], [844, 390]]) {
      await resize(width, height);
      const seats = await page.locator('#players').boundingBox();
      const line = await row.boundingBox();
      if (height < 500) {
        assert.ok(seats.x + seats.width <= line.x + 1);
        assert.ok(await page.isVisible('#seatNav button[aria-pressed="true"][data-show-seat="1"]'));
      } else {
        assert.ok(seats.y + seats.height <= line.y + 1);
      }
    }
    // Return to the standard size and check the first view, before scrolling.
    await page.tap('#settingsBtn');
    await page.tap('#largeCards');
    await page.tap('#modalClose');
    await resize(568, 320);
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.ok(await row.locator('.front').evaluate(card => {
      const rect = card.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth;
    }));
    // At 320px the paging arrows appear above the review after the cards
    // reflow. Check the actual viewport before any tap can scroll it for us.
    await setSize(390, 844);
    await page.reload();
    await page.selectOption('#botCount', '2');
    await page.tap('#soloBtn');
    await page.tap('#hand [data-card="a:ipo#0"]');
    await page.tap('#controls .primary');
    await page.tap('#confirmMove');
    await page.tap('#choice .card:nth-child(2)');
    const review = page.locator('#controls');
    const checkReview = async (width, height) => {
      await setSize(width, height);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'confirmMove');
      assert.ok(await review.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.top >= -1 && rect.bottom <= innerHeight + 1;
      }), 'Review visible at ' + width + '×' + height);
      assert.ok(await page.locator('#choice').evaluate(choice => {
        const top = choice.getBoundingClientRect().top;
        const bottom = document.querySelector('.turn-bar').getBoundingClientRect().bottom;
        return bottom - top > innerHeight || top >= -1;
      }), 'Show the choices and review together when they fit at ' + width + '×' + height);
    };
    await checkReview(320, 568);
    await page.evaluate(() => window.scrollTo(0, 0));
    await settle();
    await setSize(340, 600);
    assert.equal(await page.evaluate(() => scrollY), 0, 'Keep the table in view after scrolling away');
    await review.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await settle();
    await checkReview(568, 320);
    await checkReview(320, 568);
    await checkReview(844, 390);
    await checkReview(390, 844);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#confirmMove').count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine, browser.version(), 'larger cards, selected seat, targeting, rotation and move reviews passed');
  } finally {
    await browser.close();
  }
}

try {
  for (const engine of engines.length ? engines : ['chromium']) await check(engine);
} finally {
  server.close();
  server.closeAllConnections();
}

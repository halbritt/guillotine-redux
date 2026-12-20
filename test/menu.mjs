// First visit, gallery, narrow tables and multiplayer setup, on loopback only.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const errors = [];
let browser;

async function visit(width, height, link = url) {
  const touch = width < 700;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
  page.setDefaultTimeout(6500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => assert.equal(new URL(request.url()).origin, url));
  await page.clock.setFixedTime(new Date(72));
  await page.goto(link);
  await page.locator('#showcase .card').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function checkWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    [...document.querySelectorAll('.panel, .modal-card, .card')].every(el => el.scrollWidth <= el.clientWidth + 1)),
  'the page, setup panels, dialog and cards should fit without clipping');
}

async function gallery(page) {
  const trio = () => page.locator('#showcase .card').evaluateAll(cards => cards.map(c => c.dataset.card));
  const before = await trio();
  await page.click('#shuffleBtn');
  const after = await trio();
  assert.equal(new Set([...before, ...after]).size, 6);
  await checkWidth(page);
  await page.locator('#galleryBtn').press('Enter');
  const grid = page.locator('.gallery-grid button');
  assert.equal(await grid.count(), 46);
  await checkWidth(page);
  await page.getByRole('combobox', { name: 'Category' }).selectOption('purple');
  assert.equal(await grid.count(), 15);
  const search = page.getByRole('searchbox', { name: 'Find a figure' });
  const start = await search.boundingBox();
  await search.fill('no such figure');
  assert.equal(await grid.count(), 0);
  assert.match(await page.locator('.result-count').innerText(), /No matching/);
  assert.equal((await search.boundingBox()).y, start.y);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await grid.count(), 46);
  assert.equal(await search.inputValue(), '');
  await search.fill('QUERIES');
  assert.equal(await grid.count(), 2);
  await grid.first().click();
  await page.getByRole('dialog', { name: 'Larry Page' }).waitFor();
  await checkWidth(page);
  assert.ok(await page.locator('.inspect-card .cat').evaluate(label => {
    const range = document.createRange();
    range.selectNodeContents(label);
    return range.getClientRects().length === 1;
  }), 'the category fits between the seal and the icons');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('dialog', { name: 'Sergey Brin' }).waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('dialog', { name: 'Larry Page' }).waitFor();
  await page.click('.gallery-nav .all');
  assert.equal(await grid.count(), 2);
  assert.equal(await search.inputValue(), 'QUERIES');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'galleryBtn');
}

async function guide(page) {
  const type = () => page.locator('#guideFilter');
  const search = () => page.getByRole('searchbox', { name: 'Find a card' });
  const entries = page.locator('#guideList li');
  await page.click('#helpBtn');
  assert.ok(await page.locator('.guide-nav').evaluate(el =>
    el.getBoundingClientRect().bottom < innerHeight && el.scrollWidth <= el.clientWidth + 1));
  await checkWidth(page);
  await page.click('#navCards');
  assert.equal(await entries.count(), 96);
  await checkWidth(page);
  await type().selectOption('figure');
  assert.equal(await entries.count(), 46);
  await search().fill('Tech queries');
  assert.deepEqual(await entries.locator('strong').allTextContents(), ['Larry Page', 'Sergey Brin']);
  await page.click('#navScoring');
  assert.ok(await page.locator('.guide-pair img').evaluateAll(portraits =>
    portraits.length === 4 && portraits.every(img => img.clientWidth === img.clientHeight && img.clientWidth > 32)));
  for (const n of [1, 2, 3, 4, 5]) {
    await page.click(`#securityCount [data-count="${n}"]`);
    assert.equal(await page.innerText('#securityTotal'), `${n} × ${n} = ${n*n} point${n === 1 ? '' : 's'}`);
  }
  await checkWidth(page);
  await page.click('#navCards');
  assert.equal(await search().inputValue(), 'Tech queries');
  assert.equal(await type().inputValue(), 'figure');
  await type().selectOption('trick');
  assert.equal(await entries.count(), 0);
  assert.match(await page.innerText('#guideCount'), /No matching/);
  await page.click('#guideClear');
  assert.equal(await entries.count(), 96);
  assert.equal(await search().inputValue(), '');
  await page.click('#navRules');
  await page.click('#guidePane summary');
  await page.click('#seeBlocked');
  assert.equal(await entries.count(), 31);
  assert.equal(await type().inputValue(), 'blocked');
  await checkWidth(page);
  await page.click('#navRules');
  await page.click('#seeTricks');
  assert.equal(await entries.count(), 50);
  await page.click('#navControls');
  assert.ok(await page.locator('.guide-keys kbd').evaluateAll(keys =>
    keys.length >= 13 && keys.every(k => k.getClientRects().length > 0)));
  await checkWidth(page);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'helpBtn');
}

async function seats(page) {
  await page.click('#passMode');
  await page.fill('#nameInput', 'Ada');
  await page.fill('#localNames', 'ada');
  await page.click('#localSetup [type=submit]');
  assert.match(await page.locator('#toast').innerText(), /different name/);
  await page.fill('#localNames', 'Jules');
  await page.click('#addSeat');
  await page.getByRole('textbox', { name: 'Player 3' }).fill('Paulette');
  assert.equal(await page.locator('#localBots option:disabled').count(), 1);
  await page.selectOption('#localBots', '2');
  assert.ok(await page.isDisabled('#addSeat'));
  assert.match(await page.locator('#seatCount').innerText(), /5 of 5/);
  await checkWidth(page);
  await page.getByRole('button', { name: 'Remove player 3' }).click();
  assert.ok(await page.isEnabled('#addSeat'));
  await page.selectOption('#localBots', '0');
  for (let seat = 3; seat <= 5; seat++) {
    await page.click('#addSeat');
    await page.getByRole('textbox', { name: 'Player ' + seat }).fill('Player with long name ' + seat);
  }
  assert.ok(await page.isDisabled('#addSeat'));
  await checkWidth(page);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'passMode');
  assert.equal(await page.inputValue('#nameInput'), 'Ada');
}

async function table(page) {
  await page.click('#soloBtn');
  await page.locator('#line .front').waitFor();
  const handIds = () => page.locator('#hand .card').evaluateAll(cards => cards.map(c => c.dataset.card));
  const dealt = await handIds();
  await checkWidth(page);
  assert.ok(await page.locator('#hand .targetable').first().evaluate(card => {
    const rect = card.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth;
  }), 'the opening hand shows a playable trick');
  if (page.viewportSize().width < 700) {
    await page.tap('[data-row=line] [data-direction="-1"]');
    await page.locator('#frontBtn.away').waitFor();
    await page.tap('#frontBtn');
    await page.locator('#frontBtn:not(.away)').waitFor();
    assert.ok(await page.locator('#line .front').evaluate(el => el.getBoundingClientRect().right <= innerWidth));
    await page.tap('[data-row=hand] [data-direction="-1"]');
    await page.tap('[data-row=hand] [data-direction="1"]');
  }
  await page.click('#lineMeta');
  await page.getByRole('dialog', { name: 'Decks and discards' }).waitFor();
  assert.match(await page.locator('#modalBody').innerText(), /figures.*tricks/);
  await page.click('#modalClose');
  // The main row runs from back to front. The index starts at the front
  // and reveals any card without selecting a trick or collecting it.
  const order = () => page.locator('#line .card').evaluateAll(cards => cards.map(c => c.dataset.card).reverse());
  const before = await order();
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'guideSearch');
  const audio = await page.getAttribute('#soundBtn', 'aria-pressed');
  await page.keyboard.type('mascot');
  assert.equal(await page.getAttribute('#soundBtn', 'aria-pressed'), audio);
  assert.match(await page.innerText('#guideList'), /Laid-Off Mascot/);
  await page.keyboard.press('Escape');
  assert.deepEqual(await handIds(), dealt);
  assert.ok(before.length > 12);
  assert.ok(await page.locator('.line-meta').evaluate(el => {
    const front = el.querySelector('#frontBtn').getBoundingClientRect();
    const count = el.querySelector('#lineIndex').getBoundingClientRect();
    const arrows = el.querySelector('.row-tools').getBoundingClientRect();
    const group = el.getBoundingClientRect();
    const row = document.querySelector('#line').getBoundingClientRect();
    if (innerHeight <= 500 && innerWidth >= 512) {
      return group.right <= row.left && group.top < row.bottom &&
        Math.abs(front.right - count.right) < 2 && arrows.width > 0 &&
        Math.abs(front.top - arrows.top) < 2 && arrows.right <= front.left && front.top >= count.bottom;
    }
    return group.bottom <= row.top && Math.abs(group.right - front.right) < 2 &&
      Math.abs(front.top - count.top) < 3 && (!arrows.width || arrows.left >= count.right);
  }), 'Front stays on the right of the line controls, above the row or beside it in landscape');
  if (page.viewportSize().width < 700) await page.tap('#lineIndex');
  else await page.keyboard.press('q');
  const rows = page.locator('#figureIndex button');
  assert.deepEqual(await rows.evaluateAll(items => items.map(el => el.dataset.jump)), before);
  await checkWidth(page);
  if (page.viewportSize().width < 700) await rows.last().tap();
  else {
    await page.keyboard.press('Tab');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
  }
  assert.equal(await page.evaluate(() => document.activeElement.dataset.card), before.at(-1));
  assert.ok(await page.locator('#line .located').evaluate(card => {
    const rect = card.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth;
  }));
  assert.deepEqual(await order(), before);
  assert.equal(await page.locator('#confirmMove').count(), 0);
  const size = page.viewportSize();
  if (size.width === 390) {
    // A viewport resize can run before the queued scroll event. Both
    // directions must record the player's intent in the click handler.
    assert.deepEqual(await page.evaluate(() => {
      const front = document.querySelector('#frontBtn');
      front.click();
      const pinned = !front.classList.contains('away');
      document.querySelector('#lineIndex').click();
      document.querySelector('#figureIndex li:last-child button').click();
      return [pinned, front.classList.contains('away')];
    }), [true, true]);
    await page.setViewportSize({ ...size, width: 440 });
    await page.waitForFunction(() => innerWidth === 440);
    assert.ok(await page.locator('#line').evaluate(el => el.scrollLeft < 16), 'a deliberate jump stays at the back');
  }
  await page.click('#frontBtn');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.card), before[0]);
  if (size.width === 390) {
    for (const width of [400, 420, 440, 500, 390]) {
      await page.setViewportSize({ ...size, width });
      await page.waitForFunction(w => innerWidth === w && document.querySelector('#line .front').getBoundingClientRect().right <= w, width);
    }
  }
  await page.click('#homeBtn');
  await page.click('#stayBtn');
  assert.deepEqual(await handIds(), dealt);
  await page.click('#homeBtn');
  await page.click('#leaveConfirm');
  await page.locator('#soloBtn').waitFor();
  assert.deepEqual(await handIds(), []);
}

async function invite() {
  const host = await visit(1280, 720, url + '/?theme=paper#table');
  await host.click('#onlineMode');
  await host.fill('#nameInput', 'Host');
  await host.click('#createBtn');
  await host.locator('#memberList li').waitFor();
  assert.ok(await host.isDisabled('#startBtn'));
  const link = await host.inputValue('#shareLink');
  const code = await host.locator('#roomCode').innerText();
  assert.equal(link, url + '/?room=' + code);
  assert.equal(await host.innerText('#roomCount'), '1 / 5 seats');
  // A successful copy must not mask a later denial of clipboard access.
  await host.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
    async writeText(text) {
      if (this.copied) throw new Error('Clipboard unavailable');
      this.copied = text;
    },
  } }));
  await host.click('#copyLinkBtn');
  assert.equal(await host.evaluate(() => navigator.clipboard.copied), link);
  assert.equal(await host.locator('#copyLinkBtn').innerText(), 'Copied');
  await host.click('#copyLinkBtn');
  assert.equal(await host.locator('#copyLinkBtn').innerText(), 'Copy link');
  assert.ok(await host.locator('#shareLink').evaluate(el =>
    document.activeElement === el && el.selectionStart === 0 && el.selectionEnd === el.value.length));
  await host.evaluate(() => { navigator.clipboard.copied = ''; });
  await host.click('#copyCodeBtn');
  assert.equal(await host.evaluate(() => navigator.clipboard.copied), code);
  assert.ok(await host.isHidden('#shareLink'));
  await host.click('#copyCodeBtn');
  assert.equal(await host.evaluate(() => window.getSelection().toString()), code);
  await host.selectOption('#roomBots', '4');
  assert.equal(await host.innerText('#roomCount'), '5 / 5 seats');
  const guest = await visit(390, 844, link);
  assert.equal(await guest.inputValue('#joinCode'), new URL(link).searchParams.get('room'));
  assert.ok(await guest.locator('#joinSetup').evaluate(el => el === el.parentElement.firstElementChild));
  const paste = invite => guest.locator('#joinCode').evaluate((input, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }));
  }, invite);
  await paste(link + 'X');
  assert.equal(await guest.inputValue('#joinCode'), '');
  await guest.tap('#joinBtn');
  assert.ok(await guest.isVisible('#joinNote'));
  assert.equal(await guest.evaluate(() => document.activeElement.id), 'joinCode');
  await paste(link);
  assert.equal(await guest.inputValue('#joinCode'), code);
  assert.equal(await guest.innerText('#joinNote'), '');
  await guest.evaluate(() => Object.defineProperty(navigator, 'share', { value: async data => {
    window.shared = data;
    if (window.rejectShare) throw new DOMException('Unavailable', window.rejectShare);
  } }));
  await guest.fill('#nameInput', 'Guest');
  await guest.tap('#joinBtn');
  await host.locator('#memberList li').nth(1).waitFor();
  assert.equal(await host.inputValue('#roomBots'), '3');
  assert.equal(await host.innerText('#roomCount'), '5 / 5 seats');
  assert.ok(await host.isEnabled('#startBtn'));
  await guest.locator('#memberList li').nth(1).waitFor();
  assert.ok(await guest.isHidden('#hostControls'));
  assert.equal(await guest.innerText('#roomCount'), '2 joined');
  assert.match(await guest.innerText('#lobbyWaiting'), /Host/);
  assert.equal(await guest.evaluate(() => window.shared), undefined);
  await guest.tap('#shareBtn');
  assert.deepEqual(await guest.evaluate(() => window.shared), { title: 'Guillotine Redux', url: link });
  await guest.evaluate(() => { window.rejectShare = 'AbortError'; });
  await guest.tap('#shareBtn');
  assert.ok(await guest.isHidden('#shareLink'));
  await guest.evaluate(() => { window.rejectShare = 'NotAllowedError'; });
  await guest.tap('#shareBtn');
  await guest.waitForSelector('#shareLink');
  assert.equal(await guest.inputValue('#shareLink'), link);
  await checkWidth(guest);
  for (const name of ['Three', 'Four', 'Five']) {
    const response = await fetch(url + '/api/rooms/' + code + '/join', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
    });
    assert.ok(response.ok);
  }
  for (const page of [host, guest]) {
    await page.waitForSelector('#roomFull');
    assert.ok(await page.isHidden('#shareLink'));
    assert.ok(await page.isHidden('#copyLinkBtn'));
    assert.ok(await page.isDisabled('#copyCodeBtn'));
    assert.equal(await page.locator('#memberList li').count(), 5);
    await checkWidth(page);
  }
  assert.equal(await host.inputValue('#roomBots'), '0');
  assert.ok(await host.isEnabled('#startBtn'));
  await guest.close();
  await host.close();
}

try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  for (const [width, height] of [[1440, 900], [844, 600], [844, 390], [568, 320], [390, 844], [320, 568]]) {
    const page = await visit(width, height);
    await checkWidth(page);
    await gallery(page);
    await guide(page);
    await seats(page);
    await table(page);
    await page.close();
    console.log(width, 'gallery, Help, seats, table navigation and exit passed');
  }
  await invite();
  assert.deepEqual(errors, []);
  console.log('Room links, manual copy fallback and seat limits passed');
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}

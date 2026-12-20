import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

// A bounding box alone misses cards covered by a sticky hand or clipped
// by the line's own scrolling viewport. Hit-test the actual painted card.
async function assertFront(page, { top = false } = {}) {
  await page.locator('#line .front').waitFor();
  const geometry = await page.evaluate(async () => {
    const card = document.querySelector('#line .front');
    await card.querySelector('img').decode();
    const r = card.getBoundingClientRect();
    const hits = [.1, .5, .9].every(x => [.1, .5, .9].every(y =>
      card.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))));
    return { hits, y: scrollY, within: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight &&
      r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth };
  });
  assert.ok(geometry.within, JSON.stringify(geometry));
  assert.ok(geometry.hits, 'front must receive taps across its face');
  if (top) assert.equal(geometry.y, 0);
}

async function checkCards(page) {
  const errors = await page.evaluate(async () => {
    const errors = [];
    for (const c of document.querySelectorAll('.card')) {
      if (!c.getClientRects().length) continue;
      if (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1) errors.push('clipping ' + c.dataset.card);
      const image = c.querySelector('img');
      if (!image) continue;
      await image.decode();
      if (!image.alt || !c.getAttribute('aria-label').includes(image.alt) ||
          new URL(image.src).origin !== location.origin) errors.push('image ' + c.dataset.card);
      // The cover fans out its cards. Measure in card coordinates, since
      // the screen-aligned boxes of two separate tilted elements overlap.
      const seal = c.querySelector('.pts');
      if (seal.offsetParent !== c || image.offsetParent !== c || seal.offsetTop + seal.offsetHeight > image.offsetTop) {
        errors.push('seal over image ' + c.dataset.card);
      }
      if (c.getAnimations({ subtree: true }).length) errors.push('moving portrait ' + c.dataset.card);
    }
    return errors;
  });
  assert.deepEqual(errors, []);
}

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  for (const width of [1280, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width === 390, isMobile: width === 390 });
    const page = await context.newPage();
    const modules = [];
    page.on('request', request => {
      if (['script', 'stylesheet'].includes(request.resourceType())) {
        const { pathname, search } = new URL(request.url());
        modules.push(pathname + search);
      }
    });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date(72));
    const click = async locator => width === 390 ? locator.tap() : locator.click();
    await page.goto(url);
    await page.locator('#showcase .portrait').first().waitFor();
    const version = new URL(await page.locator('script[type=module]').getAttribute('src'), url).search;
    assert.match(version, /^\?v=[a-z0-9-]+$/);
    const expected = ['/app.js', '/style.css', '/gallery.js', '/lesson.js', '/lobby.js', '/pace.js', '/reader.js', '/ui.js', '/scores.js', '/guide.js', '/log.js', '/players.js', '/hand.js', '/confirmation.js', '/sounds.js', '/tooltips.js', '/shared/ai.js', '/shared/engine.js',
      '/shared/cards.js', '/shared/tutorial.js'].map(path => path + version);
    expected.push('/shared/portraits.js');
    assert.deepEqual(modules.sort(), expected.sort(), 'all transitive imports must bypass legacy browser caches');
    await checkCards(page);
    assert.deepEqual(await page.evaluate(async () => {
      const all = Object.values((await import('/shared/portraits.js')).portraits);
      const paths = new Set(all.map(p => p.src));
      await Promise.all([...paths].map(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        if (!image.naturalWidth) throw new Error(src);
      }));
      return [all.length, paths.size];
    }), [50, 46]);
    await click(page.locator('#showcase .card').first());
    await page.getByRole('dialog', { name: 'Elon Musk' }).waitFor();
    await checkCards(page);
    await page.keyboard.press('Escape');
    await page.locator('#botCount').selectOption('1');
    await page.evaluate(() => window.scrollTo(0, 409));
    await click(page.locator('#soloBtn'));
    await assertFront(page, { top: true });
    await checkCards(page);
    const table = () => page.locator('#players, #line, #hand, #log').allTextContents();
    const before = await table();
    assert.equal(await page.isVisible('#quickHand'), width === 390);
    if (width === 390) {
      await click(page.locator('#quickHand'));
      assert.equal(await page.locator('#trickIndex li').count(), 5);
      await page.keyboard.press('Escape');
      assert.ok(await page.isVisible('#quickHand:focus'));
      assert.deepEqual(await table(), before);
    }
    const row = await page.locator('#line .card').evaluateAll(cards => cards.map(c => c.dataset.card));
    const front = page.locator('#line .front');
    if (width === 1280) await front.click({ button: 'right' });
    else await front.press('i');
    const reading = () => page.locator('.reader .card').getAttribute('data-card');
    assert.equal(await reading(), row.at(-1));
    assert.match(await page.innerText('#inspectPosition'), /Front of line/);
    const previous = page.locator('#inspectNav .prev');
    const top = (await previous.boundingBox()).y;
    await page.keyboard.press('ArrowLeft');
    assert.equal(await reading(), row.at(-2));
    assert.match(await page.innerText('#readStatus'), /2 of/);
    for (let i = 3; i <= row.length; i++) {
      await click(previous);
      assert.equal(await reading(), row.at(-i));
      assert.ok(Math.abs((await previous.boundingBox()).y - top) < 2, 'browse buttons stay put');
    }
    await click(previous);
    assert.equal(await reading(), row.at(-1));
    if (width === 1280) {
      await click(page.locator('#inspectStrip button').first());
      assert.equal(await reading(), row.at(-5));
      assert.equal(await page.locator('#inspectStrip [aria-pressed=true]:focus').count(), 1);
    } else {
      assert.ok(await page.isHidden('#inspectStrip'));
      await page.keyboard.press('ArrowRight');
      assert.equal(await reading(), row[0]);
    }
    const located = await reading();
    await click(page.locator('#locateCard'));
    assert.equal(await page.locator('#line .card:focus').getAttribute('data-card'), located);
    assert.equal(await page.locator('#confirmMove, #line .selected').count(), 0);
    assert.deepEqual(await table(), before);
    const first = page.locator('#hand .card').first();
    await first.press('i');
    await page.keyboard.press('ArrowRight');
    assert.equal(await reading(), await page.locator('#hand .card').nth(1).getAttribute('data-card'));
    await page.keyboard.press('Escape');
    assert.ok(await first.evaluate(el => document.activeElement === el));
    for (const [button, list] of [['#lineIndex', '#figureIndex'], ['#handIndex', '#trickIndex']]) {
      await click(page.locator(button));
      await click(page.locator('#inspectFirst'));
      await click(page.locator('#inspectNav .prev'));
      await click(page.locator('#inspectList'));
      assert.ok(await page.isVisible(list));
      await page.keyboard.press('Escape');
    }
    await click(page.locator('#handIndex'));
    await click(page.locator('#trickFilters [data-show="playable"]'));
    const allowed = await page.locator('#trickIndex button').evaluateAll(els => els.map(el => el.dataset.pick));
    assert.ok(allowed.length > 1 && allowed.length < 5);
    const handOrder = await page.locator('#hand .card').evaluateAll(els => els.map(el => el.dataset.card));
    await click(page.locator('#inspectFirst'));
    assert.match(await page.innerText('#inspectPosition'), /Playable/);
    assert.equal(await reading(), allowed[0]);
    assert.equal(await page.innerText('#inspectPosition strong'), 'Card ' + (handOrder.indexOf(allowed[0]) + 1));
    assert.equal(await page.innerText('#inspectNav .next .reader-key'), String(handOrder.indexOf(allowed[1]) + 1));
    for (const uid of allowed.slice(1).concat(allowed[0])) {
      await click(page.locator('#inspectNav .next'));
      assert.equal(await reading(), uid);
      assert.equal(await page.innerText('#inspectPosition strong'), 'Card ' + (handOrder.indexOf(uid) + 1));
    }
    await click(page.locator('#inspectList'));
    assert.equal(await page.locator('#trickFilters [data-show="playable"]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.deepEqual(await table(), before);
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    assert.match(await page.locator('#consequence').textContent(), /grey, -1/);
    assert.ok(await page.isDisabled('#quickHand'));
    await page.keyboard.press('Escape');
    assert.ok(await page.isEnabled('#quickHand'));
    assert.equal(await page.locator('#hand .card').count(), 5);
    await click(page.locator('#homeBtn'));
    await click(page.locator('#leaveConfirm'));
    const suggested = async selector => {
      assert.equal(await page.locator('.lesson-next').count(), 1);
      const next = page.locator(selector + '.lesson-next');
      assert.equal(await next.count(), 1, selector);
      assert.match(await next.getAttribute('aria-describedby'), /coachCue/);
      assert.equal(await next.locator('.next-label').isVisible(), true);
    };
    await click(page.locator('#tutorialBtn'));
    await suggested('#hand [data-card="a:posted#0"]');
    assert.equal(await page.locator('#hand .targetable').count(), 1);
    await page.locator('#line .front').waitFor();
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:martyr');
    await assertFront(page, { top: true });
    await checkCards(page);
    const findPracticeCard = async uid => {
      await click(page.getByRole('button', { name: 'Find card' }));
      assert.equal(await page.evaluate(() => document.activeElement.dataset.card), uid);
      const card = await page.locator('.lesson-next').evaluate(el => {
        const r = el.getBoundingClientRect();
        const mark = el.querySelector('.next-label').getBoundingClientRect();
        return { x: r.x, y: mark.top, right: r.right, bottom: r.bottom,
          hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
      });
      assert.ok(card.hit && card.y >= 0 && card.bottom <= 844 && card.x >= 0 && card.right <= width,
        JSON.stringify(card));
      assert.equal(await page.locator('#confirmMove').count(), 0);
    };
    await findPracticeCard('a:posted#0');
    await suggested('#hand [data-card="a:posted#0"]');
    await page.keyboard.press('s');
    assert.equal(await page.locator('#hand .card').count(), 5);
    if (width === 1280) await page.keyboard.press('2');
    else await click(page.locator('#hand [data-card="a:posted#0"]'));
    await suggested('#line [data-card="n:duke"]');
    await findPracticeCard('n:duke');
    await suggested('#line [data-card="n:duke"]');
    await page.keyboard.press('/');
    await page.fill('#guideSearch', 'posted');
    assert.match(await page.innerText('#guideList'), /Posted Through It/);
    await page.keyboard.press('Escape');
    await suggested('#line [data-card="n:duke"]');
    assert.equal(await page.locator('#confirmMove').count(), 0);
    await click(page.locator('#line [data-card="n:regent"]'));
    assert.equal(await page.locator('#confirmMove').count(), 0);
    await click(page.locator('#line [data-card="n:duke"]'));
    await suggested('#controls .primary');
    assert.equal(await page.locator('.lesson-next').evaluate(b => b.lastChild.textContent), '2');
    await click(page.getByRole('button', { name: '1', exact: true }));
    assert.equal(await page.locator('#confirmMove').count(), 0);
    await click(page.getByRole('button', { name: '2', exact: true }));
    await suggested('#confirmMove');
    assert.equal(await page.locator('.review-lead img').getAttribute('src'),
      await page.locator('#line [data-card="n:duke"] img').getAttribute('src'));
    assert.match(await page.locator('.review-detail').textContent(), /Larry Ellison from position 3 to the front/);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'confirmMove');
    await page.keyboard.press('1');
    assert.match(await page.locator('#controls').textContent(), /Posted Through It/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:martyr');
    await click(page.getByRole('button', { name: '2', exact: true }));
    await click(page.locator('#confirmMove'));
    assert.equal(await page.locator('#line .front').getAttribute('data-card'), 'n:duke');
    await suggested('#controls .primary');
    await assertFront(page);
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.getByRole('button', { name: 'Skip Action (S)' }).waitFor();
    assert.equal(await page.locator('#hand .card').count(), 5);
    await suggested('#controls .ghost');
    assert.match(await page.innerText('#coachCue'), /Save a trick/);
    const mini = page.locator('.player-chip.you .mini').first();
    assert.equal(await mini.locator('.cname').isVisible(), true);
    assert.equal(await mini.locator('.cname').textContent(), 'Larry Ellison');
    await checkCards(page);
    await click(page.getByRole('button', { name: 'Skip Action (S)' }));
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.getByRole('button', { name: 'Skip Action (S)' }).waitFor();
    await click(page.getByRole('button', { name: 'Skip Action (S)' }));
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    assert.match(await page.locator('#consequence').textContent(), /Peter Thiel.*Private Security.*\+3/);
    assert.deepEqual(await page.locator('.review-points').allTextContents(), ['+2', '+1']);
    assert.equal(await page.locator('.review-card img').count(), 2);
    assert.match(await page.locator('.review-score').innerText(), /7 to 10 \(\+3\)/);
    assert.equal(await page.locator('#controls').evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.top >= -1 && r.bottom <= innerHeight + 1;
    }), true, 'the entire forecast and both choices are within reach');
    await click(page.locator('#confirmMove'));
    await page.getByRole('dialog', { name: 'Day 1 results' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByText('Practice complete.', { exact: false }).waitFor();
    assert.equal(await page.locator('#coach .primary:focus').getAttribute('aria-describedby'), 'coachCue');
    assert.doesNotMatch(await page.innerText('#srLive'), /Practice complete/);
    assert.match(await page.innerText('#coachCue'), /10 points/);
    assert.deepEqual(await page.locator('.practice-pile img').evaluateAll(imgs => imgs.map(i => i.alt)),
      ['Larry Ellison', 'Mark Zuckerberg', 'Peter Thiel', 'Private Security']);
    assert.equal(await page.locator('.lesson-next').count(), 0);
    await click(page.getByRole('button', { name: 'Keep playing' }));
    assert.equal(await page.locator('#coach').isVisible(), false);
    assert.equal(await page.locator('#coachCue').count(), 0);
    await click(page.locator('#homeBtn'));
    await click(page.locator('#leaveConfirm'));
    await click(page.locator('#tutorialBtn'));
    await click(page.getByRole('button', { name: 'Skip tutorial' }));
    assert.equal(await page.locator('#coach').isVisible(), false);
    assert.ok(await page.locator('#line .card').count() >= 12);

    await click(page.locator('#homeBtn'));
    await click(page.locator('#leaveConfirm'));
    await click(page.locator('#passMode'));
    await page.locator('#localNames').fill('Second Seat');
    await click(page.getByRole('button', { name: 'Play on this device' }));
    await page.locator('#revealSeat').waitFor();
    assert.equal(await page.locator('#hand .card').count(), 0);
    await click(page.locator('#revealSeat'));
    await page.locator('#hand .card').first().waitFor();
    await page.locator('#hand .card').first().press('i');
    await page.getByRole('dialog').waitFor();
    assert.ok(await page.locator('#modalTitle').textContent());
    await click(page.locator('#inspectNav .next'));
    assert.ok(await page.innerText('#readStatus'));
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.locator('#revealSeat').waitFor();
    assert.ok(await page.isHidden('#quickHand'));
    assert.equal(await page.locator('#hand .card').count(), 0);
    assert.equal(await page.locator('#log li').count(), 0);
    assert.equal(await page.locator('#modalTitle').textContent(), '');
    assert.equal(await page.locator('#modalBody').textContent(), '');
    await click(page.locator('#revealSeat'));
    await page.waitForTimeout(610);
    await page.keyboard.press('a');
    await page.locator('#trickIndex li').first().waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.locator('#revealSeat').waitFor();
    assert.equal(await page.locator('#trickIndex, #hand .card, #seatNav button').count(), 0);
    assert.equal(await page.locator('.fresh-tag').count(), 0);
    assert.equal(await page.locator('#handCue').textContent(), '');
    assert.equal(await page.locator('#modalBody').textContent(), '');
    await page.keyboard.press('a');
    assert.equal(await page.getByRole('dialog').count(), 0);
    await click(page.locator('#revealSeat'));
    await page.waitForTimeout(610);
    const seatLabel = await page.locator('.player-chip.you .p-name').textContent();
    await click(page.locator('#controls button', { hasText: 'Depose' }));
    await click(page.locator('#confirmMove'));
    await page.locator('#revealSeat').waitFor();
    assert.equal(await page.locator('#hand .card').count(), 0);
    assert.equal(await page.locator('#handoffSummary li').count(), 3);
    const publicFront = await page.locator('.pass-front img').getAttribute('src');
    await click(page.locator('#revealSeat'));
    assert.equal(await page.locator('#line .front img').getAttribute('src'), publicFront);
    assert.equal(await page.locator('#handoffSummary *').count(), 0);
    assert.notEqual(await page.locator('.player-chip.you .p-name').textContent(), seatLabel);
    await page.keyboard.press('h');
    await page.getByRole('dialog', { name: 'How to play' }).waitFor();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Action glossary');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'modalClose');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    await click(page.locator('#homeBtn'));
    await click(page.locator('#leaveConfirm'));

    await page.locator('#nameInput').fill('Host Player');
    await click(page.locator('#onlineMode'));
    await click(page.locator('#createBtn'));
    await page.locator('#roomCode').waitFor();
    const code = await page.locator('#roomCode').textContent();
    const guest = await context.newPage();
    await guest.goto(url);
    await guest.locator('#nameInput').fill('Guest Player');
    await click(guest.locator('#onlineMode'));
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
    await guest.locator('#helpBtn').click();
    await guest.locator('#replayTutorial').click();
    await guest.locator('#line .front').waitFor();
    await guest.getByRole('button', { name: 'Return to room' }).click();
    await guest.locator('#hand .card').first().waitFor();
    assert.deepEqual(await handIds(guest), guestHand);
    await guest.close();
    // Use an ordinary seeded deal. The actual engine, manifest and images
    // are all loaded from the server, with no interception.
    const interrupt = await context.newPage();
    interrupt.setDefaultTimeout(6500);
    interrupt.on('pageerror', e => errors.push(e.message));
    await interrupt.clock.setFixedTime(new Date(159));
    await interrupt.goto(url);
    await interrupt.locator('#nameInput').fill('Opening Seat');
    await click(interrupt.locator('#passMode'));
    await interrupt.locator('#localNames').fill('Interrupt Seat');
    await click(interrupt.getByRole('button', { name: 'Play on this device' }));
    await interrupt.locator('#revealSeat').waitFor();
    assert.equal(await interrupt.evaluate(() => document.activeElement.id), 'revealSeat');
    await interrupt.keyboard.press('Enter');
    await interrupt.locator('#hand [data-card="a:moderators#0"]').waitFor();
    await interrupt.waitForTimeout(610);
    const frontId = () => interrupt.locator('#line .front').getAttribute('data-card');
    assert.equal(await frontId(), 'n:guard');
    await interrupt.keyboard.press('4');
    assert.equal(await interrupt.evaluate(() => document.activeElement.dataset.card), 'n:guard');
    await interrupt.keyboard.press('Space');
    await interrupt.keyboard.press('ArrowLeft');
    assert.equal(await interrupt.evaluate(() => document.activeElement.dataset.card), 'n:guard');
    await interrupt.keyboard.press('Space');
    assert.equal(await frontId(), 'n:sheriff');
    const review = interrupt.getByRole('button', { name: 'Review order' });
    await click(review);
    assert.match(await interrupt.locator('#consequence').textContent(), /Joe Arpaio, Private Security/);
    assert.deepEqual(await interrupt.locator('.review-order b').allTextContents(), ['Front', '2', '3', '4']);
    const order = await interrupt.locator('.review-order img').evaluateAll(imgs => imgs.map(i => i.x));
    assert.ok(order.every((x, i) => !i || x < order[i - 1]), 'the front stays on the right');
    await interrupt.keyboard.press('Escape');
    await interrupt.keyboard.press('Escape');
    assert.equal(await frontId(), 'n:guard');
    assert.equal(await interrupt.locator('.order-slot').count(), 0);
    assert.equal(await interrupt.evaluate(() => document.activeElement.dataset.card), 'a:moderators#0');
    await interrupt.keyboard.press('4');
    assert.equal(await interrupt.locator('#hand [data-position], #handCue span').count(), 0);
    const places = interrupt.locator('#orderStrip button');
    assert.deepEqual(await places.evaluateAll(list => list.map(b => b.dataset.place)), ['4', '3', '2', '1']);
    assert.ok(await places.evaluateAll(list => list.every(b => {
      const rect = b.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.width >= 44 && rect.height >= 44;
    })));
    const slot = n => interrupt.locator(`#orderStrip [data-place="${n}"]`);
    await click(slot(4));
    assert.equal(await slot(4).getAttribute('aria-pressed'), 'true');
    assert.ok(await review.isDisabled());
    const last = await interrupt.locator('#line .targetable').first().getAttribute('data-card');
    await interrupt.keyboard.press('1');
    assert.equal(await frontId(), last);
    assert.ok(await slot(1).evaluate(el => el === document.activeElement));
    assert.ok(await review.isEnabled());
    await interrupt.keyboard.press('1');
    await interrupt.keyboard.press('ArrowLeft');
    assert.ok(await slot(2).evaluate(el => el === document.activeElement));
    await click(slot(4));
    assert.equal(await frontId(), 'n:guard');
    assert.equal(await interrupt.locator('#confirmMove').count(), 0);
    assert.equal(await interrupt.locator('#hand .selected').getAttribute('data-card'), 'a:moderators#0');
    await click(interrupt.locator('#line .front'));
    await click(interrupt.locator('#line [data-card="n:sheriff"]'));
    await click(review);
    await interrupt.keyboard.press('Enter');
    await interrupt.getByRole('heading', { name: 'Pass the device to Interrupt Seat' }).waitFor();
    assert.doesNotMatch(await interrupt.locator('#handoffSummary').innerText(), /Algorithm Update|interrupt/i);
    assert.match(await interrupt.locator('.pass-front').innerText(), /Joe Arpaio/);
    assert.equal(await interrupt.evaluate(() => document.activeElement.id), 'revealSeat');
    assert.equal(await interrupt.locator('#hand .card, #line .card, #choice button').count(), 0);
    await click(interrupt.locator('#revealSeat'));
    await interrupt.getByRole('button', { name: 'Pass interrupt' }).waitFor();
    await interrupt.waitForTimeout(610);
    await click(interrupt.getByRole('button', { name: 'Pass interrupt' }));
    await interrupt.keyboard.press('Escape');
    assert.match(await interrupt.evaluate(() => document.activeElement.textContent), /Pass interrupt/);
    await interrupt.keyboard.press('Enter');
    await click(interrupt.locator('#confirmMove'));
    await interrupt.getByRole('heading', { name: 'Pass the device to Opening Seat' }).waitFor();
    assert.equal(await interrupt.locator('#hand .card').count(), 0);
    await click(interrupt.locator('#revealSeat'));
    await interrupt.locator('#controls button', { hasText: 'Depose' }).waitFor();
    assert.equal(await frontId(), 'n:sheriff');
    await interrupt.close();

    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${width}×844: guided day, cancel/confirm, collection/draw, local privacy, private interrupt/pass/resume, modal keyboard and two-client online refresh passed`);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

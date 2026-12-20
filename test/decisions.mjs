// Replay ordinary local deals by fixing just the opening timestamp.
// Keyboard, mouse and touch input all go through the actual application.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  for (const width of [1280, 390]) {
    const touch = width === 390;
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: touch, isMobile: touch });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7000);
    const loc = s => page.locator(s).first();
    const click = async s => touch ? loc(s).tap() : loc(s).click();
    const key = k => page.keyboard.press(k);
    const focus = () => page.evaluate(() => document.activeElement.dataset.card || document.activeElement.id);
    const confirm = () => click('#confirmMove');
    const cancel = () => key('Escape');
    const step = () => page.locator('#turnSteps [aria-current=step]').textContent();
    const consequence = async re => assert.match(await loc('#consequence').textContent(), re);
    const reveal = async () => {
      await loc('#handoff').waitFor();
      assert.equal(await page.locator('#hand .card, #line .card, #modalBody *, #choice button, #controls button').count(), 0);
      await click('#revealSeat');
      await page.waitForTimeout(620);
    };
    async function start(seed, shared = false) {
      await page.clock.setFixedTime(new Date(seed));
      await page.goto(url);
      await page.locator('#nameInput').fill('Ada');
      if (shared) {
        await click('#passMode');
        await loc('#localNames').fill('Bo');
        await click('#localSetup [type=submit]');
        await reveal();
      } else {
        await loc('#botCount').selectOption('1');
        await click('#soloBtn');
      }
      await loc('#hand .card').waitFor();
    }

    await start(72);
    const names = () => page.locator('#hand .cname').allTextContents();
    const dealt = await names();
    assert.deepEqual(await page.locator('#hand .locked').allTextContents(), ['No rival pile', 'Discard empty']);
    await click('#handIndex');
    assert.deepEqual(await page.locator('#trickIndex strong').allTextContents(), dealt);
    assert.match(await loc('#trickIndex').innerText(), /No rival has a figure.*discard is empty/is);
    assert.equal(await page.locator('#trickIndex button').count(), 3);
    const filter = '#trickFilters [data-show="playable"]';
    const top = (await loc(filter).boundingBox()).y;
    await click(filter);
    assert.equal((await loc(filter).boundingBox()).y, top);
    assert.deepEqual(await page.locator('#trickIndex .trick-key').allTextContents(), ['3', '4', '5']);
    await loc('#trickIndex button').focus();
    await key('End');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.pick), 'a:crash#0');
    await key('ArrowUp');
    await key('Enter');
    assert.equal(await loc('#hand .selected').getAttribute('data-card'), 'a:ipo#0');
    assert.equal(await page.locator('#confirmMove').count(), 0);
    await key('a');
    assert.equal(await loc('#trickIndex [aria-current]').getAttribute('data-pick'), 'a:ipo#0');
    await cancel();
    assert.equal(await loc('#hand .selected').getAttribute('data-card'), 'a:ipo#0');
    await key('a');
    await click('#trickIndex [data-pick="a:embargoed#0"]');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('target-player')), true);
    await key('Enter');
    await key('a');
    assert.equal(await page.locator('#trickIndex').count(), 0);
    await cancel();
    await cancel();
    assert.deepEqual(await names(), dealt);
    assert.equal(await page.locator('#hand .selected').count(), 0);

    await start(10);
    await key('1');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('target-player')), true);
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter'); // repeat must never activate Confirm
    await page.keyboard.up('Enter');
    await consequence(/Swap your 4 remaining cards for .*5 cards/);
    await key('Enter');
    assert.equal(await page.locator('#hand [data-card="a:crash#0"]').count(), 1);
    await start(10);
    await key('1');
    await key('Enter');
    await cancel();
    await cancel();
    assert.equal(await focus(), 'a:databroker#0');
    assert.equal(await page.locator('#hand .card').count(), 5);
    await key('i');
    await page.getByRole('dialog', { name: 'Data Broker Deal' }).waitFor();
    assert.equal(await focus(), 'modalClose');
    // Every control in the reader is reachable without leaving the dialog.
    for (const selector of ['#inspectNav .prev', '#inspectNav .next', '#inspectList', '#locateCard']) {
      await key('Tab');
      assert.equal(await page.locator(selector + ':focus').count(), 1, selector);
    }
    await key('Tab');
    assert.equal(await focus(), 'modalClose');
    await key('Shift+Tab');
    assert.equal(await focus(), 'locateCard');
    await cancel();
    assert.equal(await focus(), 'a:databroker#0');
    await key('ArrowRight');
    assert.equal(await focus(), 'a:jet#0');
    await key('l');
    await page.getByRole('dialog', { name: 'Proceedings log' }).waitFor();
    await cancel();
    await key(',');
    await page.getByRole('dialog', { name: 'Settings' }).waitFor();
    await cancel();
    assert.equal(await focus(), 'a:jet#0');

    // An unavailable card should explain this deal and this step.
    for (const [seed, action, reason] of [
      [77, 'subscriptions', /Jeff Bezos.*not in the line/],
      [219, 'margin', /no red.*Finance/i],
      [7, 'security-front', /no Private Security/i],
      [215573, 'subscriptions', /Erik Prince.*Jeff Bezos.*already at the front/],
    ]) {
      await start(seed);
      const card = `#hand [data-card="a:${action}#0"]`;
      assert.match(await loc(card).getAttribute('aria-description'), reason);
      await click(card);
      const hint = await loc('#toast').textContent();
      assert.match(hint, reason);
      if (seed !== 215573) assert.doesNotMatch(hint, /Spy|Erik Prince/);
      assert.equal(await page.locator('#hand .card').count(), 5);
    }

    await start(3);
    await click('#hand [data-card="a:ipo#0"]');
    await click('#controls .primary');
    await confirm();
    await click('#hand [data-card="a:algorithm#0"]');
    assert.match(await loc('#toast').textContent(), /finish.*decision/i);
    assert.doesNotMatch(await loc('#toast').textContent(), /Embargoed|Depose/);
    assert.equal(await page.locator('#choice .card').count(), 3);

    await start(42);
    const whistle = '#line [data-card="n:tragic"]';
    assert.equal(await loc(whistle + ' .pts').textContent(), '-1');
    await key('5');
    await key('Enter');
    await consequence(/Numb Public/);
    await confirm();
    assert.equal(await loc(whistle + ' .pts').textContent(), '1');
    assert.equal(await loc(whistle + ' .valuation').textContent(), '+1 now');
    assert.match(await loc(whistle).getAttribute('aria-label'), /For Ada, 1 point.*Numb Public/);
    await click(whistle);
    await page.getByRole('dialog', { name: 'The Whistleblower' }).waitFor();
    assert.match(await loc('#modalBody').innerText(), /Numb Public/);
    await cancel();

    // The pair shares a similar prop. Its two printed names should be
    // visible in the pile without opening each card.
    await start(554, true);
    for (let i = 0; i < 3; i++) {
      await click('#controls .primary');
      if (i === 2) await consequence(/Larry Page.*\+6/);
      await confirm();
      await reveal();
    }
    const pair = page.locator('[data-seat="0"] .mini');
    assert.deepEqual(await pair.locator('.cname').allTextContents(), ['Sergey Brin', 'Larry Page']);
    assert.deepEqual(await pair.locator('.pts').allTextContents(), ['4', '4']);
    assert.ok(await pair.evaluateAll(cards => cards.every(card => {
      const text = card.querySelector('.cname');
      const frame = card.getBoundingClientRect();
      const name = text.getBoundingClientRect();
      return name.height > 0 && name.left >= frame.left && name.right <= frame.right &&
        name.bottom <= frame.bottom && text.scrollWidth <= text.clientWidth + 1;
    })));
    await click('[data-seat="0"] .scoreBtn');
    assert.match(await loc('#modalBody').innerText(), /Ada.*8 points/);
    assert.equal(await page.locator('.score-entry img').count(), 2);
    assert.match(await loc('.score-entry').textContent(), /Sergey Brin & Larry Page.*Pair bonus.*\+2.*\+8/s);
    await key('ArrowRight');
    assert.match(await loc('.score-heading').innerText(), /Bo/);
    await click('.score-pages .prev');
    assert.match(await loc('.score-heading').innerText(), /Ada/);
    await cancel();
    assert.ok(await loc('[data-seat="0"] .scoreBtn').evaluate(el => el === document.activeElement));

    await start(64);
    await click('#controls .primary');
    await consequence(/Sam Altman.*End the day/);
    await cancel();
    assert.equal(await loc('#line .front').getAttribute('data-card'), 'n:robespierre');

    await start(1107);
    await key('4');
    await key('Enter');
    await consequence(/Hand the front to .*Peter Thiel.*Private Security.*\+3/);
    assert.equal(await page.locator('.review-after').count(), 0);
    assert.deepEqual(await page.locator('.review-card strong').allTextContents(), ['Peter Thiel', 'Private Security']);
    await cancel();
    await cancel();
    assert.equal(await loc('#line .front').getAttribute('data-card'), 'n:fast');
    assert.equal(await page.locator('#players .mini').count(), 0);

    await start(23);
    await key('3');
    await key('Enter');
    await confirm();
    const first = await focus();
    assert.match(first, /^a:/);
    await key('ArrowRight');
    assert.notEqual(await focus(), first);
    await key('Enter');
    await consequence(/Remove/);
    await cancel();
    assert.equal(await page.locator('#choice .card').count(), 5);
    assert.equal(await step(), 'Action');
    const other = await focus();
    await key('5');
    await click('#settingsBtn');
    await click('#largeCards');
    await click('#modalClose');
    await page.setViewportSize({ width: 350, height: 750 });
    const selected = loc('#choice .selected');
    await page.waitForFunction(() => {
      const row = document.querySelector('#choice .pile-row').getBoundingClientRect();
      const target = document.querySelector('#choice .selected').getBoundingClientRect();
      return target.left >= row.left - 1 && target.right <= row.right + 1;
    });
    assert.equal(await selected.locator('.choice-key').innerText(), 'Selected');
    await page.setViewportSize({ width, height: 844 });
    await click('#settingsBtn');
    await click('#largeCards');
    await click('#modalClose');
    await cancel();
    await key('2');
    assert.equal(await loc('#choice .selected').getAttribute('data-card'), other);
    await cancel();
    assert.equal(await focus(), other);
    assert.equal(await page.locator('#choice .selected').count(), 0);
    await key('Enter');
    await confirm();
    assert.equal(await page.locator('#choice .card').count(), 4);
    await key('Enter');
    await confirm();
    assert.equal(await loc('#choice').isVisible(), false);

    await start(2508);
    await key('3');
    await key('Enter');
    await confirm();
    assert.equal(await page.locator('#choice .portrait').count(), 3);
    assert.equal(await step(), 'Action');
    assert.deepEqual(await page.locator('#choice .pts').allTextContents(), ['-1', '2', '1']);
    assert.deepEqual(await page.locator('#choice .valuation').allTextContents(), ['-1 now', '+2 now', '+1 now']);
    assert.match(await loc('#choice [data-card="n:guard5"]').getAttribute('aria-label'), /For Ada, 1 point/);
    const arrivals = page.locator('#choice .card');
    assert.deepEqual(await arrivals.evaluateAll(cards => cards.map(c => c.getAttribute('aria-keyshortcuts'))), ['1', '2', '3']);
    await key('9');
    assert.equal(await page.locator('#confirmMove').count(), 0);
    await key('3');
    await consequence(/discard the other arrivals/);
    const guard = await arrivals.last().getAttribute('data-card');
    assert.equal(await loc('#choice .selected').getAttribute('data-card'), guard);
    await cancel();
    assert.equal(await focus(), guard);
    await key('ArrowLeft');
    await key('ArrowLeft');
    await key('i');
    await page.getByRole('dialog', { name: 'The Whistleblower' }).waitFor();
    assert.match(await loc('#modalBody').innerText(), /For Ada, -1 point/);
    await cancel();
    await key('Enter');
    await consequence(/discard the other arrivals/);
    assert.equal(await loc('.review-lead img').getAttribute('src'),
      await loc('#choice .portrait').getAttribute('src'));
    await cancel();
    assert.equal(await page.locator('#choice .portrait').count(), 3);
    await key('Enter');
    await confirm();
    // In this deal the bot gets a private reply after the IPO pick.
    // The arrivals disappear immediately, the bot can take its time.
    assert.equal(await page.locator('#choice .portrait').count(), 0);
    await loc('#choice').waitFor({ state: 'hidden' });
    assert.equal(await loc(whistle + ' .pts').textContent(), '-1');
    await loc('#controls .primary').waitFor();
    assert.equal(await step(), 'Depose');

    await start(2021);
    await key('4');
    await key('Enter');
    await confirm();
    const mascot = '#line [data-card="n:clown"]';
    assert.equal(await loc(mascot + ' .pts.neg').textContent(), '-2');
    assert.equal(await loc(mascot + ' .valuation').textContent(), 'Pass on');
    assert.match(await loc(mascot).getAttribute('aria-label'), /collector scores zero/);
    assert.doesNotMatch(await loc(mascot).getAttribute('aria-label'), /Numb Public/);
    await click('#controls .primary');
    await consequence(/Mascot.*rival.*Ada goes from 0 to 0/);
    await confirm();
    assert.equal(await loc('.you .p-score').textContent(), '0');
    assert.equal(await page.locator('.you [data-card="n:clown"]').count(), 0);
    assert.doesNotMatch(await loc('#choice').textContent(), /−2/);
    assert.equal(await step(), 'Depose');
    assert.match(await loc('.target-player').textContent(), /-2/);
    await key('Enter');
    await consequence(/0 to -2.*Ada stays at 0/);
    await cancel();

    await start(794, true);
    await key('3');
    await key('Enter');
    await consequence(/Bo.*Evicted Tenant.*Discard an Action/);
    await confirm();
    await reveal();
    assert.match(await loc('.player-chip.you .p-name').textContent(), /Bo/);
    assert.match(await focus(), /^a:/);
    await key('Enter');
    await consequence(/Discard .* from your hand/);
    await cancel();
    await key('a');
    assert.match(await loc('#handNote').textContent(), /discard/);
    assert.equal(await page.locator('#trickIndex [data-pick]').count(), 5);
    assert.equal(await loc('#trickFilters').isVisible(), false);
    await click('#trickIndex button');
    await consequence(/Discard .* from your hand/);
    await cancel();
    assert.equal(await page.locator('#hand .card').count(), 5);
    await key('Enter');
    await confirm();
    await reveal();
    assert.match(await loc('.player-chip.you .p-name').textContent(), /Ada/);
    await loc('#controls .primary').waitFor();

    await start(4871, true);
    await key('2');
    await key('Enter');
    await consequence(/Bo.*Mascot.*rival/);
    await confirm();
    await reveal();
    await key('Enter');
    await consequence(/Mascot to Ada.*-2/);
    await cancel();
    await key('Enter');
    await confirm();
    await reveal();
    assert.equal(await loc('.player-chip.you .p-score').textContent(), '-2');

    await start(718, true);
    await key('3');
    await key('ArrowRight');
    await key('Enter');
    await confirm();
    await loc('#controls .primary').waitFor();
    assert.equal(await loc('#handoff').isVisible(), false);
    assert.match(await loc('#hintSub').textContent(), /Locked Replies/);
    await click('#hand [data-card="a:trending#0"]');
    assert.match(await loc('#toast').textContent(), /spent.*Depose/);
    await click('#controls .primary');
    await confirm();
    await reveal();
    await click('#hand [data-card="a:algorithm#0"]');
    assert.match(await loc('#toast').textContent(), /Locked Replies/);
    assert.equal(await loc('#hand [data-card="a:algorithm#0"] .locked').textContent(), 'Locked Replies');
    assert.equal(await page.locator('#confirmMove').count(), 0);

    // Use a real discard pile, including a card whose effect matches
    // the search even though the trick's name doesn't.
    await start(670);
    await click('#settingsBtn');
    await loc('#botPace').selectOption('manual');
    await click('#modalClose');
    for (const step of 'tnntnntnntnnnntnn') {
      if (step === 'n') await click('#botNext');
      else { await click('#controls .primary'); await confirm(); }
    }
    const original = await names();
    await click('#lineMeta');
    const discarded = await page.locator('#discardList strong').allTextContents();
    assert.equal(discarded.length, 7);
    assert.equal(await page.locator('#discardList button').count(), 0);
    await click('#modalClose');
    await click('#hand [data-card="a:leaked#0"]');
    assert.deepEqual(await page.locator('#choice .cname').allTextContents(), discarded);
    assert.equal(await focus(), 'a:accounting#0');
    assert.equal(await page.locator('#hand [data-position]').count(), 0);
    await key('7');
    await consequence(/Lost the Congregation.*hand/);
    // Widening the table can reset the row. The chosen card must be back
    // in view at resize, even if no separate row observation has fired.
    assert.ok(await loc('#choice .selected').evaluate(card => {
      const row = card.parentElement;
      row.scrollLeft = 0;
      window.dispatchEvent(new Event('resize'));
      const face = card.getBoundingClientRect();
      const edge = row.getBoundingClientRect();
      return face.left >= edge.left - 1 && face.right <= edge.right + 1;
    }));
    await click('#controls .ghost');
    assert.equal(await focus(), 'a:congregation-lost#0');
    await click('#allDiscards');
    await loc('#discardSearch').fill('no such trick');
    assert.match(await loc('#discardEmpty').innerText(), /No tricks/);
    await click('#clearDiscard');
    assert.equal(await page.locator('#discardList button').count(), 7);
    await loc('#discardSearch').fill('forward');
    assert.deepEqual(await page.locator('#discardList .guide-meta').allTextContents(), ['Forward', 'Forward', 'Forward']);
    await loc('#discardSearch').fill('figure exactly');
    assert.deepEqual(await page.locator('#discardList .trick-key').allTextContents(), ['5', '6']);
    await key('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.discard), 'a:viral#0');
    if (touch) await click('#discardList button');
    else await key('Enter');
    await consequence(/Viral Thread.*hand/);
    assert.deepEqual(await names(), original);
    await confirm();
    assert.deepEqual(await names(), [...original.filter(name => name !== 'Leaked from the Archive'), 'Viral Thread']);
    assert.ok(await loc('#choice').isHidden());
    await click('#lineMeta');
    assert.deepEqual(await page.locator('#discardList strong').allTextContents(),
      ['Leaked from the Archive', ...discarded.filter(name => name !== 'Viral Thread')]);
    await click('#modalClose');
    assert.deepEqual(errors, []);
    console.log(width, 'hands, set prices, day-end warning, gift chains, private choices, discard pile, lock and keyboard passed');
    await page.close();
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

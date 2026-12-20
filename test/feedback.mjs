// Real Chromium input, Web Audio and disposable tables. No external assets.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server/server.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer({ gameSeed: () => 40 }).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const errors = [];
let browser;

// Observe actual scheduled buffers and measure samples after the volume gain.
// Chromium may mute its physical output in headless mode.
function monitorAudio() {
  window.heard = [];
  window.peak = 0;
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    heard.push(Math.round(this.buffer.duration * 1000));
    return start.apply(this, args);
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...args) {
    if (this instanceof GainNode && target === this.context.destination) {
      const meter = this.context.createAnalyser();
      connect.call(this, meter);
      const data = new Float32Array(meter.fftSize);
      function sample() {
        meter.getFloatTimeDomainData(data);
        peak = Math.max(peak, ...data);
        if (!peak) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }
    return connect.call(this, target, ...args);
  };
}

async function table(width, setup = monitorAudio) {
  const touch = width === 390;
  const p = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: touch, isMobile: touch });
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await p.addInitScript(setup);
  await p.goto(url);
  await p.locator('#showcase .card').first().waitFor();
  return p;
}

async function shot(page, label) {
  if (process.env.GR_SCREEN_DIR) await page.screenshot({ path: process.env.GR_SCREEN_DIR + '/' + label + '.png' });
}
async function tip(page, selector, pattern) {
  const owner = page.locator(selector).first();
  await owner.hover();
  const popup = page.getByRole('tooltip');
  await popup.waitFor();
  assert.match(await popup.innerText(), pattern);
  assert.match(await owner.getAttribute('aria-describedby'), /\btableTip\b/);
  assert.ok(await popup.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  }), 'tip fits viewport');
}
async function longPress(page, selector) {
  const item = page.locator(selector).first();
  await item.scrollIntoViewIfNeeded();
  const r = await item.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
    { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) },
  ] });
  await page.waitForTimeout(680);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function desktop() {
  const p = await table(1440);
  const click = selector => p.locator(selector).first().click();
  const key = k => p.keyboard.press(k);
  const heard = () => p.evaluate(() => heard);
  const popup = p.locator('#tableTip');
  await tip(p, '#showcase .card', /Elon Musk/);
  await popup.hover();
  await p.waitForTimeout(230);
  assert.equal(await popup.isVisible(), true);
  await key('Escape');
  assert.equal(await popup.innerText(), '');
  assert.deepEqual(await heard(), []);
  await p.locator('#nameInput').pressSequentially('Emma');
  assert.equal(await p.locator('#nameInput').inputValue(), 'Emma');
  assert.equal(await p.locator('#soundBtn').getAttribute('aria-pressed'), 'true');
  await click('#tutorialBtn');
  await p.waitForFunction(() => peak > .005);
  assert.deepEqual(await heard(), [320]);
  await tip(p, '#line .front', /Emma · 0 → -1/);
  assert.match(await popup.innerText(), /If deposed now/);
  await shot(p, 'feedback-front');
  await key('Escape');
  assert.equal(await p.locator('#coach').isVisible(), true, 'Escape dismisses the tip, keeping the lesson');
  await tip(p, '#controls .ghost', /Posted Through It/);
  await tip(p, '#controls .primary', /Posted Through It.*0 → -1/s);
  await tip(p, '#hand button:first-child', /Posted Through It/);
  await tip(p, '#hand .lesson-next', /Move a figure forward/);
  await key('Escape');
  assert.equal(await p.locator('#hand .lesson-next').getAttribute('aria-describedby'), 'coachCue');
  await key('2');
  await p.getByRole('tooltip').waitFor();
  assert.match(await popup.innerText(), /Position 3 → 1.*Larry Ellison.*0 → 3/s);
  await shot(p, 'feedback-target');
  await key('Escape');
  await key('Enter');
  await tip(p, '#controls .primary', /Choose distance 2.*Position 3 → 2.*Gig Courier.*0 → -1/s);
  await tip(p, '#controls .lesson-next', /Position 3 → 1.*0 → 3/s);
  await click('#controls .lesson-next');
  assert.equal(await popup.isVisible(), false);
  await key('Escape');
  assert.deepEqual(await heard(), [320, 90, 90], 'no action on preview or cancel');
  await click('#controls .lesson-next');
  await click('#confirmMove');
  assert.equal((await heard()).at(-1), 180);
  await tip(p, '#controls .primary', /Larry Ellison.*0 → 3/s);
  await click('#controls .primary');
  assert.match(await p.locator('#consequence').innerText(), /Emma goes from 0 to 3/);
  await click('#confirmMove');
  await p.locator('#controls .ghost').waitFor();
  assert.deepEqual((await heard()).slice(-3), [240, 750, 320], 'normal cut, grey penalty and turn');
  await tip(p, '#controls .primary', /Choose Skip Action.*3 → 7/s);
  await tip(p, '.player-chip.you .scoreBtn', /Emma.*Larry Ellison.*\+3/s);
  await tip(p, '.player-chip.you .mini', /Emma’s pile.*\+3/s);
  await click('#settingsBtn');
  assert.equal(await popup.isVisible(), false);
  await shot(p, 'feedback-settings');
  await p.locator('#volume').press('End');
  await key('ArrowLeft');
  assert.equal(await p.locator('#volumeLabel').textContent(), '99%');
  await click('#sampleSound');
  assert.equal((await heard()).at(-1), 240);
  await key('m');
  assert.equal(await p.locator('#effects').isChecked(), false);
  assert.equal(await p.locator('#sampleSound').isDisabled(), true);
  await click('#showTips');
  await key('Escape');
  await p.reload();
  await click('#tutorialBtn');
  await p.locator('#line .front').hover();
  await p.waitForTimeout(500);
  assert.equal(await popup.isVisible(), false);
  assert.deepEqual(await heard(), []);
  await click('#soundBtn');
  await key(',');
  assert.equal(await p.locator('#volume').inputValue(), '99');
  await p.locator('#volume').press('Home');
  assert.equal(await p.locator('#volumeLabel').textContent(), '0%');
  assert.equal(await p.locator('#effects').isChecked(), false);
  await click('#effects');
  assert.equal(await p.locator('#volume').inputValue(), '99', 'unmute restores the last volume');
  await click('#showTips');
  await key('Escape');
  await click('#homeBtn');
  await p.clock.setFixedTime(new Date(77));
  await p.locator('#botCount').selectOption('1');
  await click('#soloBtn');
  await tip(p, '#hand [data-card="a:subscriptions#0"]', /Jeff Bezos is not in the line/);
  await shot(p, 'feedback-blocked');
  await click('#homeBtn');
  await click('#leaveConfirm');
  await p.clock.setFixedTime(new Date(159));
  await click('#passMode');
  await p.locator('#localNames').fill('Bo');
  await click('#localSetup [type=submit]');
  await click('#revealSeat');
  await tip(p, '#hand .card', /./);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.locator('#handoff').waitFor();
  assert.equal(await popup.textContent(), '');
  assert.equal(await p.locator('#hand button').count(), 0);
  console.log('Desktop, keyboard, sound, settings, move previews, blocked trick and private handoff passed. Measured peak', await p.evaluate(() => peak));
  await p.close();
}

async function scrollPastHint() {
  const p = await browser.newPage({ viewport: { width: 844, height: 390 } });
  p.on('pageerror', e => errors.push(e.message));
  const start = 2147483647 + 72;
  await p.clock.install({ time: new Date(start - 60000) });
  await p.goto(url);
  await p.clock.pauseAt(new Date(start));
  await p.selectOption('#botCount', '1');
  await p.click('#soloBtn');
  // Focus returns to the selected trick when a move is canceled. Allow
  // that automatic scroll, then test scrolling back to the line ourselves.
  for (const scroll of [false, true]) {
    await p.keyboard.press('3');
    await p.keyboard.press('Escape');
    await p.clock.runFor(32);
    assert.ok(await p.isVisible('#hand .card:focus'));
    if (scroll) await p.evaluate(() => window.scrollTo(0, 0));
    await p.clock.runFor(300);
    assert.equal(await p.isVisible('#tableTip'), !scroll);
    const description = await p.locator('#hand .card:focus').getAttribute('aria-describedby');
    assert.equal((description || '').includes('tableTip'), !scroll);
    if (!scroll) await p.keyboard.press('Escape');
  }
  await p.close();
}

async function touch() {
  const p = await table(390);
  const tap = selector => p.locator(selector).first().tap();
  await tap('#tutorialBtn');
  await p.waitForFunction(() => peak > .005);
  await longPress(p, '#line .front');
  assert.match(await p.locator('#modalBody').innerText(), /0 → -1/);
  assert.equal(await p.locator('#confirmMove').count(), 0);
  await shot(p, 'feedback-touch-card');
  await tap('#inspectNav .prev');
  await p.getByRole('dialog', { name: 'Mark Zuckerberg' }).waitFor();
  await tap('#locateCard');
  assert.equal(await p.locator('#line .located:focus').getAttribute('data-card'), 'n:regent');
  assert.equal(await p.locator('#confirmMove').count(), 0);
  await longPress(p, '#controls .primary');
  await p.getByRole('tooltip').waitFor();
  assert.match(await p.locator('#tableTip').innerText(), /Posted Through It.*0 → -1/s);
  assert.equal(await p.locator('#toast').isVisible(), false, 'holding a control must not activate it');
  await shot(p, 'feedback-touch-tip');
  await tap('#soundBtn');
  assert.equal(await p.locator('#tableTip').textContent(), '');
  assert.equal(await p.locator('#soundBtn').getAttribute('aria-pressed'), 'false');
  await tap('#settingsBtn');
  await tap('#effects');
  await shot(p, 'feedback-touch-settings');
  await tap('#modalClose');
  await longPress(p, '#hand .lesson-next');
  await p.getByRole('dialog', { name: 'Posted Through It' }).waitFor();
  await tap('#modalClose');
  assert.equal(await p.locator('#hand .selected').count(), 0);
  await tap('#handIndex');
  await tap('#trickIndex button');
  assert.equal(await p.locator('#hand .selected').count(), 1);
  await p.keyboard.press('Escape');
  await tap('#hand .lesson-next');
  await longPress(p, '#line .lesson-next');
  await tap('#inspectNav .next');
  await tap('#inspectNav .prev');
  assert.match(await p.locator('#modalBody').innerText(), /Position 3 → 1/);
  await tap('#modalClose');
  await tap('#line .lesson-next');
  await tap('#controls .lesson-next');
  const before = await p.evaluate(() => heard);
  await longPress(p, '#confirmMove');
  assert.match(await p.getByRole('tooltip').innerText(), /Confirm move.*Larry Ellison/s);
  assert.match(await p.locator('#confirmMove').getAttribute('aria-describedby'), /consequence coachCue tableTip/);
  await shot(p, 'feedback-touch-confirm');
  await tap('#settingsBtn');
  await tap('#showTips');
  await tap('#modalClose');
  await longPress(p, '#confirmMove');
  assert.equal(await p.locator('#tableTip').isVisible(), false);
  assert.equal(await p.locator('#confirmMove').getAttribute('aria-describedby'), 'consequence coachCue');
  assert.equal(await p.locator('#line .front').getAttribute('data-card'), 'n:martyr');
  assert.deepEqual(await p.evaluate(() => heard), before, 'long-press never commits, even with tips off');
  await tap('#confirmMove');
  assert.equal(await p.locator('#line .front').getAttribute('data-card'), 'n:duke');
  for (const width of [320, 360, 375, 390, 414, 768]) {
    await p.setViewportSize({ width, height: 844 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await p.locator('#soundBtn').evaluate(b => b.offsetHeight >= 44 && b.offsetWidth >= 44));
    if (width === 390) await shot(p, 'feedback-touch-board');
  }
  console.log('Touch, long presses without committing, sound, score and distance previews and 320–768px layouts passed');
  await p.close();
}

async function scoring() {
  const p = await table(1280);
  const click = selector => p.locator(selector).first().click();
  const key = k => p.keyboard.press(k);
  const confirmText = async pattern => assert.match((await p.locator('#consequence').innerText()).replace(/\s+/g, ' '), pattern);
  async function reveal() {
    await click('#revealSeat');
    await p.waitForTimeout(620);
  }
  async function deal(seed, shared = false) {
    await p.clock.setFixedTime(new Date(seed));
    await p.goto(url);
    await p.fill('#nameInput', 'Ada');
    if (shared) {
      await click('#passMode');
      await p.fill('#localNames', 'Bo');
      await click('#localSetup [type=submit]');
      await reveal();
    } else {
      await p.locator('#botCount').selectOption('1');
      await click('#soloBtn');
    }
  }

  await deal(10);
  await key('1');
  await tip(p, '.target-player', /Give 4 cards and receive 5/);
  await click('.target-player');
  await confirmText(/Swap your 4 remaining cards for .*5 cards/);

  await deal(42);
  const whistle = '#line [data-card="n:tragic"]';
  await tip(p, whistle, /The Whistleblower.*For Ada · -1/s);
  await key('5');
  await key('Enter');
  await click('#confirmMove');
  await tip(p, whistle, /Numb Public.*For Ada · \+1/s);
  await tip(p, '.faceups .badge', /Numb Public.*Stays in play/s);

  await deal(2021);
  await key('4');
  await key('Enter');
  await click('#confirmMove');
  await tip(p, '#line .front', /Pass on the Mascot.*Ada · 0 → 0/s);
  await click('#controls .primary');
  await click('#confirmMove');
  await tip(p, '.target-player', /goes from 0 to -2/);
  await click('.target-player');
  await confirmText(/0 to -2.*Ada stays at 0/);

  await deal(794, true);
  await key('3');
  await tip(p, '.target-player', /Evicted Tenant.*Bo · 0 → -1/s);
  await click('.target-player');
  await confirmText(/Bo.*Evicted Tenant.*Bo goes from 0 to -1/);

  for (const seed of [123, 554]) {
    await deal(seed, true);
    for (let i = 0; i < 2; i++) {
      await click('#controls .primary');
      await click('#confirmMove');
      await reveal();
    }
    const security = seed === 123;
    await tip(p, '#line .front', security ? /Security set · 2 × 2 = 4.*Ada · 1 → 4 \(\+3\)/s
      : /Larry Page.*Ada · 2 → 8 \(\+6\)/s);
    if (security) await shot(p, 'feedback-set');
    await click('#controls .primary');
    await confirmText(security ? /Security set · 2 × 2 = 4 points/ : /Pair complete.*4 each/);
    await confirmText(security ? /Ada goes from 1 to 4 \(\+3\)/ : /Ada goes from 2 to 8 \(\+6\)/);
  }
  await p.close();
  console.log('Swap, Numb Public, Mascot, After You, Security and pair previews passed');
}

async function online() {
  const host = await table(1280);
  const guest = await table(390);
  await host.fill('#nameInput', 'Ada');
  await host.click('#onlineMode');
  await host.click('#createBtn');
  await host.locator('#roomCode').waitFor();
  const code = await host.locator('#roomCode').textContent();
  await guest.fill('#nameInput', 'Bo');
  await guest.tap('#onlineMode');
  await guest.fill('#joinCode', code);
  await guest.tap('#joinBtn');
  await host.getByText('Bo', { exact: true }).waitFor();
  await guest.getByText('Bo', { exact: true }).waitFor();
  await host.click('#startBtn');
  await guest.locator('#line .front').waitFor();
  await host.click('#hand [data-card="a:offshore#0"]');
  await host.click('#controls .primary');
  await host.click('#confirmMove');
  await guest.locator('#choice button').first().waitFor();
  assert.deepEqual(await host.evaluate(() => heard), [320, 90, 180]);
  assert.deepEqual(await guest.evaluate(() => heard), [320, 180, 320]);
  await tip(host, '#hand .card', /Waiting for another player/);
  assert.doesNotMatch(await host.locator('#tableTip').innerText(), /Algorithm Update/);
  await guest.reload();
  await guest.getByRole('button', { name: 'Pass interrupt' }).tap();
  await guest.tap('#confirmMove');
  await host.locator('#controls .primary').waitFor();
  assert.equal(await host.locator('#tableTip').textContent(), '', 'redraw clears old hints');
  assert.deepEqual(await guest.evaluate(() => heard), [], 'no replay or private pass sound');
  assert.deepEqual(await host.evaluate(() => heard), [320, 90, 180]);
  await host.click('#controls .primary');
  await host.click('#confirmMove');
  await guest.locator('#controls .primary').waitFor();
  assert.deepEqual(await guest.evaluate(() => heard), [240, 320], 'public cut, then your turn');
  await host.close();
  await guest.close();
  console.log('Local room', code, 'private chime, remote tooltip cleanup, refresh baseline and turn cue passed');
}

try {
  browser = await chromium.launch({ args: ['--disable-gpu', '--no-proxy-server', '--disable-dev-shm-usage'] });
  await desktop();
  await scrollPastHint();
  await touch();
  await online();
  await scoring();
  const p = await table(1280, () => {
    window.AudioContext = window.webkitAudioContext = undefined;
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage unavailable'); } });
  });
  assert.ok(await p.locator('#soundBtn').isDisabled());
  await p.locator('#tutorialBtn').click();
  await tip(p, '#line .front', /Gig Courier/);
  await p.locator('#settingsBtn').click();
  assert.equal(await p.locator('#sampleSound').isDisabled(), true);
  await p.locator('#showTips').click();
  await p.close();
  assert.deepEqual(errors, []);
  console.log('Storage blocked and audio unavailable fallback passed');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

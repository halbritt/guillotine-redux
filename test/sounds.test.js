import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSounds, sampleRate, synthesize, turnSounds } from '../public/sounds.js';
import { createTutorial } from '../shared/tutorial.js';
import { createGame, doCollect, endActionPhase, playAction, resolveChoice, viewFor } from '../shared/engine.js';

test('each table sound is short, audible, finite and has headroom at full volume', () => {
  for (const cue of ['pick', 'play', 'deal', 'cut', 'grey', 'turn', 'day', 'finish']) {
    const samples = synthesize(cue);
    assert.ok(samples.length > 0 && samples.length < sampleRate, cue);
    assert.ok(samples.every(x => Number.isFinite(x) && Math.abs(x) < .9), cue);
    assert.ok(samples.some(x => Math.abs(x) > .1), cue);
    assert.ok(Math.abs(samples[0]) + Math.abs(samples.at(-1)) < .001, cue);
  }
  // Both cuts start alike. Only the penalty has a low brass tail.
  const grey = synthesize('grey');
  assert.deepEqual(synthesize('cut').slice(0, 3000), grey.slice(0, 3000));
  assert.ok(grey.slice(sampleRate / 2).some(x => Math.abs(x) > .1));
});

test('a tutorial deal has one sound per committed event, even for a chain', () => {
  const state = createTutorial();
  let last = viewFor(state, 0);
  function step(play) {
    play();
    const next = viewFor(state, 0);
    const sounds = turnSounds(last, next);
    assert.deepEqual(turnSounds(next, viewFor(state, 0)), []);
    assert.deepEqual(turnSounds(next, last), []);
    last = next;
    return sounds;
  }
  assert.deepEqual(turnSounds(null, last), []);
  assert.deepEqual(step(() => playAction(state, 0, 'a:posted#0', { noble: 'n:duke', dist: 2 })), ['play']);
  assert.deepEqual(step(() => doCollect(state, 0)), ['cut']);
  for (const expected of [['grey', 'turn'], ['cut'], ['cut', 'turn'], ['cut', 'day']]) {
    assert.deepEqual(step(() => endActionPhase(state, state.current)), []);
    assert.deepEqual(step(() => doCollect(state, state.current)), expected);
  }
  assert.equal(last.day, 2);
});

test('grey bonuses avoid the penalty cue and the final result replaces a turn cue', () => {
  const state = createTutorial();
  state.players[0].faceups.push('a:numb#0');
  state.day = 3;
  state.line = ['n:martyr'];
  endActionPhase(state, 0);
  const previous = viewFor(state, 1);
  doCollect(state, 0);
  const next = viewFor(state, 1);
  assert.equal(next.players[0].pile[0].pts, 1);
  assert.deepEqual(turnSounds(previous, next), ['cut', 'finish']);
});

test('only the player holding the interrupt gets a prompt chime and passing is silent', () => {
  const state = createGame({ players: [{ name: 'Ada' }, { name: 'Bo' }], seed: 40 });
  const views = () => [0, 1, null].map(i => viewFor(state, i));
  const before = views();
  playAction(state, 0, 'a:offshore#0');
  const during = views();
  assert.deepEqual(during.map((v, i) => turnSounds(before[i], v)), [['play'], ['play', 'turn'], ['play']]);
  resolveChoice(state, 1, { play: false });
  assert.deepEqual(views().map((v, i) => turnSounds(during[i], v)), [[], [], []]);
});

test('a delayed audio device plays only fresh cues and respects volume, mute and visibility', async t => {
  let context, resume, away = false, now = 0;
  t.mock.method(performance, 'now', () => now);
  const gain = {}, started = [], stopped = [];
  class DelayedAudio {
    constructor() { context = this; this.state = 'suspended'; }
    resume() { return new Promise(resolve => { resume = () => { this.state = 'running'; resolve(); }; }); }
    createGain() { return { gain, connect() {} }; }
    createBuffer(channels, size, rate) { return { duration: size / rate, copyToChannel() {} }; }
    createBufferSource() {
      return {
        connect() {},
        start() { started.push(this.buffer.duration); },
        stop() { stopped.push(this.buffer.duration); },
      };
    }
  }
  const sounds = createSounds(DelayedAudio, () => away);
  sounds.setVolume(55);
  sounds.play('deal');
  assert.equal(context, undefined, 'no device before user input');
  sounds.unlock();
  sounds.play('deal');
  sounds.play('pick');
  await resume();
  assert.deepEqual(started, [.09]);
  assert.equal(gain.value, .55);
  sounds.play('cut', 'turn');
  sounds.setVolume(0);
  assert.equal(gain.value, 0);
  assert.deepEqual(stopped, [.09, .24, .32], 'mute stops even scheduled cues');
  sounds.play('finish');
  sounds.setVolume(30);
  away = true;
  sounds.play('grey');
  away = false;
  context.state = 'suspended';
  sounds.unlock();
  sounds.play('finish');
  now += 500;
  await resume();
  assert.deepEqual(started, stopped, 'muted, hidden and stale cues stay silent');
  context.state = 'suspended';
  sounds.unlock();
  sounds.play('grey');
  resume();
  sounds.play('play');
  await Promise.resolve();
  assert.deepEqual(started, [...stopped, .18], 'a newer play supersedes pending audio');
});

test('device or autoplay refusal leaves the table usable', async () => {
  for (const Audio of [
    class { constructor() { throw new Error('no device'); } },
    class {
      createGain() { return { gain: {}, connect() {} }; }
      async resume() { throw new Error('autoplay refused'); }
    },
  ]) {
    const sounds = createSounds(Audio, () => false);
    sounds.setVolume(70);
    sounds.unlock();
    sounds.play('deal');
    await Promise.resolve();
    sounds.silence();
  }
});

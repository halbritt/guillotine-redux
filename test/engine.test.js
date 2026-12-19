import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, viewFor, scorePlayer, nobleValue, endActionPhase, doCollect, playAction, checkPlay, resolveChoice, IllegalMove } from '../shared/engine.js';
import { botStep } from '../shared/ai.js';
import { NOBLES, TOTAL_ACTIONS } from '../shared/cards.js';

const two = (seed) => createGame({
  players: [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo', type: 'bot' }],
  seed,
});

test('deck math matches the original: 50 nobles, 60 actions', () => {
  assert.equal(NOBLES.length, 50);
  assert.equal(TOTAL_ACTIONS, 60);
});

test('setup: 12 in line, 5 action cards each', () => {
  const s = two(1);
  assert.ok(s.line.length >= 12, '12 dealt, plus any General/Captain summon');
  assert.equal(s.players[0].hand.length, 5);
  assert.equal(s.players[1].hand.length, 5);
  assert.equal(s.phase, 'action');
});

test('scoring: palace guards square, count pair, tragic figure', () => {
  assert.equal(nobleValue('n:guard', ['n:guard']), 1);
  assert.equal(['n:guard', 'n:guard2', 'n:guard3'].reduce((a, u, _, p) => a + nobleValue(u, p), 0), 9);
  assert.equal(nobleValue('n:count', ['n:count', 'n:countess']), 4);
  assert.equal(nobleValue('n:tragic', ['n:tragic', 'n:martyr']), -2);
});

test('a human turn: pass action, collect front, draw', () => {
  const s = two(42);
  s.current = 0;
  const front = s.line[0];
  const handBefore = s.players[0].hand.length;
  endActionPhase(s, 0);
  doCollect(s, 0);
  // Clown/innocent may pause the turn; resolve generically.
  while (s.pendingChoice) {
    const c = s.pendingChoice;
    if (c.type === 'clown') resolveChoice(s, c.player, { player: c.player === 0 ? 1 : 0 });
    else resolveChoice(s, c.player, { card: s.players[c.player].hand[0] });
  }
  const piled = s.players[0].pile.includes(front) || s.players[1].pile.includes(front);
  assert.ok(piled, 'front noble was collected by somebody');
  assert.equal(s.current, 1);
  assert.ok(s.players[0].hand.length >= handBefore, 'drew (or discarded then drew)');
});

test('illegal move throws with a cause', () => {
  const s = two(3);
  s.current = 0;
  assert.throws(() => playAction(s, 0, 'a:viral#0', { noble: s.line[0] }), /hand|line|move|exactly/);
});

test('full bot games terminate with sane scores (20 seeds)', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = createGame({
      players: [
        { id: 'a', name: 'A', type: 'bot' },
        { id: 'b', name: 'B', type: 'bot' },
        { id: 'c', name: 'C', type: 'bot' },
      ],
      seed,
    });
    let steps = 0;
    while (s.phase !== 'gameover' && steps < 5000) {
      const who = s.pendingChoice ? s.pendingChoice.player : s.current;
      if (!botStep(s, who)) break;
      steps += 1;
    }
    assert.equal(s.phase, 'gameover', `seed ${seed} ended`);
    assert.ok(s.winners.length >= 1);
    for (let i = 0; i < 3; i++) {
      const { total } = scorePlayer(s, i);
      assert.ok(Number.isFinite(total) && total > -30 && total < 120, `score ${total}`);
    }
    const collected = s.players.reduce((n, p) => n + p.pile.length, 0);
    assert.ok(collected >= 20, `seed ${seed}: ${collected} nobles collected`);
    const everywhere = collected + s.nobleDiscard.length + s.nobleDeck.length + s.line.length
      + (s.pendingChoice?.options?.length || 0);
    assert.equal(everywhere, 50, `seed ${seed}: noble conservation`);
  }
});

// State surgery helpers for rule probes.
function extract(s, uid) {
  for (const key of ['line', 'nobleDeck', 'nobleDiscard']) {
    s[key] = s[key].filter((u) => u !== uid);
  }
  for (const p of s.players) p.pile = p.pile.filter((u) => u !== uid);
}
function forceLine(s, ids) {
  s.nobleDiscard.push(...s.line);
  ids.forEach((id) => extract(s, 'n:' + id));
  s.line = ids.map((id) => 'n:' + id);
}
function giveAction(s, idx, actionId) {
  const pools = [s.actionDeck, s.actionDiscard, ...s.players.map((p) => p.hand), ...s.players.map((p) => p.faceups)];
  for (const pool of pools) {
    const at = pool.findIndex((u) => u.startsWith('a:' + actionId + '#'));
    if (at >= 0) {
      const uid = pool.splice(at, 1)[0];
      s.players[idx].hand.push(uid);
      s.current = idx; s.phase = 'action'; s.actionsLeft = 1; s.pendingChoice = null;
      return uid;
    }
  }
  throw new Error('action not found: ' + actionId);
}

test('Robespierre stops banked extra collections (critic round 1)', () => {
  const s = two(11);
  forceLine(s, ['robespierre', 'king', 'duke']);
  s.current = 0; s.phase = 'collect'; s.extraCollects = 1;
  doCollect(s, 0);
  assert.ok(s.players[0].pile.includes('n:robespierre'));
  assert.ok(!s.players[0].pile.includes('n:king'), 'king must be discarded with the day, not collected');
});

test('Spy jump is judged before an exactly-move resolves (critic round 1)', () => {
  const s = two(12);
  forceLine(s, ['spy', 'king', 'duke', 'baron']);
  const uid = giveAction(s, 0, 'pushed'); // forward exactly 2
  // After the Spy jumps to the back, Duke has only King ahead: exactly 2 is illegal.
  assert.throws(() => playAction(s, 0, uid, { noble: 'n:duke', dist: 2 }), /exactly 2/);
  assert.ok(s.players[0].hand.includes(uid), 'refused card stays in hand');
});

test('Day 1 first player varies by seed (critic round 1)', () => {
  const openers = new Set();
  for (let seed = 1; seed <= 30; seed++) openers.add(two(seed).current);
  assert.ok(openers.size > 1, 'first player is not always seat 0');
});

test('General summons on entering the line, not on collection (critic round 1)', () => {
  let saw = false;
  for (let seed = 1; seed <= 40 && !saw; seed++) {
    const s = two(seed);
    if (s.line.includes('n:general') || s.line.includes('n:captain')) {
      saw = s.line.length > 12; // reinforcement already joined at setup
    }
  }
  assert.ok(saw, 'a dealt General/Captain grows the opening line');
});

test('Locked Replies blocks line cards for everyone (critic round 1)', () => {
  const s = two(13);
  forceLine(s, ['baron', 'duke', 'king', 'regent']);
  const lock = giveAction(s, 1, 'locked');
  playAction(s, 1, lock, { player: 1 }); // may sit in front of the player themself
  const move = giveAction(s, 0, 'posted');
  assert.throws(() => playAction(s, 0, move, { noble: 'n:king', dist: 1 }), /Locked Replies/);
});

test('Fast Noble collects next even via After You (critic round 1)', () => {
  const s = two(14);
  forceLine(s, ['fast', 'baron', 'duke']);
  const uid = giveAction(s, 0, 'afteryou');
  playAction(s, 0, uid, { player: 1 });
  assert.ok(s.players[1].pile.includes('n:fast'));
  assert.ok(s.players[1].pile.includes('n:baron'), 'the next figure follows him');
});

test('views hide rival hands but show counts and piles', () => {
  const s = two(7);
  const v = viewFor(s, 0);
  assert.ok(v.players[0].hand);
  assert.equal(v.players[1].hand, null);
  assert.equal(v.players[1].handCount, 5);
  assert.ok(v.line.length >= 12);
  assert.ok(!JSON.stringify(v).includes('"seed"'));
});

test('movement preview, preflight, reorder and play all use the same post-Spy line', () => {
  const s = two(12);
  forceLine(s, ['spy', 'king', 'duke', 'baron', 'regent']);
  const uid = giveAction(s, 0, 'pushed');
  const order = giveAction(s, 0, 'moderators');
  const before = structuredClone(s);
  const v = viewFor(s, 0);
  assert.deepEqual(v.line.map(c => c.uid), s.line);
  assert.deepEqual(v.actionLine.map(c => c.uid), ['n:king', 'n:duke', 'n:baron', 'n:regent', 'n:spy']);
  assert.throws(() => checkPlay(s, 0, uid, { noble: 'n:duke' }), /exactly 2/);
  assert.doesNotThrow(() => checkPlay(s, 0, uid, { noble: 'n:spy' }));
  assert.throws(() => playAction(s, 0, order, { order: s.line.slice(0, 4) }), IllegalMove);
  assert.deepEqual(s, before);
  const newOrder = v.actionLine.slice(0, 4).map(c => c.uid).reverse();
  playAction(s, 0, order, { order: newOrder });
  assert.deepEqual(s.line, [...newOrder, 'n:spy']);
  assert.equal(s.log.filter(x => x.includes('slips offshore')).length, 1);
});

test('the Judge checks the play, and cannot retroactively cancel it when the Spy jumps', () => {
  const s = two(12);
  forceLine(s, ['judge2', 'spy', 'duke']);
  const uid = giveAction(s, 0, 'afteryou');
  assert.throws(() => playAction(s, 0, uid, { player: 1 }), /Unpopular Judge/);
  forceLine(s, ['spy', 'judge2', 'duke']);
  playAction(s, 0, uid, { player: 1 });
  assert.deepEqual(s.players[1].pile, ['n:judge2']);
  assert.deepEqual(s.line, ['n:duke', 'n:spy']);
});

test('an impossible reorder, shuffle, or extra collection cannot consume a card', () => {
  for (const id of ['moderators', 'doomscroll', 'parachute', 'algorithm', 'perpwalk', 'double']) {
    const s = two(4);
    forceLine(s, ['king']);
    const uid = giveAction(s, 0, id);
    const before = structuredClone(s);
    assert.throws(() => playAction(s, 0, uid, { order: ['n:king'] }), /at least 2/);
    assert.deepEqual(s, before);
  }
});

test('malformed target and order payloads are refused before mutation', () => {
  const s = two(4);
  forceLine(s, ['baron', 'king']);
  const uid = giveAction(s, 0, 'moderators');
  const twist = giveAction(s, 0, 'community-note');
  const before = structuredClone(s);
  assert.throws(() => playAction(s, 0, uid, { order: [['n:king'], 'n:baron'] }), IllegalMove);
  assert.throws(() => playAction(s, 0, uid, { order: ['n:king', 'n:king'] }), IllegalMove);
  assert.throws(() => playAction(s, 0, twist, { player: 'name' }), IllegalMove);
  assert.deepEqual(s, before);
});

test('an appeal puts the General or Captain back in line and summons a reinforcement', () => {
  for (const figure of ['n:general', 'n:captain']) {
    const s = two(21);
    forceLine(s, ['duke', 'baron']);
    extract(s, figure);
    s.players[1].pile.push(figure);
    const first = s.nobleDeck[0];
    playAction(s, 0, giveAction(s, 0, 'appeal'), { player: 1 });
    assert.deepEqual(s.line.slice(2, 4), [figure, first]);
    assert.deepEqual(s.players[1].pile, []);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, viewFor, scorePlayer, nobleValue, endActionPhase, doCollect, playAction, checkPlay, resolveChoice, IllegalMove, scorePublicPile, previewCollection } from '../shared/engine.js';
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

test('up-to moves with no space name the actual front or back after the Spy moves', () => {
  const s = two(12);
  forceLine(s, ['spy', 'king', 'duke']);
  const forward = giveAction(s, 0, 'posted');
  const backward = giveAction(s, 0, 'wellness');
  const before = structuredClone(s);
  assert.throws(() => playAction(s, 0, forward, { noble: 'n:king', dist: 1 }), /already at the front/);
  assert.throws(() => playAction(s, 0, backward, { noble: 'n:spy', dist: 1 }), /already at the back/);
  assert.deepEqual(s, before);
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

function withInterrupt(action, ids = ['king', 'duke', 'martyr', 'hero']) {
  const s = createGame({ players: [{ name: 'Ada' }, { name: 'Bo' }, { name: 'Cy' }], seed: 41 });
  forceLine(s, ids);
  const interrupt = giveAction(s, 1, 'algorithm');
  const uid = giveAction(s, 0, action);
  return { s, interrupt, uid };
}

test('A5 pauses only after another player plays, hides the interrupt, and resumes on a private pass', () => {
  const { s, interrupt, uid } = withInterrupt('buybacks');
  playAction(s, 0, uid);
  assert.equal(s.phase, 'resolving');
  assert.equal(s.current, 0);
  assert.equal(s.actionsLeft, 0);
  assert.deepEqual(s.players[0].faceups, [uid]);
  assert.deepEqual(viewFor(s, 1).pendingChoice, { type: 'interrupt', player: 1, yours: true });
  for (const seat of [0, 2, null]) {
    const v = viewFor(s, seat);
    assert.deepEqual(v.pendingChoice, { type: 'waiting', player: null, yours: false });
    assert.ok(!JSON.stringify(v).includes(interrupt));
    assert.ok(!JSON.stringify(v).includes('Algorithm Update'));
  }
  const before = structuredClone(s);
  assert.throws(() => resolveChoice(s, 0, { play: true }), /another player/);
  assert.throws(() => resolveChoice(s, 2, { play: false }), /another player/);
  assert.throws(() => resolveChoice(s, 1, { play: 'false' }), IllegalMove);
  assert.throws(() => resolveChoice(s, 1, {}), IllegalMove);
  assert.throws(() => endActionPhase(s, 0), /choice/);
  assert.throws(() => doCollect(s, 0), /choice/);
  assert.throws(() => playAction(s, 1, interrupt), /choice/);
  assert.deepEqual(s, before);
  resolveChoice(s, 1, { play: false });
  assert.deepEqual(s.players, before.players);
  assert.deepEqual(s.line, before.line);
  assert.deepEqual(s.log, before.log, 'a pass must not identify the holder');
  assert.equal(s.rng, before.rng);
  assert.equal(s.phase, 'collect');
  assert.equal(s.pendingChoice, null);
  assert.equal(s.pendingResume, null);
  assert.throws(() => resolveChoice(s, 1, { play: true }), /no choice/);
  doCollect(s, 0);
  assert.equal(s.current, 1);
  assert.equal(s.actionsLeft, 1);
  playAction(s, 1, interrupt);
  assert.equal(s.phase, 'collect', 'own-turn Algorithm Update still works');
});

test('A5 and A9 allow an off-turn shuffle with a Judge at front, including Spy and bonus Action', () => {
  const { s, interrupt, uid } = withInterrupt('redcarpet', ['duke', 'judge', 'martyr', 'spy', 'baron']);
  playAction(s, 0, uid, { noble: 'n:duke' });
  assert.equal(s.line[0], 'n:judge');
  assert.equal(s.phase, 'resolving');
  const order = [...s.line];
  const rng = s.rng;
  const before = s.players[1].hand.length;
  resolveChoice(s, 1, { play: true });
  assert.deepEqual([...s.line].sort(), order.sort());
  assert.equal(s.rng, rng + s.line.length - 1);
  assert.equal(s.phase, 'action');
  assert.equal(s.actionsLeft, 1);
  assert.equal(s.current, 0);
  assert.equal(s.players[1].hand.length, before - 1);
  assert.ok(!s.players[1].hand.includes(interrupt));
  assert.equal(s.actionDiscard.filter(x => x === interrupt).length, 1);
  assert.match(s.log.join(' '), /Bo.*Algorithm Update/);
  endActionPhase(s, 0);
  doCollect(s, 0);
  assert.equal(s.current, 1);
  assert.equal(s.actionsLeft, 1);
});

test('A5 moves the Spy before shuffling even when an Action brought him back up front', () => {
  const { s, uid } = withInterrupt('crowd', ['king', 'duke', 'spy']);
  playAction(s, 0, uid, { noble: 'n:spy' });
  assert.equal(s.line[0], 'n:spy');
  resolveChoice(s, 1, { play: true });
  assert.match(s.log.join(' '), /Algorithm Update.*slips offshore/);
});

test('no A5 on skip, with one figure, or while anyone has Locked Replies, including a new lock', () => {
  const skipped = withInterrupt('buybacks').s;
  endActionPhase(skipped, 0);
  assert.equal(skipped.pendingChoice, null);
  const single = withInterrupt('buybacks', ['baron']);
  playAction(single.s, 0, single.uid);
  assert.equal(single.s.pendingChoice, null);
  const { s, uid } = withInterrupt('locked');
  playAction(s, 0, uid, { player: 2 });
  assert.equal(s.pendingChoice, null);
  playAction(s, 0, giveAction(s, 0, 'buybacks'));
  assert.equal(s.phase, 'collect');
  assert.equal(s.pendingChoice, null);
  playAction(s, 0, giveAction(s, 0, 'community-note'), { player: 2, card: uid });
  assert.equal(s.pendingChoice.type, 'interrupt', 'removing the lock permits the reaction');
});

test('only the IPO owner gets the same prospective prices as the line', () => {
  const s = two(2508);
  playAction(s, 0, 'a:ipo#0');
  const choices = () => viewFor(s, 0).pendingChoice.options;
  assert.deepEqual(choices().map(c => [c.uid, c.pts, c.value, c.gain]), [
    ['n:tragic', '−?', -1, -1], ['n:fast', 2, 2, 2], ['n:guard5', '★', 1, 1],
  ]);
  for (const seat of [1, null]) {
    const v = viewFor(s, seat);
    assert.deepEqual(v.pendingChoice, { type: 'peekAdd', player: 0, yours: false });
    assert.ok(!JSON.stringify(v).includes('n:guard5'));
  }
  setPile(s, 0, ['guard', 'guard2', 'martyr']);
  assert.deepEqual(choices().map(c => [c.value, c.gain]), [[-2, -2], [2, 2], [3, 5]]);
  s.players[0].faceups.push('a:numb#0');
  assert.equal(choices()[0].value, 1);
  const guard = choices()[2];
  resolveChoice(s, 0, { noble: guard.uid });
  assert.deepEqual(viewFor(s, 1).line.at(-1), guard);
});

test('a compulsory choice finishes before A5 and uses the hands left by the effect', () => {
  const { s, uid } = withInterrupt('ipo');
  playAction(s, 0, uid);
  assert.equal(s.pendingChoice.type, 'peekAdd');
  assert.equal(viewFor(s, 1).pendingChoice.options, undefined);
  resolveChoice(s, 0, { noble: s.pendingChoice.options[0] });
  assert.equal(s.pendingChoice.type, 'interrupt');
  resolveChoice(s, 1, { play: false });
  assert.equal(s.phase, 'collect');
  const b = withInterrupt('board-confidence');
  playAction(b.s, 0, b.uid, { player: 1 });
  assert.equal(b.s.pendingChoice.type, 'peekDiscard');
  assert.equal(viewFor(b.s, 2).pendingChoice.cards, undefined);
  resolveChoice(b.s, 0, { card: b.interrupt });
  assert.equal(b.s.phase, 'collect');
  assert.equal(b.s.pendingChoice, null);
  const c = withInterrupt('afteryou', ['innocent', 'baron', 'king']);
  playAction(c.s, 0, c.uid, { player: 2 });
  assert.deepEqual(c.s.pendingChoice, { type: 'discardAction', player: 2 });
  resolveChoice(c.s, 2, { card: c.s.players[2].hand[0] });
  assert.equal(c.s.pendingChoice.player, 1);
  assert.equal(c.s.pendingChoice.type, 'interrupt');
  resolveChoice(c.s, 1, { play: true });
  assert.equal(c.s.phase, 'collect');
  assert.equal(c.s.current, 0);
});

test('A5 never reopens a day that ended via After You, even with chained Thiel', () => {
  const { s, uid } = withInterrupt('afteryou', ['fast', 'robespierre', 'king', 'baron']);
  const handSize = s.players[0].hand.length;
  playAction(s, 0, uid, { player: 2 });
  assert.deepEqual(s.players[2].pile, ['n:fast', 'n:robespierre']);
  assert.equal(s.pendingChoice, null);
  assert.equal(s.players[0].hand.length, handSize, 'active player still draws');
  assert.equal(s.day, 2);
  assert.equal(s.current, 1);
  assert.equal(s.players[0].pile.length, 0);
  assert.ok(s.nobleDiscard.includes('n:king'));
});

test('bot can play or pass an interrupt and control always returns to the original seat', () => {
  for (const [front, play] of [['king', true], ['martyr', false]]) {
    const { s, uid, interrupt } = withInterrupt('buybacks', [front, 'duke', 'baron']);
    s.players[1].type = 'bot';
    playAction(s, 0, uid);
    assert.equal(botStep(s, 2), false);
    assert.equal(botStep(s, 1), true);
    assert.equal(s.pendingChoice, null);
    assert.equal(s.phase, 'collect');
    assert.equal(s.current, 0);
    assert.equal(s.actionDiscard.includes(interrupt), play);
    assert.equal(s.players[1].hand.includes(interrupt), !play);
  }
});

function setPile(s, idx, ids) {
  const pile = ids.map(id => 'n:' + id);
  for (const uid of pile) extract(s, uid);
  s.players[idx].pile = pile;
}

function setFaceup(s, idx, id) {
  giveAction(s, idx, id);
  s.players[idx].faceups.push(s.players[idx].hand.pop());
}

test('views price pile faces, set changes, colour support and Numb Public from one score', () => {
  const s = two(20);
  forceLine(s, ['guard3', 'martyr2', 'countess']);
  setPile(s, 0, ['guard', 'guard2', 'tragic', 'martyr', 'count']);
  setFaceup(s, 0, 'finance-support');
  const v = viewFor(s, 1);
  assert.equal(v.players[0].score, 5);
  assert.deepEqual(v.players[0].pile.map(c => c.pts), [2, 2, -2, -1, 2]);
  assert.deepEqual(v.line.map(c => c.value), [3, -1, 4]);
  assert.deepEqual(v.line.map(c => c.gain), [6, -2, 6]);
  assert.match(v.players[0].breakdown[0].label, /Security.*2/);
  assert.match(v.players[0].breakdown[2].label, /Whistleblower.*2 grey/);
  setFaceup(s, 0, 'numb');
  assert.equal(viewFor(s, 0).line[1].gain, 1);
  assert.equal(viewFor(s, 1).line[1].value, 1);
  endActionPhase(s, 0);
  doCollect(s, 0);
  const mine = viewFor(s, 0).players[0];
  assert.deepEqual(mine.pile.map(c => c.pts), [3, 3, 1, 1, 2, 3]);
  assert.equal(mine.score, 16);
  assert.match(mine.breakdown[2].label, /Numb Public/);
  assert.match(mine.breakdown[3].label, /Numb Public/);
  assert.match(mine.pile[2].fx, /Numb Public/);
  assert.equal(mine.breakdown.reduce((n, row) => n + row.value, 0), mine.score);
  assert.deepEqual(v.players[0].pile.map(c => c.pts), [2, 2, -2, -1, 2], 'prior view is stable');
});

test('Whistleblower quote follows the active pile, including Numb Public', () => {
  const s = two(29);
  forceLine(s, ['tragic', 'guard2', 'king']);
  setPile(s, 0, ['martyr', 'hero', 'guard']);
  setFaceup(s, 1, 'numb');
  const quotes = () => viewFor(s, 1).line.map(c => [c.value, c.gain]);
  assert.deepEqual(quotes(), [[1, 1], [1, 1], [5, 5]]);
  s.current = 0;
  assert.deepEqual(quotes(), [[-3, -3], [2, 3], [5, 5]]);
  setFaceup(s, 0, 'numb');
  assert.deepEqual(quotes(), [[1, 1], [2, 3], [5, 5]]);
});

test('pair points and labels respond to a trade in both personal views', () => {
  const s = two(4);
  setPile(s, 0, ['count', 'duke']);
  setPile(s, 1, ['countess']);
  playAction(s, 0, giveAction(s, 0, 'accounting'), { player: 1, mine: 'n:duke', theirs: 'n:countess' });
  for (const seat of [0, 1, null]) {
    const v = viewFor(s, seat);
    assert.deepEqual(v.players[0].pile.map(c => c.pts), [4, 4]);
    assert.equal(v.players[0].score, 8);
    for (const row of v.players[0].breakdown) assert.match(row.label, /pair.*\+2/i);
    assert.equal(v.players[1].score, 3);
  }
});

test('end-of-day snapshots retain totals and day deltas from actual turns', () => {
  const s = two(28);
  s.current = 0;
  for (const id of ['duke', 'hero', 'king']) {
    forceLine(s, [id]);
    endActionPhase(s, s.current);
    doCollect(s, s.current);
  }
  const v = viewFor(s, 0);
  assert.equal(v.phase, 'gameover');
  assert.deepEqual(v.dayResults, [
    { day: 1, deltas: [3, 0], totals: [3, 0] },
    { day: 2, deltas: [0, -3], totals: [3, -3] },
    { day: 3, deltas: [5, 0], totals: [8, -3] },
  ]);
  assert.match(v.resultText, /Ada wins.*8/);
  assert.match(v.log.join(' '), /Bo draws an Action/);
});

test('final ties describe the count tiebreak or explicitly name shared winners', () => {
  for (const shared of [false, true]) {
    const s = two(9);
    forceLine(s, ['duke']);
    setPile(s, 1, shared ? ['baron'] : ['sheriff', 'mayor', 'martyr']);
    s.day = 3;
    s.current = 0;
    endActionPhase(s, 0);
    doCollect(s, 0);
    const v = viewFor(s, 1);
    assert.deepEqual(v.winners, shared ? [0, 1] : [1]);
    assert.match(v.resultText, /tie.*3/i);
    if (shared) assert.match(v.resultText, /Ada.*Bo.*share/i);
    else assert.match(v.resultText, /Bo wins.*tie.break/i);
    assert.ok(v.log.includes(v.resultText));
  }
});

test('bot plans do not depend on the actual RNG, hidden deck order or rival hands', () => {
  const s = two(1);
  forceLine(s, ['martyr', 'king', 'duke', 'hero']);
  const card = giveAction(s, 1, 'algorithm');
  s.actionDeck.push(...s.players[1].hand.splice(0, s.players[1].hand.length - 1));
  const visible = viewFor(s, 1);
  const plays = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const alt = structuredClone(s);
    alt.seed = seed;
    alt.nobleDeck.push(...alt.nobleDeck.splice(0, seed));
    const hidden = [...alt.actionDeck, ...alt.players[0].hand];
    alt.players[0].hand = hidden.splice(seed, 5);
    alt.actionDeck = hidden;
    assert.deepEqual(viewFor(alt, 1), visible);
    assert.equal(botStep(alt, 1), true);
    plays.add(alt.actionDiscard.includes(card));
  }
  assert.equal(plays.size, 1);
});

// Keep a short multi-seat sweep in npm test. Set BOT_GAME_SEEDS for an
// extended playtest without new runners, servers or persistent game data.
test('bot turns make progress and conserve both decks across 2–5 seats', () => {
  const seeds = Number(process.env.BOT_GAME_SEEDS ?? 3);
  assert.ok(Number.isInteger(seeds) && seeds > 0);
  const observed = new Set();
  for (let seats = 2; seats <= 5; seats++) {
    for (let seed = 1; seed <= seeds; seed++) {
      const players = Array.from({ length: seats }, (_, i) => ({ id: i, name: 'Bot ' + i, type: 'bot' }));
      const s = createGame({ players, seed });
      let step = 0;
      while (s.phase !== 'gameover') {
        const info = `${seats} players, seed ${seed}, step ${step}`;
        assert.ok(++step <= 500, info);
        if (s.pendingChoice) observed.add(s.pendingChoice.type);
        const who = s.pendingChoice?.player ?? s.current;
        const version = s.version;
        assert.equal(botStep(s, who), true, info);
        assert.ok(s.version > version, info);
        const figures = [...s.nobleDeck, ...s.nobleDiscard, ...s.line, ...(s.pendingChoice?.options || [])];
        if (s.pendingChoice?.type === 'clown') figures.push(s.pendingChoice.uid);
        const actions = [...s.actionDeck, ...s.actionDiscard];
        for (const p of s.players) {
          figures.push(...p.pile);
          actions.push(...p.hand, ...p.faceups);
        }
        assert.equal(figures.length, 50, info);
        assert.equal(new Set(figures).size, 50, info);
        assert.equal(actions.length, 60, info);
        assert.equal(new Set(actions).size, 60, info);
      }
      assert.equal(s.dayResults.length, s.day);
      assert.ok(s.winners.length);
      assert.equal(s.pendingChoice, null);
    }
  }
  assert.ok(observed.has('interrupt'), 'the sweep must exercise off-turn decisions');
});

test('public collection previews include extra cards, stop at day end and price the actual recipient', () => {
  const s = two(5);
  forceLine(s, ['spy', 'fast', 'guard', 'robespierre', 'king']);
  setPile(s, 1, ['guard2', 'guard3']);
  setFaceup(s, 1, 'finance-support');
  s.current = 0;
  const v = viewFor(s, 0);
  const gift = previewCollection(v, 1);
  assert.deepEqual(gift.cards.map(c => c.name), ['Peter Thiel', 'Private Security']);
  assert.equal(gift.gain, 8, 'Thiel adds 2, third guard 5 and support 1');
  assert.equal(gift.total, 14);
  assert.equal(v.actionLine[1].gain, 1, 'a different pile values the same card differently');
  s.line.push(s.line.shift());
  s.phase = 'collect';
  s.extraCollects = 2;
  const preview = previewCollection(viewFor(s, 0));
  assert.deepEqual(preview.cards.map(c => c.name), ['Peter Thiel', 'Private Security', 'Sam Altman']);
  assert.equal(preview.gain, 6);
  doCollect(s, 0);
  assert.equal(scorePlayer(s, 0).total, preview.total);
  assert.equal(s.day, 2);
});

test('preview does not reveal the top deck card. An indirect Thiel still triggers', () => {
  const s = two(16);
  forceLine(s, ['rival', 'duke', 'king']);
  extract(s, 'n:fast');
  s.nobleDeck.unshift('n:fast');
  s.current = 0;
  const preview = previewCollection(viewFor(s, 0));
  assert.equal(preview.hiddenDraw, true);
  assert.deepEqual(preview.cards.map(c => c.uid), ['n:rival']);
  assert.ok(!JSON.stringify(preview).includes('Thiel'));
  endActionPhase(s, 0);
  doCollect(s, 0);
  assert.deepEqual(s.players[0].pile, ['n:rival', 'n:fast', 'n:duke']);
  assert.deepEqual(s.line, ['n:king']);
});

test('the Mascot never credits or penalizes the chooser, even in the middle of a transfer', () => {
  for (const numb of [false, true]) {
    const s = two(22);
    forceLine(s, ['clown', 'hero']);
    setPile(s, 0, ['tragic']);
    setFaceup(s, numb ? 0 : 1, 'numb');
    s.current = 0;
    const before = scorePlayer(s, 0).total;
    const after = numb ? -2 : 1;
    for (const i of [0, 1]) {
      const v = viewFor(s, i);
      assert.equal(v.line[0].value, -2);
      assert.equal(v.line[0].gain, 0);
      assert.equal(previewCollection(v).gain, 0);
    }
    endActionPhase(s, 0);
    doCollect(s, 0);
    assert.equal(s.pendingChoice.type, 'clown');
    assert.equal(scorePlayer(s, 0).total, before);
    assert.deepEqual(viewFor(s, 1).players[0].pile.map(c => c.uid), ['n:tragic']);
    assert.match(s.log.at(-1), /Mascot.*rival/);
    assert.doesNotMatch(s.log.at(-1), /pts/);
    assert.throws(() => resolveChoice(s, 0, { player: 0 }), IllegalMove);
    resolveChoice(s, 0, { player: 1 });
    assert.deepEqual(viewFor(s, 0).players.map(p => p.score), [before, after]);
    assert.ok(s.log.some(entry => entry.includes('Mascot to Bo') && entry.includes(after > 0 ? '+1' : '-2')));
  }
});

test('Mascot goes to a rival, and Lobbying Retreat previews no collection', () => {
  const s = two(22);
  forceLine(s, ['clown', 'hero']);
  s.current = 0;
  const preview = previewCollection(viewFor(s, 0));
  assert.equal(preview.gain, 0);
  assert.equal(preview.cards[0].redirect, true);
  endActionPhase(s, 0);
  doCollect(s, 0);
  resolveChoice(s, 0, { player: 1 });
  assert.equal(scorePlayer(s, 0).total, preview.total);
  playAction(s, 1, giveAction(s, 1, 'lobbying'));
  assert.deepEqual(previewCollection(viewFor(s, 1)).cards, []);
});

test('public pile previews include both sides of a trade and redirected grey effects', () => {
  const s = two(10);
  s.current = 0;
  s.players[0].pile = ['n:count', 'n:guard'];
  s.players[1].pile = ['n:countess', 'n:guard2'];
  const [ada, bo] = viewFor(s, 0).players;
  assert.equal(scorePublicPile({ ...ada, pile: [ada.pile[0], bo.pile[0]] }), 8);
  assert.equal(scorePublicPile({ ...bo, pile: [ada.pile[1], bo.pile[1]] }), 4);
  playAction(s, 0, giveAction(s, 0, 'accounting'), { mine: 'n:guard', theirs: 'n:countess', player: 1 });
  assert.deepEqual(viewFor(s, 0).players.map(p => p.score), [8, 4]);
  const grey = [{ uid: 'n:tragic' }, { uid: 'n:clown' }];
  assert.equal(scorePublicPile({ pile: grey, faceups: [] }), -4);
  assert.equal(scorePublicPile({ pile: grey, faceups: [{ uid: 'a:numb#0' }] }), 2);
});

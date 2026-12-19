import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTutorial } from '../shared/tutorial.js';
import { doCollect, endActionPhase, playAction, viewFor } from '../shared/engine.js';
import { botStep } from '../shared/ai.js';

function checkDecks(s) {
  const nobles = [...s.line, ...s.nobleDeck, ...s.nobleDiscard, ...s.players.flatMap(p => p.pile)];
  const actions = [...s.actionDeck, ...s.actionDiscard, ...s.players.flatMap(p => [...p.hand, ...p.faceups])];
  assert.equal(nobles.length, 50);
  assert.equal(new Set(nobles).size, 50);
  assert.equal(actions.length, 60);
  assert.equal(new Set(actions).size, 60);
}

test('guided day uses real targeting, draws, scoring and a regular second day', () => {
  const s = createTutorial('Ada');
  assert.deepEqual(s, createTutorial('Ada'));
  assert.equal(s.players[0].name, 'Ada');
  assert.equal(s.players[1].type, 'bot');
  assert.equal(s.players[1].name, 'Citizen Bot');
  assert.equal(s.current, 0);
  assert.equal(s.line.length, 6);
  assert.equal(s.line[0], 'n:martyr');
  assert.equal(s.line[2], 'n:duke');
  assert.match(s.log.join(' '), /6|six/i);
  assert.equal(viewFor(s, 0).players[1].hand, null);
  checkDecks(s);
  const [me, bot] = s.players;
  const trick = me.hand[1];
  assert.match(trick, /^a:posted#/);
  assert.throws(() => playAction(s, 0, trick, { noble: 'n:duke', dist: 3 }), /distance/);
  assert.deepEqual(s, createTutorial('Ada'), 'unsuccessful attempts spend nothing');
  const draw = s.actionDeck.at(-1);
  playAction(s, 0, trick, { noble: 'n:duke', dist: 2 });
  assert.equal(s.phase, 'collect');
  assert.equal(me.hand.length, 4);
  doCollect(s, 0);
  assert.equal(me.hand.at(-1), draw);
  assert.equal(me.hand.length, 5);
  assert.equal(viewFor(s, 0).players[0].score, 3);
  const skipAndCollect = (i) => {
    endActionPhase(s, i);
    doCollect(s, i);
  };
  skipAndCollect(1);
  assert.deepEqual(bot.pile, ['n:martyr']);
  assert.equal(s.line[0], 'n:regent');
  skipAndCollect(0);
  assert.equal(me.hand.length, 6);
  skipAndCollect(1);
  assert.equal(s.line[0], 'n:fast');
  skipAndCollect(0);
  assert.equal(s.day, 2);
  assert.equal(s.current, 1);
  assert.ok(s.line.length >= 12);
  assert.deepEqual(me.pile, ['n:duke', 'n:regent', 'n:fast', 'n:guard2']);
  assert.equal(viewFor(s, 0).players[0].score, 10);
  checkDecks(s);
  for (let steps = 0; s.phase !== 'gameover' && steps < 500; steps++) {
    assert.ok(botStep(s, s.pendingChoice?.player ?? s.current));
  }
  assert.equal(s.phase, 'gameover');
  checkDecks(s);
  assert.equal(createTutorial('Ada').players[0].pile.length, 0);
});

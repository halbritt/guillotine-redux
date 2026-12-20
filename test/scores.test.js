import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, viewFor } from '../shared/engine.js';
import { NOBLES } from '../shared/cards.js';
import { scoreGroups, scoreDetails, finalScores } from '../public/scores.js';

function pile(ids, effects = []) {
  const state = createGame({ players: [{ name: 'Lou <Jo>' }, { name: 'Max' }] });
  state.players[0].pile = ids.map(id => 'n:' + id);
  state.players[0].faceups = effects.map(id => 'a:' + id + '#0');
  return viewFor(state, 1);
}

test('illustrated score groups cover sets, the pair, ordinary figures and separate modifiers', () => {
  const view = pile(['guard', 'countess', 'hero', 'duke', 'count', 'guard2', 'guard4', 'tragic'],
    ['finance-support', 'ratiod', 'buybacks', 'offshore']);
  const groups = scoreGroups(view.players[0]);
  assert.deepEqual(groups.map(g => [g.color, g.total]), [['purple', 11], ['red', 9], ['grey', -5], ['effects', 3]]);
  assert.deepEqual(groups[0].rows.map(r => r.value), [8, 3]);
  assert.equal(groups[0].rows[0].cards.length, 2);
  assert.deepEqual(groups[1].rows.map(r => r.value), [9]);
  assert.match(groups[1].rows[0].note, /3 in the set.*3 each/);
  assert.match(groups[2].rows[1].note, /2 grey/);
  assert.deepEqual(groups[3].rows.map(r => r.value), [3, -2, 2]);
  assert.equal(view.players[0].hand, null);
  assert.match(scoreDetails(view, 0), /Lou &lt;Jo&gt; · 18 points/);
  const changed = pile(['tragic', 'martyr', 'count'], ['numb']);
  assert.match(scoreDetails(changed, 0), /Numb Public/);
  assert.doesNotMatch(scoreDetails(changed, 0), /Pair bonus|−1 each/);
  assert.deepEqual(scoreGroups(changed.players[0]).map(g => g.total), [2, 2]);
});

test('the score sheet always adds up to the public total, including zero-point support', () => {
  const ids = NOBLES.map(n => n.id);
  for (const effects of [[], ['numb'], ['finance-support', 'church-support', 'ratiod', 'lobby-support']]) {
    for (let size = 0; size <= ids.length; size++) {
      const player = pile(ids.slice(0, size), effects).players[0];
      const groups = scoreGroups(player);
      const sum = groups.reduce((n, group) => n + group.total, 0);
      assert.equal(sum, player.score);
      assert.equal(groups.flatMap(g => g.rows).reduce((n, r) => n + r.value, 0), player.score);
    }
  }
});

test('shared and count-based wins follow the engine winner list and offer local rematches only', () => {
  const view = pile(['duke']);
  view.players[1] = { ...pile(['mayor', 'sheriff', 'martyr']).players[0], name: 'Max' };
  view.winners = [1];
  const tie = finalScores(view, false, 'Main menu');
  assert.match(tie, /Max wins.*break the tie, 3 to 1/s);
  assert.doesNotMatch(tie, /rematchBtn/);
  view.players[1] = { ...pile(['baron']).players[0], name: 'Max' };
  view.winners = [0, 1];
  const shared = finalScores(view, true, 'Main menu');
  assert.match(shared, /Lou &lt;Jo&gt; &amp; Max share the win/);
  assert.match(shared, /3 points and 1 figure each/);
  assert.match(shared, /rematchBtn/);
});

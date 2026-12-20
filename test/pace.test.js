import test from 'node:test';
import assert from 'node:assert/strict';
import { botStep } from '../shared/ai.js';
import { createGame, doCollect, endActionPhase } from '../shared/engine.js';
import { advanceBots } from '../public/pace.js';

const start = (seed, humans = 1) => createGame({
  seed, players: Array.from({ length: 5 }, (_, seat) => ({
    id: String(seat), name: 'Seat ' + (seat + 1), type: seat < humans ? 'human' : 'bot',
  })),
});

test('Skip wait stops for a human reply even while a bot owns the turn', () => {
  const state = start(3);
  endActionPhase(state, 0);
  doCollect(state, 0);
  advanceBots(state);
  assert.equal(state.current, 1);
  assert.deepEqual(state.pendingChoice, { type: 'interrupt', player: 0 });
  const waiting = structuredClone(state);
  advanceBots(state);
  assert.deepEqual(state, waiting);
});

test('Skip wait preserves every move, pauses at day boundaries and hands off to each person', () => {
  for (const [seed, humans] of [[65, 1], [72, 1], [159, 2], [40, 3]]) {
    const state = start(seed, humans);
    const seatsSeen = new Set();
    let days = 0;
    for (let move = 0; move < 200 && state.phase !== 'gameover'; move++) {
      const expected = structuredClone(state);
      const day = state.day;
      while (expected.day === day && expected.phase !== 'gameover') {
        const who = expected.pendingChoice?.player ?? expected.current;
        if (who < humans) break;
        assert.ok(botStep(expected, who));
      }
      advanceBots(state);
      assert.deepEqual(state, expected);
      if (state.phase === 'gameover') break;
      if (state.day !== day) { days++; continue; }
      const who = state.pendingChoice?.player ?? state.current;
      assert.ok(who < humans);
      seatsSeen.add(who);
      // Supply one legal decision for the person to keep the game going.
      assert.ok(botStep(state, who));
      if (state.day !== day) days++;
    }
    assert.equal(state.phase, 'gameover');
    assert.equal(days, 2);
    assert.equal(seatsSeen.size, humans);
    const final = structuredClone(state);
    advanceBots(state);
    assert.deepEqual(state, final);
  }
});

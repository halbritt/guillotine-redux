import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTutorial } from '../shared/tutorial.js';
import { doCollect, endActionPhase, playAction, viewFor } from '../shared/engine.js';
import { lessonStep, practiceSummary } from '../public/lesson.js';

test('the guide follows a canceled choice back from a review to the intact deal', () => {
  const state = createTutorial();
  const view = viewFor(state, 0);
  const trick = { uid: state.players[0].hand[1] };
  const target = { ...trick, noble: state.line[2] };
  const active = (sel, reviewing = false) => lessonStep(view, sel, reviewing).target;
  assert.equal(active(), 'trick');
  assert.equal(active(trick), 'figure');
  assert.equal(active(target), 'distance');
  assert.equal(active(target, true), 'confirm');
  assert.equal(active(target), 'distance');
  assert.equal(active(), 'trick');
  assert.deepEqual(view, viewFor(state, 0));
});

test('progress follows three real turns, two bot turns and a double collection', () => {
  const state = createTutorial('Ada');
  const read = () => lessonStep(viewFor(state, 0), null, false, true);
  playAction(state, 0, state.players[0].hand[1], { noble: state.line[2], dist: 2 });
  for (const turn of [1, 2, 3]) {
    assert.equal(read().turn, turn);
    if (turn > 1) {
      assert.equal(read().target, 'skip');
      endActionPhase(state, 0);
    }
    assert.equal(read().target, 'collect');
    doCollect(state, 0);
    if (turn === 3) break;
    assert.equal(read().target, undefined);
    assert.match(read().cue, /Next step/);
    endActionPhase(state, 1);
    doCollect(state, 1);
  }
  assert.ok(read().complete);
  const result = practiceSummary(viewFor(state, 0).players[0]);
  assert.match(result, /10 points/);
  assert.equal(result.match(/<img /g).length, 4);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, NOBLES } from '../shared/cards.js';
import { searchCards } from '../public/guide.js';

const ids = (q, filter) => searchCards(q, filter).map(entry => entry.card.id).sort();

test('Help lists each distinct figure and trick with all and only the blocked and face-up actions', () => {
  assert.deepEqual(ids('', 'trick'), ACTIONS.map(c => c.id).sort());
  assert.deepEqual(ids('', 'blocked'), ACTIONS.filter(c => c.line).map(c => c.id).sort());
  assert.deepEqual(ids('', 'persistent'), ACTIONS.filter(c => c.persistent).map(c => c.id).sort());
  const figures = searchCards('', 'figure');
  assert.equal(figures.length, 46);
  assert.deepEqual(new Set(figures.map(c => c.card.name)), new Set(NOBLES.map(c => c.name)));
  assert.equal(searchCards().length, 96);
  assert.equal(ids('Private Security', 'figure').length, 1);
});

test('Help matches words in any order across names, titles, categories and effects', () => {
  assert.deepEqual(ids('  tech   QUERIES '), ['count', 'countess']);
  assert.deepEqual(ids('grey discard', 'figure'), ['innocent']);
  assert.deepEqual(ids('RATIO’D'), ['ratiod']);
  assert.deepEqual(ids('investments'), []);
  assert.deepEqual(ids('algorithm shuffle', 'blocked'), ['algorithm']);
  assert.deepEqual(ids('face up grey', 'persistent'), ['numb']);
  assert.deepEqual(ids('Laid Off mascot', 'figure'), ['clown']);
  assert.deepEqual(ids('queries', 'trick'), []);
});

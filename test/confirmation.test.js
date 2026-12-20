import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorial } from '../shared/tutorial.js';
import { doCollect, endActionPhase, playAction, scorePlayer, viewFor } from '../shared/engine.js';
import { reviewMarkup } from '../public/confirmation.js';

function deal(...figures) {
  const state = createTutorial('Ada');
  state.line = figures.map(id => 'n:' + id);
  return state;
}

function forecast(state, recipient = 0) {
  const view = viewFor(state, 0);
  const before = structuredClone(view);
  const result = reviewMarkup({ question: 'Depose?', collection: { view, recipient, draw: recipient === 0 } });
  assert.deepEqual(view, before);
  return result;
}

test('a gift prices every figure against the recipient’s set and support', () => {
  const s = deal('fast', 'guard', 'king');
  s.players[0].hand.push('a:afteryou#0');
  const p = s.players[1];
  p.name = 'Bo';
  p.pile = ['n:guard2', 'n:guard3'];
  p.faceups = ['a:finance-support#0'];
  const html = forecast(s, 1);
  assert.match(html, /Peter Thiel.*\+2.*Private Security.*3 × 3 = 9 points/s);
  assert.match(html, /Finance Bros&#39; Support.*\+6/s);
  assert.match(html, /Bo goes from 6 to 14 \(\+8\)/);
  assert.equal(html.match(/<img /g).length, 2);
  assert.doesNotMatch(html, /Elon Musk|Draw automatically/);
  playAction(s, 0, 'a:afteryou#0', { player: 1 });
  assert.equal(scorePlayer(s, 1).total, 14);
});

test('the paired card changes the whole pile and a day-ending figure stops a chain', () => {
  const s = deal('count', 'robespierre', 'king');
  s.extraCollects = 2;
  s.players[0].pile = ['n:countess'];
  const html = forecast(s);
  assert.match(html, /Larry Page.*Pair complete.*\+6.*Sam Altman.*End the day/s);
  assert.match(html, /Ada goes from 2 to 11 \(\+9\)/);
  assert.doesNotMatch(html, /Elon Musk/);
  endActionPhase(s, 0);
  doCollect(s, 0);
  assert.equal(scorePlayer(s, 0).total, 11);
});

test('a hidden draw ends the visible forecast even when more figures could follow', () => {
  const s = deal('rival', 'king');
  s.nobleDeck = ['n:fast'];
  s.extraCollects = 1;
  const html = forecast(s);
  assert.match(html, /Ron DeSantis.*hidden top figure.*Before the hidden draw.*Ada goes from 0 to 1/s);
  assert.doesNotMatch(html, /Peter Thiel|Elon Musk/);
  s.nobleDeck = [];
  const known = forecast(s);
  assert.doesNotMatch(known, /hidden top figure|Before the hidden draw/);
  assert.match(known, /Elon Musk.*Ada goes from 0 to 6/s);
});

test('a pass, a grey penalty and its replacement are distinct', () => {
  const s = deal('clown', 'martyr');
  const transfer = forecast(s);
  assert.match(transfer, /Mascot.*rival.*Pass on.*Ada goes from 0 to 0/s);
  s.line.shift();
  s.players[0].pile = ['n:tragic'];
  const loss = forecast(s);
  assert.match(loss, /Whistleblower.*-2.*Ada goes from -1 to -3/s);
  s.players[0].faceups = ['a:numb#0'];
  const gain = forecast(s);
  assert.match(gain, /Numb Public.*\+1.*Ada goes from 1 to 2/s);
  assert.doesNotMatch(gain, /Whistleblower/);
});

test('skip collection and unpredictable player names keep the confirmation intact', () => {
  const s = deal('duke');
  s.skipCollect = true;
  const empty = forecast(s);
  assert.match(empty, /without taking a figure.*Draw automatically/s);
  assert.doesNotMatch(empty, /Larry Ellison|<img /);
  s.skipCollect = false;
  s.players[0].name = '<Bea> & Bo';
  assert.match(forecast(s), /&lt;Bea&gt; &amp; Bo goes from 0 to 3/);
  const html = reviewMarkup({ question: 'Gift <Bea>?', detail: 'Target <Bea> & Bo.' });
  assert.doesNotMatch(html, /<Bea>/);
  assert.match(html, /Gift &lt;Bea&gt;\?.*Target &lt;Bea&gt; &amp; Bo/s);
});

test('a trick spent on a second collection can leave an empty hand', () => {
  const s = deal('innocent', 'king');
  s.players[0].hand = ['a:double#0'];
  const view = viewFor(s, 0);
  const card = view.players[0].hand[0];
  const review = reviewMarkup({ question: 'Play?', card, collection: { view: { ...view, extraCollects: 1 } } });
  assert.match(review, /The Evicted Tenant.*Elon Musk/s);
  assert.doesNotMatch(review, /Discard an Action card/);
  playAction(s, 0, card.uid);
  doCollect(s, 0);
  assert.equal(s.pendingChoice, null);
  assert.equal(s.players[0].hand.length, 1);
});

test('an earlier bonus draw can require a discard later in the same collection', () => {
  const s = deal('fast', 'innocent');
  s.players[0].hand = [];
  s.players[0].faceups = ['a:offshore#0'];
  s.actionDeck = [];
  s.actionDiscard = [];
  const empty = forecast(s);
  assert.match(empty, /No tricks left to draw/);
  assert.doesNotMatch(empty, /Discard an Action card|Offshore Support draws|Draw automatically/);
  s.actionDiscard.push('a:double#0');
  assert.match(forecast(s), /Offshore Support draws.*Discard an Action card.*Draw automatically/s);
  endActionPhase(s, 0);
  doCollect(s, 0);
  assert.equal(s.pendingChoice.type, 'discardAction');
  assert.deepEqual(s.players[0].hand, ['a:double#0']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, doCollect, endActionPhase, playAction, viewFor } from '../shared/engine.js';
import { createTutorial } from '../shared/tutorial.js';
import { figureLegal, handFor, newTricks, playerLegal } from '../public/hand.js';

const deal = seed => createGame({ seed, players: [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }] });

test('a hand preview keeps the deal, card order and original number shortcuts intact', () => {
  const state = deal(72);
  const view = viewFor(state, 0);
  const before = structuredClone(view);
  const { cards, available, hold } = handFor(view);
  assert.equal(available, 3);
  assert.equal(hold, null);
  assert.deepEqual(cards.map(item => item.card), view.players[0].hand);
  assert.deepEqual(cards.filter(item => !item.block).map(item => item.position), [3, 4, 5]);
  assert.equal(cards[0].block.label, 'No rival pile');
  assert.equal(cards[1].block.label, 'Discard empty');
  assert.deepEqual(view, before);
  assert.deepEqual(handFor(viewFor(state)).cards, []);
  const guest = handFor(viewFor(state, 1));
  assert.equal(guest.available, 0);
  assert.match(guest.hold.reason, /Ada's turn/);
  assert.ok(guest.cards.every(item => item.block === guest.hold));
});

test('missing targets and moves after the Spy give different explanations', () => {
  for (const [seed, uid, label] of [
    [77, 'subscriptions', 'No Jeff Bezos'],
    [7, 'security-front', 'No Security'],
    [219, 'margin', 'No Finance'],
    [215573, 'subscriptions', 'Already at front'],
  ]) {
    const v = viewFor(deal(seed), 0);
    const { card, block } = handFor(v).cards.find(item => item.card.uid === `a:${uid}#0`);
    assert.equal(block.label, label);
    assert.equal(block.reason.includes('Erik Prince'), seed === 215573);
    assert.equal(v.line.some(n => figureLegal(v, n, card)), false);
  }
});

test('the lesson, a pending choice and a mandatory discard have different options', () => {
  const v = viewFor(createTutorial(), 0);
  const actions = handFor(v, true);
  assert.equal(actions.available, 1);
  const play = actions.cards.find(item => !item.block);
  assert.equal(play.position, 2);
  assert.deepEqual(v.line.filter(n => figureLegal(v, n, play.card, true)).map(n => n.uid), ['n:duke']);
  const waiting = handFor({ ...v, pendingChoice: { yours: false } });
  assert.equal(waiting.available, 0);
  assert.match(waiting.hold.reason, /another player/);
  const discard = handFor({ ...v, pendingChoice: { type: 'discardAction', yours: true } }, true);
  assert.equal(discard.discarding, true);
  assert.equal(discard.available, actions.cards.length);
  assert.equal(discard.hold, null);
});

test('player targets respect public pile and hand counts, including an empty rival hand', () => {
  const v = viewFor(deal(72), 0);
  assert.equal(playerLegal(v, 0, 'callous'), true);
  assert.equal(playerLegal(v, 0, 'swapHands'), false);
  assert.equal(playerLegal(v, 1, 'peekDiscard'), true);
  assert.equal(playerLegal(v, 1, 'missed'), false);
  v.players[1].handCount = 0;
  v.players[1].pile = [v.line[0]];
  assert.equal(playerLegal(v, 1, 'peekDiscard'), false);
  assert.equal(playerLegal(v, 1, 'missed'), true);
  assert.equal(handFor(v).cards[0].block, null);
});

test('new tricks include bonus draws, survive rival turns and clear when their owner acts', () => {
  const state = createTutorial('Ada');
  state.line = ['n:lady', 'n:duke', 'n:lord'];
  const opening = viewFor(state, 0);
  endActionPhase(state, 0);
  doCollect(state, 0);
  const waiting = viewFor(state, 0);
  const fresh = newTricks(opening, waiting);
  assert.deepEqual([...fresh], state.players[0].hand.slice(-2));
  assert.deepEqual(handFor(waiting, false, fresh).cards.filter(c => c.fresh).map(c => c.position), [6, 7]);
  endActionPhase(state, 1);
  doCollect(state, 1);
  const next = viewFor(state, 0);
  assert.deepEqual(newTricks(waiting, next, fresh), fresh);
  endActionPhase(state, 0);
  assert.equal(newTricks(next, viewFor(state, 0), fresh).size, 0);
});

test('a swap marks only cards new to this seat and forgets them at a handoff', () => {
  const state = deal(10);
  const mine = viewFor(state, 0);
  const theirs = viewFor(state, 1);
  playAction(state, 0, 'a:databroker#0', { player: 1 });
  const received = viewFor(state, 0);
  const fresh = newTricks(mine, received);
  assert.equal(fresh.size, 5);
  assert.deepEqual([...fresh], theirs.players[1].hand.map(c => c.uid));
  assert.equal(newTricks(null, received, fresh).size, 0);
  assert.equal(newTricks(theirs, received, fresh).size, 0);
  assert.equal(newTricks(mine, viewFor(state), fresh).size, 0);
  assert.equal(newTricks(mine, { ...received, phase: 'gameover' }, fresh).size, 0);
});

test('an extra draw keeps new cards marked, while a card that leaves the hand loses its mark', () => {
  const state = createTutorial();
  state.phase = 'collect';
  const before = viewFor(state, 0);
  const hand = state.players[0].hand;
  const removed = hand.shift();
  const kept = hand[0];
  const incoming = state.actionDeck.pop();
  hand.push(incoming);
  const after = viewFor(state, 0);
  const earlier = new Set([removed, kept]);
  assert.deepEqual([...newTricks(before, after, earlier)], [kept, incoming]);
  assert.deepEqual([...earlier], [removed, kept]);
});

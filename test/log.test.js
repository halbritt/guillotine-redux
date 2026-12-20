import test from 'node:test';
import assert from 'node:assert/strict';
import { botStep } from '../shared/ai.js';
import { createTutorial } from '../shared/tutorial.js';
import { createGame, doCollect, endActionPhase, playAction, resolveChoice, viewFor } from '../shared/engine.js';
import { eventText, handoffSummary, logEvents, skippedMoves } from '../public/log.js';

test('the log follows actual moves, escapes player names and keeps the points earned at collection', () => {
  const s = createTutorial('Ada <img> & Co.');
  assert.equal(s.logNotes.length, 1);
  playAction(s, 0, s.players[0].hand[1], { noble: 'n:duke', dist: 2 });
  doCollect(s, 0);
  const v = viewFor(s, 1);
  const tricks = logEvents(v, 'trick');
  assert.equal(tricks.count, 1);
  assert.match(tricks.html, /Ada &lt;img&gt; &amp; Co\. plays Posted Through It/);
  assert.match(tricks.html, /Larry Ellison moves from #3 to the front/);
  assert.match(tricks.html, /Move a figure forward up to 2 places/);
  assert.match(eventText(s, -3), /Posted Through It\. Larry Ellison moves from #3 to the front\./);
  assert.equal(eventText(s, -3), eventText(v, -3));
  assert.doesNotMatch(tricks.html, /draws|<img>/);
  const figures = logEvents(v, 'figure');
  assert.equal(figures.count, 1);
  assert.match(figures.html, /<img src="\/portraits\//);
  assert.match(figures.html, /deposes Larry Ellison/);
  assert.match(figures.html, /\+3/);
  assert.deepEqual(Object.keys(v.logNotes.at(-1)).sort(), ['day', 'draw', 'id']);
  v.logNotes[0].day = 10;
  assert.equal(viewFor(s, 0).logNotes[0].day, 1);
});

test('private passes and unchosen options have no log entries or annotations', () => {
  const s = createTutorial('Ada');
  s.players[0].hand = ['a:ipo#0'];
  s.players[1].hand = ['a:algorithm#0'];
  playAction(s, 0, 'a:ipo#0');
  const options = s.pendingChoice.options;
  const history = seat => {
    const { log, logNotes } = viewFor(s, seat);
    return { log, logNotes };
  };
  const peek = history(1);
  assert.deepEqual(peek, history(0));
  assert.deepEqual(peek.logNotes.at(-1), { day: 1, id: 2, trick: 'ipo' });
  assert.ok(options.every(uid => !JSON.stringify(peek).includes(uid)));
  resolveChoice(s, 0, { noble: options[0] });
  const before = history(0);
  assert.equal(s.pendingChoice.type, 'interrupt');
  assert.doesNotMatch(JSON.stringify(before), /algorithm/i);
  resolveChoice(s, 1, { play: false });
  assert.deepEqual(history(0), before);
  assert.deepEqual(history(null), before);
});

test('a forced transfer records the recipient’s change only when they receive the figure', () => {
  const s = createTutorial();
  s.line[0] = 'n:clown';
  endActionPhase(s, 0);
  doCollect(s, 0);
  const events = () => logEvents(viewFor(s, 1), 'figure');
  assert.doesNotMatch(events().html, /log-points/);
  resolveChoice(s, 0, { player: 1 });
  assert.match(events().html, /Mascot to Citizen Bot/);
  assert.match(events().html, /log-points loss">-2/);
});

test('the newest 80 events retain their day, order and identity as the log fills', () => {
  const s = createGame({ seed: 72, players: [{ name: 'Ada' }, { name: 'Bo' }] });
  let checked = false;
  for (let i = 0; s.phase !== 'gameover' && i < 500; i++) {
    botStep(s, s.pendingChoice?.player ?? s.current);
    const v = viewFor(s, 0);
    assert.equal(v.logNotes.length, v.log.length);
    assert.equal(v.logNotes.at(-1).day, s.day);
    if (s.log.length <= 80) continue;
    checked = true;
    assert.equal(v.log.length, 80);
    assert.equal(eventText(s, -80), eventText(v, 0));
    assert.deepEqual(v.logNotes.map(n => n.id), Array.from({ length: 80 }, (_, k) => s.log.length - 79 + k));
    const all = logEvents(v, 'all');
    assert.equal(all.count, 80);
    assert.deepEqual([...all.html.matchAll(/data-event="(\d+)"/g)].map(m => Number(m[1])),
      v.logNotes.map(n => n.id).reverse());
    assert.deepEqual([...all.html.matchAll(/ Day (\d+)<\/h3>/g)].map(m => Number(m[1])),
      [...new Set(v.logNotes.map(n => n.day))].reverse());
  }
  assert.ok(checked);
});

test('pass-and-play covers use the public front and three latest public events', () => {
  const s = createTutorial('Ada <img> & Co.');
  const opening = handoffSummary(viewFor(s));
  assert.match(opening, /Hands hidden.*Day 1.*Front of the line.*The Gig Courier/s);
  assert.doesNotMatch(opening, /Posted Through It|Fountain of Buybacks|Algorithm Update/);
  playAction(s, 0, s.players[0].hand[1], { noble: 'n:duke', dist: 2 });
  doCollect(s, 0);
  const visible = viewFor(s);
  const summary = handoffSummary(visible);
  assert.match(summary, /Front of the line.*The Gig Courier/s);
  assert.match(summary, /draws an Action card.*Ada &lt;img&gt; &amp; Co\. deposes Larry Ellison.*\+3.*plays Posted Through It/s);
  assert.equal(summary.match(/<li>/g).length, 3);
  assert.doesNotMatch(summary, /Practice day|Fountain of Buybacks|Algorithm Update|Ada <img>/);
  for (const seat of [0, 1]) {
    assert.equal(handoffSummary(viewFor(s, seat)), summary);
  }
  assert.doesNotMatch(handoffSummary({ ...visible, line: [] }), /Front of the line/);
});

test('a skipped interval counts scored figures once and excludes earlier tricks', () => {
  const notes = [
    { id: 17, trick: 'algorithm' },
    { id: 18, figure: 'clown' },
    { id: 19, figure: 'clown', gain: -1 },
    { id: 20, trick: 'rebrand' },
    { id: 21, figure: 'duke', gain: 3 },
  ];
  const recap = skippedMoves(notes, 17);
  assert.match(recap, /2 collected · 1 trick</);
  assert.equal(recap.match(/<img/g).length, 2);
  assert.equal(skippedMoves(notes, 19), '');
});

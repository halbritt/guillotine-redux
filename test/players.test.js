import test from 'node:test';
import assert from 'node:assert/strict';
import { playerName, seatLabels } from '../public/players.js';

test('short seat labels preserve full names, and only strip the game’s bot suffix', () => {
  const players = [
    { name: 'Sam Bot', isYou: true },
    { name: 'Madame Defarge-Bot', type: 'bot' },
    { name: 'Citoyen Bot', type: 'bot' },
    { name: 'Sans-Culotte-Bot', type: 'bot' },
    { name: 'Ægir' },
  ];
  assert.deepEqual(players.map(playerName), ['Sam Bot', 'Madame Defarge', 'Citoyen', 'Sans-Culotte', 'Ægir']);
  assert.deepEqual(seatLabels(players, false), ['You', 'Madame', 'Citoyen', 'Sans', 'Ægir']);
  assert.deepEqual(seatLabels(players, true), ['You', 'MD', 'Cit', 'SC', 'Ægi']);
  assert.equal(players[1].name, 'Madame Defarge-Bot');
});

test('duplicate names, initials and seat numbers keep unique labels', () => {
  const players = ['Me', 'YOU', 'Lee Adams', 'lee Ash', '#2'].map((name, i) => ({ name, isYou: i === 0 }));
  for (const compact of [true, false]) {
    assert.deepEqual(seatLabels(players, compact), ['You', '#2', '#3', '#4', '#5']);
  }
  assert.deepEqual(seatLabels([{ name: '𠮷田太郎' }, { name: '𠮷田海' }], true), ['𠮷田太', '𠮷田海']);
});

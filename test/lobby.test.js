import test from 'node:test';
import assert from 'node:assert/strict';
import { inviteCode, inviteLink, roomCode } from '../public/lobby.js';

const page = new URL('https://table.example/play/?theme=paper&room=ABCD#rules');

test('a shared link carries only the code for the new room', () => {
  assert.equal(inviteLink(page, 'WX7Y'), 'https://table.example/play/?room=WX7Y');
  assert.equal(page.search, '?theme=paper&room=ABCD');
  assert.equal(page.hash, '#rules');
});

test('an invite accepts four characters or a link to this game', () => {
  assert.equal(inviteCode(' wx7y ', page), 'WX7Y');
  assert.equal(inviteCode(inviteLink(page, 'ABC1'), page), 'ABC1');
  assert.equal(inviteCode('https://table.example/play/?room=dd77#rules', page), 'DD77');
  assert.equal(roomCode('aBc3'), 'ABC3');
});

test('an incomplete code, a different site or a link to two rooms stays invalid', () => {
  for (const input of ['', 'ABC', 'ABCD1', 'A B!', 'room=ABCD', 'https://table.example/play/',
    'https://other.example/play/?room=ABCD', 'https://table.example/elsewhere?room=ABCD',
    'https://table.example/play/?room=ABCD&room=EFGH', 'https://table.example/play/?room=ABCD5']) {
    assert.equal(inviteCode(input, page), '', input);
  }
});

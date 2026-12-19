import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { credits, portraitBrief } from '../art/brief.js';
import { NOBLES } from '../shared/cards.js';
import { portraits } from '../shared/portraits.js';

const pictures = Object.entries(credits.pictures);
const directory = new URL('../public/portraits/', import.meta.url);
const sorted = (list) => [...list].sort();

test('every card has a local portrait, accurate name, alt text and a source record', () => {
  const ids = sorted(NOBLES.map(c => c.id));
  assert.deepEqual(sorted(Object.keys(portraits)), ids);
  assert.deepEqual(sorted(pictures.flatMap(([, p]) => p.cards)), ids);
  for (const [asset, picture] of pictures) {
    const { name, color, kind, cards } = picture;
    for (const id of cards) {
      const card = NOBLES.find(c => c.id === id);
      assert.equal(card.name, name, id);
      assert.equal(card.color, color, id);
      const expectedKind = color === 'grey' ? 'people'
        : (id === 'pissboy' || /^guard[2-5]?$/.test(id)) ? 'generic' : 'likeness';
      assert.equal(kind, expectedKind, id);
      const { src, alt } = portraits[id];
      assert.equal(src, `/portraits/${asset}.webp`, id);
      assert.ok(alt.trim().length > 20, id);
      if (kind === 'likeness') {
        assert.ok(alt.includes(name), id);
        assert.ok(picture.brief.includes(name), id);
      }
      const { prompt, styleReference } = portraitBrief(id);
      assert.ok(prompt.includes(picture.brief), id);
      assert.ok(prompt.includes(color === 'grey' ? credits.newsprint : credits.palette[color]), id);
      if (styleReference) {
        assert.match(credits.styleSources[styleReference].sourceSha256, /^[a-f\d]{64}$/, id);
        assert.ok(prompt.includes(credits.styleInstruction), id);
      }
    }
  }
  assert.throws(() => portraitBrief('unknown'), /No portrait record/);
});

test('only the five generic guards share an image and all published files are accounted for', () => {
  assert.equal(pictures.length, 46);
  assert.equal(pictures.filter(([, p]) => p.kind === 'likeness').length, 37);
  assert.deepEqual(pictures.filter(([, p]) => p.cards.length > 1).map(([, p]) => p.cards),
    [['guard', 'guard2', 'guard3', 'guard4', 'guard5']]);
  assert.deepEqual(sorted(readdirSync(directory)), sorted(pictures.map(([asset]) => `${asset}.webp`)));
  const hashes = new Set();
  for (const [id, picture] of pictures) {
    assert.match(picture.sourceFile, /^[\w.-]+\.png$/);
    assert.match(picture.sourceSha256, /^[a-f\d]{64}$/);
    const data = readFileSync(new URL(`${id}.webp`, directory));
    assert.equal(data.toString('ascii', 0, 4), 'RIFF', id);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', id);
    assert.equal(data.readUInt32LE(4) + 8, data.length, id);
    const hash = createHash('sha256').update(data).digest('hex');
    assert.equal(hash, picture.webpSha256, id);
    hashes.add(hash);
  }
  assert.equal(hashes.size, pictures.length);
});

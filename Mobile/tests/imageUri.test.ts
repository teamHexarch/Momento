import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageUri } from '../src/ui/imageUri.ts';

const base = 'https://api.hexarch.org/api/albums/a1/cover/tok';

test('an album cover object gives its thumbnail, or its full picture when asked', () => {
  // What the server sends for an album with a host cover: this object reaching <Image> closed the app
  const cover = { source: 'host', url: base, thumbUrl: `${base}?size=thumb` };
  assert.equal(imageUri(cover), `${base}?size=thumb`);
  assert.equal(imageUri(cover, 'full'), base);
});

test('a cover with only one size falls back to the other', () => {
  assert.equal(imageUri({ source: 'top', url: base }), base);
  assert.equal(imageUri({ source: 'top', thumbUrl: base }, 'full'), base);
});

test('a plain address passes through', () => {
  assert.equal(imageUri(' https://example.org/a.jpg '), 'https://example.org/a.jpg');
  assert.equal(imageUri('file:///data/a.jpg'), 'file:///data/a.jpg');
});

test('anything that is not an address gives nothing, so the placeholder shows', () => {
  for (const v of [undefined, null, '', '   ', 'not a url', 42, true, [], {}, { url: 7 }, { thumbUrl: { url: base } }]) {
    assert.equal(imageUri(v), undefined, JSON.stringify(v));
  }
});

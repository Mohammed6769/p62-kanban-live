import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avatarColor, checkAvatar, initialsOf } from '../src/lib/avatar.ts';

test('initials come from the first two words, with a fallback', () => {
  assert.equal(initialsOf('Ana Maria Pop'), 'AM');
  assert.equal(initialsOf('  ioana '), 'I');
  assert.equal(initialsOf(''), '?');
});

test('the avatar color is stable for a name and never gray', () => {
  assert.equal(avatarColor('Ana'), avatarColor('Ana'));
  for (const name of ['a', 'bb', 'Ion Popescu', 'Zed']) assert.notEqual(avatarColor(name), 'gray');
});

test('only PNG, JPEG and WebP up to 1 MB are accepted', () => {
  assert.equal(checkAvatar({ type: 'image/png', size: 1000 }), null);
  assert.equal(checkAvatar({ type: 'image/jpeg', size: 1_000_000 }), null);
  assert.equal(checkAvatar({ type: 'image/webp', size: 5 }), null);
  assert.match(checkAvatar({ type: 'image/gif', size: 5 })!, /PNG, JPEG or WebP/);
  assert.match(checkAvatar({ type: 'image/png', size: 1_000_001 })!, /1 MB/);
});

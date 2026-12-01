import assert from 'node:assert/strict';
import { test } from 'node:test';
import { differingFields, lastChange, resolve } from '../src/lib/conflict.ts';
import { fieldsOf } from '../src/lib/drafts.ts';
import { card, event } from './fixtures.ts';

const server = card({ title: 'theirs', labels: ['Export'], version: 2 });
const mine = { ...fieldsOf(card()), title: 'mine' };

test('every field that differs between the draft and the server is listed', () => {
  assert.deepEqual(differingFields(mine, server), ['title', 'labels']);
  assert.deepEqual(differingFields(fieldsOf(server), server), []);
});

test('nothing is chosen in advance: each listed field needs a choice', () => {
  assert.equal(resolve(mine, server, {}).complete, false);
  assert.equal(resolve(mine, server, { title: { keep: 'mine' } }).complete, false);
});

test('mine is sent, server is left alone, merged sends the typed value', () => {
  assert.deepEqual(resolve(mine, server, { title: { keep: 'mine' }, labels: { keep: 'server' } }),
    { complete: true, changes: { title: 'mine' } });
  assert.deepEqual(resolve(mine, server, { title: { keep: 'merged', value: 'both' }, labels: { keep: 'server' } }),
    { complete: true, changes: { title: 'both' } });
});

test('who and when come from the latest history entry that changed the field', () => {
  const history = [
    event(1, 'card.updated', { changes: { title: { from: 'a', to: 'b' } } }),
    event(2, 'card.updated', { changes: { labels: { from: [], to: ['Export'] } } }),
  ];
  assert.equal(lastChange(history, 'title')!.seq, 1);
  assert.equal(lastChange(history, 'description'), undefined);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCard, applyEvent, fromSnapshot } from '../src/lib/store.ts';
import { card, columns, event } from './fixtures.ts';

const start = () => fromSnapshot({ board: { id: 'b', name: 'Board', lastSeq: 5 }, columns, cards: [card()], labels: [] });

test('an event is applied once, by sequence number', () => {
  const moved = event(6, 'card.moved', { card: card({ columnId: 'ready', version: 2 }), fromColumnId: 'check' });
  const once = applyEvent(start(), moved);
  assert.equal(once.cards.c1!.columnId, 'ready');
  assert.equal(once.lastSeq, 6);
  assert.equal(applyEvent(once, moved), once);
  assert.equal(applyEvent(once, event(3, 'card.deleted', { title: 'x' })), once);
});

test('reply and event may come in either order, and an older card never replaces a newer one', () => {
  const newer = card({ title: 'new', version: 3 });
  const replyFirst = applyEvent(applyCard(start(), newer), event(6, 'card.updated', { card: card({ title: 'old', version: 2 }) }));
  assert.equal(replyFirst.cards.c1!.title, 'new');
  assert.equal(replyFirst.lastSeq, 6);
});

test('a late reply does not bring back an archived or deleted card', () => {
  const archived = applyEvent(start(), event(6, 'card.archived', { card: card({ version: 2, archivedAt: 'x' }) }));
  assert.equal(archived.cards.c1, undefined);
  assert.equal(applyCard(archived, card({ version: 1 })).cards.c1, undefined);
  const restored = applyEvent(archived, event(7, 'card.restored', { card: card({ version: 3, columnId: 'ready' }) }));
  assert.equal(restored.cards.c1!.columnId, 'ready');
  const deleted = applyEvent(restored, event(8, 'card.deleted', { title: 'x' }));
  assert.equal(applyCard(deleted, card({ version: 99 })).cards.c1, undefined);
});

test('column events add, rename and reorder; comment events mark the card as changed', () => {
  let state = applyEvent(start(), event(6, 'column.created', { column: { id: 'n', name: 'New', kind: null, position: 'a5' } }, null));
  state = applyEvent(state, event(7, 'column.moved', { column: { id: 'n', name: 'New', kind: null, position: 'Zz' } }, null));
  state = applyEvent(state, event(8, 'column.renamed', { column: { id: 'n', name: 'Renamed', kind: null, position: 'Zz' } }, null));
  assert.equal(state.columns[0]!.name, 'Renamed');
  assert.equal(state.columns.length, 6);
  assert.equal(applyEvent(state, event(9, 'comment.added', { comment: {} })).touched.c1, 9);
});

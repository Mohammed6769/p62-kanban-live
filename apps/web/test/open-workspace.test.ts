import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDraftStore, fieldsOf } from '../src/lib/drafts.ts';
import { activeFilters, matches, noFilters } from '../src/lib/filters.ts';
import { describeEvent, formatValue } from '../src/lib/history.ts';
import * as p from '../src/lib/permissions.ts';
import { applyEvent, fromSnapshot } from '../src/lib/store.ts';
import { card, columns, event, labels, memoryStorage } from './fixtures.ts';

const start = () => fromSnapshot({ board: { id: 'b', name: 'Board', lastSeq: 5 }, columns, cards: [card()], labels });

test('label events add, rename, recolor and delete board labels, keeping their order', () => {
  let state = applyEvent(start(), event(6, 'label.created', { label: { id: 'v', name: 'Verificat', color: 'teal' } }, null));
  state = applyEvent(state, event(7, 'label.updated', { label: { id: 'urgent', name: 'Hot', color: 'pink' } }, null));
  assert.deepEqual(state.labels.map((l) => l.name), ['Hot', 'Export', 'Verificat']);
  state = applyEvent(state, event(8, 'label.deleted', { labelId: 'urgent' }, null));
  assert.deepEqual(state.labels.map((l) => l.id), ['export', 'v']);
});

test('a deleted column leaves the board', () => {
  const state = applyEvent(start(), event(6, 'column.deleted', { columnId: 'prep', name: 'x' }, null));
  assert.deepEqual(state.columns.map((c) => c.id), ['check', 'ready', 'reserved', 'sold']);
});

test('a filter on a deleted label is dropped instead of hiding every card', () => {
  const filters = activeFilters({ ...noFilters, labels: ['gone', 'export'] }, labels);
  assert.deepEqual(filters.labels, ['export']);
  assert.deepEqual(activeFilters({ ...noFilters, labels: ['gone'] }, labels).labels, []);
  assert.equal(matches(card(), activeFilters({ ...noFilters, labels: ['gone'] }, labels), { userId: 'me', columns, now: new Date() }), true);
});

test('a deleted label leaves drafts; a draft that only added it is removed', () => {
  const store = createDraftStore(memoryStorage(), 'u1');
  store.edit(card(), { ...fieldsOf(card()), labels: ['gone'] }, false);
  store.edit(card({ id: 'c2', labels: ['gone', 'export'] }), { ...fieldsOf(card()), title: 'mine', labels: ['gone', 'export'] }, true);
  store.pruneLabels(['urgent', 'export']);
  assert.equal(store.get('c1'), undefined);
  assert.deepEqual(store.get('c2')!.values.labels, ['export']);
  assert.deepEqual(store.get('c2')!.base.labels, ['export']);
  assert.equal(store.get('c2')!.values.title, 'mine');
});

test('label values show names, whether they are ids or names saved in history', () => {
  assert.equal(formatValue('labels', ['urgent', 'export'], [], labels), 'Urgent, Export');
  assert.equal(formatValue('labels', ['Old name'], []), 'Old name');
});

test('history names columns as they were, even after they are deleted', () => {
  const moved = event(1, 'card.moved', { card: card({ columnId: 'x' }), fromColumnId: 'y', fromColumnName: 'Transport', toColumnName: 'Parking' });
  assert.equal(describeEvent(moved, { columns, users: [] }), 'moved the card from Transport to Parking');
});

test('invite, label and column rights by role', () => {
  assert.deepEqual(p.invitableRoles('coordinator'), ['coordinator', 'member', 'guest']);
  assert.deepEqual(p.invitableRoles('member'), ['member', 'guest']);
  assert.deepEqual(p.invitableRoles('guest'), []);
  assert.equal(p.canManageLabels('member'), true);
  assert.equal(p.canManageLabels('guest'), false);
  assert.equal(p.canDeleteLabel('member'), false);
  assert.equal(p.canDeleteLabel('coordinator'), true);
});

test('restore goes to the ready column, or else the first active column', () => {
  assert.equal(p.restoreColumn(columns)!.id, 'ready');
  assert.equal(p.restoreColumn(columns.filter((c) => c.id !== 'ready'))!.id, 'check');
});

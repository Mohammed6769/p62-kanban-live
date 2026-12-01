import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeEvent } from '../src/lib/history.ts';
import { insertMention, mentionAt, suggestions } from '../src/lib/mentions.ts';
import { columns, event } from './fixtures.ts';

const users = [
  { id: 'u1', username: 'ana', role: 'coordinator' as const },
  { id: 'u2', username: 'andrei', role: 'member' as const },
  { id: 'u3', username: 'anca', role: 'guest' as const },
];

test('@ suggestions list Coordinators and Members, never Guests', () => {
  assert.deepEqual(suggestions(users, 'an').map((u) => u.username), ['ana', 'andrei']);
});

test('a mention is found at the caret, not inside an email address, and is inserted', () => {
  assert.deepEqual(mentionAt('hi @an', 6), { start: 3, query: 'an' });
  assert.equal(mentionAt('a@an', 4), null);
  assert.equal(mentionAt('@an done', 8), null);
  assert.deepEqual(insertMention('hi @an!', { start: 3, query: 'an' }, 'andrei'), { text: 'hi @andrei !', caret: 11 });
});

test('history says what happened in plain words', () => {
  const context = { columns, users };
  assert.equal(describeEvent(event(1, 'card.created', {}), context), 'created the card');
  assert.equal(describeEvent(event(2, 'card.moved', { fromColumnId: 'check', card: { columnId: 'ready' } }), context),
    'moved the card from De verificat / Achiziție to Gata de vânzare');
  assert.equal(describeEvent(event(3, 'card.moved', { fromColumnId: 'ready', card: { columnId: 'ready' } }), context),
    'reordered the card in Gata de vânzare');
  assert.equal(describeEvent(event(4, 'card.updated', { changes: { assigneeId: { from: null, to: 'u2' }, dueDate: { from: null, to: '2026-12-05' } } }), context),
    'changed Assignee: none → andrei; Due date: none → 2026-12-05');
});

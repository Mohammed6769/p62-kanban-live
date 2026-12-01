import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDueSoon, isOverdue, matches, noFilters } from '../src/lib/filters.ts';
import { card, columns } from './fixtures.ts';

test('overdue starts when the due day ends in Europe/Bucharest', () => {
  const due = card({ dueDate: '2026-12-01' });
  assert.equal(isOverdue(due, columns, new Date('2026-12-01T21:59:00Z')), false);
  assert.equal(isOverdue(due, columns, new Date('2026-12-01T22:00:00Z')), true);
});

test('a delivered card or a card without a due date is never overdue', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  assert.equal(isOverdue(card({ dueDate: '2026-12-01', columnId: 'sold' }), columns, now), false);
  assert.equal(isOverdue(card(), columns, now), false);
});

test('due soon is the 48 hours before the end of the due day, in winter and summer time', () => {
  const winter = card({ dueDate: '2026-12-03' });
  assert.equal(isDueSoon(winter, new Date('2026-12-01T21:59:00Z')), false);
  assert.equal(isDueSoon(winter, new Date('2026-12-01T22:00:00Z')), true);
  assert.equal(isDueSoon(winter, new Date('2026-12-03T22:00:00Z')), false);
  const summer = card({ dueDate: '2026-07-03' });
  assert.equal(isDueSoon(summer, new Date('2026-07-01T20:59:00Z')), false);
  assert.equal(isDueSoon(summer, new Date('2026-07-01T21:00:00Z')), true);
});

test('different filters must all match; any selected label can match', () => {
  const context = { userId: 'me', columns, now: new Date('2026-12-10T00:00:00Z') };
  const mine = card({ assigneeId: 'me', labels: ['Export'], dueDate: '2026-12-01' });
  assert.equal(matches(mine, noFilters, context), true);
  assert.equal(matches(mine, { mine: true, overdue: true, labels: ['Urgent', 'Export'] }, context), true);
  assert.equal(matches(mine, { ...noFilters, labels: ['Urgent'] }, context), false);
  assert.equal(matches({ ...mine, assigneeId: 'other' }, { ...noFilters, mine: true }, context), false);
  assert.equal(matches({ ...mine, dueDate: null }, { ...noFilters, overdue: true }, context), false);
});

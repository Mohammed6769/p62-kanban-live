import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardsIn, columnAnchor, dropAnchor, optimisticPosition, stepAnchor } from '../src/lib/order.ts';
import { card, columns } from './fixtures.ts';

test('cards are ordered bytewise by position, not by locale', () => {
  const cards = [card({ id: 'lower', position: 'a0' }), card({ id: 'upper', position: 'Zz' }), card({ id: 'other', columnId: 'ready' })];
  assert.deepEqual(cardsIn(cards, 'check').map((c) => c.id), ['upper', 'lower']);
});

test('a drop goes after the visible card above it, at the top when there is none', () => {
  assert.equal(dropAnchor(['a', 'b', 'c'], 'c', 0), null);
  assert.equal(dropAnchor(['a', 'b', 'c'], 'c', 1), 'a');
  assert.equal(dropAnchor(['a', 'b', 'c'], 'a', 2), 'c');
  assert.equal(dropAnchor([], 'x', 0), null);
});

test('move up and down give the new anchor, or nothing at the ends', () => {
  assert.deepEqual(stepAnchor(['a', 'b', 'c'], 'c', 'up'), { afterCardId: 'a' });
  assert.deepEqual(stepAnchor(['a', 'b', 'c'], 'b', 'up'), { afterCardId: null });
  assert.deepEqual(stepAnchor(['a', 'b', 'c'], 'a', 'down'), { afterCardId: 'b' });
  assert.equal(stepAnchor(['a', 'b'], 'a', 'up'), null);
  assert.equal(stepAnchor(['a', 'b'], 'b', 'down'), null);
});

test('columns move left and right', () => {
  assert.deepEqual(columnAnchor(columns, 'prep', 'left'), { afterColumnId: null });
  assert.deepEqual(columnAnchor(columns, 'prep', 'right'), { afterColumnId: 'ready' });
  assert.equal(columnAnchor(columns, 'check', 'left'), null);
  assert.equal(columnAnchor(columns, 'sold', 'right'), null);
});

test('the optimistic position is a fractional key between the neighbours', () => {
  const column = [card({ id: 'a', position: 'a0' }), card({ id: 'b', position: 'a1' })];
  const between = optimisticPosition(column, 'x', 'a');
  assert.ok('a0' < between && between < 'a1');
  assert.ok(optimisticPosition(column, 'x', null) < 'a0');
  assert.ok(optimisticPosition(column, 'x', 'b') > 'a1');
});

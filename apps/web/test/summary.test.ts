import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checklistOf, formatEur, minimumPrice, summarize } from '../src/lib/summary.ts';
import type { Column } from '../src/lib/types.ts';
import { card, columns } from './fixtures.ts';

test('checklist counts ☑ and ☐ lines', () => {
  assert.deepEqual(checklistOf('VIN 1\n\n☑ One\n☑ Two\n☐ Three\n☐ Four'), { done: 2, total: 4 });
  assert.equal(checklistOf('no list here'), null);
  assert.deepEqual(checklistOf('  ☑ indented'), { done: 1, total: 1 });
});

test('the minimum price is read from the description', () => {
  assert.equal(minimumPrice('Minimum price 38 500 EUR.'), 38500);
  assert.equal(minimumPrice('minimum price: 27,900 EUR'), 27900);
  assert.equal(minimumPrice('Minimum price 1.250.000 EUR'), 1250000);
  assert.equal(minimumPrice('Price negotiable'), null);
});

test('prices are formatted as EUR with a space separator', () => {
  assert.equal(formatEur(38500).replace(/\s/g, ' '), '38 500 €');
});

test('the summary ignores delivered cards and sums the minimum prices', () => {
  const now = new Date('2026-12-10T00:00:00Z');
  const cards = [
    card({ id: 'a', description: 'Minimum price 10 000 EUR.', dueDate: '2026-12-01' }),
    card({ id: 'b', columnId: 'ready', description: 'Minimum price 20 000 EUR.' }),
    card({ id: 'c', columnId: 'sold', description: 'Minimum price 99 000 EUR.', dueDate: '2026-12-01' }),
    card({ id: 'd', columnId: 'ready' }),
  ];
  assert.deepEqual(summarize(cards, columns, now), { active: 3, done: 1, overdue: 1, value: 30000, priced: 2 });
});

test('a plain Done column counts as done and its cards are never overdue', () => {
  const now = new Date('2026-12-10T00:00:00Z');
  const plain: Column[] = [
    { id: 'todo', name: 'To Do', kind: null, position: 'a0' },
    { id: 'finished', name: 'Done', kind: 'done', position: 'a1' },
  ];
  const cards = [
    card({ id: 'a', columnId: 'todo', dueDate: '2026-12-01' }),
    card({ id: 'b', columnId: 'finished', dueDate: '2026-12-01' }),
    card({ id: 'c', columnId: 'finished' }),
  ];
  assert.deepEqual(summarize(cards, plain, now), { active: 1, done: 2, overdue: 1, value: 0, priced: 0 });
});

test('any EUR amount in a description counts as a price, so budgets show on non-fleet boards', () => {
  assert.equal(minimumPrice('Budget 4 500 EUR for ads'), 4500);
  assert.equal(minimumPrice('Costs 1.200 €'), 1200);
  assert.equal(minimumPrice('Minimum price 900 EUR, list price 2 000 EUR'), 900);
  assert.equal(minimumPrice('Ship 12 boxes by Friday'), null);
});

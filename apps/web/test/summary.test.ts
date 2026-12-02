import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checklistOf, formatEur, minimumPrice, summarize } from '../src/lib/summary.ts';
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
  assert.deepEqual(summarize(cards, columns, now), { active: 3, ready: 2, overdue: 1, value: 30000, priced: 2 });
});

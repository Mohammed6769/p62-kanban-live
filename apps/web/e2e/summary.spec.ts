import { CHECK, cardIn, column, COORDINATOR, expect, makeCard, openCard, signIn, test, unique } from './helpers.ts';

test('cards show checklist progress and price; the summary strip filters overdue cards', async ({ openAs }) => {
  const token = await signIn(COORDINATOR);
  const yesterday = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
  const title = unique('Truck ');
  await makeCard(token, CHECK, title, { description: 'Minimum price 31 500 EUR.\n\n☑ Papers\n☑ Scan\n☐ Test drive\n☐ Offer', dueDate: yesterday });
  const page = await openAs({ token });
  const card = cardIn(column(page, CHECK), title);
  await expect(card.getByText('2/4')).toBeVisible();
  await expect(card.getByRole('progressbar', { name: 'Checklist: 2 of 4 done' })).toBeVisible();
  await expect(card.getByText('31 500 €')).toBeVisible();
  const summary = page.getByRole('list', { name: 'Board summary' });
  await expect(summary).toContainText('Portfolio value');
  const alerts = summary.getByRole('button', { name: /Overdue alerts/ });
  await alerts.click();
  await expect(alerts).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('checkbox', { name: 'Overdue' })).toBeChecked();
  await expect(page.getByRole('button', { name: '+ Add column' })).toBeVisible();
  await openCard(page, title);
});

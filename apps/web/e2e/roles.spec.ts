import { apiMove, CHECK, PREP, SOLD, api, cardIn, column, dialog, expect, makeCard, makeUser, openCard, test } from './helpers.ts';

const CHANGE_BUTTONS = /Add card|Add column|Column menu|Move to…|Drag card|Save|Discard|Archive card|Delete card|Add comment|Create card|Restore|Mark all read|Invite|Review conflict|Manage labels|Delete column/;

test('a Guest sees a strictly read-only UI', async ({ openAs }) => {
  const coordinator = await makeUser('coordinator');
  const card = await makeCard(coordinator.token, CHECK, undefined, { description: 'minimum 30 000 EUR' });
  const archived = await makeCard(coordinator.token, CHECK);
  await api('POST', `/api/cards/${archived.id}/archive`, coordinator.token, { version: archived.version });
  const page = await openAs(await makeUser('guest'));
  await expect(cardIn(page, card.title)).toBeVisible();
  await expect(page.getByRole('button', { name: CHANGE_BUTTONS })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Notifications/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Admin|Invite/ })).toHaveCount(0);
  await expect(page.getByLabel('Mine')).toHaveCount(0);

  const box = await openCard(page, card.title);
  await expect(box).toContainText('minimum 30 000 EUR');
  await expect(box.getByRole('textbox')).toHaveCount(0);
  await expect(box.getByRole('combobox')).toHaveCount(0);
  await expect(box.getByRole('checkbox')).toHaveCount(0);
  await expect(box.getByRole('button', { name: CHANGE_BUTTONS })).toHaveCount(0);
  await expect(box.getByRole('region', { name: 'Card history' })).toContainText('created the card');

  await page.goto('/archived');
  await expect(page.getByRole('row', { name: new RegExp(archived.title) })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore' })).toHaveCount(0);
  await page.goto('/admin');
  await expect(page.getByText('Only the Coordinator can open this page.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('a Member cannot manage columns or move into or out of Vândut & Livrat', async ({ openAs }) => {
  const coordinator = await makeUser('coordinator');
  const card = await makeCard(coordinator.token, CHECK);
  const sold = await apiMove(coordinator.token, await makeCard(coordinator.token, CHECK), SOLD);
  const page = await openAs(await makeUser('member'));
  await expect(cardIn(page, card.title)).toBeVisible();
  await expect(page.getByRole('button', { name: /Add column|Column menu/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  await expect(column(page, SOLD).getByRole('button', { name: /Add card|Move to…|Drag card/ })).toHaveCount(0);
  await cardIn(page, card.title).getByRole('button', { name: 'Move to…' }).click();
  await expect(page.getByRole('button', { name: PREP, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: SOLD, exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  const box = await openCard(page, sold.title);
  await expect(box).toContainText('Only the Coordinator can edit delivered cards.');
  await expect(box.getByRole('button', { name: /Save changes|Archive card|Delete card|Move to…/ })).toHaveCount(0);
  await box.getByLabel('Write a comment, @ to mention').fill('delivered note');
  await box.getByRole('button', { name: 'Add comment' }).click();
  await expect(box.getByRole('region', { name: 'Comments' })).toContainText('delivered note');
});

test('the Coordinator adds, renames and reorders columns', async ({ openAs }) => {
  const coordinator = await makeUser('coordinator');
  const page = await openAs(coordinator);
  const name = `Column ${coordinator.username.slice(-6)}`;
  await page.getByRole('button', { name: 'Add column' }).click();
  await dialog(page, 'New column').getByLabel('Name').fill(name);
  await dialog(page, 'New column').getByRole('button', { name: 'Add column' }).click();
  await expect(column(page, name)).toBeVisible();
  await page.getByRole('button', { name: `Column menu: ${name}` }).click();
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await dialog(page, 'Rename column').getByLabel('Name').fill(`${name} renamed`);
  await dialog(page, 'Rename column').getByRole('button', { name: 'Rename column' }).click();
  await expect(column(page, `${name} renamed`)).toBeVisible();
  const index = () => page.locator('[data-column-id]').evaluateAll(
    (all, wanted) => all.findIndex((c) => c.getAttribute('aria-label') === wanted), `${name} renamed`);
  const before = await index();
  await page.getByRole('button', { name: `Column menu: ${name} renamed` }).click();
  await page.getByRole('button', { name: 'Move left', exact: true }).click();
  await expect.poll(index).toBe(before - 1);
});

test('presence shows who is on the board and on an open card', async ({ openAs }) => {
  const one = await makeUser('member');
  const two = await makeUser('guest');
  const card = await makeCard(one.token, CHECK);
  const page = await openAs(one);
  const watcher = await openAs(two);
  await expect(page.getByRole('list', { name: 'Online now' }).getByRole('listitem', { name: two.username })).toBeVisible();
  await openCard(watcher, card.title);
  await expect(cardIn(page, card.title).getByRole('listitem', { name: two.username })).toBeVisible();
  const box = await openCard(page, card.title);
  await expect(box.getByRole('list', { name: 'Viewing this card' }).getByRole('listitem', { name: two.username })).toBeVisible();
  await watcher.context().close();
  await expect(page.getByRole('listitem', { name: two.username })).toHaveCount(0);
});

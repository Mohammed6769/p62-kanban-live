import { api, CHECK, cardIn, COORDINATOR, dialog, expect, getCard, makeCard, makeUser, openCard, signIn, test } from './helpers.ts';

test('offline in the conflict dialog: merged text stays editable, saving waits for a fresh server version', async ({ openAs }) => {
  const mine = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await box.getByLabel('Description').fill('mine');
  const first = (await api('PATCH', `/api/cards/${card.id}`, mine.token, { version: card.version, changes: { description: 'first' } })).card;
  await box.getByRole('button', { name: 'Save changes' }).click();
  const conflict = dialog(page, 'Resolve conflict');
  await conflict.getByRole('group', { name: 'Description' }).getByLabel('Edit merged').check();
  await page.context().setOffline(true);
  await expect(conflict.getByText('Offline. Unsaved card edits stay on this device.')).toBeVisible();
  await conflict.getByLabel('Merged description').fill('merged offline');
  await expect(conflict).toContainText('first');
  await expect(conflict).not.toContainText('Could not load the server version.');
  await expect(conflict.getByRole('button', { name: 'Save my choices' })).toBeDisabled();
  await api('PATCH', `/api/cards/${card.id}`, mine.token, { version: first.version, changes: { description: 'second' } });
  await page.context().setOffline(false);
  await expect(conflict).toContainText('The server version changed again.');
  await expect(conflict).toContainText('second');
  expect((await getCard(mine.token, card.id)).description).toBe('second');
});

test('offline on Archived cards and Admin keeps the loaded list without a load error', async ({ openAs }) => {
  const coordinator = { token: await signIn(COORDINATOR) };
  const card = await makeCard(coordinator.token, CHECK);
  await api('POST', `/api/cards/${card.id}/archive`, coordinator.token, { version: card.version });
  const page = await openAs(coordinator, '/archived');
  const row = page.getByRole('row', { name: new RegExp(card.title) });
  await expect(row.getByRole('button', { name: 'Restore' })).toBeEnabled();
  await page.context().setOffline(true);
  await expect(row.getByRole('button', { name: 'Restore' })).toBeDisabled();
  await expect(page.getByText('This list may be out of date.')).toBeVisible();
  await expect(page.getByText('Could not load archived cards.')).toHaveCount(0);
  await page.context().setOffline(false);

  const admin = await openAs(coordinator, '/admin');
  await expect(admin.getByLabel(`Role for ${COORDINATOR}`)).toBeVisible();
  await admin.context().setOffline(true);
  await expect(admin.getByText('Offline. Unsaved card edits stay on this device.')).toBeVisible();
  await expect(admin.getByLabel(`Role for ${COORDINATOR}`)).toBeVisible();
  await admin.waitForTimeout(500);
  await expect(admin.getByText('Could not load users.')).toHaveCount(0);
});

test('a Member made a Guest loses every change control without a reload', async ({ openAs }) => {
  const user = await makeUser('member');
  const card = await makeCard(user.token, CHECK);
  const page = await openAs(user);
  await expect(cardIn(page, card.title).getByRole('button', { name: 'Move to…' })).toBeVisible();
  await api('PATCH', `/api/users/${user.id}/role`, await signIn(COORDINATOR), { role: 'guest' });
  await expect(page.getByRole('button', { name: /Add card|Move to…|Drag card|Notifications/ })).toHaveCount(0, { timeout: 15_000 });
});

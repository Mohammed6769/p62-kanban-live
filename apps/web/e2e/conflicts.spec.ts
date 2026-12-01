import { labelIds, api, CHECK, SOLD, apiMove, cardIn, confirmDialog, dialog, expect, getCard, makeCard, makeUser, openCard, test, unique } from './helpers.ts';

const patch = (token: string, card: any, changes: object) => api('PATCH', `/api/cards/${card.id}`, token, { version: card.version, changes });

test('a stale save shows the draft beside the server version; nothing is preselected or overwritten', async ({ openAs }) => {
  const mine = await makeUser('member');
  const theirs = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await box.getByLabel('Description').fill('my description');
  const exportLabel = await labelIds(theirs.token, 'Export');
  await patch(theirs.token, card, { description: 'server description', labels: exportLabel });
  await box.getByRole('button', { name: 'Save changes' }).click();

  const conflict = dialog(page, 'Resolve conflict');
  await expect(conflict).toContainText('This card changed while you were editing. Nothing was overwritten.');
  await expect(conflict).toContainText('my description');
  await expect(conflict).toContainText('server description');
  await expect(conflict).toContainText(theirs.username);
  expect((await getCard(mine.token, card.id)).description).toBe('server description');
  await expect(conflict.getByRole('radio', { checked: true })).toHaveCount(0);
  const save = conflict.getByRole('button', { name: 'Save my choices' });
  await expect(save).toBeDisabled();
  await conflict.getByRole('group', { name: 'Description' }).getByLabel('Mine').check();
  await expect(save).toBeDisabled();
  await conflict.getByRole('group', { name: 'Labels' }).getByLabel('Server').check();
  await save.click();
  await expect(conflict).toHaveCount(0);
  const saved = await getCard(mine.token, card.id);
  expect(saved.description).toBe('my description');
  expect(saved.labels).toEqual(exportLabel);
});

test('merging by hand, a second change before saving, and keeping the draft', async ({ openAs }) => {
  const mine = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await box.getByLabel('Description').fill('mine');
  const first = (await patch(mine.token, card, { description: 'first' })).card;
  await box.getByRole('button', { name: 'Save changes' }).click();
  const conflict = dialog(page, 'Resolve conflict');
  await expect(conflict).toContainText('first');
  await conflict.getByRole('button', { name: 'Back to card, keep draft' }).click();
  await expect(box.getByLabel('Description')).toHaveValue('mine');
  await box.getByRole('button', { name: 'Review conflict' }).click();
  await conflict.getByRole('group', { name: 'Description' }).getByLabel('Edit merged').check();
  await conflict.getByLabel('Merged description').fill('merged text');
  await patch(mine.token, first, { description: 'second' });
  await conflict.getByRole('button', { name: 'Save my choices' }).click();
  await expect(conflict).toContainText('The server version changed again.');
  await expect(conflict).toContainText('second');
  await conflict.getByRole('group', { name: 'Description' }).getByLabel('Edit merged').check();
  await conflict.getByLabel('Merged description').fill('merged again');
  await conflict.getByRole('button', { name: 'Save my choices' }).click();
  await expect(conflict).toHaveCount(0);
  expect((await getCard(mine.token, card.id)).description).toBe('merged again');
});

test('using the server version asks first, then discards the draft', async ({ openAs }) => {
  const mine = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await box.getByLabel('Description').fill('mine');
  await patch(mine.token, card, { description: 'server' });
  await box.getByRole('button', { name: 'Save changes' }).click();
  await dialog(page, 'Resolve conflict').getByRole('button', { name: 'Use server version' }).click();
  await confirmDialog(page).getByRole('button', { name: 'Discard draft' }).click();
  await expect(box.getByLabel('Description')).toHaveValue('server');
  await expect(box.getByRole('button', { name: 'Save changes' })).toBeDisabled();
});

test('an unsaved draft survives reload and Esc, and is not saved by itself', async ({ openAs }) => {
  const mine = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await box.getByLabel('Description').fill('not saved yet');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await page.reload();
  const again = await openCard(page, card.title);
  await expect(again.getByLabel('Description')).toHaveValue('not saved yet');
  expect((await getCard(mine.token, card.id)).version).toBe(card.version);
  await again.getByRole('button', { name: 'Discard changes' }).click();
  await expect(again.getByLabel('Description')).toHaveValue('');
});

test('offline: only card fields can be edited; the draft syncs on reconnect, even with the card closed', async ({ openAs }) => {
  const mine = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await page.context().setOffline(true);
  await expect(box.getByText('Offline. Unsaved card edits stay on this device.')).toBeVisible();
  await box.getByLabel('Description').fill('written offline');
  await expect(box.getByText('Saved on this device, not synced')).toBeVisible();
  for (const name of ['Save changes', 'Add comment', 'Archive card']) await expect(box.getByRole('button', { name })).toBeDisabled();
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(cardIn(page, card.title).getByRole('button', { name: 'Move to…' })).toBeDisabled();
  expect(await page.evaluate((id) => localStorage.getItem(`p62.drafts.${id}`), mine.id)).toContain('written offline');
  await page.context().setOffline(false);
  await expect.poll(async () => (await getCard(mine.token, card.id)).description).toBe('written offline');
  await expect(page.getByText('Back online')).toBeVisible();
});

test('offline edits to a card changed meanwhile become a conflict, never an overwrite; they survive a reload', async ({ openAs }) => {
  const mine = await makeUser('member');
  const theirs = await makeUser('member');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await page.context().setOffline(true);
  await box.getByLabel('Description').fill('my offline text');
  await box.getByRole('button', { name: 'Close' }).click();
  await patch(theirs.token, card, { description: 'changed by another user' });
  await page.context().setOffline(false);
  const notice = page.getByRole('button', { name: `Review conflict: ${card.title}` });
  await expect(notice).toBeVisible();
  expect((await getCard(mine.token, card.id)).description).toBe('changed by another user');
  await page.reload();
  await notice.click();
  await expect(dialog(page, 'Resolve conflict')).toContainText('my offline text');
});

test('a draft on a card that became delivered stays readable and cannot be saved by a Member', async ({ openAs }) => {
  const mine = await makeUser('member');
  const coordinator = await makeUser('coordinator');
  const card = await makeCard(mine.token, CHECK);
  const page = await openAs(mine);
  const box = await openCard(page, card.title);
  await box.getByLabel('Description').fill('keep me');
  await apiMove(coordinator.token, card, SOLD);
  await expect(box).toContainText('Only the Coordinator can edit delivered cards.');
  await expect(box).toContainText('keep me');
  await expect(box.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await box.getByRole('button', { name: 'Discard draft' }).click();
  await confirmDialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(box).toContainText('keep me');
  await box.getByRole('button', { name: 'Discard draft' }).click();
  await confirmDialog(page).getByRole('button', { name: 'Discard draft' }).click();
  await expect(box).not.toContainText('keep me');
});

test('reconnect replays missed events from the last sequence number, without a reload', async ({ openAs }) => {
  const mine = await makeUser('member');
  const page = await openAs(mine, '/archived');
  const hellos: any[] = [];
  page.on('websocket', (socket) => socket.on('framesent', ({ payload }) => {
    const message = JSON.parse(String(payload));
    if (message.type === 'hello') hellos.push(message);
  }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await expect.poll(() => hellos.length).toBeGreaterThan(0);
  await page.evaluate(() => { (window as any).sameDocument = true; });
  await page.context().setOffline(true);
  await expect(page.getByText('Offline. Unsaved card edits stay on this device.')).toBeVisible();
  const missed = await makeCard((await makeUser('member')).token, CHECK, unique('Missed '));
  await page.context().setOffline(false);
  await expect(cardIn(page, missed.title)).toBeVisible();
  expect(await page.evaluate(() => (window as any).sameDocument)).toBe(true);
  expect(hellos.length).toBeGreaterThan(1);
  expect(hellos.at(-1).lastSeq).toBeGreaterThanOrEqual(hellos[0].lastSeq);
});

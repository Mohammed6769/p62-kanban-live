import type { Page } from '@playwright/test';
import { api, cardIn, CHECK, column, confirmDialog, dialog, expect, getCard, makeCard, makeUser, openCard, PREP, test, unique } from './helpers.ts';

test('two browsers edit one field at once: the second save is a conflict, no text is lost, and a manual merge reaches both (D-008)', async ({ openAs }) => {
  const a = await makeUser('member');
  const b = await makeUser('member');
  const card = await makeCard(a.token, CHECK, unique('Truck shared '));
  const clientA = await openAs(a);
  const clientB = await openAs(b);
  const boxA = await openCard(clientA, card.title);
  const boxB = await openCard(clientB, card.title);
  await boxA.getByLabel('Description').fill('text from A');
  await boxB.getByLabel('Description').fill('text from B');

  await boxA.getByRole('button', { name: 'Save changes' }).click();
  await expect(boxA.getByText('Saved', { exact: true })).toBeVisible();
  await expect(boxB).toContainText('This card changed while you were editing. Nothing was overwritten.');
  await expect(boxB.getByLabel('Description')).toHaveValue('text from B');

  const refused = clientB.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().endsWith(`/api/cards/${card.id}`));
  await boxB.getByRole('button', { name: 'Save changes' }).click();
  const response = await refused;
  expect(response.status()).toBe(409);
  expect((await response.json()).error.code).toBe('conflict');

  const conflict = dialog(clientB, 'Resolve conflict');
  await expect(conflict).toContainText('text from A');
  await expect(conflict).toContainText('text from B');
  await expect(conflict).toContainText(a.username);
  await expect(conflict.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(conflict.getByRole('button', { name: 'Save my choices' })).toBeDisabled();
  expect((await getCard(a.token, card.id)).description).toBe('text from A');

  await conflict.getByRole('group', { name: 'Description' }).getByLabel('Edit merged').check();
  await conflict.getByLabel('Merged description').fill('text from A\ntext from B');
  await conflict.getByRole('button', { name: 'Save my choices' }).click();
  await expect(conflict).toHaveCount(0);
  expect((await getCard(a.token, card.id)).description).toBe('text from A\ntext from B');
  await expect(boxA.getByLabel('Description')).toHaveValue('text from A\ntext from B');
  await expect(boxB.getByLabel('Description')).toHaveValue('text from A\ntext from B');
});

async function holdUpdates(page: Page) {
  const gate = { held: false };
  await page.routeWebSocket(/\/ws$/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      if (!gate.held || JSON.parse(String(message)).type !== 'event') socket.send(message);
    });
  });
  return gate;
}

test('moving a card that another browser has just archived is rejected by the server with a clear message', async ({ openAs }) => {
  const a = await makeUser('member');
  const b = await makeUser('member');
  const card = await makeCard(a.token, CHECK, unique('Truck archived '));
  const clientA = await openAs(a);
  const clientB = await openAs(b, 'about:blank');
  const updates = await holdUpdates(clientB);
  await clientB.goto('/');
  await expect(cardIn(column(clientB, CHECK), card.title)).toBeVisible();
  await expect(clientA.getByRole('list', { name: 'Online now' }).getByRole('listitem', { name: b.username })).toBeVisible();

  updates.held = true;
  const boxA = await openCard(clientA, card.title);
  await boxA.getByRole('button', { name: 'Archive card' }).click();
  await confirmDialog(clientA).getByRole('button', { name: 'Archive card' }).click();
  await expect(cardIn(clientA, card.title)).toHaveCount(0);
  await expect(cardIn(column(clientB, CHECK), card.title)).toBeVisible();

  const refused = clientB.waitForResponse((r) => r.url().endsWith(`/api/cards/${card.id}/move`));
  await cardIn(clientB, card.title).getByRole('button', { name: 'Move to…' }).click();
  await clientB.getByRole('button', { name: PREP, exact: true }).click();
  const response = await refused;
  expect(response.status()).toBe(409);
  expect((await response.json()).error.code).toBe('card_archived');

  await expect(clientB.getByRole('alert')).toContainText('This card is archived.');
  await expect(cardIn(clientB, card.title)).toHaveCount(0);
  const stored = await getCard(a.token, card.id);
  expect(stored.columnId).toBe(card.columnId);
  expect(stored.archivedAt).not.toBeNull();
  const { cards } = await api('GET', '/api/board', a.token);
  expect(cards.map((c: any) => c.id)).not.toContain(card.id);
});

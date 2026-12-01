import type { Page } from '@playwright/test';
import { api, apiMove, CHECK, PREP, READY, SOLD, cardIn, column, confirmDialog, expect, getCard, makeCard, makeUser, signedInContext, test, unique } from './helpers.ts';

async function drag(page: Page, title: string, target: string, y = 0.9) {
  await cardIn(page, title).scrollIntoViewIfNeeded();
  const from = (await cardIn(page, title).boundingBox())!;
  const to = (await column(page, target).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 30, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height * y, { steps: 8 });
  await page.mouse.up();
}

test('pointer drag moves a card to another column, live for another user, with a fractional key', async ({ openAs }) => {
  const member = await makeUser('member');
  const card = await makeCard(member.token, CHECK);
  const page = await openAs(member);
  const watcher = await openAs(await makeUser('guest'));
  await expect(cardIn(page, card.title)).toBeVisible();
  await drag(page, card.title, PREP);
  await expect(cardIn(column(page, PREP), card.title)).toBeVisible();
  await expect(cardIn(column(watcher, PREP), card.title)).toBeVisible();
  const saved = await getCard(member.token, card.id);
  expect(saved.version).toBe(card.version + 1);
  expect(typeof saved.position).toBe('string');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Move to… works by keyboard, with Move up and Move down', async ({ openAs }) => {
  const coordinator = await makeUser('coordinator');
  const name = unique('Order ');
  await api('POST', '/api/columns', coordinator.token, { name });
  const first = await makeCard(coordinator.token, name, unique('First '));
  const second = await makeCard(coordinator.token, name, unique('Second '));
  const page = await openAs(coordinator);
  const titles = () => column(page, name).getByRole('article').evaluateAll((all) => all.map((a) => a.getAttribute('aria-label')));
  await expect.poll(titles).toEqual([first.title, second.title]);
  const open = async (title: string) => {
    await cardIn(page, title).getByRole('button', { name: 'Move to…' }).focus();
    await page.keyboard.press('Enter');
  };
  await open(second.title);
  await page.getByRole('button', { name: 'Move up', exact: true }).press('Enter');
  await expect.poll(titles).toEqual([second.title, first.title]);
  await open(second.title);
  await page.getByRole('button', { name: 'Move down', exact: true }).press('Enter');
  await expect.poll(titles).toEqual([first.title, second.title]);
  await open(first.title);
  await page.getByRole('button', { name: READY, exact: true }).press('Enter');
  await expect(cardIn(column(page, READY), first.title)).toBeVisible();
});

test('moving a delivered card out asks first; cancel leaves it', async ({ openAs }) => {
  const coordinator = await makeUser('coordinator');
  const card = await apiMove(coordinator.token, await makeCard(coordinator.token, CHECK), SOLD);
  const page = await openAs(coordinator);
  await drag(page, card.title, READY);
  await expect(confirmDialog(page)).toContainText('Move this card out of Vândut & Livrat? It will no longer count as delivered.');
  await confirmDialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(cardIn(column(page, SOLD), card.title)).toBeVisible();
  expect((await getCard(coordinator.token, card.id)).version).toBe(card.version);
  await cardIn(page, card.title).getByRole('button', { name: 'Move to…' }).click();
  await page.getByRole('button', { name: READY, exact: true }).click();
  await confirmDialog(page).getByRole('button', { name: 'Move card' }).click();
  await expect(cardIn(column(page, READY), card.title)).toBeVisible();
  await expect.poll(async () => (await getCard(coordinator.token, card.id)).deliveredAt).toBeNull();
});

test('a rejected concurrent move shows the reason and the server position', async ({ browser }) => {
  const member = await makeUser('member');
  const card = await makeCard(member.token, CHECK);
  const context = await signedInContext(browser, member.token);
  const page = await context.newPage();
  let hold = false;
  await page.routeWebSocket(/\/ws$/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => { if (!(hold && String(message).includes('"type":"event"'))) socket.send(message); });
  });
  await page.goto('/');
  await expect(cardIn(column(page, CHECK), card.title)).toBeVisible();
  hold = true;
  await apiMove(member.token, card, PREP);
  await cardIn(page, card.title).getByRole('button', { name: 'Move to…' }).click();
  await page.getByRole('button', { name: READY, exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Another user moved or changed this card first.');
  await expect(cardIn(column(page, PREP), card.title)).toBeVisible();
  await expect(cardIn(column(page, READY), card.title)).toHaveCount(0);
  await context.close();
});

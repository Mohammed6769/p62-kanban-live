import { api, apiMove, cardIn, CHECK, column, dialog, expect, makeCard, makeUser, openCard, PREP, test, unique } from './helpers.ts';

test('Client B, offline for 30 s, reconnects by itself and shows every change Client A made, in order, without a refresh', async ({ openAs }) => {
  test.setTimeout(100_000);
  const a = await makeUser('coordinator');
  const b = await makeUser('member');
  const existing = await makeCard(a.token, CHECK, unique('Truck moved '));
  const created = unique('Truck created ');
  const comment = unique('written while B was away ');

  const clientA = await openAs(a);
  const clientB = await openAs(b, 'about:blank');
  const received: { seq: number; type: string; cardId: string }[] = [];
  let sockets = 0;
  clientB.on('websocket', (socket) => {
    sockets += 1;
    socket.on('framereceived', ({ payload }) => {
      const message = JSON.parse(String(payload));
      if (message.type === 'event') received.push(message.event);
    });
  });
  await clientB.goto('/');
  await expect(cardIn(column(clientA, CHECK), existing.title)).toBeVisible();
  const box = await openCard(clientB, existing.title);
  await expect(clientB.getByRole('list', { name: 'Online now', includeHidden: true }).getByRole('listitem', { includeHidden: true })).not.toHaveCount(0);
  await clientB.evaluate(() => { (window as any).neverReloaded = true; });
  const socketsBefore = sockets;

  await clientB.context().setOffline(true);
  const goneAt = Date.now();
  const seen = (await api('GET', '/api/board', a.token)).board.lastSeq;
  received.length = 0;

  const added = await makeCard(a.token, CHECK, created);
  await apiMove(a.token, existing, PREP);
  await api('POST', `/api/cards/${existing.id}/comments`, a.token, { body: comment });
  await expect(cardIn(column(clientA, CHECK), created)).toBeVisible();
  await expect(cardIn(column(clientA, PREP), existing.title)).toBeVisible();

  await clientB.waitForTimeout(30_050 - (Date.now() - goneAt));
  expect(Date.now() - goneAt).toBeGreaterThanOrEqual(30_000);
  await expect(box.getByText(comment)).toHaveCount(0);
  await expect(clientB.getByRole('article', { name: created, exact: true, includeHidden: true })).toHaveCount(0);
  expect(received).toEqual([]);

  await clientB.context().setOffline(false);
  await expect(box.getByText(comment)).toBeVisible({ timeout: 15_000 });
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(dialog(clientB, existing.title)).toHaveCount(0);
  await expect(cardIn(column(clientB, CHECK), created)).toBeVisible();
  await expect(cardIn(column(clientB, PREP), existing.title)).toBeVisible();
  await expect(cardIn(column(clientB, CHECK), existing.title)).toHaveCount(0);

  const missed = received.filter((event) => event.seq > seen);
  expect(missed.map((event) => [event.type, event.cardId])).toEqual([
    ['card.created', added.id], ['card.moved', existing.id], ['comment.added', existing.id],
  ]);
  expect(missed.map((event) => event.seq)).toEqual([seen + 1, seen + 2, seen + 3]);
  expect(sockets).toBeGreaterThan(socketsBefore);
  expect(await clientB.evaluate(() => (window as any).neverReloaded)).toBe(true);
});

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
let cols: string[];
let member: { token: string; id: string };
let other: { token: string; id: string };
let guest: { token: string; id: string };

before(async () => {
  t = await startApp();
  cols = await t.columns();
  member = await t.user('maria', 'member');
  other = await t.user('ion.pop', 'member');
  guest = await t.user('gigi', 'guest');
});
after(() => t?.close());

const list = (token: string) => t.ok('GET', '/api/notifications', token);

test('@mention notifies the user live, once per comment; guests and unknown names get nothing', async () => {
  const card = await t.card(cols[0]);
  const ws = await t.connect(other.token);
  await t.ok('POST', `/api/cards/${card.id}/comments`, member.token, {
    body: 'salut @ION.POP. si @ion.pop, @gigi @nimeni; mail x@maria.test',
  });
  const pushed = await ws.next((m) => m.type === 'notification');
  assert.equal(pushed.notification.type, 'mention');
  assert.equal(pushed.notification.cardId, card.id);
  assert.equal((await list(other.token)).unreadCount, 1);
  assert.equal((await list(guest.token)).unreadCount, 0);
  assert.equal((await list(member.token)).unreadCount, 0);
});

test('a card entering "Rezervat / Negociere" notifies every coordinator; reordering inside it does not', async () => {
  const second = await t.user('coord2', 'coordinator');
  const card = await t.card(cols[2]);
  const moved = (await t.ok('POST', `/api/cards/${card.id}/move`, member.token, { version: 1, toColumnId: cols[3], afterCardId: null })).card;
  await t.ok('POST', `/api/cards/${card.id}/move`, member.token, { version: moved.version, toColumnId: cols[3], afterCardId: null });
  for (const token of [t.coord, second.token]) {
    assert.equal((await list(token)).notifications.filter((n: any) => n.type === 'reserved').length, 1);
  }
  assert.equal((await list(member.token)).notifications.filter((n: any) => n.type === 'reserved').length, 0);
});

test('mark one read, mark all read, and only your own', async () => {
  const card = await t.card(cols[0]);
  for (const body of ['@maria one', '@maria two', '@maria three']) {
    await t.ok('POST', `/api/cards/${card.id}/comments`, other.token, { body });
  }
  const start = await list(member.token);
  assert.equal(start.unreadCount, 3);
  const id = start.notifications[0].id;
  assert.equal((await t.api('POST', `/api/notifications/${id}/read`, other.token)).status, 404);
  await t.ok('POST', '/api/notifications/read-all', other.token);
  assert.equal((await list(member.token)).unreadCount, 3);
  await t.ok('POST', `/api/notifications/${id}/read`, member.token);
  assert.equal((await list(member.token)).unreadCount, 2);
  await t.ok('POST', '/api/notifications/read-all', member.token);
  assert.equal((await list(member.token)).unreadCount, 0);
});

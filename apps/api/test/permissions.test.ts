import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
let cols: string[];
let member: { token: string; id: string };
let guest: { token: string; id: string };

before(async () => {
  t = await startApp();
  cols = await t.columns();
  member = await t.user('maria', 'member');
  guest = await t.user('gigi', 'guest');
});
after(() => t?.close());

function everyChange(card: any, columnId: string): [string, Record<string, unknown>, string, string][] {
  const id = { cardId: card.id, version: card.version };
  return [
    ['card.create', { columnId, title: 'x' }, 'POST', '/api/cards'],
    ['card.update', { ...id, changes: { description: 'price 1' } }, 'PATCH', `/api/cards/${card.id}`],
    ['card.move', { ...id, toColumnId: columnId, afterCardId: null }, 'POST', `/api/cards/${card.id}/move`],
    ['card.archive', id, 'POST', `/api/cards/${card.id}/archive`],
    ['card.restore', id, 'POST', `/api/cards/${card.id}/restore`],
    ['card.delete', id, 'DELETE', `/api/cards/${card.id}`],
    ['comment.add', { cardId: card.id, body: 'hi' }, 'POST', `/api/cards/${card.id}/comments`],
    ['column.create', { name: 'x' }, 'POST', '/api/columns'],
    ['column.rename', { columnId, name: 'x' }, 'PATCH', `/api/columns/${columnId}`],
    ['column.move', { columnId, afterColumnId: null }, 'POST', `/api/columns/${columnId}/move`],
    ['column.delete', { columnId }, 'DELETE', `/api/columns/${columnId}`],
    ['label.create', { name: 'x', color: 'red' }, 'POST', '/api/labels'],
    ['label.update', { labelId: '00000000-0000-0000-0000-000000000000', name: 'x' }, 'PATCH', '/api/labels/00000000-0000-0000-0000-000000000000'],
    ['label.delete', { labelId: '00000000-0000-0000-0000-000000000000' }, 'DELETE', '/api/labels/00000000-0000-0000-0000-000000000000'],
    ['notification.read', { notificationId: '00000000-0000-0000-0000-000000000000' }, 'POST', '/api/notifications/00000000-0000-0000-0000-000000000000/read'],
    ['notification.readAll', {}, 'POST', '/api/notifications/read-all'],
  ];
}

test('guest: every change over WebSocket is refused and nothing is written', async () => {
  const card = await t.card(cols[0]);
  const ws = await t.connect(guest.token);
  const before = await t.snapshot();
  for (const [type, fields] of everyChange(card, cols[1])) {
    const reply = await ws.request(type, fields);
    assert.equal(reply.type, 'error', type);
    assert.equal(reply.error.code, 'forbidden', type);
  }
  assert.deepEqual(await t.snapshot(), before);
});

test('guest: crafted role or user fields in a message change nothing', async () => {
  const card = await t.card(cols[0]);
  const ws = await t.connect(guest.token);
  const reply = await ws.request('card.move', {
    cardId: card.id, version: card.version, toColumnId: cols[1], afterCardId: null, role: 'coordinator', userId: member.id,
  });
  assert.equal(reply.type, 'error');
  assert.equal((await t.ok('GET', `/api/cards/${card.id}`, t.coord)).card.columnId, cols[0]);
});

test('guest: every change over HTTP is refused, as are invites and role changes', async () => {
  const card = await t.card(cols[0]);
  const before = await t.snapshot();
  for (const [type, fields, method, path] of everyChange(card, cols[1])) {
    assert.equal((await t.api(method, path, guest.token, fields)).status, 403, type);
  }
  assert.equal((await t.api('POST', '/api/invites', guest.token, { username: 'evil', role: 'coordinator' })).status, 403);
  assert.equal((await t.api('PATCH', `/api/users/${guest.id}/role`, guest.token, { role: 'coordinator' })).status, 403);
  assert.deepEqual(await t.snapshot(), before);
});

test('guest can read the board, a card with its history, and archived cards', async () => {
  const card = await t.card(cols[0]);
  await t.ok('GET', '/api/board', guest.token);
  assert.equal((await t.ok('GET', `/api/cards/${card.id}`, guest.token)).history.length, 1);
  await t.ok('GET', '/api/cards/archived', guest.token);
});

test('no session: HTTP is 401 and the WebSocket closes with 4401', async () => {
  assert.equal((await t.api('GET', '/api/board')).status, 401);
  assert.equal((await t.api('GET', '/api/board', 'nope')).status, 401);
  await assert.rejects(t.connect('nope'));
});

test('member: no column management, restore, delete, Coordinator invites, or move into the delivered column', async () => {
  const card = await t.card(cols[0], 'Member card', member.token);
  const ws = await t.connect(member.token);
  const id = { cardId: card.id, version: card.version };
  for (const [type, fields] of [
    ['column.create', { name: 'x' }], ['column.rename', { columnId: cols[0], name: 'x' }],
    ['column.move', { columnId: cols[0], afterColumnId: cols[1] }], ['card.delete', id], ['card.restore', id],
    ['card.move', { ...id, toColumnId: cols[4], afterCardId: null }],
  ] as const) {
    assert.equal((await ws.request(type, fields)).error?.code, 'forbidden', type);
  }
  assert.equal((await t.api('POST', '/api/invites', member.token, { username: 'x1', role: 'coordinator' })).status, 403);
  const moved = await ws.request('card.move', { ...id, toColumnId: cols[1], afterCardId: null });
  assert.equal(moved.type, 'ok');
});

test('delivered card: member can only comment; coordinator edits and archives', async () => {
  const created = await t.card(cols[3]);
  const { card } = await t.ok('POST', `/api/cards/${created.id}/move`, t.coord, { version: created.version, toColumnId: cols[4], afterCardId: null });
  assert.ok(card.deliveredAt);
  const id = { cardId: card.id, version: card.version };
  const ws = await t.connect(member.token);
  assert.equal((await ws.request('card.update', { ...id, changes: { title: 'x' } })).error?.code, 'forbidden');
  assert.equal((await ws.request('card.archive', id)).error?.code, 'forbidden');
  assert.equal((await ws.request('comment.add', { cardId: card.id, body: 'delivered ok' })).type, 'ok');
  const edited = (await t.ok('PATCH', `/api/cards/${card.id}`, t.coord, { version: card.version, changes: { title: 'Sold' } })).card;
  await t.ok('POST', `/api/cards/${card.id}/comments`, t.coord, { body: 'coordinator note' });
  await t.ok('POST', `/api/cards/${card.id}/archive`, t.coord, { version: edited.version });
});

test('moving a delivered card out: coordinator only, over HTTP and WebSocket, and it stops counting as delivered', async () => {
  const created = await t.card(cols[3]);
  const { card } = await t.ok('POST', `/api/cards/${created.id}/move`, t.coord, { version: created.version, toColumnId: cols[4], afterCardId: null });
  const out = { toColumnId: cols[2], afterCardId: null };
  for (const token of [member.token, guest.token]) {
    const res = await t.api('POST', `/api/cards/${card.id}/move`, token, { version: card.version, ...out });
    assert.equal(res.status, 403);
    const socket = await t.connect(token);
    assert.equal((await socket.request('card.move', { cardId: card.id, version: card.version, ...out })).error?.code, 'forbidden');
  }
  const coordinator = await t.connect(t.coord);
  const stale = await coordinator.request('card.move', { cardId: card.id, version: card.version - 1, ...out });
  assert.equal(stale.error?.code, 'move_rejected');
  const moved = await coordinator.request('card.move', { cardId: card.id, version: card.version, ...out });
  assert.equal(moved.type, 'ok', JSON.stringify(moved));
  assert.equal(moved.result.card.columnId, cols[2]);
  assert.equal(moved.result.card.deliveredAt, null);
  const again = (await t.ok('POST', `/api/cards/${card.id}/move`, t.coord, { version: moved.result.card.version, toColumnId: cols[4], afterCardId: null })).card;
  const back = (await t.ok('POST', `/api/cards/${card.id}/move`, t.coord, { version: again.version, ...out })).card;
  assert.equal(back.deliveredAt, null);
});

test('cards cannot be created in the delivered column', async () => {
  const res = await t.api('POST', '/api/cards', t.coord, { columnId: cols[4], title: 'x' });
  assert.equal(res.status, 403);
});

test('archived card: edit, move, comment rejected; coordinator restores to the ready column', async () => {
  const card = await t.card(cols[0]);
  const archived = (await t.ok('POST', `/api/cards/${card.id}/archive`, member.token, { version: card.version })).card;
  const ws = await t.connect(t.coord);
  const id = { cardId: card.id, version: archived.version };
  for (const [type, fields] of [
    ['card.update', { ...id, changes: { title: 'x' } }], ['card.move', { ...id, toColumnId: cols[1], afterCardId: null }],
    ['card.archive', id], ['comment.add', { cardId: card.id, body: 'x' }],
  ] as const) {
    assert.equal((await ws.request(type, fields)).error?.code, 'card_archived', type);
  }
  const restored = (await t.ok('POST', `/api/cards/${card.id}/restore`, t.coord, { version: archived.version })).card;
  assert.equal(restored.columnId, cols[2]);
  assert.equal(restored.archivedAt, null);
});

test('a role change applies to an open session at once', async () => {
  const u = await t.user('rolechange', 'member');
  const ws = await t.connect(u.token);
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'a' })).type, 'ok');
  await t.ok('PATCH', `/api/users/${u.id}/role`, t.coord, { role: 'guest' });
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'b' })).error?.code, 'forbidden');
});

test('the last coordinator cannot be demoted', async () => {
  const me = (await t.ok('GET', '/api/me', t.coord)).user;
  assert.equal((await t.api('PATCH', `/api/users/${me.id}/role`, t.coord, { role: 'member' })).status, 403);
});

test('coordinator adds, renames and reorders columns', async () => {
  const { column } = await t.ok('POST', '/api/columns', t.coord, { name: 'Transport' });
  await t.ok('PATCH', `/api/columns/${column.id}`, t.coord, { name: 'Transport extern' });
  await t.ok('POST', `/api/columns/${column.id}/move`, t.coord, { afterColumnId: cols[0] });
  const board = await t.board();
  assert.equal(board.columns[1].name, 'Transport extern');
  assert.equal(board.columns[1].kind, null);
});

test('bad input is rejected without a server error', async () => {
  const ws = await t.connect(member.token);
  assert.equal((await ws.request('card.create', { columnId: 'not-a-uuid', title: 'x' })).error?.code, 'invalid');
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: '   ' })).error?.code, 'invalid');
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'x', dueDate: '2026-02-30' })).error?.code, 'invalid');
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'x', labels: ['Nope'] })).error?.code, 'invalid');
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'x', assigneeId: guest.id })).error?.code, 'invalid');
  assert.equal((await ws.request('nonsense')).error?.code, 'invalid');
  ws.send('not json');
  assert.equal((await ws.next((m) => m.type === 'error' && !m.requestId)).error.code, 'invalid');
  const res = await fetch(`${t.base}/api/auth/login`, { method: 'POST', body: '{bad' });
  assert.equal(res.status, 400);
});

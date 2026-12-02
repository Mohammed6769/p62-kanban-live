import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

const signup = async (username: string) => {
  const res = await t.api('POST', '/api/auth/signup', undefined, { username, displayName: `The ${username}`, password: PASSWORD });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { token: res.body.token as string, user: res.body.user };
};

test('the existing board is the Demo Fleet workspace, owned by the Coordinator from .env', async () => {
  const { workspaces } = await t.ok('GET', '/api/workspaces', t.coord);
  assert.deepEqual(workspaces.map((w: any) => [w.name, w.slug, w.role]), [['Demo Fleet', 'demo-fleet', 'coordinator']]);
});

test('sign-up creates a personal workspace: To Do, In Progress, Done, four labels, no cards, user is Coordinator', async () => {
  const { token, user } = await signup('solo');
  assert.equal(user.role, 'coordinator');
  const board = await t.ok('GET', '/api/board', token);
  assert.deepEqual(board.columns.map((c: any) => [c.name, c.kind]), [['To Do', null], ['In Progress', null], ['Done', 'done']]);
  assert.deepEqual(board.labels.map((l: any) => [l.name, l.color]),
    [['Bug', 'red'], ['Feature', 'blue'], ['Urgent', 'amber'], ['Blocked', 'gray']]);
  assert.deepEqual(board.cards, []);
  assert.equal(board.board.lastSeq, 0);
  assert.notEqual(board.board.id, (await t.board()).board.id);
  const { workspaces } = await t.ok('GET', '/api/workspaces', token);
  assert.equal(workspaces.length, 1);
  assert.equal(workspaces[0].role, 'coordinator');
  assert.deepEqual((await t.ok('GET', '/api/users', token)).users.map((u: any) => u.username), ['solo']);
});

test('one workspace never reads or changes another: HTTP', async () => {
  const [a, b] = [await signup('alice'), await signup('bob')];
  const colA = (await t.ok('GET', '/api/board', a.token)).columns[0].id;
  const colB = (await t.ok('GET', '/api/board', b.token)).columns[0].id;
  const labelA = (await t.ok('GET', '/api/board', a.token)).labels[0].id;
  const cardA = (await t.ok('POST', '/api/cards', a.token, { columnId: colA, title: 'secret' })).card;
  await t.ok('POST', '/api/cards', a.token, { columnId: colA, title: 'comment target' });

  assert.deepEqual((await t.ok('GET', '/api/board', b.token)).cards, []);
  assert.deepEqual((await t.ok('GET', '/api/cards/archived', b.token)).cards, []);
  assert.equal((await t.api('GET', `/api/cards/${cardA.id}`, b.token)).status, 404);
  const attempts = [
    ['PATCH', `/api/cards/${cardA.id}`, { version: 1, changes: { title: 'x' } }],
    ['POST', `/api/cards/${cardA.id}/move`, { version: 1, toColumnId: colB, afterCardId: null }],
    ['POST', `/api/cards/${cardA.id}/archive`, { version: 1 }],
    ['DELETE', `/api/cards/${cardA.id}`, { version: 1 }],
    ['POST', `/api/cards/${cardA.id}/comments`, { body: 'hi' }],
    ['POST', '/api/cards', { columnId: colA, title: 'x' }],
    ['PATCH', `/api/columns/${colA}`, { name: 'x' }],
    ['DELETE', `/api/columns/${colA}`, {}],
    ['PATCH', `/api/labels/${labelA}`, { name: 'x' }],
    ['DELETE', `/api/labels/${labelA}`, {}],
  ] as const;
  for (const [method, path, body] of attempts) {
    const res = await t.api(method, path, b.token, body);
    assert.ok([400, 404].includes(res.status), `${method} ${path} -> ${res.status}`);
  }
  assert.equal((await t.api('POST', '/api/cards', b.token, { columnId: colB, title: 'y', labels: [labelA] })).status, 400);
  const still = await t.ok('GET', `/api/cards/${cardA.id}`, a.token);
  assert.equal(still.card.title, 'secret');
  assert.equal(still.card.version, 1);
  assert.deepEqual((await t.ok('GET', '/api/users', b.token)).users.map((u: any) => u.username), ['bob']);
  assert.equal((await t.api('GET', '/api/board', b.token, undefined, { 'x-workspace': (await t.board()).board.id })).status, 403);
});

test('one workspace never hears another: WebSocket, event sequence and presence', async () => {
  const [a, b] = [await signup('carol'), await signup('dave')];
  const wsA = await t.connect(a.token);
  const wsB = await t.connect(b.token);
  assert.equal(wsA.ready.lastSeq, 0);
  const colA = (await t.ok('GET', '/api/board', a.token)).columns[0].id;
  const colB = (await t.ok('GET', '/api/board', b.token)).columns[0].id;
  await t.ok('POST', '/api/cards', a.token, { columnId: colA, title: 'only for carol' });
  await wsA.next((m) => m.event?.data?.card?.title === 'only for carol');
  const mine = await wsB.request('card.create', { columnId: colB, title: 'only for dave' });
  assert.equal(mine.type, 'ok');
  await wsB.next((m) => m.event?.data?.card?.title === 'only for dave');
  assert.equal(wsB.events().length, 1, 'dave sees only his own event');
  assert.equal(wsB.events()[0].seq, 1, 'sequence numbers are per workspace');
  assert.equal(wsA.events()[0].seq, 1);
  const presenceB = wsB.messages.filter((m) => m.type === 'presence').at(-1);
  assert.deepEqual(presenceB.users.map((u: any) => u.username), ['dave']);
  assert.equal((await wsB.request('card.update', { cardId: (await t.ok('GET', '/api/board', a.token)).cards[0].id, version: 1, changes: { title: 'x' } })).type, 'error');
});

test('hello for a workspace the user is not in closes the socket', async () => {
  const a = await signup('erin');
  const demo = (await t.board()).board.id;
  const { Client } = await import('./helpers.ts');
  const client = new Client(`ws://127.0.0.1:${t.app.port}/ws`);
  await client.open();
  client.send({ type: 'hello', token: a.token, boardId: demo });
  assert.equal(await client.closed, 4401);
});

test('an invite adds an existing account to another workspace, with a role of its own there', async () => {
  const frank = await signup('frank');
  const invite = await t.ok('POST', '/api/invites', t.coord, { username: 'frank', role: 'guest' });
  const wrong = await t.api('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: `${PASSWORD}x` });
  assert.equal(wrong.status, 401);
  const accepted = await t.ok('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });
  assert.equal(accepted.user.id, frank.user.id);
  const { workspaces } = await t.ok('GET', '/api/workspaces', accepted.token);
  assert.deepEqual(workspaces.map((w: any) => [w.slug, w.role]).sort(), [[null, 'coordinator'], ['demo-fleet', 'guest']]);
  const demo = workspaces.find((w: any) => w.slug === 'demo-fleet');
  const asGuest = await t.api('POST', '/api/columns', accepted.token, { name: 'x' }, { 'x-workspace': demo.id });
  assert.equal(asGuest.status, 403);
  const own = workspaces.find((w: any) => w.slug === null);
  assert.equal((await t.api('POST', '/api/columns', accepted.token, { name: 'Review' }, { 'x-workspace': own.id })).status, 200);
  const board = await t.api('GET', '/api/board', accepted.token, undefined, { 'x-workspace': demo.id });
  assert.equal(board.body.board.id, demo.id);
  assert.equal((await t.api('POST', '/api/invites', accepted.token, { username: 'newone', role: 'member' }, { 'x-workspace': demo.id })).status, 403);
  assert.equal((await t.api('POST', '/api/invites', accepted.token, { username: 'coord', role: 'member' }, { 'x-workspace': own.id })).status, 201);
});

test('inviting someone already in the workspace is refused', async () => {
  const res = await t.api('POST', '/api/invites', t.coord, { username: 'coord', role: 'member' });
  assert.equal(res.status, 400);
});

test('the demo seed lives only in the demo workspace; new sign-ups see no trucks and no demo people', async () => {
  const demo = await startApp({ demo: true });
  try {
    const res = await demo.api('POST', '/api/auth/signup', undefined, { username: 'visitor', displayName: 'Visitor', password: PASSWORD });
    const own = await demo.ok('GET', '/api/board', res.body.token);
    assert.deepEqual(own.cards, []);
    assert.deepEqual((await demo.ok('GET', '/api/users', res.body.token)).users.map((u: any) => u.username), ['visitor']);
    const shown = await demo.ok('GET', '/api/board', demo.coord);
    assert.equal(shown.cards.length, 40);
    assert.equal((await demo.ok('GET', '/api/workspaces', demo.coord)).workspaces[0].slug, 'demo-fleet');
    assert.equal((await demo.app.pool.query(`SELECT 1 FROM cards c JOIN boards b ON b.id = c.board_id WHERE b.slug IS DISTINCT FROM 'demo-fleet'`)).rowCount, 0);
  } finally {
    await demo.close();
  }
});

test('the Done column is plain: Members edit and move its cards', async () => {
  const { token } = await signup('gina');
  const board = await t.ok('GET', '/api/board', token);
  const [todo, , done] = board.columns.map((c: any) => c.id);
  const card = (await t.ok('POST', '/api/cards', token, { columnId: todo, title: 'ship' })).card;
  const moved = (await t.ok('POST', `/api/cards/${card.id}/move`, token, { version: 1, toColumnId: done, afterCardId: null })).card;
  assert.equal(moved.deliveredAt, null);
  const invite = await t.ok('POST', '/api/invites', token, { username: 'hank', role: 'member' });
  const hank = await t.ok('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });
  assert.equal((await t.api('PATCH', `/api/cards/${card.id}`, hank.token, { version: moved.version, changes: { title: 'shipped' } })).status, 200);
});

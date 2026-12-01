import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/server.ts';
import { PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

const signup = (app: typeof t, username: string, extra: object = {}) =>
  app.api('POST', '/api/auth/signup', undefined, { username, displayName: `The ${username}`, password: PASSWORD, ...extra });

test('sign-up creates a Member with a display name, whatever role is sent', async () => {
  const res = await signup(t, 'newbie', { role: 'coordinator' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.user.role, 'member');
  assert.equal(res.body.user.displayName, 'The newbie');
  assert.equal((await t.ok('GET', '/api/me', res.body.token)).user.username, 'newbie');
  assert.equal((await t.ok('POST', '/api/auth/login', undefined, { login: 'NEWBIE', password: PASSWORD })).user.displayName, 'The newbie');
});

test('sign-up refuses bad input and any taken username, including a pending invite', async () => {
  await t.ok('POST', '/api/invites', t.coord, { username: 'invitee', role: 'guest' });
  for (const [username, extra] of [
    ['COORD', {}], ['Invitee', {}], ['a b', {}], ['short', { password: '1234567' }], ['blank', { displayName: '  ' }],
  ] as const) {
    const res = await signup(t, username, extra);
    assert.equal(res.status, 400, username);
    assert.equal(res.body.error.code, 'invalid', username);
  }
  const pair = await Promise.all([signup(t, 'twice'), signup(t, 'twice')]);
  assert.deepEqual(pair.map((r) => r.status).sort(), [201, 400]);
});

test('without a Coordinator in the environment, exactly the first sign-up is Coordinator', async () => {
  const open = await startApp({ coordinator: undefined });
  try {
    const results = await Promise.all(['one', 'two', 'three'].map((name) => signup(open, name)));
    assert.deepEqual(results.map((r) => r.body.user.role).sort(), ['coordinator', 'member', 'member']);
  } finally {
    await open.close();
  }
});

test('a half-filled Coordinator setting stops the start', async () => {
  const open = await startApp({ coordinator: undefined });
  try {
    const url = (open.app.pool as any).options.connectionString as string;
    await assert.rejects(async () => (await createApp({ databaseUrl: url, port: 0, coordinator: { username: 'boss', password: '' } })).close(),
      /COORDINATOR_USERNAME and COORDINATOR_PASSWORD/);
  } finally {
    await open.close();
  }
});

const invite = (token: string, username: string, role: string) => t.api('POST', '/api/invites', token, { username, role });
const accept = (token: string) => t.api('POST', '/api/invites/accept', undefined, { token, password: PASSWORD });

test('a Member invites Members and Guests, never a Coordinator, and replaces only their own pending invite', async () => {
  const maria = await t.user('maria', 'member');
  const dan = await t.user('dan', 'member');
  assert.equal((await invite(maria.token, 'm1', 'coordinator')).status, 403);
  assert.equal((await invite(maria.token, 'm1', 'guest')).status, 201);
  assert.equal((await invite(maria.token, 'm1', 'member')).status, 201);
  assert.equal((await invite(dan.token, 'm1', 'guest')).status, 403);
  await invite(t.coord, 'boss2', 'coordinator');
  assert.equal((await invite(maria.token, 'boss2', 'member')).status, 403);
  assert.equal((await invite(t.coord, 'm1', 'guest')).status, 201);
});

test('a role change cancels the invite links it would make too powerful', async () => {
  const paul = await t.user('paul', 'member');
  const held = (await invite(paul.token, 'promoted', 'member')).body;
  await t.ok('PATCH', `/api/users/${held.user.id}/role`, t.coord, { role: 'coordinator' });
  assert.equal((await accept(held.inviteToken)).status, 401, 'a Member must not hold a link to a Coordinator account');

  const backdoor = (await invite(paul.token, 'backdoor', 'member')).body;
  await t.ok('PATCH', `/api/users/${paul.id}/role`, t.coord, { role: 'guest' });
  assert.equal((await accept(backdoor.inviteToken)).status, 401, 'a demoted user keeps no way back in');
});

const labelsOf = async () => (await t.ok('GET', '/api/board', t.coord)).labels as { id: string; name: string; color: string }[];
const labelId = async (name: string) => (await labelsOf()).find((l) => l.name === name)!.id;

test('a new board has the four dealership labels', async () => {
  assert.deepEqual((await labelsOf()).map((l) => l.name), ['Urgent', 'Leasing', 'Fără RAR', 'Export']);
});

test('Members create, rename and recolor labels; only a Coordinator deletes; Guests change nothing', async () => {
  const member = await t.user('lab', 'member');
  const guest = await t.user('labguest', 'guest');
  const { label } = await t.ok('POST', '/api/labels', member.token, { name: ' Verificat ', color: 'teal' });
  assert.deepEqual([label.name, label.color], ['Verificat', 'teal']);
  const card = (await t.ok('POST', '/api/cards', member.token, { columnId: (await t.columns())[0], title: 'x', labels: [label.id] })).card;
  const renamed = (await t.ok('PATCH', `/api/labels/${label.id}`, member.token, { name: 'Checked', color: 'purple' })).label;
  assert.deepEqual([renamed.id, renamed.name, renamed.color], [label.id, 'Checked', 'purple']);
  assert.equal((await t.ok('GET', `/api/cards/${card.id}`, t.coord)).card.version, 1, 'a rename is not a card change');

  for (const body of [{ name: 'checked', color: 'red' }, { name: '', color: 'red' }, { name: 'ok', color: '#ff0000' }]) {
    assert.equal((await t.api('POST', '/api/labels', member.token, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await t.api('PATCH', `/api/labels/${label.id}`, member.token, { name: 'urgent' })).status, 400);
  assert.equal((await t.api('PATCH', `/api/labels/${label.id}`, member.token, {})).status, 400);
  assert.equal((await t.api('DELETE', `/api/labels/${label.id}`, member.token)).status, 403);
  for (const [method, path] of [['POST', '/api/labels'], ['PATCH', `/api/labels/${label.id}`], ['DELETE', `/api/labels/${label.id}`]] as const) {
    assert.equal((await t.api(method, path, guest.token, { name: 'g', color: 'red' })).status, 403, method);
  }
});

test('card labels are ids in board order; unknown ids are refused', async () => {
  const [urgent, leasing] = [await labelId('Urgent'), await labelId('Leasing')];
  const columnId = (await t.columns())[0];
  const { card } = await t.ok('POST', '/api/cards', t.coord, { columnId, title: 'order', labels: [leasing, urgent, leasing] });
  assert.deepEqual(card.labels, [urgent, leasing]);
  for (const labels of [['Urgent'], ['00000000-0000-0000-0000-000000000000']]) {
    assert.equal((await t.api('POST', '/api/cards', t.coord, { columnId, title: 'x', labels })).status, 400);
  }
});

test('deleting a label removes it from every card, archived too, and history keeps the names', async () => {
  const [urgent, doomed] = [await labelId('Urgent'), (await t.ok('POST', '/api/labels', t.coord, { name: 'Doomed', color: 'gray' })).label.id];
  const columnId = (await t.columns())[0];
  const open = (await t.ok('POST', '/api/cards', t.coord, { columnId, title: 'open', labels: [urgent, doomed] })).card;
  const old = (await t.ok('POST', '/api/cards', t.coord, { columnId, title: 'old', labels: [doomed] })).card;
  await t.ok('POST', `/api/cards/${old.id}/archive`, t.coord, { version: old.version });
  const ws = await t.connect(t.coord);
  await t.ok('DELETE', `/api/labels/${doomed}`, t.coord);
  await ws.next((m) => m.event?.type === 'label.deleted' && m.event.data.labelId === doomed);

  const after = await t.ok('GET', `/api/cards/${open.id}`, t.coord);
  assert.deepEqual([after.card.labels, after.card.version], [[urgent], 2]);
  assert.deepEqual(after.history.at(-1).data.changes.labels, { from: ['Urgent', 'Doomed'], to: ['Urgent'] });
  assert.deepEqual((await t.ok('GET', `/api/cards/${old.id}`, t.coord)).card.labels, []);
  assert.ok(!(await labelsOf()).some((l) => l.id === doomed));
  const stale = await t.api('PATCH', `/api/cards/${open.id}`, t.coord, { version: 1, changes: { title: 'x' } });
  assert.equal(stale.body.error.code, 'conflict');
});

test('only the Coordinator deletes a column, and only when no unarchived card is in it', async () => {
  const w = await startApp();
  try {
    const member = await w.user('colmember', 'member');
    const [check, prep, ready, reserved, sold] = await w.columns();
    const remove = (id: string, token = w.coord) => w.api('DELETE', `/api/columns/${id}`, token);
    const card = await w.card(ready!);
    assert.equal((await remove(ready!, member.token)).status, 403);
    const refused = await remove(ready!);
    assert.equal(refused.status, 400);
    assert.match(refused.body.error.message, /move or archive/i);

    const archived = (await w.ok('POST', `/api/cards/${card.id}/archive`, w.coord, { version: card.version })).card;
    assert.equal((await remove(ready!)).status, 200);
    assert.deepEqual((await w.columns()), [check, prep, reserved, sold]);
    const kept = await w.ok('GET', `/api/cards/${card.id}`, w.coord);
    assert.equal(kept.card.columnId, check, 'the archived card moves to the first active column');
    assert.ok(kept.card.archivedAt);
    assert.equal(kept.history.at(-1).data.fromColumnName, 'Gata de vânzare');

    await w.ok('POST', `/api/columns/${prep}/move`, w.coord, { afterColumnId: null });
    const restored = (await w.ok('POST', `/api/cards/${card.id}/restore`, w.coord, { version: kept.card.version })).card;
    assert.equal(restored.columnId, prep, 'without a ready column, restore uses the first active column');
    assert.ok(archived.version < restored.version);

    for (const id of [reserved!, sold!, check!]) assert.equal((await remove(id)).status, 200);
    const done = (await w.ok('POST', `/api/cards/${card.id}/archive`, w.coord, { version: restored.version })).card;
    assert.ok(done.archivedAt);
    assert.equal((await remove(prep!)).status, 400, 'the last active column stays');
  } finally {
    await w.close();
  }
});

test('the demo seed fills an empty board once, with accounts nobody can sign in to', async () => {
  const demo = await startApp({ coordinator: undefined, demo: true });
  try {
    const first = await signup(demo, 'visitor');
    assert.equal(first.body.user.role, 'coordinator', 'demo people are not registered users');
    const token = first.body.token;
    const board = await demo.ok('GET', '/api/board', token);
    assert.ok(board.cards.length >= 8 && board.cards.length <= 10, String(board.cards.length));
    assert.equal(new Set(board.cards.map((c: any) => c.columnId)).size, 5);
    for (const name of ['Urgent', 'Leasing', 'Fără RAR', 'Export', 'Verificat']) {
      const label = board.labels.find((l: any) => l.name === name);
      assert.ok(board.cards.some((c: any) => c.labels.includes(label?.id)), name);
    }
    for (const model of ['DAF XF 480', 'Scania R500', 'Volvo FH 500', 'Mercedes-Benz Actros 1848']) {
      assert.ok(board.cards.some((c: any) => c.title.includes(model)), model);
    }
    for (const c of board.cards) {
      assert.match(c.description, /VIN [A-HJ-NPR-Z0-9]{17}/, c.title);
      assert.match(c.description, /EUR/, c.title);
      assert.match(c.description, /[☐☑] /, c.title);
    }
    assert.ok(board.cards.filter((c: any) => c.dueDate).length >= 5);
    const details = await Promise.all(board.cards.map((c: any) => demo.ok('GET', `/api/cards/${c.id}`, token)));
    assert.ok(details.filter((d) => d.comments.length).length >= 4);

    const people = (await demo.ok('GET', '/api/users', token)).users.filter((u: any) => u.id !== first.body.user.id);
    assert.ok(people.length >= 2);
    const hashes = await demo.app.pool.query('SELECT 1 FROM users WHERE password_hash IS NOT NULL');
    assert.equal(hashes.rowCount, 1);

    for (const c of board.cards) await demo.ok('DELETE', `/api/cards/${c.id}`, token, { version: c.version });
    const url = (demo.app.pool as any).options.connectionString as string;
    await (await createApp({ databaseUrl: url, port: 0, demo: true })).close();
    assert.deepEqual((await demo.ok('GET', '/api/board', token)).cards, [], 'deleted demo cards stay deleted');
  } finally {
    await demo.close();
  }
});

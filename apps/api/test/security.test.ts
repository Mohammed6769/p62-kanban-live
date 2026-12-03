import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { Client, PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

const NIL = '00000000-0000-0000-0000-000000000000';

const signup = async (username: string) => {
  const res = await t.api('POST', '/api/auth/signup', undefined, { username, displayName: username, password: PASSWORD });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { token: res.body.token as string, id: res.body.user.id as string, boardId: res.body.user.boardId as string };
};

async function raw(message?: unknown) {
  const client = new Client(`ws://127.0.0.1:${t.app.port}/ws`);
  await client.open();
  if (message !== undefined) client.send(message);
  return client;
}

const protectedRoutes: [string, string][] = [
  ['POST', '/api/auth/logout'], ['GET', '/api/me'], ['PUT', '/api/me/avatar'], ['DELETE', '/api/me/avatar'],
  ['GET', '/api/users'], ['PATCH', `/api/users/${NIL}/role`], ['POST', '/api/invites'],
  ['GET', '/api/workspaces'], ['POST', '/api/workspaces'], ['GET', '/api/workspaces/current'], ['PATCH', '/api/workspaces/current'],
  ['POST', '/api/workspaces/join'], ['POST', '/api/workspaces/join-code/regenerate'],
  ['GET', '/api/board'], ['GET', '/api/cards/archived'], ['GET', `/api/cards/${NIL}`], ['POST', '/api/cards'],
  ['PATCH', `/api/cards/${NIL}`], ['DELETE', `/api/cards/${NIL}`], ['POST', `/api/cards/${NIL}/move`],
  ['POST', `/api/cards/${NIL}/archive`], ['POST', `/api/cards/${NIL}/restore`], ['POST', `/api/cards/${NIL}/comments`],
  ['POST', '/api/columns'], ['PATCH', `/api/columns/${NIL}`], ['POST', `/api/columns/${NIL}/move`], ['DELETE', `/api/columns/${NIL}`],
  ['POST', '/api/labels'], ['PATCH', `/api/labels/${NIL}`], ['DELETE', `/api/labels/${NIL}`],
  ['GET', '/api/roles'], ['GET', '/api/roles/assignable'], ['POST', '/api/roles'], ['PATCH', `/api/roles/${NIL}`], ['DELETE', `/api/roles/${NIL}`],
  ['GET', '/api/notifications'], ['POST', '/api/notifications/read-all'], ['POST', `/api/notifications/${NIL}/read`],
  ['GET', '/api/site-admin/overview'], ['POST', `/api/site-admin/users/${NIL}/password`], ['DELETE', `/api/site-admin/users/${NIL}`],
  ['DELETE', `/api/site-admin/workspaces/${NIL}`], ['PATCH', `/api/site-admin/workspaces/${NIL}/members`],
];

async function allRefused(token: string | undefined, headers?: Record<string, string>) {
  for (const [method, path] of protectedRoutes) {
    const res = await t.api(method, path, token, method === 'GET' ? undefined : {}, headers);
    assert.equal(res.status, 401, `${method} ${path}`);
    assert.deepEqual(Object.keys(res.body), ['error'], `${method} ${path}`);
    assert.equal(res.body.error.code, 'unauthorized');
  }
}

test('every protected route refuses a missing, forged or malformed token and writes nothing', async () => {
  const stored = await t.snapshot();
  await allRefused(undefined);
  await allRefused(randomBytes(32).toString('base64url'));
  await allRefused(undefined, { authorization: t.coord });
  await allRefused(undefined, { authorization: `Basic ${t.coord}` });
  assert.deepEqual(await t.snapshot(), stored);
});

test('an expired or signed-out token is refused over HTTP and WebSocket', async () => {
  const expired = await signup('expired');
  await t.app.pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [expired.id]);
  await allRefused(expired.token);
  assert.equal(await (await raw({ type: 'hello', token: expired.token })).closed, 4401);

  const left = await signup('leaver');
  await t.ok('POST', '/api/auth/logout', left.token);
  await allRefused(left.token);
  assert.equal(await (await raw({ type: 'hello', token: left.token })).closed, 4401);
});

test('a WebSocket without a valid hello gets no data and cannot act', async () => {
  const column = (await t.columns())[0];
  const stored = await t.snapshot();
  const cases: [unknown, number][] = [
    [{ type: 'hello', token: 'forged' }, 4401],
    [{ type: 'hello' }, 4400],
    [{ type: 'card.create', requestId: 'x', columnId: column, title: 'anonymous' }, 4400],
    [{ type: 'presence.view', cardId: null, token: t.coord }, 4400],
  ];
  for (const [message, code] of cases) {
    const client = await raw(message);
    assert.equal(await client.closed, code, JSON.stringify(message));
    assert.deepEqual(client.messages, []);
  }
  assert.deepEqual(await t.snapshot(), stored);
});

test('a WebSocket stops working when its session expires', async () => {
  const user = await signup('midway');
  const ws = await t.connect(user.token);
  await t.app.pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [user.id]);
  ws.send({ type: 'notification.readAll', requestId: 'late' });
  assert.equal(await ws.closed, 4401);
  assert.equal(ws.messages.some((m) => m.requestId === 'late'), false);
});

test('a user of workspace A cannot read, change or subscribe to anything in workspace B', async () => {
  const attacker = await signup('attacker');
  const victim = await signup('victim');
  const board = await t.ok('GET', '/api/board', victim.token);
  const [column, other] = board.columns.map((c: any) => c.id);
  const label = board.labels[0].id;
  const card = (await t.ok('POST', '/api/cards', victim.token, { columnId: column, title: 'victim secret' })).card;
  const none = Object.fromEntries(['can_create_cards', 'can_move_cards', 'can_edit_cards', 'can_delete_or_archive_cards',
    'can_manage_labels', 'can_manage_columns', 'can_comment', 'can_invite'].map((p) => [p, false]));
  const role = (await t.ok('POST', '/api/roles', victim.token, { name: 'Theirs', color: 'red', permissions: none })).role;
  const own = await t.ok('GET', '/api/board', attacker.token);
  const ownColumn = own.columns[0].id;
  const ownCard = (await t.ok('POST', '/api/cards', attacker.token, { columnId: ownColumn, title: 'mine' })).card;
  const listening = await t.connect(attacker.token);
  const stored = await t.snapshot();

  for (const path of ['/api/board', `/api/cards/${card.id}`, '/api/users', '/api/workspaces/current']) {
    const res = await t.api('GET', path, attacker.token, undefined, { 'x-workspace': victim.boardId });
    assert.equal(res.status, 403, path);
  }
  assert.equal((await t.api('GET', `/api/cards/${card.id}`, attacker.token)).status, 404);
  assert.equal(await (await raw({ type: 'hello', token: attacker.token, boardId: victim.boardId, lastSeq: 0 })).closed, 4401);

  const attempts: [string, Record<string, unknown>, string, string][] = [
    ['card.update', { cardId: card.id, version: 1, changes: { title: 'owned' } }, 'PATCH', `/api/cards/${card.id}`],
    ['card.move', { cardId: card.id, version: 1, toColumnId: ownColumn, afterCardId: null }, 'POST', `/api/cards/${card.id}/move`],
    ['card.archive', { cardId: card.id, version: 1 }, 'POST', `/api/cards/${card.id}/archive`],
    ['card.delete', { cardId: card.id, version: 1 }, 'DELETE', `/api/cards/${card.id}`],
    ['comment.add', { cardId: card.id, body: 'intruder' }, 'POST', `/api/cards/${card.id}/comments`],
    ['card.create', { columnId: column, title: 'planted' }, 'POST', '/api/cards'],
    ['card.move', { cardId: ownCard.id, version: 1, toColumnId: other, afterCardId: null }, 'POST', `/api/cards/${ownCard.id}/move`],
    ['card.update', { cardId: ownCard.id, version: 1, changes: { labels: [label] } }, 'PATCH', `/api/cards/${ownCard.id}`],
    ['card.update', { cardId: ownCard.id, version: 1, changes: { assigneeId: victim.id } }, 'PATCH', `/api/cards/${ownCard.id}`],
    ['column.rename', { columnId: column, name: 'owned' }, 'PATCH', `/api/columns/${column}`],
    ['column.delete', { columnId: column }, 'DELETE', `/api/columns/${column}`],
    ['label.delete', { labelId: label }, 'DELETE', `/api/labels/${label}`],
  ];
  for (const [type, fields, method, path] of attempts) {
    const http = await t.api(method, path, attacker.token, fields);
    assert.ok([400, 404].includes(http.status), `${method} ${path} -> ${http.status}`);
    const reply = await listening.request(type, { ...fields, boardId: victim.boardId });
    assert.equal(reply.type, 'error', type);
    assert.ok(['invalid', 'not_found'].includes(reply.error.code), `${type} -> ${reply.error.code}`);
  }
  assert.equal((await t.api('PATCH', `/api/users/${victim.id}/role`, attacker.token, { role: 'guest' })).status, 404);
  assert.equal((await t.api('PATCH', `/api/roles/${role.id}`, attacker.token, { name: 'owned' })).status, 404);
  assert.equal((await t.api('DELETE', `/api/roles/${role.id}`, attacker.token)).status, 404);
  assert.deepEqual(await t.snapshot(), stored);

  await t.ok('POST', `/api/cards/${card.id}/comments`, victim.token, { body: 'still private' });
  const marker = (await t.ok('POST', '/api/cards', attacker.token, { columnId: ownColumn, title: 'marker' })).card;
  await listening.next((m) => m.type === 'event' && m.event.cardId === marker.id);
  assert.doesNotMatch(JSON.stringify(listening.messages), /victim secret|still private/);
});

const coordinatorOnly = (target: string, coordinatorId: string): [string, string, unknown?][] => [
  ['GET', '/api/roles'],
  ['POST', '/api/roles', { name: 'Root', color: 'red', permissions: {} }],
  ['PATCH', `/api/roles/${NIL}`, { name: 'Root' }],
  ['DELETE', `/api/roles/${NIL}`],
  ['PATCH', '/api/workspaces/current', { name: 'Taken over' }],
  ['POST', '/api/workspaces/join-code/regenerate', {}],
  ['POST', '/api/invites', { username: 'accomplice', role: 'coordinator' }],
  ['PATCH', `/api/users/${target}/role`, { role: 'coordinator' }],
  ['PATCH', `/api/users/${coordinatorId}/role`, { role: 'guest' }],
  ['POST', '/api/columns', { name: 'Mine now' }],
];

test('a member cannot perform Coordinator-only actions or promote anyone to Coordinator', async () => {
  const member = await t.user('climber', 'member');
  const peer = await t.user('peer', 'member');
  const coordinatorId = (await t.ok('GET', '/api/me', t.coord)).user.id;
  const [column] = await t.columns();
  const card = await t.card(column!);
  const ws = await t.connect(member.token);
  const stored = await t.snapshot();
  for (const target of [peer.id, member.id]) {
    for (const [method, path, body] of coordinatorOnly(target, coordinatorId)) {
      const res = await t.api(method, path, member.token, body);
      assert.equal(res.status, 403, `${method} ${path}`);
    }
  }
  const delivered = (await t.columns())[4];
  for (const [type, fields] of [
    ['card.delete', { cardId: card.id, version: card.version }],
    ['card.move', { cardId: card.id, version: card.version, toColumnId: delivered, afterCardId: null }],
    ['column.create', { name: 'x' }],
  ] as const) {
    assert.equal((await ws.request(type, { ...fields, role: 'coordinator' })).error?.code, 'forbidden', type);
  }
  assert.deepEqual(await t.snapshot(), stored);
  const roles = (await t.ok('GET', '/api/users', t.coord)).users.filter((u: any) => [member.id, peer.id].includes(u.id)).map((u: any) => u.role);
  assert.deepEqual(roles, ['member', 'member']);
});

test('a guest cannot edit, delete, comment or invite over REST or WebSocket, also right after a demotion', async () => {
  const user = await t.user('demoted', 'member');
  const [column, next] = await t.columns();
  const card = await t.card(column!);
  const ws = await t.connect(user.token);
  await t.ok('PATCH', `/api/users/${user.id}/role`, t.coord, { role: 'guest' });
  const stored = await t.snapshot();
  const attempts: [string, Record<string, unknown>, string, string][] = [
    ['card.create', { columnId: column, title: 'x' }, 'POST', '/api/cards'],
    ['card.update', { cardId: card.id, version: 1, changes: { title: 'x' } }, 'PATCH', `/api/cards/${card.id}`],
    ['card.move', { cardId: card.id, version: 1, toColumnId: next, afterCardId: null }, 'POST', `/api/cards/${card.id}/move`],
    ['card.archive', { cardId: card.id, version: 1 }, 'POST', `/api/cards/${card.id}/archive`],
    ['card.delete', { cardId: card.id, version: 1 }, 'DELETE', `/api/cards/${card.id}`],
    ['comment.add', { cardId: card.id, body: 'x' }, 'POST', `/api/cards/${card.id}/comments`],
  ];
  for (const [type, fields, method, path] of attempts) {
    assert.equal((await t.api(method, path, user.token, fields)).status, 403, `${method} ${path}`);
    assert.equal((await ws.request(type, fields)).error?.code, 'forbidden', type);
  }
  assert.equal((await t.api('POST', '/api/invites', user.token, { username: 'friend', role: 'guest' })).status, 403);
  assert.equal((await t.api('PATCH', `/api/users/${user.id}/role`, user.token, { role: 'member' })).status, 403);
  assert.deepEqual(await t.snapshot(), stored);
});

test('card history is append-only: no client route or message changes it, the database refuses, and it outlives the card', async () => {
  const [column] = await t.columns();
  let card = await t.card(column!, 'audited');
  await t.ok('POST', `/api/cards/${card.id}/comments`, t.coord, { body: 'first note' });
  const rows = async () => (await t.app.pool.query('SELECT * FROM event_log WHERE card_id = $1 ORDER BY seq', [card.id])).rows;
  const original = await rows();
  assert.equal(original.length, 2);

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const path of [`/api/cards/${card.id}/history`, `/api/cards/${card.id}/history/${original[0].seq}`, `/api/events/${original[0].seq}`]) {
      assert.equal((await t.api(method, path, t.coord, {})).status, 404, `${method} ${path}`);
    }
  }
  const ws = await t.connect(t.coord);
  for (const type of ['event.update', 'event.delete', 'history.delete', 'event']) {
    assert.equal((await ws.request(type, { cardId: card.id, seq: Number(original[0].seq) })).error?.code, 'invalid', type);
  }
  await t.api('PATCH', `/api/cards/${card.id}`, t.coord, { version: card.version, changes: { history: [] }, history: [] });
  assert.deepEqual(await rows(), original);

  for (const sql of ['UPDATE event_log SET data = \'{}\'', 'DELETE FROM event_log', 'TRUNCATE event_log']) {
    await assert.rejects(t.app.pool.query(sql), /append-only/, sql);
  }

  card = (await t.ok('GET', `/api/cards/${card.id}`, t.coord)).card;
  card = (await t.ok('PATCH', `/api/cards/${card.id}`, t.coord, { version: card.version, changes: { title: 'renamed' } })).card;
  await t.ok('DELETE', `/api/cards/${card.id}`, t.coord, { version: card.version });
  const final = await rows();
  assert.deepEqual(final.slice(0, 2), original);
  assert.deepEqual(final.map((r) => r.type), ['card.created', 'comment.added', 'card.updated', 'card.deleted']);
});

test('HTML, script and SQL payloads are stored and broadcast as inert text, without corrupting anything', async () => {
  const [column] = await t.columns();
  const title = '<script>window.pwned=1</script>';
  const description = '"><img src=x onerror="window.pwned=1">\n\'); DROP TABLE cards; --\n{{7*7}}   &amp;';
  const body = '<svg onload=alert(1)> <a href="javascript:alert(1)">x</a>';
  const bystander = await t.card(column!, 'bystander');
  const ws = await t.connect(t.coord);

  const created = (await ws.request('card.create', { columnId: column, title, description })).result.card;
  assert.deepEqual([created.title, created.description], [title, description]);
  await t.ok('POST', `/api/cards/${created.id}/comments`, t.coord, { body });
  const added = await ws.next((m) => m.type === 'event' && m.event.type === 'comment.added' && m.event.cardId === created.id);
  assert.equal(added.event.data.comment.body, body);
  const broadcast = await ws.next((m) => m.type === 'event' && m.event.type === 'card.created' && m.event.cardId === created.id);
  assert.deepEqual([broadcast.event.data.card.title, broadcast.event.data.card.description], [title, description]);

  const res = await fetch(`${t.base}/api/cards/${created.id}`, { headers: { authorization: `Bearer ${t.coord}` } });
  assert.match(res.headers.get('content-type')!, /^application\/json/);
  const stored: any = await res.json();
  assert.deepEqual([stored.card.title, stored.card.description, stored.comments[0].body], [title, description, body]);
  assert.equal((await t.ok('GET', `/api/cards/${bystander.id}`, t.coord)).card.title, 'bystander');

  assert.equal((await t.api('POST', '/api/cards', t.coord, { columnId: column, title: 'nul\u0000byte' })).status, 400);
  assert.equal((await t.api('POST', `/api/cards/${created.id}/comments`, t.coord, { body: 'x'.repeat(10_001) })).status, 400);
  assert.equal((await t.api('POST', '/api/cards', t.coord, { columnId: column, title: { $ne: null } })).status, 400);
});

test('a client cannot open a WebSocket frame larger than the limit', async () => {
  const ws = await t.connect(t.coord);
  ws.send(JSON.stringify({ type: 'comment.add', body: 'x'.repeat(200_000) }));
  assert.equal(await ws.closed, 1009);
  assert.equal(ws.socket.readyState, WebSocket.CLOSED);
});

test('a member who may invite cannot raise their own permissions through a custom role', async () => {
  const owner = await signup('rolemaker');
  const helper = await signup('selfserve');
  const h = { 'x-workspace': owner.boardId };
  const code = (await t.ok('GET', '/api/workspaces/current', owner.token)).workspace.joinCode;
  await t.ok('POST', '/api/workspaces/join', helper.token, { code });
  await t.ok('PATCH', `/api/users/${helper.id}/role`, owner.token, { role: 'member' });
  const all = Object.fromEntries(['can_create_cards', 'can_move_cards', 'can_edit_cards', 'can_delete_or_archive_cards',
    'can_manage_labels', 'can_manage_columns', 'can_comment', 'can_invite'].map((p) => [p, true]));
  const { role } = await t.ok('POST', '/api/roles', owner.token, { name: 'Power', color: 'red', permissions: all });
  const res = await t.api('PATCH', `/api/users/${helper.id}/role`, helper.token, { customRoleId: role.id }, h);
  assert.equal(res.status, 403);
});

const FLAGS = ['can_create_cards', 'can_move_cards', 'can_edit_cards', 'can_delete_or_archive_cards',
  'can_manage_labels', 'can_manage_columns', 'can_comment', 'can_invite'];
const only = (...on: string[]) => Object.fromEntries(FLAGS.map((p) => [p, on.includes(p)]));
const customRole = async (name: string, ...on: string[]) =>
  (await t.ok('POST', '/api/roles', t.coord, { name, color: 'red', permissions: only(...on) })).role.id as string;
const give = (token: string, userId: string, body: unknown) => t.api('PATCH', `/api/users/${userId}/role`, token, body);

test('a Member cannot hand out a custom role with more than their own permissions, to anyone', async () => {
  const member = await t.user('ladder', 'member');
  const other = await t.user('accomplice2', 'guest');
  const stronger = [
    await customRole('Columns', 'can_manage_columns'),
    await customRole('Deleter', 'can_delete_or_archive_cards'),
    await customRole('Labeller', 'can_manage_labels'),
  ];
  const stored = await t.snapshot();
  for (const customRoleId of stronger) {
    for (const target of [member.id, other.id]) {
      const res = await give(member.token, target, { customRoleId });
      assert.equal(res.status, 403);
      assert.match(res.body.error.message, /more permissions than your own/);
    }
  }
  assert.deepEqual(await t.snapshot(), stored);
  assert.equal((await t.ok('GET', '/api/me', member.token)).user.customRole, null);
  assert.equal((await t.api('POST', '/api/columns', member.token, { name: 'sneaky' })).status, 403);
  const weaker = await customRole('Commenter', 'can_comment');
  assert.equal((await give(member.token, other.id, { customRoleId: weaker })).status, 200);
  assert.equal((await give(member.token, other.id, { role: 'member' })).status, 200);
});

test('a custom role that can only invite cannot grant Member, by invite or by role change', async () => {
  const holder = await t.user('doorman', 'guest');
  const doorRole = await customRole('Doorman', 'can_invite');
  await give(t.coord, holder.id, { customRoleId: doorRole });
  const friend = await t.user('friend2', 'guest');
  assert.equal((await t.api('POST', '/api/invites', holder.token, { username: 'bigger', role: 'member' })).status, 403);
  assert.equal((await t.api('POST', '/api/invites', holder.token, { username: 'smaller', role: 'guest' })).status, 201);
  assert.equal((await give(holder.token, holder.id, { role: 'member' })).status, 403);
  assert.equal((await give(holder.token, friend.id, { role: 'member' })).status, 403);
  assert.equal((await give(holder.token, friend.id, { customRoleId: await customRole('Creator', 'can_create_cards') })).status, 403);
  assert.equal((await give(holder.token, friend.id, { customRoleId: doorRole })).status, 200);
});

test('an invite stops working when its creator may no longer grant that role', async () => {
  const creator = await t.user('fading', 'member');
  const invite = await t.ok('POST', '/api/invites', creator.token, { username: 'puppet', role: 'member' });
  await give(t.coord, creator.id, { customRoleId: await customRole('Faded', 'can_invite') });
  const accept = () => t.api('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });
  assert.equal((await accept()).status, 401);
  await give(t.coord, creator.id, { role: 'member' });
  assert.equal((await accept()).status, 200);
});

test('accepting an invite never raises the role in a workspace the account already belongs to', async () => {
  const outsider = await signup('doubler');
  const invite = await t.ok('POST', '/api/invites', t.coord, { username: 'doubler', role: 'coordinator' });
  const code = (await t.ok('GET', '/api/workspaces/current', t.coord)).workspace.joinCode;
  const demo = (await t.ok('POST', '/api/workspaces/join', outsider.token, { code })).workspace.id;
  const accepted = await t.ok('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });
  const me = await t.api('GET', '/api/me', accepted.token, undefined, { 'x-workspace': demo });
  assert.equal(me.body.user.role, 'guest');
  assert.equal((await t.api('POST', '/api/invites', t.coord, { username: 'doubler', role: 'coordinator' })).status, 400);
});

test('replacing a pending invite leaves no custom role behind', async () => {
  const member = await t.user('replacer', 'member');
  await t.ok('POST', '/api/invites', member.token, { username: 'blank', role: 'guest' });
  const pending = (await t.ok('GET', '/api/users', t.coord)).users.find((u: any) => u.username === 'blank');
  await give(member.token, pending.id, { customRoleId: await customRole('Note', 'can_comment') });
  const again = await t.ok('POST', '/api/invites', member.token, { username: 'blank', role: 'guest' });
  const accepted = await t.ok('POST', '/api/invites/accept', undefined, { token: again.inviteToken, password: PASSWORD });
  assert.deepEqual([accepted.user.role, accepted.user.customRole], ['guest', null]);
});


import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
let cols: string[];

const NONE = {
  can_create_cards: false, can_move_cards: false, can_edit_cards: false, can_delete_or_archive_cards: false,
  can_manage_labels: false, can_manage_columns: false, can_comment: false, can_invite: false,
};

before(async () => {
  t = await startApp();
  cols = await t.columns();
});
after(() => t?.close());

async function holder(username: string, grant: Partial<typeof NONE>, color = 'purple') {
  const { role } = await t.ok('POST', '/api/roles', t.coord, { name: `role-${username}`, color, permissions: { ...NONE, ...grant } });
  const person = await t.user(username, 'member');
  const assigned = await t.ok('PATCH', `/api/users/${person.id}/role`, t.coord, { customRoleId: role.id });
  return { ...person, role, assigned: assigned.user };
}

test('a custom role is created, listed, edited and shown on the member', async () => {
  const created = await t.ok('POST', '/api/roles', t.coord, { name: 'Dispatcher', color: 'teal', permissions: { ...NONE, can_comment: true } });
  assert.equal(created.role.name, 'Dispatcher');
  assert.equal(created.role.memberCount, 0);
  assert.equal((await t.ok('GET', '/api/roles', t.coord)).roles.some((r: any) => r.id === created.role.id), true);
  const edited = await t.ok('PATCH', `/api/roles/${created.role.id}`, t.coord, { name: 'Planner', color: 'pink', permissions: { ...NONE, can_invite: true } });
  assert.deepEqual([edited.role.name, edited.role.color, edited.role.permissions.can_invite, edited.role.permissions.can_comment], ['Planner', 'pink', true, false]);
  const person = await t.user('rita', 'guest');
  const { user } = await t.ok('PATCH', `/api/users/${person.id}/role`, t.coord, { customRoleId: created.role.id });
  assert.equal(user.role, 'member');
  assert.deepEqual(user.customRole, { id: created.role.id, name: 'Planner', color: 'pink' });
  assert.equal((await t.ok('GET', '/api/me', person.token)).user.customRole.name, 'Planner');
  const listed = (await t.ok('GET', '/api/users', t.coord)).users.find((u: any) => u.id === person.id);
  assert.equal(listed.customRole.color, 'pink');
});

test('only the Coordinator manages roles; input is validated and scoped', async () => {
  const member = await t.user('mara', 'member');
  const good = { name: 'X', color: 'red', permissions: NONE };
  for (const [method, path, body] of [['GET', '/api/roles'], ['POST', '/api/roles', good], ['PATCH', '/api/roles/00000000-0000-0000-0000-000000000000', { name: 'Y' }], ['DELETE', '/api/roles/00000000-0000-0000-0000-000000000000']] as const) {
    const res = await t.api(method, path, member.token, body);
    assert.equal(res.status, 403, `${method} ${path}`);
  }
  assert.equal((await t.api('POST', '/api/roles', t.coord, { ...good, color: 'mauve' })).status, 400);
  assert.equal((await t.api('POST', '/api/roles', t.coord, { ...good, name: ' ' })).status, 400);
  assert.equal((await t.api('POST', '/api/roles', t.coord, { name: 'X', color: 'red', permissions: { can_comment: true } })).status, 400);
  assert.equal((await t.api('POST', '/api/roles', t.coord, { ...good, permissions: { ...NONE, can_fly: true } })).status, 400);
  await t.ok('POST', '/api/roles', t.coord, { ...good, name: 'Dup' });
  assert.equal((await t.api('POST', '/api/roles', t.coord, { ...good, name: 'dup' })).status, 400);
  assert.equal((await t.api('PATCH', '/api/roles/00000000-0000-0000-0000-000000000000', t.coord, { name: 'Z' })).status, 404);
  assert.equal((await t.api('PATCH', `/api/users/${member.id}/role`, t.coord, { role: 'member', customRoleId: '00000000-0000-0000-0000-000000000000' })).status, 400);
  assert.equal((await t.api('PATCH', `/api/users/${member.id}/role`, t.coord, { customRoleId: '00000000-0000-0000-0000-000000000000' })).status, 404);
});

test('a role of another workspace is neither visible nor assignable', async () => {
  const { role } = await t.ok('POST', '/api/roles', t.coord, { name: 'Local', color: 'gray', permissions: NONE });
  const other = (await t.ok('POST', '/api/auth/signup', undefined, { username: 'owner2', displayName: 'Owner Two', password: 'password-2' }));
  assert.equal((await t.ok('GET', '/api/roles', other.token)).roles.length, 0);
  assert.equal((await t.api('PATCH', `/api/roles/${role.id}`, other.token, { name: 'Hijack' })).status, 404);
  assert.equal((await t.api('DELETE', `/api/roles/${role.id}`, other.token)).status, 404);
  assert.equal((await t.api('PATCH', `/api/users/${other.user.id}/role`, other.token, { customRoleId: role.id })).status, 404);
});

test('can_create_cards, can_edit_cards and can_move_cards each gate only their action', async () => {
  const card = await t.card(cols[0]);
  const creator = await holder('creator', { can_create_cards: true });
  assert.equal((await t.api('POST', '/api/cards', creator.token, { columnId: cols[0], title: 'new' })).status, 200);
  assert.equal((await t.api('PATCH', `/api/cards/${card.id}`, creator.token, { cardId: card.id, version: card.version, changes: { description: 'd' } })).status, 403);
  assert.equal((await t.api('POST', `/api/cards/${card.id}/move`, creator.token, { cardId: card.id, version: card.version, toColumnId: cols[1], afterCardId: null })).status, 403);

  const editor = await holder('editor', { can_edit_cards: true });
  assert.equal((await t.api('POST', '/api/cards', editor.token, { columnId: cols[0], title: 'no' })).status, 403);
  const edited = await t.api('PATCH', `/api/cards/${card.id}`, editor.token, { cardId: card.id, version: card.version, changes: { description: 'd' } });
  assert.equal(edited.status, 200);
  assert.equal((await t.api('POST', `/api/cards/${card.id}/move`, editor.token, { cardId: card.id, version: edited.body.card.version, toColumnId: cols[1], afterCardId: null })).status, 403);

  const mover = await holder('mover', { can_move_cards: true });
  const current = (await t.ok('GET', `/api/cards/${card.id}`, t.coord)).card;
  assert.equal((await t.api('PATCH', `/api/cards/${card.id}`, mover.token, { cardId: card.id, version: current.version, changes: { description: 'x' } })).status, 403);
  assert.equal((await t.api('POST', `/api/cards/${card.id}/move`, mover.token, { cardId: card.id, version: current.version, toColumnId: cols[1], afterCardId: null })).status, 200);
});

test('can_delete_or_archive_cards allows archive, restore and delete; without it all are refused', async () => {
  const cleaner = await holder('cleaner', { can_delete_or_archive_cards: true });
  const none = await holder('nodelete', { can_edit_cards: true });
  const card = await t.card(cols[0]);
  assert.equal((await t.api('POST', `/api/cards/${card.id}/archive`, none.token, { cardId: card.id, version: card.version })).status, 403);
  const archived = await t.api('POST', `/api/cards/${card.id}/archive`, cleaner.token, { cardId: card.id, version: card.version });
  assert.equal(archived.status, 200);
  const restored = await t.api('POST', `/api/cards/${card.id}/restore`, cleaner.token, { cardId: card.id, version: archived.body.card.version });
  assert.equal(restored.status, 200);
  assert.equal((await t.api('DELETE', `/api/cards/${card.id}`, none.token, { cardId: card.id, version: restored.body.card.version })).status, 403);
  assert.equal((await t.api('DELETE', `/api/cards/${card.id}`, cleaner.token, { cardId: card.id, version: restored.body.card.version })).status, 200);
});

test('can_manage_labels and can_manage_columns gate labels and columns', async () => {
  const labeler = await holder('labeler', { can_manage_labels: true });
  const columnist = await holder('columnist', { can_manage_columns: true });
  const plain = await holder('plain', { can_comment: true });
  assert.equal((await t.api('POST', '/api/labels', plain.token, { name: 'L-plain', color: 'red' })).status, 403);
  const label = await t.api('POST', '/api/labels', labeler.token, { name: 'L-ok', color: 'red' });
  assert.equal(label.status, 200);
  assert.equal((await t.api('PATCH', `/api/labels/${label.body.label.id}`, labeler.token, { labelId: label.body.label.id, name: 'L-ok2' })).status, 200);
  assert.equal((await t.api('DELETE', `/api/labels/${label.body.label.id}`, plain.token)).status, 403);
  assert.equal((await t.api('DELETE', `/api/labels/${label.body.label.id}`, labeler.token)).status, 200);
  assert.equal((await t.api('POST', '/api/columns', labeler.token, { name: 'C-no' })).status, 403);
  const column = await t.api('POST', '/api/columns', columnist.token, { name: 'C-ok' });
  assert.equal(column.status, 200);
  assert.equal((await t.api('PATCH', `/api/columns/${column.body.column.id}`, columnist.token, { columnId: column.body.column.id, name: 'C-2' })).status, 200);
  assert.equal((await t.api('DELETE', `/api/columns/${column.body.column.id}`, columnist.token)).status, 200);
});

test('can_comment and can_invite gate comments and invites', async () => {
  const card = await t.card(cols[0]);
  const commenter = await holder('commenter', { can_comment: true });
  const silent = await holder('silent', { can_edit_cards: true });
  assert.equal((await t.api('POST', `/api/cards/${card.id}/comments`, silent.token, { cardId: card.id, body: 'hi' })).status, 403);
  assert.equal((await t.api('POST', `/api/cards/${card.id}/comments`, commenter.token, { cardId: card.id, body: 'hi' })).status, 200);
  assert.equal((await t.api('POST', '/api/invites', commenter.token, { username: 'nope1', role: 'guest' })).status, 403);
  const inviter = await holder('inviter', { can_invite: true });
  assert.equal((await t.api('POST', '/api/invites', inviter.token, { username: 'yes1', role: 'guest' })).status, 201);
  assert.equal((await t.api('POST', '/api/invites', inviter.token, { username: 'yes2', role: 'coordinator' })).status, 403);
});

test('over WebSocket the same permissions apply, and a role edit applies to a connected member at once', async () => {
  const worker = await holder('wsworker', { can_create_cards: true });
  const ws = await t.connect(worker.token);
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'ws ok' })).type, 'ok');
  const card = await t.card(cols[0]);
  const refused = await ws.request('card.move', { cardId: card.id, version: card.version, toColumnId: cols[1], afterCardId: null });
  assert.equal(refused.error.code, 'forbidden');
  assert.equal((await ws.request('column.create', { name: 'ws' })).error.code, 'forbidden');
  assert.equal((await ws.request('comment.add', { cardId: card.id, body: 'x' })).error.code, 'forbidden');
  await t.ok('PATCH', `/api/roles/${worker.role.id}`, t.coord, { permissions: { ...NONE, can_move_cards: true } });
  assert.equal((await ws.request('card.move', { cardId: card.id, version: card.version, toColumnId: cols[1], afterCardId: null })).type, 'ok');
  assert.equal((await ws.request('card.create', { columnId: cols[0], title: 'ws no' })).error.code, 'forbidden');
});

test('a custom role never reaches delivered cards or the delivered column', async () => {
  const all = Object.fromEntries(Object.keys(NONE).map((k) => [k, true]));
  const strong = await holder('strong', all);
  const board = await t.board();
  const delivered = board.columns.find((c: any) => c.kind === 'delivered');
  if (!delivered) return;
  const card = await t.card(cols[0]);
  assert.equal((await t.api('POST', `/api/cards/${card.id}/move`, strong.token, { cardId: card.id, version: card.version, toColumnId: delivered.id, afterCardId: null })).status, 403);
});

test('deleting a role falls its members back to member; built-in roles are unchanged', async () => {
  const temp = await holder('temp', { can_comment: true });
  const card = await t.card(cols[0]);
  assert.equal((await t.api('POST', '/api/cards', temp.token, { columnId: cols[0], title: 'x' })).status, 403);
  assert.equal((await t.ok('GET', '/api/roles', t.coord)).roles.find((r: any) => r.id === temp.role.id).memberCount, 1);
  await t.ok('DELETE', `/api/roles/${temp.role.id}`, t.coord);
  const me = (await t.ok('GET', '/api/me', temp.token)).user;
  assert.equal(me.role, 'member');
  assert.equal(me.customRole, null);
  assert.equal(me.permissions.can_create_cards, true);
  assert.equal((await t.api('POST', '/api/cards', temp.token, { columnId: cols[0], title: 'x' })).status, 200);
  assert.equal((await t.api('DELETE', `/api/cards/${card.id}`, temp.token, { cardId: card.id, version: card.version })).status, 403);
  const guest = await t.user('builtin-guest', 'guest');
  assert.equal((await t.api('POST', '/api/cards', guest.token, { columnId: cols[0], title: 'x' })).status, 403);
  const back = await t.ok('PATCH', `/api/users/${temp.id}/role`, t.coord, { role: 'guest' });
  assert.equal(back.user.role, 'guest');
  assert.equal(back.user.customRole, null);
});

test('the last Coordinator cannot be moved to a custom role', async () => {
  const { role } = await t.ok('POST', '/api/roles', t.coord, { name: 'Anything', color: 'blue', permissions: NONE });
  const me = (await t.ok('GET', '/api/me', t.coord)).user;
  assert.equal((await t.api('PATCH', `/api/users/${me.id}/role`, t.coord, { customRoleId: role.id })).status, 403);
});

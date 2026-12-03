import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/server.ts';
import { Client, PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

const NIL = '00000000-0000-0000-0000-000000000000';

async function signup(username: string, extra: Record<string, unknown> = {}) {
  const res = await t.api('POST', '/api/auth/signup', undefined, { username, displayName: `The ${username}`, password: PASSWORD, ...extra });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { token: res.body.token as string, id: res.body.user.id as string, user: res.body.user };
}
const signIn = (login: string, password = PASSWORD) => t.api('POST', '/api/auth/login', undefined, { login, password });
const overview = () => t.ok('GET', '/api/site-admin/overview', t.coord);

test('an account can be made without a workspace; it signs in, and only account routes work', async () => {
  const u = await signup('loner', { createWorkspace: false });
  assert.equal(u.user.boardId, null);
  assert.equal(u.user.siteAdmin, false);
  assert.equal((await t.ok('GET', '/api/me', u.token)).user.boardId, null);
  assert.deepEqual((await t.ok('GET', '/api/workspaces', u.token)).workspaces, []);
  assert.equal((await signIn('loner')).body.user.boardId, null);
  assert.equal((await t.api('PUT', '/api/me/avatar', u.token, { avatarUrl: null })).status, 200);
  for (const [method, path] of [['GET', '/api/board'], ['GET', '/api/users'], ['POST', '/api/cards'], ['POST', '/api/invites'], ['GET', '/api/workspaces/current']] as const) {
    assert.equal((await t.api(method, path, u.token, method === 'GET' ? undefined : {})).status, 403, `${method} ${path}`);
  }
  const ws = new Client(`ws://127.0.0.1:${t.app.port}/ws`);
  await ws.open();
  ws.send({ type: 'hello', token: u.token });
  assert.equal(await ws.closed, 4401);
});

test('an account without a workspace joins one with a code, or creates one later', async () => {
  const u = await signup('later', { createWorkspace: false });
  const code = (await t.ok('GET', '/api/workspaces/current', t.coord)).workspace.joinCode;
  const joined = await t.ok('POST', '/api/workspaces/join', u.token, { code });
  assert.equal(joined.workspace.role, 'guest');
  assert.equal((await t.ok('GET', '/api/me', u.token)).user.boardId, joined.workspace.id);
  const other = await signup('maker', { createWorkspace: false });
  await t.ok('POST', '/api/workspaces', other.token, { name: 'Made later' });
  assert.equal((await t.ok('GET', '/api/board', other.token)).board.name, 'Made later');
});

test('sign-up still creates a workspace by default, with an optional chosen name', async () => {
  assert.equal((await t.ok('GET', '/api/board', (await signup('dflt')).token)).board.name, "The dflt's workspace");
  assert.equal((await t.ok('GET', '/api/board', (await signup('named', { createWorkspace: true, workspaceName: 'Atelier' })).token)).board.name, 'Atelier');
  for (const extra of [{ workspaceName: 'a' }, { createWorkspace: 'no' }]) {
    const res = await t.api('POST', '/api/auth/signup', undefined, { username: 'bad', displayName: 'Bad', password: PASSWORD, ...extra });
    assert.equal(res.status, 400);
  }
});

test('only the .env account is site administrator; a workspace Coordinator is not', async () => {
  assert.equal((await t.ok('GET', '/api/me', t.coord)).user.siteAdmin, true);
  const owner = await signup('selfmade');
  assert.equal(owner.user.role, 'coordinator');
  const promoted = await t.user('promoted', 'coordinator');
  const loner = await signup('nobody', { createWorkspace: false });
  const stored = await t.snapshot();
  for (const token of [owner.token, promoted.token, loner.token]) {
    for (const [method, path, body] of [
      ['GET', '/api/site-admin/overview'],
      ['POST', `/api/site-admin/users/${owner.id}/password`, { password: 'another-password' }],
      ['DELETE', `/api/site-admin/users/${owner.id}`],
      ['DELETE', `/api/site-admin/workspaces/${NIL}`],
      ['PATCH', `/api/site-admin/workspaces/${NIL}/members`, { userId: owner.id, role: 'guest' }],
    ] as const) {
      assert.equal((await t.api(method, path, token, body)).status, 403, `${method} ${path}`);
    }
  }
  assert.equal((await t.api('GET', '/api/site-admin/overview')).status, 401);
  assert.deepEqual(await t.snapshot(), stored);
  assert.equal((await signIn('selfmade')).status, 200);
  assert.ok((await t.ok('GET', '/api/users', owner.token)).users.every((u: any) => !('siteAdmin' in u)));
});

test('the overview lists accounts, workspaces and active invites, and never a password or token hash', async () => {
  await t.ok('POST', '/api/invites', t.coord, { username: 'waiting', role: 'member' });
  const data = await overview();
  const waiting = data.users.find((u: any) => u.username === 'waiting');
  assert.deepEqual([waiting.passwordStatus, waiting.active, waiting.workspaces[0].role], ['not_set', true, 'member']);
  assert.equal(data.users.find((u: any) => u.username === 'coord').passwordStatus, 'hashed');
  assert.ok(data.workspaces.some((w: any) => w.slug === 'demo-fleet' && w.memberCount >= 1));
  const invite = data.invites.find((i: any) => i.username === 'waiting');
  assert.deepEqual([invite.role, invite.createdBy], ['member', 'coord']);
  const hashes = (await t.app.pool.query(
    'SELECT password_hash AS h FROM users WHERE password_hash IS NOT NULL UNION SELECT token_hash FROM sessions UNION SELECT token_hash FROM invites')).rows;
  const text = JSON.stringify(data);
  for (const { h } of hashes) assert.ok(!text.includes(h));
});

test('a password reset replaces the old password and ends sessions and sockets', async () => {
  const u = await signup('forgetful');
  const ws = await t.connect(u.token);
  assert.equal((await t.api('POST', `/api/site-admin/users/${u.id}/password`, t.coord, { password: 'short' })).status, 400);
  await t.ok('POST', `/api/site-admin/users/${u.id}/password`, t.coord, { password: 'brand-new-password' });
  assert.equal(await ws.closed, 4401);
  assert.equal((await t.api('GET', '/api/me', u.token)).status, 401);
  assert.equal((await signIn('forgetful')).status, 401);
  assert.equal((await signIn('forgetful', 'brand-new-password')).status, 200);
  const me = (await t.ok('GET', '/api/me', t.coord)).user;
  await t.ok('POST', `/api/site-admin/users/${me.id}/password`, t.coord, { password: PASSWORD });
  assert.equal((await t.api('GET', '/api/me', t.coord)).status, 200);
  assert.equal((await t.api('POST', `/api/site-admin/users/${NIL}/password`, t.coord, { password: PASSWORD })).status, 404);
});

test('the site administrator changes a role in any workspace; the last Coordinator keeps the role', async () => {
  const owner = await signup('landlord');
  const boardId = owner.user.boardId;
  const path = `/api/site-admin/workspaces/${boardId}/members`;
  assert.equal((await t.api('PATCH', path, t.coord, { userId: owner.id, role: 'member' })).status, 403);
  const tenant = await signup('tenant', { createWorkspace: false });
  const code = (await t.ok('GET', '/api/workspaces/current', owner.token)).workspace.joinCode;
  await t.ok('POST', '/api/workspaces/join', tenant.token, { code });
  await t.ok('PATCH', path, t.coord, { userId: tenant.id, role: 'coordinator' });
  await t.ok('PATCH', path, t.coord, { userId: owner.id, role: 'member' });
  assert.equal((await t.ok('GET', '/api/me', owner.token)).user.role, 'member');
  assert.equal((await t.api('PATCH', path, t.coord, { userId: NIL, role: 'member' })).status, 404);
});

test('deleting an account deactivates it and keeps its cards and history', async () => {
  const author = await t.user('departing', 'member');
  const column = (await t.columns())[0]!;
  const card = await t.card(column, 'left behind', author.token);
  await t.ok('POST', `/api/cards/${card.id}/comments`, author.token, { body: 'my note' });
  const ws = await t.connect(author.token);
  await t.ok('DELETE', `/api/site-admin/users/${author.id}`, t.coord);
  assert.equal(await ws.closed, 4401);
  assert.equal((await t.api('GET', '/api/me', author.token)).status, 401);
  assert.equal((await signIn('departing')).status, 401);
  const kept = await t.ok('GET', `/api/cards/${card.id}`, t.coord);
  assert.equal(kept.comments[0].author.username, 'departing');
  assert.equal(kept.history.length, 2);
  assert.ok(!(await t.ok('GET', '/api/users', t.coord)).users.some((u: any) => u.id === author.id));
  assert.equal((await overview()).users.find((u: any) => u.id === author.id).active, false);
  assert.equal((await t.api('POST', '/api/invites', t.coord, { username: 'departing', role: 'member' })).status, 400);
  assert.equal((await t.api('POST', '/api/auth/signup', undefined, { username: 'departing', displayName: 'x', password: PASSWORD })).status, 400);
  assert.equal((await t.api('DELETE', `/api/site-admin/users/${author.id}`, t.coord)).status, 404);
});

test('the site administrator cannot be deleted, nor the only Coordinator of a shared workspace', async () => {
  const me = (await t.ok('GET', '/api/me', t.coord)).user;
  assert.equal((await t.api('DELETE', `/api/site-admin/users/${me.id}`, t.coord)).status, 403);
  const owner = await signup('solecoord');
  const mate = await signup('mate', { createWorkspace: false });
  const code = (await t.ok('GET', '/api/workspaces/current', owner.token)).workspace.joinCode;
  await t.ok('POST', '/api/workspaces/join', mate.token, { code });
  const refused = await t.api('DELETE', `/api/site-admin/users/${owner.id}`, t.coord);
  assert.equal(refused.status, 400);
  assert.match(refused.body.error.message, /another Coordinator/);
  const alone = await signup('hermit');
  await t.ok('DELETE', `/api/site-admin/users/${alone.id}`, t.coord);
  assert.ok(!(await overview()).workspaces.some((w: any) => w.id === alone.user.boardId));
});

test('deleting a workspace removes it for everyone but keeps its history', async () => {
  const owner = await signup('doomed');
  const boardId = owner.user.boardId;
  const column = (await t.ok('GET', '/api/board', owner.token)).columns[0].id;
  await t.ok('POST', '/api/cards', owner.token, { columnId: column, title: 'kept row' });
  const code = (await t.ok('GET', '/api/workspaces/current', owner.token)).workspace.joinCode;
  const ws = await t.connect(owner.token);
  await t.ok('DELETE', `/api/site-admin/workspaces/${boardId}`, t.coord);
  assert.equal(await ws.closed, 4401);
  assert.deepEqual((await t.ok('GET', '/api/workspaces', owner.token)).workspaces, []);
  assert.equal((await t.api('GET', '/api/board', owner.token)).status, 403);
  assert.equal((await t.api('POST', '/api/workspaces/join', owner.token, { code })).status, 404);
  assert.equal((await t.app.pool.query('SELECT count(*)::int AS n FROM event_log WHERE board_id = $1', [boardId])).rows[0].n, 1);
  assert.equal((await t.api('DELETE', `/api/site-admin/workspaces/${boardId}`, t.coord)).status, 404);
});

test('an account that already had the .env name becomes administrator only with that password', async () => {
  const url = (t.app.pool as any).options.connectionString as string;
  await signup('squatter');
  const restart = async (password: string) => {
    const app = await createApp({ databaseUrl: url, port: 0, coordinator: { username: 'squatter', password } });
    await app.close();
    return (await signIn('squatter')).body.user.siteAdmin as boolean;
  };
  assert.equal(await restart('a-different-password'), false);
  assert.equal(await restart(PASSWORD), true);
  assert.equal((await signIn('coord')).body.user.siteAdmin, false);
});

test('the dedicated site administrator is seeded, signs in with a spaced name, and needs no workspace', async () => {
  const url = (t.app.pool as any).options.connectionString as string;
  const siteAdmin = { username: 'site boss person', password: PASSWORD };
  const app = await createApp({ databaseUrl: url, port: 0, coordinator: { username: 'coord', password: PASSWORD }, siteAdmin });
  await app.close();
  const res = await signIn('Site Boss Person');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.user.username, res.body.user.siteAdmin, res.body.user.boardId], ['site boss person', true, null]);
  assert.equal((await t.api('GET', '/api/site-admin/overview', res.body.token)).status, 200);
  assert.equal((await t.api('GET', '/api/board', res.body.token)).status, 403);
  assert.equal((await signIn('coord')).body.user.siteAdmin, true);
  assert.equal((await t.api('DELETE', `/api/site-admin/users/${res.body.user.id}`, t.coord)).status, 403);

  const again = await createApp({ databaseUrl: url, port: 0, siteAdmin: { ...siteAdmin, password: 'a-changed-password' } });
  await again.close();
  assert.equal((await signIn('site boss person')).status, 200);
  assert.equal((await signIn('site boss person', 'a-changed-password')).status, 401);
  assert.equal((await signIn('coord')).body.user.siteAdmin, false);

  const without = await createApp({ databaseUrl: url, port: 0, coordinator: { username: 'coord', password: PASSWORD } });
  await without.close();
  assert.equal((await t.api('GET', '/api/site-admin/overview', res.body.token)).status, 403);
});

test('the dedicated administrator needs both variables and a valid name; others cannot register spaces', async () => {
  const url = (t.app.pool as any).options.connectionString as string;
  for (const siteAdmin of [{ username: 'half set', password: '' }, { username: ' padded ', password: PASSWORD }, { username: 'two  spaces', password: PASSWORD }, { username: 'short pw', password: 'short' }]) {
    await assert.rejects(createApp({ databaseUrl: url, port: 0, siteAdmin }), JSON.stringify(siteAdmin.username));
  }
  const res = await t.api('POST', '/api/auth/signup', undefined, { username: 'has space', displayName: 'x', password: PASSWORD });
  assert.equal(res.status, 400);
});


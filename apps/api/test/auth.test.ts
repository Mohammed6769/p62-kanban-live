import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

const login = (name: string, password = PASSWORD) =>
  t.api('POST', '/api/auth/login', undefined, { login: name, password });
const accept = (token: string) => t.api('POST', '/api/invites/accept', undefined, { token, password: PASSWORD });

test('invite creates a user with the assigned role; sign-in works by username or email, in any case', async () => {
  const invite = await t.ok('POST', '/api/invites', t.coord, { username: 'Ana', email: 'ana@example.test', role: 'member' });
  assert.equal(invite.user.role, 'member');
  assert.equal(invite.invitePath, `/invite/${invite.inviteToken}`);
  assert.equal((await login('Ana')).status, 401, 'no password yet');
  const accepted = await accept(invite.inviteToken);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.user.role, 'member');
  for (const name of ['ana', 'ANA@example.test']) assert.equal((await login(name)).status, 200, name);
  assert.equal((await login('ana', 'wrong')).status, 401);
  assert.equal((await login('nobody')).status, 401);
});

test('an invite works once and expires after 7 days', async () => {
  const invite = await t.ok('POST', '/api/invites', t.coord, { username: 'once', role: 'guest' });
  const days = (new Date(invite.expiresAt).getTime() - Date.now()) / 86_400_000;
  assert.ok(days > 6.99 && days <= 7.001, String(days));
  const results = await Promise.all([accept(invite.inviteToken), accept(invite.inviteToken)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);

  const late = await t.ok('POST', '/api/invites', t.coord, { username: 'late', role: 'guest' });
  await t.app.pool.query(`UPDATE invites SET expires_at = now() - interval '1 second' WHERE used_at IS NULL`);
  assert.equal((await accept(late.inviteToken)).status, 401);
});

test('re-inviting a pending user replaces the old link; an active user cannot be re-invited', async () => {
  const old = await t.ok('POST', '/api/invites', t.coord, { username: 'pending', role: 'guest' });
  const fresh = await t.ok('POST', '/api/invites', t.coord, { username: 'pending', role: 'member' });
  assert.equal((await accept(old.inviteToken)).status, 401);
  assert.equal((await accept(fresh.inviteToken)).body.user.role, 'member');
  assert.equal((await t.api('POST', '/api/invites', t.coord, { username: 'PENDING', role: 'coordinator' })).status, 400);
});

test('usernames are limited to what @mentions can address', async () => {
  for (const username of ['a b', 'a@b', '.dot', '']) {
    assert.equal((await t.api('POST', '/api/invites', t.coord, { username, role: 'guest' })).status, 400, username);
  }
});

test('sessions last 7 days and no secret is stored in clear text', async () => {
  const token = await t.login('coord');
  const sessions = (await t.app.pool.query(`SELECT token_hash, extract(epoch FROM expires_at - now())/86400 AS days FROM sessions`)).rows;
  assert.ok(sessions.every((s) => s.token_hash !== token && Number(s.days) <= 7.001));
  const users = (await t.app.pool.query('SELECT password_hash FROM users WHERE password_hash IS NOT NULL')).rows;
  assert.ok(users.every((u) => !u.password_hash.includes(PASSWORD)));
});

test('logout ends the session', async () => {
  const token = await t.login('coord');
  await t.ok('POST', '/api/auth/logout', token);
  assert.equal((await t.api('GET', '/api/me', token)).status, 401);
});

test('only the coordinator sees email addresses', async () => {
  const guest = await t.user('watcher', 'guest');
  const asGuest = (await t.ok('GET', '/api/users', guest.token)).users;
  assert.ok(asGuest.every((u: any) => !('email' in u)));
  assert.ok((await t.ok('GET', '/api/users', t.coord)).users.some((u: any) => u.email === 'ana@example.test'));
});

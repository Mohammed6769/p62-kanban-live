import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/server.ts';
import { PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
let clock = 0;
before(async () => { t = await startApp({ now: () => clock }); });
after(() => t?.close());

const MINUTE = 60_000;
const login = (name: string, password: string, ip = '203.0.113.1') =>
  t.api('POST', '/api/auth/login', undefined, { login: name, password }, { 'x-real-ip': ip });
const fail = async (name: string, times: number, ip?: string) => {
  for (let i = 0; i < times; i++) assert.equal((await login(name, 'wrong-password', ip)).status, 401, `${name} #${i + 1}`);
};

test('a new password needs at least 8 characters; a refused one leaves the invite usable', async () => {
  const { inviteToken } = await t.ok('POST', '/api/invites', t.coord, { username: 'short', role: 'member' });
  const accept = (password: string) => t.api('POST', '/api/invites/accept', undefined, { token: inviteToken, password });
  const refused = await accept('1234567');
  assert.equal(refused.status, 400);
  assert.equal(refused.body.error.code, 'invalid');
  assert.equal((await accept('12345678')).status, 200);
});

test('the first Coordinator password needs at least 8 characters', async () => {
  await t.app.pool.query(`UPDATE users SET password_hash = NULL WHERE username = 'coord'`);
  const url = (t.app.pool as any).options.connectionString as string;
  await assert.rejects(
    async () => (await createApp({ databaseUrl: url, port: 0, coordinator: { username: 'coord2', password: '1234567' } })).close(),
    /password/);
});

test('after 5 failed sign-ins, even the right password is refused until 15 minutes have passed', async () => {
  const user = await t.user('limited', 'member');
  assert.ok(user.token);
  await fail('limited', 5);
  const blocked = await login('LIMITED', PASSWORD);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, 'rate_limited');
  clock += 15 * MINUTE - 1;
  assert.equal((await login('limited', PASSWORD)).status, 429);
  clock += 1;
  assert.equal((await login('limited', PASSWORD)).status, 200);
});

test('the count is per IP and username pair, and a successful sign-in clears it', async () => {
  await t.user('paired', 'member');
  await t.user('other', 'member');
  await fail('paired', 5);
  assert.equal((await login('paired', PASSWORD, '203.0.113.2')).status, 200, 'other IP');
  assert.equal((await login('other', PASSWORD)).status, 200, 'other username');
  await fail('other', 4);
  assert.equal((await login('other', PASSWORD)).status, 200);
  await fail('other', 5);
  assert.equal((await login('other', PASSWORD)).status, 429);
});

test('parallel guesses cannot get past the limit', async () => {
  const results = await Promise.all(Array.from({ length: 12 }, () => login('nobody', 'wrong-password')));
  assert.equal(results.filter((r) => r.status === 401).length, 5);
  assert.equal(results.filter((r) => r.status === 429).length, 7);
});

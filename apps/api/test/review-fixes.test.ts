import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client, PASSWORD, sleep, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp({ presenceTimeoutMs: 600 }); });
after(() => t?.close());

const invite = (username: string) => t.ok('POST', '/api/invites', t.coord, { username, role: 'member' });
const accept = (token: string) => t.api('POST', '/api/invites/accept', undefined, { token, password: PASSWORD });

test('a live invite never replaces the password of an account that already has one', async () => {
  const { inviteToken, user } = await invite('active');
  const hash = async () => (await t.app.pool.query('SELECT password_hash FROM users WHERE id = $1', [user.id])).rows[0].password_hash;
  await t.app.pool.query(`UPDATE users SET password_hash = 'kept:00' WHERE id = $1`, [user.id]);
  assert.equal((await accept(inviteToken)).status, 401);
  assert.equal(await hash(), 'kept:00');
});

test('accepting an invite waits for the board lock, so it cannot run beside a re-invite', async () => {
  const { inviteToken } = await invite('racer');
  const holder = await t.app.pool.connect();
  let done = false;
  let accepted: ReturnType<typeof accept>;
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT id FROM boards FOR UPDATE');
    accepted = accept(inviteToken).finally(() => { done = true; });
    await sleep(500);
    assert.equal(done, false);
  } finally {
    await holder.query('COMMIT');
    holder.release();
  }
  assert.equal((await accepted!).status, 200);
});

/** Sends junk well inside the 600 ms timeout until the server closes the socket. */
async function closeCodeUnderJunk(client: Client) {
  const timer = setInterval(() => { if (client.socket.readyState === client.socket.OPEN) client.send('junk'); }, 150);
  try {
    return await Promise.race([client.closed, sleep(2500).then(() => 'still open')]);
  } finally {
    clearInterval(timer);
  }
}

test('invalid messages do not keep a socket that never signed in open', async () => {
  const client = new Client(t.base.replace('http', 'ws') + '/ws');
  await client.open();
  try {
    assert.equal(await closeCodeUnderJunk(client), 4408);
  } finally {
    client.close();
  }
});

test('invalid messages do not keep an expired session connected', async () => {
  const member = await t.user('expiring', 'member');
  const client = await t.connect(member.token);
  await t.app.pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [member.id]);
  assert.equal(await closeCodeUnderJunk(client), 4408);
});

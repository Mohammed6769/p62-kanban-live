import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from './db.ts';
import { AppError } from './errors.ts';
import type { LoginLimit } from './login-limit.ts';
import { requireCoordinator, requireWriter, type Role, type User } from './permissions.ts';
import { id, name, parse, role, text } from './validate.ts';

const LIFETIME = '168 hours';
const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':') as [string, string];
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'));
}

const noAccountHash = hashPassword(newToken());

const USER = 'u.id, u.username, coalesce(u.display_name, u.username) AS "displayName", u.email, u.role';
const toUser = (r: any): User =>
  ({ id: r.id, username: r.username, displayName: r.displayName, email: r.email, role: r.role });

export async function userById(db: pg.Pool | pg.PoolClient, userId: string): Promise<User | undefined> {
  const { rows } = await db.query(`SELECT ${USER} FROM users u WHERE id = $1`, [userId]);
  return rows[0] && toUser(rows[0]);
}

/** The user behind a live session, with the role as it is now. */
export async function sessionUser(pool: pg.Pool, tokenHash: string): Promise<User | undefined> {
  const { rows } = await pool.query(
    `SELECT ${USER} FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash]);
  return rows[0] && toUser(rows[0]);
}

async function createSession(db: pg.Pool | pg.PoolClient, userId: string): Promise<string> {
  const token = newToken();
  await db.query(`INSERT INTO sessions VALUES ($1, $2, now() + interval '${LIFETIME}')`, [hashToken(token), userId]);
  return token;
}

/** Sign-in accepts shorter passwords, so accounts made before the minimum still work. */
const password = text(200).min(1);
const newPassword = text(200).min(8);
const loginSchema = z.object({ login: text(320), password });

export async function login(pool: pg.Pool, limit: LoginLimit, ip: string, body: unknown) {
  const input = parse(loginSchema, body);
  const attempt = limit.take(ip, input.login);
  const { rows } = await pool.query(
    `SELECT ${USER}, u.password_hash FROM users u WHERE lower(u.username) = lower($1) OR lower(u.email) = lower($1)`,
    [input.login]);
  const stored: string | null = rows[0]?.password_hash ?? null;
  const matches = await verifyPassword(input.password, stored ?? await noAccountHash);
  if (!stored || !matches) throw new AppError('unauthorized', 'Wrong username, email or password.');
  attempt.succeeded();
  return { token: await createSession(pool, rows[0].id), user: toUser(rows[0]) };
}

export async function logout(pool: pg.Pool, tokenHash: string) {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

export const USERNAME = '[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*';
const username = z.string().max(50).regex(new RegExp(`^${USERNAME}$`), 'use letters, digits, _ and single . or - between them');
const signupSchema = z.object({ username, displayName: name(100), password: newPassword });

/** Open sign-up (D-010). The first account with a password is the Coordinator; later ones are Members. */
export async function signup(pool: pg.Pool, body: unknown) {
  const input = parse(signupSchema, body);
  const passwordHash = await hashPassword(input.password);
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM boards FOR UPDATE');
    const registered = await db.query('SELECT 1 FROM users WHERE password_hash IS NOT NULL LIMIT 1');
    const { rows } = await db.query(
      `INSERT INTO users (username, display_name, role, password_hash) VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING RETURNING id`,
      [input.username, input.displayName, registered.rowCount ? 'member' : 'coordinator', passwordHash]);
    if (!rows[0]) throw new AppError('invalid', 'This username is already taken.');
    return { token: await createSession(db, rows[0].id), user: await userById(db, rows[0].id) };
  });
}

const inviteSchema = z.object({
  username,
  email: z.email().max(320).nullish(),
  role,
});

export async function invite(pool: pg.Pool, actorId: string, body: unknown) {
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM boards FOR UPDATE');
    const actor = (await userById(db, actorId))!;
    requireWriter(actor);
    const input = parse(inviteSchema, body);
    if (input.role === 'coordinator') requireCoordinator(actor, 'Only the Coordinator can invite a Coordinator.');
    const email = input.email ?? null;
    const existing = (await db.query('SELECT id, password_hash FROM users WHERE lower(username) = lower($1)', [input.username])).rows[0];
    if (existing?.password_hash) throw new AppError('invalid', 'This username already has an account.');
    if (existing && actor.role !== 'coordinator'
        && !(await db.query('SELECT 1 FROM invites WHERE user_id = $1 AND created_by = $2', [existing.id, actor.id])).rowCount) {
      throw new AppError('forbidden', 'Only the Coordinator or the person who made this invite can replace it.');
    }
    let userId: string;
    try {
      userId = existing
        ? (await db.query('UPDATE users SET email = $2, role = $3 WHERE id = $1 RETURNING id', [existing.id, email, input.role])).rows[0].id
        : (await db.query('INSERT INTO users (username, email, role) VALUES ($1, $2, $3) RETURNING id', [input.username, email, input.role])).rows[0].id;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new AppError('invalid', 'This email is already used.');
      throw error;
    }
    await db.query('DELETE FROM invites WHERE user_id = $1', [userId]);
    const token = newToken();
    const { rows } = await db.query(
      `INSERT INTO invites (token_hash, user_id, created_by, expires_at)
       VALUES ($1, $2, $3, now() + interval '${LIFETIME}') RETURNING expires_at`,
      [hashToken(token), userId, actor.id]);
    return { user: await userById(db, userId), inviteToken: token, invitePath: `/invite/${token}`, expiresAt: rows[0].expires_at };
  });
}

const acceptSchema = z.object({ token: text(200), password: newPassword });

export async function acceptInvite(pool: pg.Pool, body: unknown) {
  const input = parse(acceptSchema, body);
  const passwordHash = await hashPassword(input.password);
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM boards FOR UPDATE');
    const used = (await db.query(
      'UPDATE invites SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id',
      [hashToken(input.token)])).rows[0];
    if (!used) throw new AppError('unauthorized', 'This invite is not valid. Ask the Coordinator for a new one.');
    const claimed = await db.query(
      'UPDATE users SET password_hash = $2 WHERE id = $1 AND password_hash IS NULL', [used.user_id, passwordHash]);
    if (!claimed.rowCount) throw new AppError('unauthorized', 'This invite is not valid. Ask the Coordinator for a new one.');
    return { token: await createSession(db, used.user_id), user: await userById(db, used.user_id) };
  });
}

const roleSchema = z.object({ userId: id, role });

export async function changeRole(pool: pg.Pool, actorId: string, body: unknown) {
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM boards FOR UPDATE');
    requireCoordinator((await userById(db, actorId))!);
    const input = parse(roleSchema, body);
    const target = await userById(db, input.userId);
    if (!target) throw new AppError('not_found', 'This user is not available.');
    if (target.role === 'coordinator' && input.role !== 'coordinator') {
      const others = await db.query(
        `SELECT 1 FROM users WHERE role = 'coordinator' AND password_hash IS NOT NULL AND id <> $1`, [target.id]);
      if (!others.rowCount) throw new AppError('forbidden', 'The last Coordinator keeps the role.');
    }
    await db.query('UPDATE users SET role = $2 WHERE id = $1', [target.id, input.role]);
    if (input.role !== target.role) await cancelInvites(db, actorId, target, input.role);
    return { user: { ...target, role: input.role } };
  });
}

const RANK: Record<Role, number> = { guest: 0, member: 1, coordinator: 2 };

/**
 * A link someone else holds must not reach the new role of a pending account,
 * and a demoted user keeps no unused links they made.
 */
async function cancelInvites(db: pg.PoolClient, actorId: string, target: User, next: Role) {
  await db.query(
    `DELETE FROM invites i USING users u WHERE i.user_id = u.id AND u.id = $1 AND u.password_hash IS NULL
     AND i.created_by IS DISTINCT FROM $2`, [target.id, actorId]);
  if (RANK[next] < RANK[target.role]) {
    await db.query('DELETE FROM invites WHERE created_by = $1 AND used_at IS NULL', [target.id]);
  }
}

export async function listUsers(pool: pg.Pool, viewer: User) {
  const { rows } = await pool.query(`SELECT ${USER} FROM users u ORDER BY lower(u.username)`);
  return { users: rows.map(toUser).map(({ email, ...u }) => (viewer.role === 'coordinator' ? { ...u, email } : u)) };
}

/** Creates the first Coordinator from the environment, if set. Never changes an existing account. */
export async function ensureCoordinator(pool: pg.Pool, first?: { username: string; password: string }) {
  if ((await pool.query(`SELECT 1 FROM users WHERE role = 'coordinator' AND password_hash IS NOT NULL`)).rowCount) return;
  if (!first?.username && !first?.password) return;
  if (!first.username || !first.password) {
    throw new Error('Set both COORDINATOR_USERNAME and COORDINATOR_PASSWORD in .env, or neither');
  }
  parse(inviteSchema.pick({ username: true }), first);
  await pool.query(`INSERT INTO users (username, role, password_hash) VALUES ($1, 'coordinator', $2)`,
    [first.username, await hashPassword(parse(z.object({ password: newPassword }), first).password)]);
}

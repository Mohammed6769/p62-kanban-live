import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from './db.ts';
import { AppError } from './errors.ts';
import type { LoginLimit } from './login-limit.ts';
import { mayGrant, permissionsFor, requireCoordinator, requireGrant, requirePermission, roleFields, type Account, type Role, type User } from './permissions.ts';
import { id, name, parse, role, text } from './validate.ts';
import { createWorkspace, DEMO_SLUG, workspaceName } from './workspaces.ts';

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
  const expected = Buffer.from(hash, 'hex');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const noAccountHash = hashPassword(newToken());

const USER = `u.id, u.username, coalesce(u.display_name, u.username) AS "displayName", u.email, u.avatar_url AS "avatarUrl", u.site_admin AS "siteAdmin", m.role, m.board_id AS "boardId",
  wr.id AS "roleId", wr.name AS "roleName", wr.color AS "roleColor", wr.permissions AS "rolePermissions"`;
const ROLE = 'LEFT JOIN workspace_roles wr ON wr.id = m.custom_role_id';
const toUser = (r: any): User => ({
  id: r.id, username: r.username, displayName: r.displayName, email: r.email, avatarUrl: r.avatarUrl, role: r.role, boardId: r.boardId,
  permissions: permissionsFor(r.role, r.rolePermissions),
  customRole: r.roleId ? { id: r.roleId, name: r.roleName, color: r.roleColor } : null,
  siteAdmin: r.siteAdmin,
});

type Db = pg.Pool | pg.PoolClient;

export async function userById(db: Db, userId: string, boardId: string): Promise<User | undefined> {
  const { rows } = await db.query(
    `SELECT ${USER} FROM users u JOIN members m ON m.user_id = u.id AND m.board_id = $2 ${ROLE} WHERE u.id = $1`, [userId, boardId]);
  return rows[0] && toUser(rows[0]);
}

/** The user behind a live session in `boardId`, or in their first workspace when that is not given or not theirs. */
export async function sessionUser(db: Db, tokenHash: string, boardId?: string): Promise<User | undefined> {
  const { rows } = await db.query(
    `SELECT ${USER} FROM sessions s JOIN users u ON u.id = s.user_id JOIN members m ON m.user_id = u.id ${ROLE}
     WHERE s.token_hash = $1 AND s.expires_at > now()
     ORDER BY coalesce(m.board_id = $2::uuid, false) DESC, m.joined_at LIMIT 1`,
    [tokenHash, boardId ?? null]);
  return rows[0] && toUser(rows[0]);
}

/** The account behind a live session, whether or not it is in any workspace. */
export async function sessionAccount(db: Db, tokenHash: string): Promise<Account | undefined> {
  const { rows } = await db.query(
    `SELECT u.id, u.username, coalesce(u.display_name, u.username) AS "displayName", u.email, u.avatar_url AS "avatarUrl",
       u.site_admin AS "siteAdmin"
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.deleted_at IS NULL`, [tokenHash]);
  return rows[0] && { ...rows[0], ...roleFields('guest'), siteAdmin: rows[0].siteAdmin, boardId: null };
}

async function start(db: Db, userId: string) {
  const token = newToken();
  await db.query(`INSERT INTO sessions VALUES ($1, $2, now() + interval '${LIFETIME}')`, [hashToken(token), userId]);
  const user: Account | undefined = await sessionUser(db, hashToken(token)) ?? await sessionAccount(db, hashToken(token));
  if (!user) throw new AppError('unauthorized', 'Sign in again.');
  return { token, user };
}

/** Sign-in accepts shorter passwords, so accounts made before the minimum still work. */
const password = text(200).min(1);
const newPassword = text(200).min(8);
const loginSchema = z.object({ login: text(320), password });

export async function login(pool: pg.Pool, limit: LoginLimit, ip: string, body: unknown) {
  const input = parse(loginSchema, body);
  const attempt = limit.take(ip, input.login);
  const { rows } = await pool.query(
    `SELECT u.id, u.password_hash FROM users u WHERE lower(u.username) = lower($1) OR lower(u.email) = lower($1)`,
    [input.login]);
  const stored: string | null = rows[0]?.password_hash ?? null;
  const matches = await verifyPassword(input.password, stored ?? await noAccountHash);
  if (!stored || !matches) throw new AppError('unauthorized', 'Wrong username, email or password.');
  attempt.succeeded();
  return start(pool, rows[0].id);
}

export async function logout(pool: pg.Pool, tokenHash: string) {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

export const USERNAME = '[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*';
const username = z.string().max(50).regex(new RegExp(`^${USERNAME}$`), 'use letters, digits, _ and single . or - between them');
const signupSchema = z.object({
  username, displayName: name(100), password: newPassword,
  createWorkspace: z.boolean().default(true), workspaceName: workspaceName.optional(),
});

/** Open sign-up (D-014): the new account may create its first workspace, as its Coordinator, or none. */
export async function signup(pool: pg.Pool, body: unknown) {
  const input = parse(signupSchema, body);
  const passwordHash = await hashPassword(input.password);
  return transaction(pool, async (db) => {
    const { rows } = await db.query(
      `INSERT INTO users (username, display_name, password_hash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id`,
      [input.username, input.displayName, passwordHash]);
    if (!rows[0]) throw new AppError('invalid', 'This username is already taken.');
    if (input.createWorkspace) await createWorkspace(db, rows[0].id, input.workspaceName ?? `${input.displayName}'s workspace`);
    return start(db, rows[0].id);
  });
}

const inviteSchema = z.object({
  username,
  email: z.email().max(320).nullish(),
  role,
});

export async function invite(pool: pg.Pool, viewer: User, body: unknown) {
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM boards WHERE id = $1 FOR UPDATE', [viewer.boardId]);
    const actor = await userById(db, viewer.id, viewer.boardId);
    if (!actor) throw new AppError('unauthorized', 'Sign in again.');
    requirePermission(actor, 'can_invite', 'Your role cannot invite people.');
    const input = parse(inviteSchema, body);
    if (input.role === 'coordinator') requireCoordinator(actor, 'Only the Coordinator can invite a Coordinator.');
    requireGrant(actor, roleFields(input.role));
    const email = input.email ?? null;
    const existing = (await db.query(
      `SELECT id, username, coalesce(display_name, username) AS "displayName", password_hash, deleted_at
       FROM users WHERE lower(username) = lower($1)`, [input.username])).rows[0];
    if (existing?.deleted_at) throw new AppError('invalid', 'This username is not available.');
    if (existing?.password_hash
        && (await db.query('SELECT 1 FROM members WHERE board_id = $1 AND user_id = $2', [actor.boardId, existing.id])).rowCount) {
      throw new AppError('invalid', 'This person is already in this workspace.');
    }
    if (existing && !existing.password_hash && actor.role !== 'coordinator'
        && !(await db.query('SELECT 1 FROM invites WHERE user_id = $1 AND board_id = $2 AND created_by = $3',
          [existing.id, actor.boardId, actor.id])).rowCount) {
      throw new AppError('forbidden', 'Only the Coordinator or the person who made this invite can replace it.');
    }
    let userId: string;
    try {
      userId = !existing
        ? (await db.query('INSERT INTO users (username, email) VALUES ($1, $2) RETURNING id', [input.username, email])).rows[0].id
        : existing.password_hash
          ? existing.id
          : (await db.query('UPDATE users SET email = $2 WHERE id = $1 RETURNING id', [existing.id, email])).rows[0].id;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new AppError('invalid', 'This email is already used.');
      throw error;
    }
    const pending = !existing || !existing.password_hash;
    if (pending) {
      await db.query(
        `INSERT INTO members (board_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (board_id, user_id) DO UPDATE SET role = EXCLUDED.role, custom_role_id = NULL`, [actor.boardId, userId, input.role]);
    }
    await db.query('DELETE FROM invites WHERE user_id = $1 AND board_id = $2', [userId, actor.boardId]);
    const token = newToken();
    const { rows } = await db.query(
      `INSERT INTO invites (token_hash, user_id, board_id, role, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + interval '${LIFETIME}') RETURNING expires_at`,
      [hashToken(token), userId, actor.boardId, input.role, actor.id]);
    const user = pending
      ? await userById(db, userId, actor.boardId)
      : { id: userId, username: existing.username, displayName: existing.displayName, email: null, avatarUrl: null, boardId: actor.boardId, ...roleFields(input.role) };
    return { user, inviteToken: token, invitePath: `/invite/${token}`, expiresAt: rows[0].expires_at };
  });
}

const acceptSchema = z.object({ token: text(200), password });

/**
 * A new account sets its password. An existing account proves it with its current one and joins the workspace.
 */
export async function acceptInvite(pool: pg.Pool, limit: LoginLimit, ip: string, body: unknown) {
  const input = parse(acceptSchema, body);
  return transaction(pool, async (db) => {
    const invalid = () => new AppError('unauthorized', 'This invite is not valid. Ask the Coordinator for a new one.');
    const found = (await db.query('SELECT board_id FROM invites WHERE token_hash = $1', [hashToken(input.token)])).rows[0];
    if (!found) throw invalid();
    await db.query('SELECT id FROM boards WHERE id = $1 FOR UPDATE', [found.board_id]);
    const used = (await db.query(
      `UPDATE invites SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING user_id, board_id, role, created_by`, [hashToken(input.token)])).rows[0];
    if (!used) throw invalid();
    if (used.created_by) {
      const creator = await userById(db, used.created_by, used.board_id);
      if (!creator || !creator.permissions.can_invite || !mayGrant(creator, roleFields(used.role))) throw invalid();
    }
    const account = (await db.query('SELECT username, password_hash FROM users WHERE id = $1 FOR UPDATE', [used.user_id])).rows[0];
    if (account.password_hash) {
      const attempt = limit.take(ip, account.username);
      if (!await verifyPassword(input.password, account.password_hash)) throw new AppError('unauthorized', 'Wrong password for this account.');
      attempt.succeeded();
    } else {
      const fresh = parse(z.object({ password: newPassword }), input).password;
      await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [used.user_id, await hashPassword(fresh)]);
      await db.query('DELETE FROM members WHERE user_id = $1 AND board_id <> $2', [used.user_id, used.board_id]);
    }
    await db.query(
      `INSERT INTO members (board_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT (board_id, user_id) DO NOTHING`,
      [used.board_id, used.user_id, used.role]);
    return start(db, used.user_id);
  });
}

const roleSchema = z.object({ userId: id, role: role.optional(), customRoleId: id.optional() })
  .refine((v) => (v.role === undefined) !== (v.customRoleId === undefined), 'give either role or customRoleId');

export async function changeRole(pool: pg.Pool, actorUser: User, body: unknown) {
  return transaction(pool, async (db) => {
    await db.query('SELECT id FROM boards WHERE id = $1 FOR UPDATE', [actorUser.boardId]);
    const actor = await userById(db, actorUser.id, actorUser.boardId);
    if (!actor) throw new AppError('unauthorized', 'Sign in again.');
    requirePermission(actor, 'can_invite', 'Your role cannot change roles.');
    const input = parse(roleSchema, body);
    const target = await userById(db, input.userId, actor.boardId);
    if (!target) throw new AppError('not_found', 'This user is not available.');
    if (actor.role !== 'coordinator' && (target.role === 'coordinator' || input.role === 'coordinator')) {
      throw new AppError('forbidden', 'Only the Coordinator can change a Coordinator.');
    }
    const custom = input.customRoleId
      ? (await db.query('SELECT id, name, color, permissions FROM workspace_roles WHERE id = $1 AND board_id = $2',
        [input.customRoleId, actor.boardId])).rows[0]
      : undefined;
    if (input.customRoleId && !custom) throw new AppError('not_found', 'This role is not available.');
    const next: Role = input.role ?? 'member';
    requireGrant(actor, custom
      ? { role: next, permissions: permissionsFor(next, custom.permissions), customRole: custom }
      : roleFields(next));
    if (target.role === 'coordinator' && next !== 'coordinator') {
      const others = await db.query(
        `SELECT 1 FROM members m JOIN users u ON u.id = m.user_id
         WHERE m.board_id = $2 AND m.role = 'coordinator' AND u.password_hash IS NOT NULL AND u.id <> $1`,
        [target.id, actor.boardId]);
      if (!others.rowCount) throw new AppError('forbidden', 'The last Coordinator keeps the role.');
    }
    await db.query('UPDATE members SET role = $3, custom_role_id = $4 WHERE user_id = $1 AND board_id = $2',
      [target.id, actor.boardId, next, input.customRoleId ?? null]);
    if (next !== target.role) await cancelInvites(db, actor, target, next);
    return { user: await userById(db, target.id, actor.boardId) };
  });
}

const RANK: Record<Role, number> = { guest: 0, member: 1, coordinator: 2 };

/**
 * A link someone else holds must not reach the new role of a pending account,
 * and a demoted user keeps no unused links they made.
 */
async function cancelInvites(db: pg.PoolClient, actor: User, target: User, next: Role) {
  await db.query(
    `DELETE FROM invites i USING users u WHERE i.user_id = u.id AND u.id = $1 AND u.password_hash IS NULL
     AND i.board_id = $3 AND i.created_by IS DISTINCT FROM $2`, [target.id, actor.id, actor.boardId]);
  if (RANK[next] < RANK[target.role]) {
    await db.query('DELETE FROM invites WHERE created_by = $1 AND board_id = $2 AND used_at IS NULL', [target.id, actor.boardId]);
  }
}

export async function listUsers(pool: pg.Pool, viewer: User) {
  const { rows } = await pool.query(
    `SELECT ${USER} FROM users u JOIN members m ON m.user_id = u.id ${ROLE} WHERE m.board_id = $1 ORDER BY lower(u.username)`,
    [viewer.boardId]);
  return { users: rows.map(toUser).map(({ email, siteAdmin: _, ...u }) => (viewer.role === 'coordinator' ? { ...u, email } : u)) };
}

export type Credentials = { username: string; password: string };

/** A dedicated administrator may have single spaces in the name; sign-up and invites never allow them. */
const adminUsername = z.string().max(50).regex(new RegExp(`^${USERNAME}(?: ${USERNAME})*$`), 'use letters, digits, _ and single spaces, . or - between them');

function configured(account: Credentials | undefined, prefix: string, usernames: z.ZodType<string>) {
  if (!account?.username && !account?.password) return undefined;
  if (!account.username || !account.password) throw new Error(`Set both ${prefix}_USERNAME and ${prefix}_PASSWORD in .env, or neither`);
  parse(z.object({ username: usernames }), account);
  parse(z.object({ password: newPassword }), account);
  return account;
}

/** Creates the account if the name is free. Never changes an existing password. */
async function ensureAccount(db: pg.PoolClient, account: Credentials, variable: string) {
  const found = (await db.query(
    'SELECT id, password_hash, site_admin, deleted_at FROM users WHERE lower(username) = lower($1)', [account.username])).rows[0];
  const id: string = found?.id ?? (await db.query(
    'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id',
    [account.username, await hashPassword(account.password)])).rows[0].id;
  const admin = !found || (!found.deleted_at && !!found.password_hash
    && (found.site_admin || await verifyPassword(account.password, found.password_hash)));
  if (!admin) console.warn(`The ${variable} account has another password, so it is not a site administrator.`);
  return { id, admin };
}

/**
 * Creates the .env accounts: the Coordinator of the Demo Fleet workspace and the dedicated site administrator.
 * These two names are the only site administrators; an account that already had one gets that only if the .env password is its own.
 */
export async function ensureAdmins(pool: pg.Pool, coordinator?: Credentials, siteAdmin?: Credentials) {
  const first = configured(coordinator, 'COORDINATOR', username);
  const dedicated = configured(siteAdmin, 'SITE_ADMIN', adminUsername);
  await transaction(pool, async (db) => {
    const admins: string[] = [];
    if (first) {
      const { id, admin } = await ensureAccount(db, first, 'COORDINATOR_USERNAME');
      if (admin) admins.push(id);
      await db.query(
        `INSERT INTO members (board_id, user_id, role) SELECT b.id, u.id, 'coordinator' FROM boards b, users u
         WHERE b.slug = $2 AND b.deleted_at IS NULL AND u.id = $1 AND u.deleted_at IS NULL
         ON CONFLICT (board_id, user_id) DO NOTHING`, [id, DEMO_SLUG]);
    }
    if (dedicated) {
      const { id, admin } = await ensureAccount(db, dedicated, 'SITE_ADMIN_USERNAME');
      if (admin) admins.push(id);
    }
    await db.query('UPDATE users SET site_admin = (id = ANY($1::uuid[])) WHERE site_admin OR id = ANY($1::uuid[])', [admins]);
  });
}

export { hashPassword, newPassword };

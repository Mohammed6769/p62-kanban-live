import type pg from 'pg';
import { z } from 'zod';
import { hashPassword, newPassword } from './auth.ts';
import { transaction } from './db.ts';
import { AppError } from './errors.ts';
import type { Account } from './permissions.ts';
import { id, parse, role } from './validate.ts';

/** D-016: site administration is for the .env accounts only, whatever role anyone holds in a workspace. */
function requireSiteAdmin(user: Account): void {
  if (!user.siteAdmin) throw new AppError('forbidden', 'Only the site administrator can do this.');
}

const missingUser = () => new AppError('not_found', 'This user is not available.');
const missingWorkspace = () => new AppError('not_found', 'This workspace is not available.');

export async function overview(pool: pg.Pool, admin: Account) {
  requireSiteAdmin(admin);
  return transaction(pool, async (db) => {
    const users = (await db.query(
      `SELECT u.id, u.username, coalesce(u.display_name, u.username) AS "displayName", u.email, u.site_admin AS "siteAdmin",
         u.created_at AS "createdAt", u.deleted_at IS NULL AS active,
         CASE WHEN u.password_hash IS NULL THEN 'not_set' ELSE 'hashed' END AS "passwordStatus",
         coalesce((SELECT json_agg(json_build_object('id', b.id, 'name', b.name, 'role', m.role, 'customRole', r.name) ORDER BY m.joined_at)
           FROM members m JOIN boards b ON b.id = m.board_id LEFT JOIN workspace_roles r ON r.id = m.custom_role_id
           WHERE m.user_id = u.id), '[]') AS workspaces
       FROM users u ORDER BY u.deleted_at IS NOT NULL, lower(u.username)`)).rows;
    const workspaces = (await db.query(
      `SELECT b.id, b.name, b.slug,
         (SELECT count(*)::int FROM members m WHERE m.board_id = b.id) AS "memberCount",
         (SELECT count(*)::int FROM cards c WHERE c.board_id = b.id AND c.archived_at IS NULL) AS "cardCount"
       FROM boards b WHERE b.deleted_at IS NULL ORDER BY lower(b.name), b.id`)).rows;
    const invites = (await db.query(
      `SELECT i.user_id AS "userId", u.username, i.board_id AS "workspaceId", b.name AS "workspaceName", i.role,
         c.username AS "createdBy", i.expires_at AS "expiresAt"
       FROM invites i JOIN users u ON u.id = i.user_id JOIN boards b ON b.id = i.board_id LEFT JOIN users c ON c.id = i.created_by
       WHERE i.used_at IS NULL AND i.expires_at > now() ORDER BY i.expires_at`)).rows;
    return { users, workspaces, invites };
  }, 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
}

async function lockUser(db: pg.PoolClient, userId: string) {
  const user = (await db.query('SELECT id, site_admin FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [userId])).rows[0];
  if (!user) throw missingUser();
  return user as { id: string; site_admin: boolean };
}

/** Sets a new password and ends every other session of that account. Its unused invite links stop working. */
export async function setPassword(pool: pg.Pool, admin: Account, tokenHash: string, body: unknown) {
  requireSiteAdmin(admin);
  const input = parse(z.object({ userId: id, password: newPassword }), body);
  const passwordHash = await hashPassword(input.password);
  await transaction(pool, async (db) => {
    await lockUser(db, input.userId);
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [input.userId, passwordHash]);
    await db.query('DELETE FROM invites WHERE user_id = $1 AND used_at IS NULL', [input.userId]);
    await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [input.userId, tokenHash]);
  });
  return { userId: input.userId };
}

/** Deactivates: no sign-in, no workspaces. The row stays, because cards, comments and history point at it. */
export async function deleteUser(pool: pg.Pool, admin: Account, body: unknown) {
  requireSiteAdmin(admin);
  const input = parse(z.object({ userId: id }), body);
  await transaction(pool, async (db) => {
    await db.query(
      `SELECT id FROM boards WHERE id IN (SELECT board_id FROM members WHERE user_id = $1) ORDER BY id FOR UPDATE`, [input.userId]);
    const target = await lockUser(db, input.userId);
    if (target.site_admin) throw new AppError('forbidden', 'The site administrator account cannot be deleted.');
    const stranded = (await db.query(
      `SELECT b.name FROM members m JOIN boards b ON b.id = m.board_id
       WHERE m.user_id = $1 AND m.role = 'coordinator'
         AND EXISTS (SELECT 1 FROM members x WHERE x.board_id = b.id AND x.user_id <> $1)
         AND NOT EXISTS (SELECT 1 FROM members x JOIN users u ON u.id = x.user_id
           WHERE x.board_id = b.id AND x.user_id <> $1 AND x.role = 'coordinator' AND u.password_hash IS NOT NULL)`,
      [target.id])).rows[0];
    if (stranded) throw new AppError('invalid', `Give "${stranded.name}" another Coordinator first, or delete that workspace.`);
    const alone = (await db.query(
      `SELECT m.board_id FROM members m WHERE m.user_id = $1
       AND NOT EXISTS (SELECT 1 FROM members x WHERE x.board_id = m.board_id AND x.user_id <> $1)`, [target.id])).rows;
    for (const { board_id: boardId } of alone) await closeBoard(db, boardId);
    await db.query('DELETE FROM sessions WHERE user_id = $1', [target.id]);
    await db.query('DELETE FROM invites WHERE user_id = $1 OR (created_by = $1 AND used_at IS NULL)', [target.id]);
    await db.query('DELETE FROM members WHERE user_id = $1', [target.id]);
    await db.query(
      'UPDATE users SET deleted_at = now(), password_hash = NULL, email = NULL, avatar_url = NULL WHERE id = $1', [target.id]);
  });
  return { userId: input.userId };
}

async function closeBoard(db: pg.PoolClient, boardId: string) {
  await db.query('UPDATE boards SET deleted_at = now() WHERE id = $1', [boardId]);
  await db.query('DELETE FROM invites WHERE board_id = $1', [boardId]);
  await db.query('DELETE FROM members WHERE board_id = $1', [boardId]);
}

async function lockBoard(db: pg.PoolClient, boardId: string) {
  if (!(await db.query('SELECT 1 FROM boards WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [boardId])).rowCount) {
    throw missingWorkspace();
  }
}

export async function deleteWorkspace(pool: pg.Pool, admin: Account, body: unknown) {
  requireSiteAdmin(admin);
  const input = parse(z.object({ workspaceId: id }), body);
  await transaction(pool, async (db) => {
    await lockBoard(db, input.workspaceId);
    await closeBoard(db, input.workspaceId);
  });
  return { workspaceId: input.workspaceId };
}

/** Sets a built-in role in any workspace; the last Coordinator keeps the role. */
export async function setRole(pool: pg.Pool, admin: Account, body: unknown) {
  requireSiteAdmin(admin);
  const input = parse(z.object({ workspaceId: id, userId: id, role }), body);
  await transaction(pool, async (db) => {
    await lockBoard(db, input.workspaceId);
    const member = (await db.query(
      'SELECT role FROM members WHERE board_id = $1 AND user_id = $2', [input.workspaceId, input.userId])).rows[0];
    if (!member) throw missingUser();
    if (member.role === 'coordinator' && input.role !== 'coordinator' && !(await db.query(
      `SELECT 1 FROM members m JOIN users u ON u.id = m.user_id
       WHERE m.board_id = $1 AND m.user_id <> $2 AND m.role = 'coordinator' AND u.password_hash IS NOT NULL`,
      [input.workspaceId, input.userId])).rowCount) {
      throw new AppError('forbidden', 'The last Coordinator keeps the role.');
    }
    await db.query('UPDATE members SET role = $3, custom_role_id = NULL WHERE board_id = $1 AND user_id = $2',
      [input.workspaceId, input.userId, input.role]);
    await db.query('DELETE FROM invites WHERE board_id = $1 AND (user_id = $2 OR created_by = $2) AND used_at IS NULL',
      [input.workspaceId, input.userId]);
  });
  return { userId: input.userId, workspaceId: input.workspaceId, role: input.role };
}

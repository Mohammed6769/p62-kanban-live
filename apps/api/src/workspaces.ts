import { randomInt } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from './db.ts';
import { AppError } from './errors.ts';
import { requireCoordinator, type Account, type User } from './permissions.ts';
import { parse, text } from './validate.ts';

export const DEMO_SLUG = 'demo-fleet';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const workspaceName = text(60).trim().min(2);

async function newJoinCode(db: pg.PoolClient): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = `KRO-${Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;
    if (!(await db.query('SELECT 1 FROM boards WHERE join_code = $1', [code])).rowCount) return code;
  }
  throw new AppError('internal', 'Could not make a join code. Try again.');
}

export async function createWorkspace(db: pg.PoolClient, ownerId: string, name: string): Promise<string> {
  const boardId: string = (await db.query(
    'INSERT INTO boards (name, join_code) VALUES ($1, $2) RETURNING id', [name, await newJoinCode(db)])).rows[0].id;
  await db.query(
    `INSERT INTO columns (board_id, name, kind, position_key) VALUES
       ($1, 'To Do', NULL, 'a0'), ($1, 'In Progress', NULL, 'a1'), ($1, 'Done', 'done', 'a2')`, [boardId]);
  await db.query(
    `INSERT INTO labels (board_id, name, color) VALUES
       ($1, 'Bug', 'red'), ($1, 'Feature', 'blue'), ($1, 'Urgent', 'amber'), ($1, 'Blocked', 'gray')`, [boardId]);
  await db.query(`INSERT INTO members (board_id, user_id, role) VALUES ($1, $2, 'coordinator')`, [boardId, ownerId]);
  return boardId;
}

const SUMMARY = `SELECT b.id, b.name, b.slug, m.role,
  (SELECT count(*)::int FROM cards c WHERE c.board_id = b.id AND c.archived_at IS NULL) AS "cardCount",
  (SELECT count(*)::int FROM members x WHERE x.board_id = b.id) AS "memberCount"
  FROM members m JOIN boards b ON b.id = m.board_id`;

async function summaryOf(db: pg.Pool | pg.PoolClient, userId: string, boardId: string) {
  return (await db.query(`${SUMMARY} WHERE m.user_id = $1 AND b.id = $2`, [userId, boardId])).rows[0];
}

export async function listWorkspaces(pool: pg.Pool, userId: string) {
  const { rows } = await pool.query(`${SUMMARY} WHERE m.user_id = $1 ORDER BY m.joined_at`, [userId]);
  return { workspaces: rows };
}

export async function currentWorkspace(pool: pg.Pool, user: User) {
  const workspace = await summaryOf(pool, user.id, user.boardId);
  const code = user.permissions.can_invite
    ? (await pool.query('SELECT join_code FROM boards WHERE id = $1', [user.boardId])).rows[0].join_code
    : undefined;
  return { workspace: { ...workspace, ...(code && { joinCode: code }) } };
}

export async function createNamedWorkspace(pool: pg.Pool, user: { id: string }, body: unknown) {
  const input = parse(z.object({ name: workspaceName }), body);
  return transaction(pool, async (db) => {
    const boardId = await createWorkspace(db, user.id, input.name);
    return { workspace: await summaryOf(db, user.id, boardId) };
  });
}

export async function renameWorkspace(pool: pg.Pool, user: User, body: unknown) {
  requireCoordinator(user);
  const input = parse(z.object({ name: workspaceName }), body);
  await pool.query('UPDATE boards SET name = $2 WHERE id = $1', [user.boardId, input.name]);
  return currentWorkspace(pool, user);
}

export async function regenerateJoinCode(pool: pg.Pool, user: User) {
  requireCoordinator(user);
  return transaction(pool, async (db) => {
    const code = await newJoinCode(db);
    await db.query('UPDATE boards SET join_code = $2 WHERE id = $1', [user.boardId, code]);
    return { joinCode: code };
  });
}

export async function joinWorkspace(pool: pg.Pool, user: { id: string }, body: unknown) {
  const input = parse(z.object({ code: text(40).trim().min(1) }), body);
  const board = (await pool.query('SELECT id FROM boards WHERE join_code = $1 AND deleted_at IS NULL', [input.code.toUpperCase()])).rows[0];
  if (!board) throw new AppError('not_found', 'No board has this code. Check it and try again.');
  await pool.query(
    `INSERT INTO members (board_id, user_id, role) VALUES ($1, $2, 'guest') ON CONFLICT (board_id, user_id) DO NOTHING`,
    [board.id, user.id]);
  return { workspace: await summaryOf(pool, user.id, board.id) };
}

export async function setAvatar(pool: pg.Pool, user: Account, body: unknown) {
  const input = parse(z.object({ avatarUrl: z.string().max(1_500_000).nullable() }), body);
  if (input.avatarUrl !== null) {
    const found = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(input.avatarUrl);
    if (!found) throw new AppError('invalid', 'The picture must be a PNG, JPEG or WebP image.');
    const bytes = Buffer.from(found[2]!, 'base64');
    if (bytes.length > 1_000_000) throw new AppError('invalid', 'The picture must be 1 MB or smaller.');
    const type = found[1];
    const signature = type === 'image/png' ? bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      : type === 'image/jpeg' ? bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
        : bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
    if (!signature) throw new AppError('invalid', 'The file is not a valid picture of that type.');
  }
  await pool.query('UPDATE users SET avatar_url = $2 WHERE id = $1', [user.id, input.avatarUrl]);
  return { user: { ...user, avatarUrl: input.avatarUrl } };
}

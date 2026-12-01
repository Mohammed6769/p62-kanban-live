import { generateKeyBetween } from 'fractional-indexing';
import { z } from 'zod';
import { AppError } from './errors.ts';
import { requireCoordinator, type User } from './permissions.ts';
import { id, name } from './validate.ts';
import type { Write } from './write.ts';

const COLUMNS = 'id, name, kind, position_key AS position';
const missing = () => new AppError('not_found', 'This column is not available.');

export const createColumnSchema = z.object({ name: name(100) });

export async function createColumn({ db, boardId, emit }: Write, user: User, input: z.infer<typeof createColumnSchema>) {
  requireCoordinator(user);
  const last = (await db.query('SELECT max(position_key) AS key FROM columns')).rows[0].key;
  const column = (await db.query(
    `INSERT INTO columns (board_id, name, position_key) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
    [boardId, input.name, generateKeyBetween(last, null)])).rows[0];
  await emit('column.created', null, { column });
  return { column };
}

export const renameColumnSchema = z.object({ columnId: id, name: name(100) });

export async function renameColumn({ db, emit }: Write, user: User, input: z.infer<typeof renameColumnSchema>) {
  requireCoordinator(user);
  const column = (await db.query(
    `UPDATE columns SET name = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [input.columnId, input.name])).rows[0];
  if (!column) throw missing();
  await emit('column.renamed', null, { column });
  return { column };
}

export const moveColumnSchema = z.object({ columnId: id, afterColumnId: id.nullable() });

export async function moveColumn({ db, emit }: Write, user: User, input: z.infer<typeof moveColumnSchema>) {
  requireCoordinator(user);
  if (input.afterColumnId === input.columnId) throw new AppError('invalid', 'A column cannot be placed after itself.');
  let after: string | null = null;
  if (input.afterColumnId) {
    const anchor = (await db.query('SELECT position_key FROM columns WHERE id = $1', [input.afterColumnId])).rows[0];
    if (!anchor) throw missing();
    after = anchor.position_key;
  }
  const next = (await db.query(
    'SELECT min(position_key) AS key FROM columns WHERE id <> $1 AND ($2::text IS NULL OR position_key > $2)',
    [input.columnId, after])).rows[0].key;
  const column = (await db.query(
    `UPDATE columns SET position_key = $2 WHERE id = $1 RETURNING ${COLUMNS}`,
    [input.columnId, generateKeyBetween(after, next)])).rows[0];
  if (!column) throw missing();
  await emit('column.moved', null, { column });
  return { column };
}

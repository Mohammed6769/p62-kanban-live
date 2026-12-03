import { generateKeyBetween } from 'fractional-indexing';
import { z } from 'zod';
import { rehomeArchived, restoreColumn } from './cards.ts';
import { AppError } from './errors.ts';
import { requireElevated, type User } from './permissions.ts';
import { id, name } from './validate.ts';
import type { Write } from './write.ts';

const COLUMNS = 'id, name, kind, position_key AS position';
const missing = () => new AppError('not_found', 'This column is not available.');

export const createColumnSchema = z.object({ name: name(100) });

export async function createColumn({ db, boardId, emit }: Write, user: User, input: z.infer<typeof createColumnSchema>) {
  requireElevated(user, 'can_manage_columns');
  const last = (await db.query('SELECT max(position_key) AS key FROM columns WHERE board_id = $1', [boardId])).rows[0].key;
  const column = (await db.query(
    `INSERT INTO columns (board_id, name, position_key) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
    [boardId, input.name, generateKeyBetween(last, null)])).rows[0];
  await emit('column.created', null, { column });
  return { column };
}

export const renameColumnSchema = z.object({ columnId: id, name: name(100) });

export async function renameColumn({ db, boardId, emit }: Write, user: User, input: z.infer<typeof renameColumnSchema>) {
  requireElevated(user, 'can_manage_columns');
  const column = (await db.query(
    `UPDATE columns SET name = $2 WHERE id = $1 AND board_id = $3 RETURNING ${COLUMNS}`, [input.columnId, input.name, boardId])).rows[0];
  if (!column) throw missing();
  await emit('column.renamed', null, { column });
  return { column };
}

export const moveColumnSchema = z.object({ columnId: id, afterColumnId: id.nullable() });

export async function moveColumn({ db, boardId, emit }: Write, user: User, input: z.infer<typeof moveColumnSchema>) {
  requireElevated(user, 'can_manage_columns');
  if (input.afterColumnId === input.columnId) throw new AppError('invalid', 'A column cannot be placed after itself.');
  let after: string | null = null;
  if (input.afterColumnId) {
    const anchor = (await db.query(
      'SELECT position_key FROM columns WHERE id = $1 AND board_id = $2', [input.afterColumnId, boardId])).rows[0];
    if (!anchor) throw missing();
    after = anchor.position_key;
  }
  const next = (await db.query(
    `SELECT min(position_key) AS key FROM columns WHERE board_id = $3 AND id <> $1 AND ($2::text IS NULL OR position_key > $2)`,
    [input.columnId, after, boardId])).rows[0].key;
  const column = (await db.query(
    `UPDATE columns SET position_key = $2 WHERE id = $1 AND board_id = $3 RETURNING ${COLUMNS}`,
    [input.columnId, generateKeyBetween(after, next), boardId])).rows[0];
  if (!column) throw missing();
  await emit('column.moved', null, { column });
  return { column };
}

export const deleteColumnSchema = z.object({ columnId: id });

export async function deleteColumn(write: Write, user: User, input: z.infer<typeof deleteColumnSchema>) {
  requireElevated(user, 'can_manage_columns');
  const { db, boardId, emit } = write;
  const column = (await db.query('SELECT id, name, kind FROM columns WHERE id = $1 AND board_id = $2', [input.columnId, boardId])).rows[0];
  if (!column) throw missing();
  if (!await restoreColumn(db, boardId, column.id)) {
    throw new AppError('invalid', 'The board needs at least one active column.');
  }
  if ((await db.query('SELECT 1 FROM cards WHERE column_id = $1 AND archived_at IS NULL LIMIT 1', [column.id])).rowCount) {
    throw new AppError('invalid', 'Move or archive the cards in this column first.');
  }
  await rehomeArchived(write, column);
  await db.query('DELETE FROM columns WHERE id = $1', [column.id]);
  await emit('column.deleted', null, { columnId: column.id, name: column.name });
  return { columnId: column.id };
}

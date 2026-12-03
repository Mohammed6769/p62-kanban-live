import type pg from 'pg';
import { z } from 'zod';
import { relabel } from './cards.ts';
import { AppError } from './errors.ts';
import { requireElevated, requirePermission, type User } from './permissions.ts';
import { id, name } from './validate.ts';
import type { Write } from './write.ts';

export const LABEL_COLORS = ['red', 'blue', 'amber', 'green', 'purple', 'teal', 'pink', 'gray'] as const;
export type Label = { id: string; name: string; color: (typeof LABEL_COLORS)[number] };

const COLUMNS = 'id, name, color';
const missing = () => new AppError('not_found', 'This label is not available.');
const color = z.enum(LABEL_COLORS);
const labelName = name(50);

export async function listLabels(db: pg.PoolClient, boardId: string): Promise<Label[]> {
  return (await db.query(`SELECT ${COLUMNS} FROM labels WHERE board_id = $1 ORDER BY ordinal`, [boardId])).rows;
}

async function unique<T>(query: Promise<T>): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new AppError('invalid', 'A label with this name already exists.');
    throw error;
  }
}

export const createLabelSchema = z.object({ name: labelName, color });

export async function createLabel({ db, boardId, emit }: Write, user: User, input: z.infer<typeof createLabelSchema>) {
  requirePermission(user, 'can_manage_labels', 'Your role cannot manage labels.');
  const label: Label = (await unique(db.query(
    `INSERT INTO labels (board_id, name, color) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
    [boardId, input.name, input.color]))).rows[0];
  await emit('label.created', null, { label });
  return { label };
}

export const updateLabelSchema = z.object({ labelId: id, name: labelName.optional(), color: color.optional() })
  .refine((c) => c.name !== undefined || c.color !== undefined, 'nothing to change');

export async function updateLabel({ db, boardId, emit }: Write, user: User, input: z.infer<typeof updateLabelSchema>) {
  requirePermission(user, 'can_manage_labels', 'Your role cannot manage labels.');
  const label: Label | undefined = (await unique(db.query(
    `UPDATE labels SET name = coalesce($2, name), color = coalesce($3, color) WHERE id = $1 AND board_id = $4 RETURNING ${COLUMNS}`,
    [input.labelId, input.name ?? null, input.color ?? null, boardId]))).rows[0];
  if (!label) throw missing();
  await emit('label.updated', null, { label });
  return { label };
}

export const deleteLabelSchema = z.object({ labelId: id });

export async function deleteLabel(write: Write, user: User, input: z.infer<typeof deleteLabelSchema>) {
  requireElevated(user, 'can_manage_labels', 'Only the Coordinator can delete labels.');
  const { db, boardId, emit } = write;
  if (!(await db.query('SELECT 1 FROM labels WHERE id = $1 AND board_id = $2', [input.labelId, boardId])).rowCount) throw missing();
  await relabel(write, input.labelId);
  await db.query('DELETE FROM labels WHERE id = $1', [input.labelId]);
  await emit('label.deleted', null, { labelId: input.labelId });
  return { labelId: input.labelId };
}

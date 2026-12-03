import { generateKeyBetween } from 'fractional-indexing';
import type pg from 'pg';
import { z } from 'zod';
import { listComments } from './comments.ts';
import { transaction } from './db.ts';
import { AppError } from './errors.ts';
import { cardHistory } from './events.ts';
import { listLabels } from './labels.ts';
import { requireCardAccess, requireCoordinator, requireElevated, requirePermission, type Permission, type User } from './permissions.ts';
import { id, name, text, version } from './validate.ts';
import type { Write } from './write.ts';

export type Card = {
  id: string; columnId: string; title: string; description: string; assigneeId: string | null;
  dueDate: string | null; labels: string[]; position: string; version: number;
  archivedAt: Date | null; deliveredAt: Date | null;
};

const COLUMNS = `id, column_id AS "columnId", title, description, assignee_id AS "assigneeId",
  due_date::text AS "dueDate", labels, position_key AS position, version,
  archived_at AS "archivedAt", delivered_at AS "deliveredAt"`;

export async function findCard(db: pg.PoolClient, boardId: string, cardId: string): Promise<Card> {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM cards WHERE id = $1 AND board_id = $2`, [cardId, boardId]);
  if (!rows[0]) throw new AppError('not_found', 'This card is not available.');
  return rows[0];
}

export function requireNotArchived(card: Card): void {
  if (card.archivedAt) throw new AppError('card_archived', 'This card is archived.', card);
}

/** D-008: one version per card, checked on every save. */
function requireVersion(card: Card, expected: number, code: 'conflict' | 'move_rejected' = 'conflict'): void {
  if (card.version === expected) return;
  throw new AppError(code, code === 'move_rejected'
    ? 'Another user moved or changed this card first. Check its new place and try again.'
    : 'This card changed while you were editing. Nothing was overwritten.', card);
}

type ColumnRef = { id: string; name: string; kind: string | null };

async function findColumn(db: pg.PoolClient, boardId: string, columnId: string): Promise<ColumnRef> {
  const { rows } = await db.query('SELECT id, name, kind FROM columns WHERE id = $1 AND board_id = $2', [columnId, boardId]);
  if (!rows[0]) throw new AppError('not_found', 'This column is not available.');
  return rows[0];
}

/** The current card, after the checks shared by edit, move and archive. */
async function cardToChange(
  db: pg.PoolClient, user: User, permission: Permission, input: { cardId: string; version: number }, code?: 'move_rejected',
) {
  const card = await findCard(db, user.boardId, input.cardId);
  requireNotArchived(card);
  requireVersion(card, input.version, code);
  const column = await findColumn(db, user.boardId, card.columnId);
  requireCardAccess(user, permission, column.kind);
  return { card, column };
}

/** Saves `set` (SQL column -> value) and bumps the version. */
async function save(db: pg.PoolClient, cardId: string, set: Record<string, unknown>): Promise<Card> {
  const keys = Object.keys(set);
  const { rows } = await db.query(
    `UPDATE cards SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, version = version + 1
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [cardId, ...keys.map((k) => set[k])]);
  return rows[0];
}

async function bottomPosition(db: pg.PoolClient, columnId: string): Promise<string> {
  const { rows } = await db.query(
    'SELECT max(position_key) AS last FROM cards WHERE column_id = $1 AND archived_at IS NULL', [columnId]);
  return generateKeyBetween(rows[0].last, null);
}

async function requireAssignee(db: pg.PoolClient, boardId: string, assigneeId: string | null | undefined): Promise<void> {
  if (!assigneeId) return;
  const found = await db.query(`SELECT 1 FROM members WHERE board_id = $1 AND user_id = $2 AND role <> 'guest'`, [boardId, assigneeId]);
  if (!found.rowCount) throw new AppError('invalid', 'The assignee must be a Coordinator or a Member.');
}

async function notifyReserved({ db, boardId, notify }: Write, cardId: string): Promise<void> {
  const { rows } = await db.query(`SELECT user_id FROM members WHERE board_id = $1 AND role = 'coordinator'`, [boardId]);
  await notify(rows.map((r) => r.user_id), 'reserved', cardId);
}

const fields = {
  title: name(500),
  description: text(20_000),
  assigneeId: id.nullable(),
  dueDate: z.iso.date().refine((d) => d >= '1000', 'year is too early').nullable(),
  labels: z.array(id).max(1000),
};
const SQL_NAME = { title: 'title', description: 'description', assigneeId: 'assignee_id', dueDate: 'due_date', labels: 'labels' } as const;

/** The chosen label ids without repeats, in board order. */
async function boardOrder(db: pg.PoolClient, boardId: string, chosen: string[]): Promise<string[]> {
  if (!chosen.length) return [];
  const known = (await listLabels(db, boardId)).map((l) => l.id);
  if (chosen.some((id) => !known.includes(id))) throw new AppError('invalid', 'labels: this label is not available.');
  return known.filter((id) => chosen.includes(id));
}

/** History keeps label names, so it still reads after a label is renamed or deleted. */
async function labelNames(db: pg.PoolClient, boardId: string) {
  const names = new Map((await listLabels(db, boardId)).map((l) => [l.id, l.name]));
  return (ids: string[]) => ids.map((id) => names.get(id)!);
}

/** Removes a label from every card that has it. Each card gets a new version and a history entry (D-008). */
export async function relabel({ db, boardId, emit }: Write, labelId: string): Promise<void> {
  const names = await labelNames(db, boardId);
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM cards WHERE board_id = $2 AND $1 = ANY (labels) ORDER BY id`, [labelId, boardId]);
  for (const before of rows as Card[]) {
    const card = await save(db, before.id, { labels: before.labels.filter((id) => id !== labelId) });
    await emit('card.updated', card.id, {
      card, changes: { labels: { from: names(before.labels), to: names(card.labels) } },
    });
  }
}

export const createSchema = z.object({
  columnId: id,
  title: fields.title,
  description: fields.description.optional(),
  assigneeId: fields.assigneeId.optional(),
  dueDate: fields.dueDate.optional(),
  labels: fields.labels.optional(),
});

export async function createCard(write: Write, user: User, input: z.infer<typeof createSchema>) {
  requirePermission(user, 'can_create_cards', 'Your role cannot create cards.');
  const { db, boardId, emit } = write;
  const column = await findColumn(db, boardId, input.columnId);
  if (column.kind === 'delivered') {
    throw new AppError('forbidden', 'A new card cannot start in the delivered column.');
  }
  await requireAssignee(db, boardId, input.assigneeId);
  const { rows } = await db.query(
    `INSERT INTO cards (board_id, column_id, title, description, assignee_id, due_date, labels, position_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
    [boardId, column.id, input.title, input.description ?? '', input.assigneeId ?? null, input.dueDate ?? null,
      await boardOrder(db, boardId, input.labels ?? []), await bottomPosition(db, column.id)]);
  const card: Card = rows[0];
  await emit('card.created', card.id, { card });
  if (column.kind === 'reserved') await notifyReserved(write, card.id);
  return { card };
}

export const updateSchema = z.object({
  cardId: id,
  version,
  changes: z.strictObject(fields).partial().refine((c) => Object.keys(c).length > 0, 'nothing to change'),
});

export async function updateCard({ db, emit }: Write, user: User, input: z.infer<typeof updateSchema>) {
  const { card: before } = await cardToChange(db, user, 'can_edit_cards', input);
  const keys = Object.keys(input.changes) as (keyof typeof SQL_NAME)[];
  if (keys.includes('assigneeId') && input.changes.assigneeId !== before.assigneeId) {
    await requireAssignee(db, user.boardId, input.changes.assigneeId);
  }
  const next = { ...input.changes };
  if (next.labels) next.labels = await boardOrder(db, user.boardId, next.labels);
  const card = await save(db, before.id, Object.fromEntries(keys.map((k) => [SQL_NAME[k], next[k]])));
  const names = await labelNames(db, user.boardId);
  const changes = Object.fromEntries(keys
    .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(card[k]))
    .map((k) => [k, k === 'labels' ? { from: names(before.labels), to: names(card.labels) } : { from: before[k], to: card[k] }]));
  await emit('card.updated', card.id, { card, changes });
  return { card };
}

export const moveSchema = z.object({ cardId: id, version, toColumnId: id, afterCardId: id.nullable() });

export async function moveCard(write: Write, user: User, input: z.infer<typeof moveSchema>) {
  const { db, emit } = write;
  if (input.afterCardId === input.cardId) throw new AppError('invalid', 'A card cannot be placed after itself.');
  const { card: before, column: from } = await cardToChange(db, user, 'can_move_cards', input, 'move_rejected');
  const to = await findColumn(db, user.boardId, input.toColumnId);
  if (to.kind === 'delivered') requireCoordinator(user, `Only the Coordinator can move a card to ${to.name}.`);

  let after: string | null = null;
  if (input.afterCardId) {
    const anchor = (await db.query(
      'SELECT position_key FROM cards WHERE id = $1 AND column_id = $2 AND archived_at IS NULL',
      [input.afterCardId, to.id])).rows[0];
    if (!anchor) {
      throw new AppError('move_rejected', 'The cards in that column changed. Check it and try again.', before);
    }
    after = anchor.position_key;
  }
  const next = (await db.query(
    `SELECT min(position_key) AS key FROM cards
     WHERE column_id = $1 AND archived_at IS NULL AND id <> $2 AND ($3::text IS NULL OR position_key > $3)`,
    [to.id, before.id, after])).rows[0].key;

  const entered = to.id !== from.id;
  const card = await save(db, before.id, {
    column_id: to.id,
    position_key: generateKeyBetween(after, next),
    ...(entered && { delivered_at: to.kind === 'delivered' ? new Date() : null }),
  });
  await emit('card.moved', card.id, { card, fromColumnId: from.id, fromColumnName: from.name, toColumnName: to.name });
  if (entered && to.kind === 'reserved') await notifyReserved(write, card.id);
  return { card };
}

export const versionSchema = z.object({ cardId: id, version });

/** Also used by the automatic archive job. */
export async function archive({ db, emit }: Write, cardId: string): Promise<Card> {
  const card = await save(db, cardId, { archived_at: new Date() });
  await emit('card.archived', card.id, { card });
  return card;
}

export async function archiveCard(write: Write, user: User, input: z.infer<typeof versionSchema>) {
  await cardToChange(write.db, user, 'can_delete_or_archive_cards', input);
  return { card: await archive(write, input.cardId) };
}

/** The ready column, or the first active column once the ready column is deleted. */
export async function restoreColumn(db: pg.PoolClient, boardId: string, except: string | null = null): Promise<ColumnRef> {
  const { rows } = await db.query(
    `SELECT id, name, kind FROM columns WHERE board_id = $2 AND kind IS DISTINCT FROM 'delivered' AND id IS DISTINCT FROM $1
     ORDER BY (kind = 'ready') IS TRUE DESC, position_key LIMIT 1`, [except, boardId]);
  return rows[0];
}

/** Moves the archived cards of a column that is being deleted, with a history entry each. */
export async function rehomeArchived({ db, boardId, emit }: Write, from: ColumnRef): Promise<void> {
  const first = (await db.query(
    `SELECT id, name, kind FROM columns WHERE board_id = $2 AND kind IS DISTINCT FROM 'delivered' AND id <> $1
     ORDER BY position_key LIMIT 1`, [from.id, boardId])).rows[0] as ColumnRef;
  const { rows } = await db.query('SELECT id FROM cards WHERE column_id = $1 AND archived_at IS NOT NULL ORDER BY id', [from.id]);
  for (const { id } of rows) {
    const card = await save(db, id, { column_id: first.id });
    await emit('card.moved', id, { card, fromColumnId: from.id, fromColumnName: from.name, toColumnName: first.name });
  }
}

export async function restoreCard({ db, emit }: Write, user: User, input: z.infer<typeof versionSchema>) {
  requireElevated(user, 'can_delete_or_archive_cards');
  const before = await findCard(db, user.boardId, input.cardId);
  requireVersion(before, input.version);
  if (!before.archivedAt) throw new AppError('invalid', 'This card is not archived.');
  const ready = (await restoreColumn(db, user.boardId)).id;
  const card = await save(db, before.id, {
    column_id: ready, position_key: await bottomPosition(db, ready), archived_at: null, delivered_at: null,
  });
  await emit('card.restored', card.id, { card });
  return { card };
}

export async function deleteCard({ db, emit }: Write, user: User, input: z.infer<typeof versionSchema>) {
  requireElevated(user, 'can_delete_or_archive_cards');
  const card = await findCard(db, user.boardId, input.cardId);
  requireVersion(card, input.version);
  await db.query('DELETE FROM cards WHERE id = $1', [card.id]);
  await emit('card.deleted', card.id, { title: card.title });
  return { cardId: card.id };
}

const SNAPSHOT = 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY';

export function getBoard(pool: pg.Pool, boardId: string) {
  return transaction(pool, async (db) => {
    const board = (await db.query('SELECT id, name, last_seq FROM boards WHERE id = $1', [boardId])).rows[0];
    const columns = (await db.query(
      'SELECT id, name, kind, position_key AS position FROM columns WHERE board_id = $1 ORDER BY position_key', [boardId])).rows;
    const cards = (await db.query(
      `SELECT ${COLUMNS} FROM cards WHERE board_id = $1 AND archived_at IS NULL ORDER BY column_id, position_key`, [boardId])).rows;
    const labels = await listLabels(db, boardId);
    return { board: { id: board.id, name: board.name, lastSeq: Number(board.last_seq) }, columns, cards, labels };
  }, SNAPSHOT);
}

export async function getArchived(pool: pg.Pool, boardId: string) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM cards WHERE board_id = $1 AND archived_at IS NOT NULL ORDER BY archived_at DESC`, [boardId]);
  return { cards: rows };
}

export function getCard(pool: pg.Pool, boardId: string, cardId: string) {
  return transaction(pool, async (db) => ({
    card: await findCard(db, boardId, cardId),
    comments: await listComments(db, cardId),
    history: await cardHistory(db, cardId),
  }), SNAPSHOT);
}

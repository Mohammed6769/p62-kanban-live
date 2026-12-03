import type pg from 'pg';
import { z } from 'zod';
import { AppError } from './errors.ts';
import type { User } from './permissions.ts';
import { id } from './validate.ts';
import type { Write } from './write.ts';

export type NotificationType = 'mention' | 'reserved' | 'due_soon';
export type Notification = { id: string; type: NotificationType; cardId: string; createdAt: Date; readAt: Date | null };

const COLUMNS = 'id, type, card_id AS "cardId", created_at AS "createdAt", read_at AS "readAt"';
const PREFIXED = 'n.id, n.type, n.card_id AS "cardId", n.created_at AS "createdAt", n.read_at AS "readAt"';

export async function insertNotifications(db: pg.PoolClient, userIds: string[], type: NotificationType, cardId: string) {
  const { rows } = await db.query(
    `INSERT INTO notifications (user_id, card_id, type) SELECT u, $2, $3 FROM unnest($1::uuid[]) AS u
     RETURNING ${COLUMNS}, user_id AS "userId"`,
    [[...new Set(userIds)], cardId, type],
  );
  return rows as (Notification & { userId: string })[];
}

export async function listNotifications(pool: pg.Pool, user: User) {
  const { rows } = await pool.query(
    `SELECT ${PREFIXED} FROM notifications n JOIN cards c ON c.id = n.card_id
     WHERE n.user_id = $1 AND c.board_id = $2 ORDER BY n.created_at DESC`, [user.id, user.boardId]);
  return { notifications: rows as Notification[], unreadCount: rows.filter((n) => !n.readAt).length };
}

export const readSchema = z.object({ notificationId: id });

export async function markRead({ db }: Write, user: User, input: z.infer<typeof readSchema>) {
  const { rowCount } = await db.query(
    `UPDATE notifications SET read_at = coalesce(read_at, now())
     WHERE id = $1 AND user_id = $2 AND card_id IN (SELECT id FROM cards WHERE board_id = $3)`,
    [input.notificationId, user.id, user.boardId]);
  if (!rowCount) throw new AppError('not_found', 'This notification is not available.');
  return {};
}

export async function markAllRead({ db }: Write, user: User) {
  await db.query(
    `UPDATE notifications SET read_at = now()
     WHERE user_id = $1 AND read_at IS NULL AND card_id IN (SELECT id FROM cards WHERE board_id = $2)`, [user.id, user.boardId]);
  return {};
}

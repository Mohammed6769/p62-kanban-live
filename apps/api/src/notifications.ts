import type pg from 'pg';
import { z } from 'zod';
import { AppError } from './errors.ts';
import type { User } from './permissions.ts';
import { id } from './validate.ts';
import type { Write } from './write.ts';

export type NotificationType = 'mention' | 'reserved' | 'due_soon';
export type Notification = { id: string; type: NotificationType; cardId: string; createdAt: Date; readAt: Date | null };

const COLUMNS = 'id, type, card_id AS "cardId", created_at AS "createdAt", read_at AS "readAt"';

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
    `SELECT ${COLUMNS} FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`, [user.id]);
  return { notifications: rows as Notification[], unreadCount: rows.filter((n) => !n.readAt).length };
}

export const readSchema = z.object({ notificationId: id });

export async function markRead({ db }: Write, user: User, input: z.infer<typeof readSchema>) {
  const { rowCount } = await db.query(
    'UPDATE notifications SET read_at = coalesce(read_at, now()) WHERE id = $1 AND user_id = $2',
    [input.notificationId, user.id]);
  if (!rowCount) throw new AppError('not_found', 'This notification is not available.');
  return {};
}

export async function markAllRead({ db }: Write, user: User) {
  await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [user.id]);
  return {};
}

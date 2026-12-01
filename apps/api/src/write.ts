// The one write path for board changes, used by HTTP, WebSocket and scheduled jobs.
import type pg from 'pg';
import { userById } from './auth.ts';
import { transaction } from './db.ts';
import { AppError } from './errors.ts';
import { appendEvent } from './events.ts';
import { insertNotifications, type Notification, type NotificationType } from './notifications.ts';
import { requireWriter, type User } from './permissions.ts';

export type Write = {
  db: pg.PoolClient;
  boardId: string;
  emit(type: string, cardId: string | null, data: unknown): Promise<void>;
  notify(userIds: string[], type: NotificationType, cardId: string): Promise<void>;
};

export type Published = { notifications: (Notification & { userId: string })[] };

async function boardWrite<T>(
  pool: pg.Pool, actorId: string | null, fn: (write: Write) => Promise<T>,
): Promise<{ result: T; published: Published }> {
  const published: Published = { notifications: [] };
  const result = await transaction(pool, async (db) => {
    // One board per installation. The lock serializes every write to it.
    const boardId: string = (await db.query('SELECT id FROM boards FOR UPDATE')).rows[0].id;
    return fn({
      db, boardId,
      emit: (type, cardId, data) => appendEvent(db, boardId, actorId, type, cardId, data),
      notify: async (userIds, type, cardId) => {
        published.notifications.push(...await insertNotifications(db, userIds, type, cardId));
      },
    });
  });
  return { result, published };
}

/** A change by a user. The role is read under the lock, so a role change applies at once. */
export function userWrite<T>(pool: pg.Pool, userId: string, fn: (write: Write, user: User) => Promise<T>) {
  return boardWrite(pool, userId, async (write) => {
    const user = await userById(write.db, userId);
    if (!user) throw new AppError('unauthorized', 'Sign in again.');
    requireWriter(user);
    return fn(write, user);
  });
}

export const systemWrite = <T>(pool: pg.Pool, fn: (write: Write) => Promise<T>) => boardWrite(pool, null, fn);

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
  /** The same transaction, with events recorded for another actor (null is the system) and time. Used by the demo seed. */
  as(actorId: string | null, at?: Date): Write;
};

export type Published = { notifications: (Notification & { userId: string })[] };

async function boardWrite<T>(
  pool: pg.Pool, actorId: string | null, fn: (write: Write) => Promise<T>,
): Promise<{ result: T; published: Published }> {
  const published: Published = { notifications: [] };
  const result = await transaction(pool, async (db) => {
    const boardId: string = (await db.query('SELECT id FROM boards FOR UPDATE')).rows[0].id;
    const writeAs = (actor: string | null, at?: Date): Write => ({
      db, boardId,
      emit: (type, cardId, data) => appendEvent(db, boardId, actor, type, cardId, data, at ?? null),
      notify: async (userIds, type, cardId) => {
        published.notifications.push(...await insertNotifications(db, userIds, type, cardId));
      },
      as: writeAs,
    });
    return fn(writeAs(actorId));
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

import type pg from 'pg';
import { z } from 'zod';
import { USERNAME } from './auth.ts';
import { findCard, requireNotArchived } from './cards.ts';
import { requirePermission, type User } from './permissions.ts';
import { id, name } from './validate.ts';
import type { Write } from './write.ts';

const MENTION = new RegExp(`(?<![A-Za-z0-9_.@-])@(${USERNAME})`, 'g');

const SELECT = `SELECT c.id, c.card_id AS "cardId", c.body, c.created_at AS "createdAt",
  json_build_object('id', u.id, 'username', u.username) AS author,
  ARRAY(SELECT user_id FROM mentions m WHERE m.comment_id = c.id) AS mentions
  FROM comments c JOIN users u ON u.id = c.author_id`;

export async function listComments(db: pg.PoolClient, cardId: string) {
  return (await db.query(`${SELECT} WHERE c.card_id = $1 ORDER BY c.created_at`, [cardId])).rows;
}

export const commentSchema = z.object({ cardId: id, body: name(10_000) });

/** `createdAt` is only for the demo seed; the action schema never passes it. */
export async function addComment(
  { db, boardId, emit, notify }: Write, user: User, input: z.infer<typeof commentSchema> & { createdAt?: Date },
) {
  requirePermission(user, 'can_comment', 'Your role cannot comment.');
  requireNotArchived(await findCard(db, boardId, input.cardId));
  const commentId: string = (await db.query(
    'INSERT INTO comments (card_id, author_id, body, created_at) VALUES ($1, $2, $3, coalesce($4, clock_timestamp())) RETURNING id',
    [input.cardId, user.id, input.body, input.createdAt ?? null])).rows[0].id;
  const names = [...input.body.matchAll(MENTION)].map((m) => m[1]!.toLowerCase());
  const mentioned: string[] = (await db.query(
    `SELECT u.id FROM users u JOIN members m ON m.user_id = u.id
     WHERE lower(u.username) = ANY($1) AND m.board_id = $2 AND m.role <> 'guest'`, [names, boardId])).rows.map((r) => r.id);
  await db.query('INSERT INTO mentions SELECT $1, unnest($2::uuid[])', [commentId, mentioned]);
  const comment = (await db.query(`${SELECT} WHERE c.id = $1`, [commentId])).rows[0];
  await emit('comment.added', input.cardId, { comment });
  await notify(mentioned, 'mention', input.cardId);
  return { comment };
}

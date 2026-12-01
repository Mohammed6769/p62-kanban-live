import type pg from 'pg';
import { z } from 'zod';
import { USERNAME } from './auth.ts';
import { findCard, requireNotArchived } from './cards.ts';
import type { User } from './permissions.ts';
import { id, name } from './validate.ts';
import type { Write } from './write.ts';

// "@name" not preceded by a name character, so email addresses are not mentions.
const MENTION = new RegExp(`(?<![A-Za-z0-9_.@-])@(${USERNAME})`, 'g');

const SELECT = `SELECT c.id, c.card_id AS "cardId", c.body, c.created_at AS "createdAt",
  json_build_object('id', u.id, 'username', u.username) AS author,
  ARRAY(SELECT user_id FROM mentions m WHERE m.comment_id = c.id) AS mentions
  FROM comments c JOIN users u ON u.id = c.author_id`;

export async function listComments(db: pg.PoolClient, cardId: string) {
  return (await db.query(`${SELECT} WHERE c.card_id = $1 ORDER BY c.created_at`, [cardId])).rows;
}

export const commentSchema = z.object({ cardId: id, body: name(10_000) });

export async function addComment({ db, emit, notify }: Write, user: User, input: z.infer<typeof commentSchema>) {
  requireNotArchived(await findCard(db, input.cardId));
  const commentId: string = (await db.query(
    'INSERT INTO comments (card_id, author_id, body) VALUES ($1, $2, $3) RETURNING id',
    [input.cardId, user.id, input.body])).rows[0].id;
  const names = [...input.body.matchAll(MENTION)].map((m) => m[1]!.toLowerCase());
  // Guests cannot be mentioned: their @name stays plain text.
  const mentioned: string[] = (await db.query(
    `SELECT id FROM users WHERE lower(username) = ANY($1) AND role <> 'guest'`, [names])).rows.map((r) => r.id);
  await db.query('INSERT INTO mentions SELECT $1, unnest($2::uuid[])', [commentId, mentioned]);
  const comment = (await db.query(`${SELECT} WHERE c.id = $1`, [commentId])).rows[0];
  await emit('comment.added', input.cardId, { comment });
  await notify(mentioned, 'mention', input.cardId);
  return { comment };
}

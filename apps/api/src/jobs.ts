import type pg from 'pg';
import { archive } from './cards.ts';
import { systemWrite, type Published } from './write.ts';

export const JOB_INTERVAL_MS = 5 * 60_000;

export async function runJobs(pool: pg.Pool, now: Date): Promise<Published[]> {
  const boards = (await pool.query('SELECT id FROM boards WHERE deleted_at IS NULL ORDER BY id')).rows.map((r) => r.id as string);
  return Promise.all(boards.map((boardId) => runBoardJobs(pool, boardId, now)));
}

async function runBoardJobs(pool: pg.Pool, boardId: string, now: Date): Promise<Published> {
  const { published } = await systemWrite(pool, boardId, async (write) => {
    const { db, notify } = write;
    const delivered = await db.query(
      `SELECT id FROM cards WHERE board_id = $2 AND archived_at IS NULL AND delivered_at <= $1::timestamptz - interval '720 hours'`,
      [now, boardId]);
    for (const card of delivered.rows) await archive(write, card.id);

    const due = await db.query(
      `INSERT INTO due_notices (card_id, due_date)
       SELECT id, due_date FROM (
         SELECT id, due_date, assignee_id, (due_date + 1)::timestamp AT TIME ZONE 'Europe/Bucharest' AS deadline
         FROM cards WHERE board_id = $2 AND archived_at IS NULL AND due_date IS NOT NULL
       ) c
       WHERE deadline > $1::timestamptz AND deadline <= $1::timestamptz + interval '48 hours'
       ON CONFLICT DO NOTHING RETURNING card_id`, [now, boardId]);
    for (const { card_id: cardId } of due.rows) {
      const recipients = await db.query(
        `SELECT user_id FROM members WHERE board_id = $2 AND (role = 'coordinator'
            OR (role <> 'guest' AND user_id = (SELECT assignee_id FROM cards WHERE id = $1)))`, [cardId, boardId]);
      await notify(recipients.rows.map((r) => r.user_id), 'due_soon', cardId);
    }
  });
  return published;
}

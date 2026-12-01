// Scheduled work: automatic archiving and due-soon notifications (BOARD.md, Q-015).
import type pg from 'pg';
import { archive } from './cards.ts';
import { systemWrite, type Published } from './write.ts';

export const JOB_INTERVAL_MS = 5 * 60_000;

export async function runJobs(pool: pg.Pool, now: Date): Promise<Published> {
  const { published } = await systemWrite(pool, async (write) => {
    const { db, notify } = write;
    const delivered = await db.query(
      `SELECT id FROM cards WHERE archived_at IS NULL AND delivered_at <= $1::timestamptz - interval '720 hours'`, [now]);
    for (const card of delivered.rows) await archive(write, card.id);

    // The deadline is the end of the due day in Europe/Bucharest.
    const due = await db.query(
      `INSERT INTO due_notices (card_id, due_date)
       SELECT id, due_date FROM (
         SELECT id, due_date, assignee_id, (due_date + 1)::timestamp AT TIME ZONE 'Europe/Bucharest' AS deadline
         FROM cards WHERE archived_at IS NULL AND due_date IS NOT NULL
       ) c
       WHERE deadline > $1::timestamptz AND deadline <= $1::timestamptz + interval '48 hours'
       ON CONFLICT DO NOTHING RETURNING card_id`, [now]);
    for (const { card_id: cardId } of due.rows) {
      const recipients = await db.query(
        `SELECT id FROM users WHERE role = 'coordinator'
            OR (role <> 'guest' AND id = (SELECT assignee_id FROM cards WHERE id = $1))`, [cardId]);
      await notify(recipients.rows.map((r) => r.id), 'due_soon', cardId);
    }
  });
  return published;
}

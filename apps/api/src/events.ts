// The per-board event log: card history and reconnect replay (D-005, D-006).
import type pg from 'pg';

export type BoardEvent = {
  seq: number; type: string; cardId: string | null;
  actor: { id: string; username: string } | null; at: Date; data: unknown;
};

const SELECT = `SELECT e.seq, e.type, e.card_id, e.at, e.data, u.id AS actor_id, u.username
  FROM event_log e LEFT JOIN users u ON u.id = e.actor_id`;

const toEvent = (r: any): BoardEvent => ({
  seq: Number(r.seq), type: r.type, cardId: r.card_id, at: r.at, data: r.data,
  actor: r.actor_id ? { id: r.actor_id, username: r.username } : null,
});

/** The caller must hold the board row lock: that keeps seq gapless and in commit order. */
export async function appendEvent(
  db: pg.PoolClient, boardId: string, actorId: string | null, type: string, cardId: string | null, data: unknown,
): Promise<void> {
  const { rows } = await db.query('UPDATE boards SET last_seq = last_seq + 1 WHERE id = $1 RETURNING last_seq', [boardId]);
  await db.query(
    'INSERT INTO event_log (board_id, seq, type, card_id, actor_id, data) VALUES ($1, $2, $3, $4, $5, $6)',
    [boardId, rows[0].last_seq, type, cardId, actorId, JSON.stringify(data)],
  );
}

export async function eventsAfter(pool: pg.Pool, seq: number, limit: number): Promise<BoardEvent[]> {
  const { rows } = await pool.query(`${SELECT} WHERE e.seq > $1 ORDER BY e.seq LIMIT $2`, [seq, limit]);
  return rows.map(toEvent);
}

export async function cardHistory(db: pg.PoolClient, cardId: string): Promise<BoardEvent[]> {
  const { rows } = await db.query(`${SELECT} WHERE e.card_id = $1 ORDER BY e.seq`, [cardId]);
  return rows.map(toEvent);
}

export async function lastSeq(pool: pg.Pool): Promise<number> {
  return Number((await pool.query('SELECT last_seq FROM boards')).rows[0].last_seq);
}

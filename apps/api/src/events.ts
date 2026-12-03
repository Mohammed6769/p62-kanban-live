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
  at: Date | null = null,
): Promise<void> {
  const { rows } = await db.query('UPDATE boards SET last_seq = last_seq + 1 WHERE id = $1 RETURNING last_seq', [boardId]);
  await db.query(
    `INSERT INTO event_log (board_id, seq, type, card_id, actor_id, data, at)
     VALUES ($1, $2, $3, $4, $5, $6, coalesce($7, clock_timestamp()))`,
    [boardId, rows[0].last_seq, type, cardId, actorId, JSON.stringify(data), at],
  );
}

export async function eventsAfter(pool: pg.Pool, boardId: string, seq: number, limit: number): Promise<BoardEvent[]> {
  const { rows } = await pool.query(`${SELECT} WHERE e.board_id = $1 AND e.seq > $2 ORDER BY e.seq LIMIT $3`, [boardId, seq, limit]);
  return rows.map(toEvent);
}

export async function cardHistory(db: pg.PoolClient, cardId: string): Promise<BoardEvent[]> {
  const { rows } = await db.query(`${SELECT} WHERE e.card_id = $1 ORDER BY e.seq`, [cardId]);
  return rows.map(toEvent);
}

export async function lastSeq(pool: pg.Pool, boardId: string): Promise<number> {
  return Number((await pool.query('SELECT last_seq FROM boards WHERE id = $1', [boardId])).rows[0].last_seq);
}

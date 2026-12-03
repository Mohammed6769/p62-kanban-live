import type pg from 'pg';

export const DEMO_SLUG = 'demo-fleet';

export async function createWorkspace(db: pg.PoolClient, ownerId: string, name: string): Promise<string> {
  const boardId: string = (await db.query('INSERT INTO boards (name) VALUES ($1) RETURNING id', [name])).rows[0].id;
  await db.query(
    `INSERT INTO columns (board_id, name, kind, position_key) VALUES
       ($1, 'To Do', NULL, 'a0'), ($1, 'In Progress', NULL, 'a1'), ($1, 'Done', 'done', 'a2')`, [boardId]);
  await db.query(
    `INSERT INTO labels (board_id, name, color) VALUES
       ($1, 'Bug', 'red'), ($1, 'Feature', 'blue'), ($1, 'Urgent', 'amber'), ($1, 'Blocked', 'gray')`, [boardId]);
  await db.query(`INSERT INTO members (board_id, user_id, role) VALUES ($1, $2, 'coordinator')`, [boardId, ownerId]);
  return boardId;
}

export async function listWorkspaces(pool: pg.Pool, userId: string) {
  const { rows } = await pool.query(
    `SELECT b.id, b.name, b.slug, m.role FROM members m JOIN boards b ON b.id = m.board_id
     WHERE m.user_id = $1 ORDER BY m.joined_at`, [userId]);
  return { workspaces: rows as { id: string; name: string; slug: string | null; role: string }[] };
}

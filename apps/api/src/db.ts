import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const migrationsDir = new URL('../migrations/', import.meta.url);

/** Runs `fn` in one transaction on one connection. */
export async function transaction<T>(pool: pg.Pool, fn: (db: pg.PoolClient) => Promise<T>, begin = 'BEGIN'): Promise<T> {
  const db = await pool.connect();
  let broken = false;
  try {
    await db.query(begin);
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK').catch(() => { broken = true; });
    throw error;
  } finally {
    db.release(broken);
  }
}

/** Applies each file in migrations/ once, in name order. */
export async function migrate(pool: pg.Pool): Promise<void> {
  await transaction(pool, async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(62)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const applied = new Set((await db.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const name of (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (applied.has(name)) continue;
      await db.query(await readFile(new URL(name, migrationsDir), 'utf8'));
      await db.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
    }
  });
}

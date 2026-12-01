import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';

export type AppOptions = {
  databaseUrl: string; port: number; coordinator?: { username: string; password: string };
  presenceTimeoutMs?: number; jobIntervalMs?: number;
};
export type App = { port: number; pool: pg.Pool; runJobs(now: Date): Promise<void>; close(): Promise<void> };

export async function createApp(options: AppOptions): Promise<App> {
  const pool = new pg.Pool({ connectionString: options.databaseUrl });
  const server = createServer((_req, res) => { res.statusCode = 404; res.end(); });
  await new Promise<void>((r) => server.listen(options.port, r));
  return {
    port: (server.address() as AddressInfo).port, pool,
    runJobs: async () => {},
    close: async () => { server.closeAllConnections(); server.close(); await pool.end(); },
  };
}

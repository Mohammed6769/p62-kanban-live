import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { ensureAdmins, type Credentials } from './auth.ts';
import { migrate } from './db.ts';
import { seedDemo } from './demo.ts';
import { createHandler } from './http.ts';
import { JOB_INTERVAL_MS, runJobs } from './jobs.ts';
import { createLoginLimit } from './login-limit.ts';
import { createStaticHandler } from './static.ts';
import { createHub, type Hub } from './ws.ts';

const PRESENCE_TIMEOUT_MS = 25_000;

export type AppOptions = {
  databaseUrl: string;
  port: number;
  coordinator?: Credentials;
  /** a site administrator with no workspace of its own */
  siteAdmin?: Credentials;
  /** fills the never-used Demo Fleet workspace with demo trucks */
  demo?: boolean;
  /** built web app to serve next to the API; omitted, nothing is served */
  webDir?: string;
  /** shortened by tests */
  presenceTimeoutMs?: number;
  /** sign-in limit clock, replaced by tests */
  now?: () => number;
};
export type App = { port: number; pool: pg.Pool; runJobs(now: Date): Promise<void>; close(): Promise<void> };

export async function createApp(options: AppOptions): Promise<App> {
  const pool = new pg.Pool({ connectionString: options.databaseUrl });
  pool.on('error', (error) => console.error('database connection lost:', error.message));
  try {
    await migrate(pool);
    await ensureAdmins(pool, options.coordinator, options.siteAdmin);
    if (options.demo) await seedDemo(pool);
  } catch (error) {
    await pool.end();
    throw error;
  }

  let hub: Hub;
  const api = createHandler(pool, () => hub, createLoginLimit(options.now));
  const web = options.webDir ? createStaticHandler(options.webDir) : null;
  const server = createServer(async (req, res) => {
    try {
      if (web && await web(req, res)) return;
    } catch (error) {
      console.error('static file failed:', error);
    }
    if (!res.headersSent) await api(req, res);
  });
  hub = createHub(server, pool, options.presenceTimeoutMs ?? PRESENCE_TIMEOUT_MS);

  const jobs = async (now: Date) => { for (const published of await runJobs(pool, now)) hub.publish(published); };
  await jobs(new Date());
  const timer = setInterval(() => jobs(new Date()).catch((error) => console.error('scheduled jobs failed:', error)), JOB_INTERVAL_MS);

  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(options.port, resolve));

  return {
    port: (server.address() as AddressInfo).port,
    pool,
    runJobs: jobs,
    async close() {
      clearInterval(timer);
      await hub.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
    },
  };
}

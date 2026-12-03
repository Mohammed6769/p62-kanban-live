import { createApp } from './server.ts';
import { DEFAULT_WEB_DIST, hasWebBuild } from './static.ts';

const { DATABASE_URL, PORT, COORDINATOR_USERNAME, COORDINATOR_PASSWORD, SITE_ADMIN_USERNAME, SITE_ADMIN_PASSWORD, SEED_DEMO } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

const app = await createApp({
  databaseUrl: DATABASE_URL,
  port: Number(PORT || 3000),
  demo: SEED_DEMO === 'true',
  webDir: hasWebBuild(DEFAULT_WEB_DIST) ? DEFAULT_WEB_DIST : undefined,
  coordinator: { username: COORDINATOR_USERNAME ?? '', password: COORDINATOR_PASSWORD ?? '' },
  siteAdmin: { username: SITE_ADMIN_USERNAME ?? '', password: SITE_ADMIN_PASSWORD ?? '' },
});
console.log(`API listening on port ${app.port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => app.close().then(() => process.exit(0)));
}

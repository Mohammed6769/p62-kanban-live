import { createApp } from './server.ts';

const { DATABASE_URL, PORT, COORDINATOR_USERNAME, COORDINATOR_PASSWORD, SEED_DEMO } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

const app = await createApp({
  databaseUrl: DATABASE_URL,
  port: Number(PORT ?? 3000),
  demo: SEED_DEMO === 'true',
  coordinator: { username: COORDINATOR_USERNAME ?? '', password: COORDINATOR_PASSWORD ?? '' },
});
console.log(`API listening on port ${app.port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => app.close().then(() => process.exit(0)));
}

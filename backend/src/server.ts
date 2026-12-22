import http from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { runMigrations } from './db/migrate.js';
import { PgDatabase } from './db/pg-pool.js';
import { PgliteDatabase } from './db/pglite-pool.js';
import type { DbPool } from './db/types.js';

async function createDatabase(databaseUrl: string, nodeEnv: string): Promise<DbPool> {
  if (!databaseUrl && nodeEnv !== 'production') {
    console.warn(
      '[travelmate-backend] DATABASE_URL not set; starting with ephemeral in-memory PGlite for local development.'
    );
    return PgliteDatabase.create();
  }
  if (databaseUrl.startsWith('pglite://')) {
    const dir = databaseUrl.replace('pglite://', '');
    return PgliteDatabase.create(dir === 'memory' || dir === '' ? undefined : dir);
  }
  return new PgDatabase(databaseUrl);
}

async function main(): Promise<void> {
  const config = loadConfig();
  const db = await createDatabase(config.databaseUrl, config.nodeEnv);

  const migrationResult = await runMigrations(db);
  console.info(
    JSON.stringify({
      level: 'info',
      event: 'migrations_ready',
      applied: migrationResult.applied,
      skipped: migrationResult.skipped,
    })
  );

  const { app, realtimeHub } = createApp({ db, config });
  const server = http.createServer(app);
  realtimeHub.attach(server);

  server.listen(config.port, () => {
    console.info(
      JSON.stringify({
        level: 'info',
        event: 'server_started',
        port: config.port,
        env: config.nodeEnv,
      })
    );
  });

  const shutdown = async (signal: string) => {
    console.info(JSON.stringify({ level: 'info', event: 'shutdown_started', signal }));
    await realtimeHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[travelmate-backend] Fatal startup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});

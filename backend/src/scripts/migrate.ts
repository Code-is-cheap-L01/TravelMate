import { loadConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import { PgDatabase } from '../db/pg-pool.js';
import { PgliteDatabase } from '../db/pglite-pool.js';

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required to run migrations.');
  }

  const db = config.databaseUrl.startsWith('pglite://')
    ? await PgliteDatabase.create(
        config.databaseUrl.replace('pglite://', '') === 'memory'
          ? undefined
          : config.databaseUrl.replace('pglite://', '')
      )
    : new PgDatabase(config.databaseUrl);

  try {
    const result = await runMigrations(db);
    console.info('Migrations completed:', JSON.stringify(result, null, 2));
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});

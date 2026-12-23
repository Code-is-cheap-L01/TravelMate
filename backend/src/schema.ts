import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolClient } from 'pg';

const initialMigrationName = '001_initial_schema.sql';
const authMigrationName = '002_auth_and_idempotency.sql';
const requiredTables = [
  'users',
  'trips',
  'trip_members',
  'trip_invites',
  'itinerary_stops',
  'expenses',
  'expense_allocations',
  'sync_changes',
];

async function applySqlMigration(
  client: PoolClient,
  migrationName: string,
): Promise<void> {
  const migrationPath = path.resolve(
    process.cwd(),
    'backend',
    'migrations',
    migrationName,
  );
  const sql = await readFile(migrationPath, 'utf8');

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO app_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [migrationName],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }

  console.log(`${migrationName} applied.`);
}

export async function ensureSchema(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS app_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const recordedInitial = await client.query(
    'SELECT 1 FROM app_migrations WHERE name = $1',
    [initialMigrationName],
  );

  if (!recordedInitial.rowCount) {
    const existing = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [requiredTables],
    );
    const existingNames = new Set(existing.rows.map((row) => row.table_name));

    if (existingNames.size > 0) {
      const missing = requiredTables.filter((name) => !existingNames.has(name));
      if (missing.length > 0) {
        throw new Error(
          `The database contains a partial schema; missing tables: ${missing.join(', ')}. No migration was run.`,
        );
      }

      await client.query('BEGIN');
      await client.query(
        'INSERT INTO app_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
        [initialMigrationName],
      );
      await client.query('COMMIT');
      console.log('Existing complete schema detected; migration recorded without changing schema.');
    } else {
      await applySqlMigration(client, initialMigrationName);
    }
  } else {
    console.log(`${initialMigrationName} already applied.`);
  }

  const recordedAuth = await client.query(
    'SELECT 1 FROM app_migrations WHERE name = $1',
    [authMigrationName],
  );

  if (!recordedAuth.rowCount) {
    await applySqlMigration(client, authMigrationName);
  } else {
    console.log(`${authMigrationName} already applied.`);
  }
}

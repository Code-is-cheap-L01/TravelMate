import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbPool } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

export interface MigrationRunResult {
  applied: string[];
  skipped: string[];
}

export async function runMigrations(
  db: DbPool,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR
): Promise<MigrationRunResult> {
  await db.execSql(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const entries = await fs.readdir(migrationsDir);
  const files = entries.filter((f) => f.endsWith('.sql')).sort();

  const existing = await db.query<{ version: string }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC'
  );
  const appliedSet = new Set(existing.rows.map((r) => r.version));

  // The original TravelMate server tracked 001 in app_migrations(name).
  // Adopt only that known version, never infer it from data tables alone.
  const initial = '001_initial_schema.sql';
  if (files.includes(initial) && !appliedSet.has(initial)) {
    const legacy = await db.query<{ present: boolean }>(
      "SELECT to_regclass('app_migrations') IS NOT NULL AS present"
    );
    if (legacy.rows[0].present) {
      const recorded = await db.query('SELECT 1 FROM app_migrations WHERE name = $1', [initial]);
      if (recorded.rows.length) {
        const tables = [
          'users', 'trips', 'trip_members', 'trip_invites', 'itinerary_stops',
          'expenses', 'expense_allocations', 'sync_changes',
        ];
        const missing = await db.query<{ name: string }>(
          'SELECT name FROM unnest($1::text[]) AS required(name) WHERE to_regclass(name) IS NULL',
          [tables]
        );
        if (missing.rows.length) {
          throw new Error('Incomplete legacy schema. Refusing to adopt migration 001.');
        }
        await db.query(
          'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING',
          [initial]
        );
        appliedSet.add(initial);
      }
    }
  }

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    // Execute DDL migration inside a transaction block so failed migrations roll back cleanly
    await db.execSql(`BEGIN;\n${sql}\nINSERT INTO schema_migrations (version) VALUES ('${file.replace(/'/g, "''")}') ON CONFLICT (version) DO NOTHING;\nCOMMIT;`);
    applied.push(file);
  }

  return { applied, skipped };
}

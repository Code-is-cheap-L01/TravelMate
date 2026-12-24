import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/db/migrate.js';
import { PgliteDatabase } from '../../src/db/pglite-pool.js';

describe('Database migrations & PostgreSQL constraints', () => {
  let db: PgliteDatabase | null = null;

  afterEach(async () => {
    if (db) {
      await db.close();
      db = null;
    }
  });

  it('runs migrations cleanly and skips already applied versions on re-run', async () => {
    db = await PgliteDatabase.create();
    const first = await runMigrations(db);
    expect(first.applied).toEqual(['001_initial_schema.sql', '002_backend_infra.sql', '003_account_credentials.sql']);
    expect(first.skipped).toEqual([]);

    const second = await runMigrations(db);
    expect(second.applied).toEqual([]);
    expect(second.skipped).toEqual(['001_initial_schema.sql', '002_backend_infra.sql', '003_account_credentials.sql']);
  });

  it('upgrades the original app_migrations database without replacing existing users', async () => {
    db = await PgliteDatabase.create();
    await db.execSql(await readFile(new URL('../../migrations/001_initial_schema.sql', import.meta.url), 'utf8'));
    await db.execSql(`
      CREATE TABLE app_migrations (name text PRIMARY KEY);
      INSERT INTO app_migrations VALUES ('001_initial_schema.sql');
      INSERT INTO users (id, display_name) VALUES (gen_random_uuid(), 'Existing');
    `);
    expect(await runMigrations(db)).toEqual({
      applied: ['002_backend_infra.sql', '003_account_credentials.sql'], skipped: ['001_initial_schema.sql'],
    });
    expect((await db.query('SELECT display_name FROM users')).rows).toEqual([{ display_name: 'Existing' }]);
    expect((await db.query('SELECT 1 FROM auth_sessions')).rows).toEqual([]);
    expect((await runMigrations(db)).applied).toEqual([]);
  });

  it('refuses a partial legacy schema even if 001 was recorded', async () => {
    db = await PgliteDatabase.create();
    await db.execSql(`
      CREATE TABLE app_migrations (name text PRIMARY KEY);
      INSERT INTO app_migrations VALUES ('001_initial_schema.sql');
    `);
    await expect(runMigrations(db)).rejects.toThrow('Incomplete legacy schema');
    expect((await db.query('SELECT * FROM schema_migrations')).rows).toEqual([]);
  });

  it('enforces deferred expense allocation total trigger in PostgreSQL', async () => {
    db = await PgliteDatabase.create();
    await runMigrations(db);

    const userId = '10000000-0000-4000-8000-000000000001';
    const tripId = '20000000-0000-4000-8000-000000000001';
    const memberId = '30000000-0000-4000-8000-000000000001';
    const expenseId = '40000000-0000-4000-8000-000000000001';

    await db.withTransaction(async (tx) => {
      await tx.query("INSERT INTO users (id, display_name) VALUES ($1, 'An')", [userId]);
      await tx.query(
        "INSERT INTO trips (id, name, start_date, end_date, time_zone, owner_member_id) VALUES ($1, 'Test', '2026-12-20', '2026-12-21', 'Asia/Ho_Chi_Minh', $2)",
        [tripId, memberId]
      );
      await tx.query(
        "INSERT INTO trip_members (id, trip_id, user_id, status) VALUES ($1, $2, $3, 'active')",
        [memberId, tripId, userId]
      );
    });

    // Attempting to commit an expense whose allocation sum != amount_vnd must fail
    await expect(
      db.withTransaction(async (tx) => {
        await tx.query(
          `INSERT INTO expenses (id, trip_id, created_by_member_id, payer_member_id, title, amount_vnd, occurred_at)
           VALUES ($1, $2, $3, $3, 'Mismatch', 100000, now())`,
          [expenseId, tripId, memberId]
        );
        await tx.query(
          `INSERT INTO expense_allocations (trip_id, expense_id, member_id, amount_vnd)
           VALUES ($1, $2, $3, 50000)`,
          [tripId, expenseId, memberId]
        );
      })
    ).rejects.toThrow();
  });
});

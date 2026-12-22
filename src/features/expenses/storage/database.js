import * as SQLite from "expo-sqlite";
import {
  SEED_TRIP,
  SEED_MEMBERS,
  SEED_ACTIVITIES,
  SEED_EXPENSES,
} from "./seedData";

const DB_NAME = "travelmate_task5.db";
let dbPromise = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  }
  return dbPromise;
}

export async function initDatabase() {
  const db = await getDb();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS trip_meta (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      trip_code TEXT NOT NULL,
      date_range TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      bank_bin TEXT NOT NULL DEFAULT '',
      bank_short_name TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      account_name TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      day_number INTEGER NOT NULL,
      position INTEGER NOT NULL,
      name TEXT NOT NULL,
      time_label TEXT NOT NULL DEFAULT '',
      location_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'planned',
      version INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      activity_id TEXT,
      activity_name TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      amount_vnd INTEGER NOT NULL,
      payer_member_id TEXT NOT NULL,
      entry_duration_ms INTEGER NOT NULL DEFAULT 0,
      sync_status TEXT NOT NULL DEFAULT 'pending',
      occurred_at TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS live_expense_links (
      expense_id TEXT PRIMARY KEY REFERENCES expenses(id) ON DELETE CASCADE,
      trip_key TEXT NOT NULL,
      stop_id TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_splits (
      expense_id TEXT NOT NULL,
      member_id TEXT NOT NULL,
      amount_vnd INTEGER NOT NULL,
      PRIMARY KEY (expense_id, member_id)
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      mutation_id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      base_version INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      retry_count INTEGER NOT NULL DEFAULT 0,
      next_retry_at_ms INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
  `);

  const tripRow = await db.getFirstAsync("SELECT id FROM trip_meta LIMIT 1");
  if (!tripRow) {
    await seedInitialData(db);
  }

  return db;
}

async function seedInitialData(db) {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT OR REPLACE INTO trip_meta (id, name, trip_code, date_range) VALUES (?, ?, ?, ?)",
      [SEED_TRIP.id, SEED_TRIP.name, SEED_TRIP.tripCode, SEED_TRIP.dateRange],
    );

    for (const m of SEED_MEMBERS) {
      await db.runAsync(
        `INSERT OR REPLACE INTO members
          (id, name, is_active, bank_bin, bank_short_name, account_number, account_name)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          m.id,
          m.name,
          m.isActive ? 1 : 0,
          m.bankBin,
          m.bankShortName,
          m.accountNumber,
          m.accountName,
        ],
      );
    }

    for (const a of SEED_ACTIVITIES) {
      await db.runAsync(
        `INSERT OR REPLACE INTO activities
          (id, trip_id, day_number, position, name, time_label, location_note, status, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          a.id,
          a.tripId,
          a.dayNumber,
          a.position,
          a.name,
          a.timeLabel,
          a.locationNote,
          a.status,
        ],
      );
    }

    for (const e of SEED_EXPENSES) {
      await db.runAsync(
        `INSERT OR REPLACE INTO expenses
          (id, trip_id, activity_id, activity_name, title, amount_vnd, payer_member_id,
           entry_duration_ms, sync_status, occurred_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          e.id,
          e.tripId,
          e.activityId,
          e.activityName,
          e.title,
          e.amountVnd,
          e.payerMemberId,
          e.entryDurationMs,
          e.syncStatus,
          e.occurredAt,
        ],
      );
      for (const s of e.splits) {
        await db.runAsync(
          "INSERT OR REPLACE INTO expense_splits (expense_id, member_id, amount_vnd) VALUES (?, ?, ?)",
          [e.id, s.memberId, s.amountVnd],
        );
      }
    }
  });
}

export async function resetDemoData() {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM expense_splits;
      DELETE FROM expenses;
      DELETE FROM activities;
      DELETE FROM members;
      DELETE FROM sync_queue;
      DELETE FROM trip_meta;
    `);
  });
  await seedInitialData(db);
}

export async function loadAllAppData() {
  const db = await getDb();
  const tripRow = await db.getFirstAsync("SELECT * FROM trip_meta LIMIT 1");
  const memberRows = await db.getAllAsync(
    "SELECT * FROM members ORDER BY id ASC",
  );
  const activityRows = await db.getAllAsync(
    "SELECT * FROM activities ORDER BY day_number ASC, position ASC",
  );
  const expenseRows = await db.getAllAsync(
    "SELECT * FROM expenses WHERE is_deleted = 0 ORDER BY occurred_at DESC",
  );
  const splitRows = await db.getAllAsync("SELECT * FROM expense_splits");
  const queueRows = await db.getAllAsync(
    "SELECT * FROM sync_queue ORDER BY created_at_ms DESC",
  );

  const splitsByExp = new Map();
  for (const s of splitRows) {
    if (!splitsByExp.has(s.expense_id)) splitsByExp.set(s.expense_id, []);
    splitsByExp.get(s.expense_id).push({
      memberId: s.member_id,
      amountVnd: s.amount_vnd,
    });
  }

  return {
    trip: tripRow
      ? {
          id: tripRow.id,
          name: tripRow.name,
          tripCode: tripRow.trip_code,
          dateRange: tripRow.date_range,
        }
      : SEED_TRIP,
    members: memberRows.map((m) => ({
      id: m.id,
      name: m.name,
      isActive: m.is_active === 1,
      bankBin: m.bank_bin,
      bankShortName: m.bank_short_name,
      accountNumber: m.account_number,
      accountName: m.account_name,
    })),
    activities: activityRows.map((a) => ({
      id: a.id,
      tripId: a.trip_id,
      dayNumber: a.day_number,
      position: a.position,
      name: a.name,
      timeLabel: a.time_label,
      locationNote: a.location_note,
      status: a.status,
      version: a.version,
    })),
    expenses: expenseRows.map((e) => ({
      id: e.id,
      tripId: e.trip_id,
      activityId: e.activity_id,
      activityName: e.activity_name,
      title: e.title,
      amountVnd: e.amount_vnd,
      payerMemberId: e.payer_member_id,
      entryDurationMs: e.entry_duration_ms,
      syncStatus: e.sync_status,
      occurredAt: e.occurred_at,
      splits: splitsByExp.get(e.id) || [],
    })),
    queue: queueRows.map(rowToQueueItem),
  };
}

function rowToQueueItem(r) {
  return {
    mutationId: r.mutation_id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    operation: r.operation,
    payload: JSON.parse(r.payload_json || "{}"),
    baseVersion: r.base_version,
    status: r.status,
    retryCount: r.retry_count,
    nextRetryAtMs: r.next_retry_at_ms,
    lastError: r.last_error,
    createdAtMs: r.created_at_ms,
    updatedAtMs: r.updated_at_ms,
  };
}

// Luu khoan chi + phan chia + muc hang doi dong bo trong CUNG 1 transaction SQLite
export async function loadLiveExpenses(tripKey) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT l.stop_id AS stopId, l.trip_key AS tripKey, e.title AS name,
            e.amount_vnd AS amount, e.occurred_at AS createdAt
     FROM live_expense_links l JOIN expenses e ON e.id = l.expense_id
     WHERE l.trip_key = ? AND e.is_deleted = 0 ORDER BY e.occurred_at DESC`,
    [tripKey],
  );
}

export async function saveExpenseWithQueue(expense, splits, queueItem, liveStop) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO expenses
        (id, trip_id, activity_id, activity_name, title, amount_vnd, payer_member_id,
         entry_duration_ms, sync_status, occurred_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0)`,
      [
        expense.id,
        expense.tripId,
        expense.activityId || null,
        expense.activityName || "",
        expense.title,
        expense.amountVnd,
        expense.payerMemberId,
        expense.entryDurationMs || 0,
        expense.occurredAt,
      ],
    );

    for (const s of splits) {
      await db.runAsync(
        "INSERT INTO expense_splits (expense_id, member_id, amount_vnd) VALUES (?, ?, ?)",
        [expense.id, s.memberId, s.amountVnd],
      );
    }

    if (liveStop) {
      await db.runAsync(
        "INSERT INTO live_expense_links (expense_id, trip_key, stop_id) VALUES (?, ?, ?)",
        [expense.id, liveStop.tripKey, liveStop.stopId],
      );
    }
    await upsertQueueRow(db, queueItem);
  });
}

export async function updateActivityStatusWithQueue(
  activityId,
  status,
  queueItem,
) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE activities SET status = ?, version = version + 1 WHERE id = ?",
      [status, activityId],
    );
    await upsertQueueRow(db, queueItem);
  });
}

export async function updateMemberBankInfo(
  memberId,
  { bankBin, bankShortName, accountNumber, accountName },
) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE members
     SET bank_bin = ?, bank_short_name = ?, account_number = ?, account_name = ?
     WHERE id = ?`,
    [bankBin, bankShortName, accountNumber, accountName, memberId],
  );
}

export async function updateExpenseSyncStatus(expenseId, syncStatus) {
  const db = await getDb();
  await db.runAsync("UPDATE expenses SET sync_status = ? WHERE id = ?", [
    syncStatus,
    expenseId,
  ]);
}

async function upsertQueueRow(db, item) {
  await db.runAsync(
    `INSERT OR REPLACE INTO sync_queue
      (mutation_id, entity_type, entity_id, operation, payload_json, base_version,
       status, retry_count, next_retry_at_ms, last_error, created_at_ms, updated_at_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.mutationId,
      item.entityType,
      item.entityId,
      item.operation,
      JSON.stringify(item.payload || {}),
      item.baseVersion ?? null,
      item.status,
      item.retryCount || 0,
      item.nextRetryAtMs || 0,
      item.lastError || null,
      item.createdAtMs,
      item.updatedAtMs,
    ],
  );
}

// Adapter luu tru SQLite de cam thang vao syncQueueCore.js
export function createSqliteSyncStorage() {
  return {
    async list() {
      const db = await getDb();
      const rows = await db.getAllAsync(
        "SELECT * FROM sync_queue ORDER BY created_at_ms ASC",
      );
      return rows.map(rowToQueueItem);
    },
    async getById(mutationId) {
      const db = await getDb();
      const row = await db.getFirstAsync(
        "SELECT * FROM sync_queue WHERE mutation_id = ?",
        [mutationId],
      );
      return row ? rowToQueueItem(row) : null;
    },
    async upsert(item) {
      const db = await getDb();
      await upsertQueueRow(db, item);
    },
  };
}

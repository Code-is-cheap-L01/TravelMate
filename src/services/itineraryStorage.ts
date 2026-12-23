import * as SQLite from "expo-sqlite";
import type {
  GuestSession,
  ItineraryStop,
  Trip,
  TripMember,
} from "../types/itinerary";

const DB_NAME = "travelmate_module1.db";
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initialized = false;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  }
  const db = await dbPromise;
  if (!initialized) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cached_trip_details (
        trip_id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );
    `);
    initialized = true;
  }
  return db;
}

export async function loadGuestSession(): Promise<GuestSession | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM kv_store WHERE key = 'guest_session'",
    );
    if (!row?.value_json) return null;
    return JSON.parse(row.value_json) as GuestSession;
  } catch {
    return null;
  }
}

export async function saveGuestSession(session: GuestSession): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO kv_store (key, value_json, updated_at_ms)
     VALUES ('guest_session', ?, ?)`,
    [JSON.stringify(session), Date.now()],
  );
}

export async function clearGuestSession(): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM kv_store WHERE key = 'guest_session'");
}

export async function loadSelectedTripId(): Promise<string | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM kv_store WHERE key = 'selected_trip_id'",
    );
    if (!row?.value_json) return null;
    return JSON.parse(row.value_json) as string;
  } catch {
    return null;
  }
}

export async function saveSelectedTripId(tripId: string | null): Promise<void> {
  const db = await getDb();
  if (!tripId) {
    await db.runAsync("DELETE FROM kv_store WHERE key = 'selected_trip_id'");
    return;
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO kv_store (key, value_json, updated_at_ms)
     VALUES ('selected_trip_id', ?, ?)`,
    [JSON.stringify(tripId), Date.now()],
  );
}

export async function loadCachedTrips(): Promise<Trip[]> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM kv_store WHERE key = 'trips_list'",
    );
    if (!row?.value_json) return [];
    return JSON.parse(row.value_json) as Trip[];
  } catch {
    return [];
  }
}

export async function saveCachedTrips(trips: Trip[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO kv_store (key, value_json, updated_at_ms)
     VALUES ('trips_list', ?, ?)`,
    [JSON.stringify(trips), Date.now()],
  );
}

export interface CachedTripDetail {
  trip: Trip;
  members: TripMember[];
  stops: ItineraryStop[];
  cachedAtMs: number;
}

export async function loadCachedTripDetail(
  tripId: string,
): Promise<CachedTripDetail | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ payload_json: string }>(
      "SELECT payload_json FROM cached_trip_details WHERE trip_id = ?",
      [tripId],
    );
    if (!row?.payload_json) return null;
    return JSON.parse(row.payload_json) as CachedTripDetail;
  } catch {
    return null;
  }
}

export async function saveCachedTripDetail(
  detail: Omit<CachedTripDetail, "cachedAtMs">,
): Promise<void> {
  const db = await getDb();
  const payload: CachedTripDetail = {
    ...detail,
    cachedAtMs: Date.now(),
  };
  await db.runAsync(
    `INSERT OR REPLACE INTO cached_trip_details (trip_id, payload_json, updated_at_ms)
     VALUES (?, ?, ?)`,
    [detail.trip.id, JSON.stringify(payload), payload.cachedAtMs],
  );
}

export async function deleteCachedTripDetail(tripId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM cached_trip_details WHERE trip_id = ?", [
    tripId,
  ]);
}

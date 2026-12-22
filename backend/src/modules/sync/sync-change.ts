import type { DbClient } from '../../db/types.js';
import { encodeCursor } from '../../utils/cursor.js';

export type SyncEntityType = 'trip' | 'tripMember' | 'itineraryStop' | 'expense';
export type SyncOperation = 'upsert' | 'delete';

export interface RecordedSyncChange {
  cursorId: number;
  cursor: string;
  tripId: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperation;
  version: number;
  updatedAt: string;
}

export async function recordSyncChange(
  client: DbClient,
  input: {
    tripId: string;
    entityType: SyncEntityType;
    entityId: string;
    operation: SyncOperation;
    version: number;
  }
): Promise<RecordedSyncChange> {
  const res = await client.query<{ cursor_id: string | number; changed_at: string | Date }>(
    `INSERT INTO sync_changes (trip_id, entity_type, entity_id, operation, version)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING cursor_id, changed_at`,
    [input.tripId, input.entityType, input.entityId, input.operation, input.version]
  );

  const row = res.rows[0];
  const cursorId = Number(row.cursor_id);
  const updatedAt = new Date(row.changed_at).toISOString();

  return {
    cursorId,
    cursor: encodeCursor({ c: cursorId }),
    tripId: input.tripId,
    entityType: input.entityType,
    entityId: input.entityId,
    operation: input.operation,
    version: input.version,
    updatedAt,
  };
}

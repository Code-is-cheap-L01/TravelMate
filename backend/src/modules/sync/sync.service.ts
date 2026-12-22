import crypto from 'node:crypto';
import type { DbPool } from '../../db/types.js';
import { AppError, validationError, type FieldError } from '../../errors.js';
import { decodeCursor, encodeCursor } from '../../utils/cursor.js';
import { isUuid } from '../../utils/validation.js';
import { mapExpenseRow, type ExpenseDto, type ExpenseRow, type ExpenseService } from '../expense/expense.service.js';
import { mapStopRow, type StopDto, type StopRow, type StopService } from '../stop/stop.service.js';
import {
  mapMemberRow,
  mapTripRow,
  type TripDto,
  type TripMemberDto,
  type TripRow,
  type TripService,
} from '../trip/trip.service.js';

const MAX_SYNC_BATCH = 50;

export interface SyncMutationInput {
  clientMutationId: string;
  entityType: 'trip' | 'itineraryStop' | 'expense';
  entityId: string;
  operation: 'create' | 'update' | 'delete';
  baseVersion: number | null;
  dependsOn?: string[];
  payload?: Record<string, unknown>;
}

export interface SyncMutationResult {
  clientMutationId: string;
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected';
  entityId: string;
  version?: number;
  serverUpdatedAt?: string;
  currentEntity?: {
    id: string;
    version: number;
    updatedAt?: string;
  };
  error?: {
    code: string;
    message: string;
    fields?: Record<string, FieldError>;
  };
}

export class SyncService {
  constructor(
    private readonly db: DbPool,
    private readonly tripService: TripService,
    private readonly stopService: StopService,
    private readonly expenseService: ExpenseService
  ) {}

  async processBatch(
    userId: string,
    body: Record<string, unknown>
  ): Promise<{ results: SyncMutationResult[]; changesCursor: string }> {
    const errors: Record<string, FieldError> = {};
    if (!isUuid(body.deviceId)) {
      errors.deviceId = { code: 'INVALID_UUID', message: 'deviceId phải là UUID hợp lệ.' };
    }
    if (!Array.isArray(body.mutations)) {
      errors.mutations = { code: 'REQUIRED', message: 'mutations phải là mảng.' };
    } else if (body.mutations.length > MAX_SYNC_BATCH) {
      errors.mutations = {
        code: 'BATCH_TOO_LARGE',
        message: `Mỗi batch sync tối đa ${MAX_SYNC_BATCH} mutations.`,
      };
    }

    if (Object.keys(errors).length > 0 || !Array.isArray(body.mutations)) {
      throw validationError(errors);
    }

    const mutations = body.mutations as SyncMutationInput[];
    const results: SyncMutationResult[] = [];
    const batchStatus = new Map<string, SyncMutationResult['status']>();

    for (const raw of mutations) {
      const clientMutationId = isUuid(raw?.clientMutationId)
        ? raw.clientMutationId.toLowerCase()
        : null;
      const entityId = isUuid(raw?.entityId) ? raw.entityId.toLowerCase() : null;

      if (
        !clientMutationId ||
        !entityId ||
        !['trip', 'itineraryStop', 'expense'].includes(String(raw?.entityType)) ||
        !['create', 'update', 'delete'].includes(String(raw?.operation))
      ) {
        results.push({
          clientMutationId: clientMutationId ?? 'invalid',
          status: 'rejected',
          entityId: entityId ?? 'invalid',
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Cấu trúc mutation không hợp lệ.',
          },
        });
        continue;
      }

      // 1. Check idempotency record for (userId, clientMutationId)
      const prevRes = await this.db.query<{
        status: 'applied' | 'conflict' | 'rejected';
        result_json: SyncMutationResult;
      }>(
        `SELECT status, result_json
         FROM sync_mutation_results
         WHERE user_id = $1 AND client_mutation_id = $2
         LIMIT 1`,
        [userId, clientMutationId]
      );

      if (prevRes.rows.length > 0 && prevRes.rows[0].status === 'applied') {
        const duplicateResult: SyncMutationResult = {
          ...prevRes.rows[0].result_json,
          status: 'duplicate',
        };
        results.push(duplicateResult);
        batchStatus.set(clientMutationId, 'duplicate');
        continue;
      }

      // 2. Verify all dependsOn mutations were applied (either earlier in batch or persisted in DB)
      const deps = Array.isArray(raw.dependsOn)
        ? raw.dependsOn.filter((d): d is string => isUuid(d)).map((d) => d.toLowerCase())
        : [];
      let dependencyFailed = false;
      for (const depId of deps) {
        const inBatch = batchStatus.get(depId);
        if (inBatch === 'applied' || inBatch === 'duplicate') {
          continue;
        }
        if (inBatch === 'conflict' || inBatch === 'rejected') {
          dependencyFailed = true;
          break;
        }
        const depRow = await this.db.query<{ status: string }>(
          `SELECT status FROM sync_mutation_results
           WHERE user_id = $1 AND client_mutation_id = $2
           LIMIT 1`,
          [userId, depId]
        );
        if (depRow.rows.length === 0 || depRow.rows[0].status !== 'applied') {
          dependencyFailed = true;
          break;
        }
      }

      if (dependencyFailed) {
        const depRejected: SyncMutationResult = {
          clientMutationId,
          status: 'rejected',
          entityId,
          error: {
            code: 'DEPENDENCY_NOT_APPLIED',
            message: 'Mutation tiên quyết chưa được áp dụng thành công.',
          },
        };
        results.push(depRejected);
        batchStatus.set(clientMutationId, 'rejected');
        continue;
      }

      // 3. Apply mutation independently
      const payload = (raw.payload && typeof raw.payload === 'object' ? raw.payload : {}) as Record<
        string,
        unknown
      >;
      const tripIdForRecord =
        raw.entityType === 'trip'
          ? entityId
          : isUuid(payload.tripId)
            ? payload.tripId.toLowerCase()
            : null;

      try {
        const applied = await this.applySingleMutation(userId, {
          ...raw,
          clientMutationId,
          entityId,
          payload,
        });

        await this.db.query(
          `INSERT INTO sync_mutation_results (
             user_id, client_mutation_id, trip_id, entity_type, entity_id,
             operation, status, result_json
           ) VALUES ($1, $2, $3, $4, $5, $6, 'applied', $7::jsonb)
           ON CONFLICT (user_id, client_mutation_id) DO NOTHING`,
          [
            userId,
            clientMutationId,
            tripIdForRecord,
            raw.entityType,
            entityId,
            raw.operation,
            JSON.stringify(applied),
          ]
        );

        results.push(applied);
        batchStatus.set(clientMutationId, 'applied');
      } catch (err) {
        if (err instanceof AppError && err.code === 'VERSION_CONFLICT') {
          const currentEntity = err.currentEntity
            ? {
                id: String(err.currentEntity.id ?? entityId),
                version: Number(err.currentEntity.version ?? err.currentVersion ?? 0),
                ...(err.currentEntity.updatedAt
                  ? { updatedAt: String(err.currentEntity.updatedAt) }
                  : {}),
              }
            : err.currentVersion !== null
              ? { id: entityId, version: err.currentVersion }
              : undefined;

          const conflictResult: SyncMutationResult = {
            clientMutationId,
            status: 'conflict',
            entityId,
            ...(currentEntity ? { currentEntity } : {}),
            error: {
              code: 'VERSION_CONFLICT',
              message: err.message,
            },
          };
          results.push(conflictResult);
          batchStatus.set(clientMutationId, 'conflict');
        } else if (err instanceof AppError) {
          const rejectedResult: SyncMutationResult = {
            clientMutationId,
            status: 'rejected',
            entityId,
            error: {
              code: err.code,
              message: err.message,
              ...(Object.keys(err.fields).length > 0 ? { fields: err.fields } : {}),
            },
          };
          results.push(rejectedResult);
          batchStatus.set(clientMutationId, 'rejected');
        } else {
          const rejectedResult: SyncMutationResult = {
            clientMutationId,
            status: 'rejected',
            entityId,
            error: {
              code: 'INTERNAL_ERROR',
              message: 'Không thể áp dụng mutation.',
            },
          };
          results.push(rejectedResult);
          batchStatus.set(clientMutationId, 'rejected');
        }
      }
    }

    const latestCursor = await this.getLatestCursorForUser(userId);
    return { results, changesCursor: latestCursor };
  }

  private async applySingleMutation(
    userId: string,
    mutation: SyncMutationInput & { payload: Record<string, unknown> }
  ): Promise<SyncMutationResult> {
    const { clientMutationId, entityType, entityId, operation, baseVersion, payload } = mutation;

    if (operation === 'create' && baseVersion !== null) {
      throw validationError({
        baseVersion: { code: 'MUST_BE_NULL', message: 'Thao tác create phải có baseVersion = null.' },
      });
    }
    if ((operation === 'update' || operation === 'delete') && (!Number.isInteger(baseVersion) || (baseVersion ?? 0) <= 0)) {
      throw validationError({
        baseVersion: { code: 'REQUIRED', message: 'Thao tác update/delete phải có baseVersion dương.' },
      });
    }

    if (entityType === 'trip') {
      if (operation === 'create') {
        const created = await this.tripService.createTrip(userId, { ...payload, id: entityId });
        return {
          clientMutationId,
          status: 'applied',
          entityId: created.id,
          version: created.version,
          serverUpdatedAt: created.updatedAt,
        };
      }
      if (operation === 'update') {
        const updated = await this.tripService.updateTrip(userId, entityId, baseVersion!, payload);
        return {
          clientMutationId,
          status: 'applied',
          entityId: updated.id,
          version: updated.version,
          serverUpdatedAt: updated.updatedAt,
        };
      }
      await this.tripService.archiveTrip(userId, entityId, baseVersion!);
      return {
        clientMutationId,
        status: 'applied',
        entityId,
        version: baseVersion! + 1,
        serverUpdatedAt: new Date().toISOString(),
      };
    }

    const tripId = isUuid(payload.tripId) ? payload.tripId.toLowerCase() : null;
    if (!tripId) {
      throw validationError({
        tripId: { code: 'INVALID_UUID', message: 'payload.tripId là bắt buộc.' },
      });
    }

    const { tripId: _ignoredTripId, ...restPayload } = payload;

    if (entityType === 'itineraryStop') {
      if (operation === 'create') {
        const created = await this.stopService.createStop(userId, tripId, {
          ...restPayload,
          id: entityId,
        });
        return {
          clientMutationId,
          status: 'applied',
          entityId: created.id,
          version: created.version,
          serverUpdatedAt: created.updatedAt,
        };
      }
      if (operation === 'update') {
        const updated = await this.stopService.updateStop(
          userId,
          tripId,
          entityId,
          baseVersion!,
          restPayload
        );
        return {
          clientMutationId,
          status: 'applied',
          entityId: updated.id,
          version: updated.version,
          serverUpdatedAt: updated.updatedAt,
        };
      }
      await this.stopService.deleteStop(userId, tripId, entityId, baseVersion!);
      return {
        clientMutationId,
        status: 'applied',
        entityId,
        version: baseVersion! + 1,
        serverUpdatedAt: new Date().toISOString(),
      };
    }

    // expense
    if (operation === 'create') {
      const created = await this.expenseService.createExpense(userId, tripId, {
        ...restPayload,
        id: entityId,
      });
      return {
        clientMutationId,
        status: 'applied',
        entityId: created.id,
        version: created.version,
        serverUpdatedAt: created.updatedAt,
      };
    }
    if (operation === 'update') {
      const updated = await this.expenseService.updateExpense(
        userId,
        tripId,
        entityId,
        baseVersion!,
        restPayload
      );
      return {
        clientMutationId,
        status: 'applied',
        entityId: updated.id,
        version: updated.version,
        serverUpdatedAt: updated.updatedAt,
      };
    }
    await this.expenseService.deleteExpense(userId, tripId, entityId, baseVersion!);
    return {
      clientMutationId,
      status: 'applied',
      entityId,
      version: baseVersion! + 1,
      serverUpdatedAt: new Date().toISOString(),
    };
  }

  async pullChanges(
    userId: string,
    options: { cursor?: string; limit: number }
  ): Promise<{
    changes: Array<{
      cursor: string;
      entityType: string;
      entityId: string;
      operation: string;
      version: number;
      updatedAt: string;
      entity: unknown | null;
    }>;
    nextCursor: string;
    hasMore: boolean;
  }> {
    let afterCursorId = 0;
    if (options.cursor) {
      const parsed = decodeCursor<{ c?: unknown }>(options.cursor);
      if (typeof parsed.c === 'number' && Number.isInteger(parsed.c) && parsed.c >= 0) {
        afterCursorId = parsed.c;
      }
    }

    const res = await this.db.query<{
      cursor_id: string | number;
      trip_id: string;
      entity_type: 'trip' | 'tripMember' | 'itineraryStop' | 'expense';
      entity_id: string;
      operation: 'upsert' | 'delete';
      version: number;
      changed_at: string | Date;
    }>(
      `SELECT sc.cursor_id, sc.trip_id, sc.entity_type, sc.entity_id,
              sc.operation, sc.version, sc.changed_at
       FROM sync_changes sc
       JOIN trip_members tm ON tm.trip_id = sc.trip_id
       WHERE tm.user_id = $1
         AND tm.status = 'active'
         AND sc.cursor_id > $2
       ORDER BY sc.cursor_id ASC
       LIMIT $3`,
      [userId, afterCursorId, options.limit + 1]
    );

    const hasMore = res.rows.length > options.limit;
    const rows = hasMore ? res.rows.slice(0, options.limit) : res.rows;

    const changes = [];
    let lastCursorId = afterCursorId;

    for (const row of rows) {
      const cid = Number(row.cursor_id);
      lastCursorId = cid;
      let entity: unknown | null = null;
      if (row.operation === 'upsert') {
        entity = await this.loadEntitySnapshot(row.entity_type, row.entity_id);
      }
      changes.push({
        cursor: encodeCursor({ c: cid }),
        entityType: row.entity_type,
        entityId: row.entity_id,
        operation: row.operation,
        version: Number(row.version),
        updatedAt: new Date(row.changed_at).toISOString(),
        entity,
      });
    }

    return {
      changes,
      nextCursor: encodeCursor({ c: lastCursorId }),
      hasMore,
    };
  }

  async getSnapshot(userId: string): Promise<{
    snapshotId: string;
    trips: TripDto[];
    members: TripMemberDto[];
    stops: StopDto[];
    expenses: ExpenseDto[];
    changesCursor: string;
    nextCursor: null;
  }> {
    const tripsRes = await this.db.query<TripRow>(
      `SELECT t.*
       FROM trips t
       JOIN trip_members tm ON tm.trip_id = t.id
       WHERE tm.user_id = $1
         AND tm.status = 'active'
         AND t.archived_at IS NULL
       ORDER BY t.created_at DESC, t.id ASC`,
      [userId]
    );

    const tripIds = tripsRes.rows.map((t) => t.id);
    if (tripIds.length === 0) {
      return {
        snapshotId: crypto.randomUUID(),
        trips: [],
        members: [],
        stops: [],
        expenses: [],
        changesCursor: encodeCursor({ c: 0 }),
        nextCursor: null,
      };
    }

    const [membersRes, stopsRes, expensesRes, cursorRes] = await Promise.all([
      this.db.query<{
        id: string;
        trip_id: string;
        user_id: string;
        display_name: string;
        owner_member_id: string;
        status: 'active' | 'inactive';
        joined_at: string | Date;
        left_at: string | Date | null;
        version: number;
      }>(
        `SELECT tm.id, tm.trip_id, tm.user_id, u.display_name, t.owner_member_id,
                tm.status, tm.joined_at, tm.left_at, tm.version
         FROM trip_members tm
         JOIN users u ON u.id = tm.user_id
         JOIN trips t ON t.id = tm.trip_id
         WHERE tm.trip_id = ANY($1::uuid[])
         ORDER BY tm.joined_at ASC, tm.id ASC`,
        [tripIds]
      ),
      this.db.query<StopRow>(
        `SELECT * FROM itinerary_stops
         WHERE trip_id = ANY($1::uuid[]) AND deleted_at IS NULL
         ORDER BY trip_id ASC, day_number ASC, position ASC`,
        [tripIds]
      ),
      this.db.query<ExpenseRow>(
        `SELECT * FROM expenses
         WHERE trip_id = ANY($1::uuid[]) AND deleted_at IS NULL
         ORDER BY occurred_at DESC, id ASC`,
        [tripIds]
      ),
      this.db.query<{ max_cursor: string | number | null }>(
        `SELECT COALESCE(MAX(cursor_id), 0) AS max_cursor
         FROM sync_changes
         WHERE trip_id = ANY($1::uuid[])`,
        [tripIds]
      ),
    ]);

    const expenseIds = expensesRes.rows.map((e) => e.id);
    const allocMap = new Map<string, Array<{ memberId: string; amountVnd: number }>>();
    if (expenseIds.length > 0) {
      const allocRes = await this.db.query<{
        expense_id: string;
        member_id: string;
        amount_vnd: string | number;
      }>(
        `SELECT expense_id, member_id, amount_vnd
         FROM expense_allocations
         WHERE expense_id = ANY($1::uuid[])
         ORDER BY member_id ASC`,
        [expenseIds]
      );
      for (const row of allocRes.rows) {
        const list = allocMap.get(row.expense_id) ?? [];
        list.push({ memberId: row.member_id, amountVnd: Number(row.amount_vnd) });
        allocMap.set(row.expense_id, list);
      }
    }

    return {
      snapshotId: crypto.randomUUID(),
      trips: tripsRes.rows.map(mapTripRow),
      members: membersRes.rows.map(mapMemberRow),
      stops: stopsRes.rows.map(mapStopRow),
      expenses: expensesRes.rows.map((e) => mapExpenseRow(e, allocMap.get(e.id) ?? [])),
      changesCursor: encodeCursor({ c: Number(cursorRes.rows[0]?.max_cursor ?? 0) }),
      nextCursor: null,
    };
  }

  private async getLatestCursorForUser(userId: string): Promise<string> {
    const res = await this.db.query<{ max_cursor: string | number | null }>(
      `SELECT COALESCE(MAX(sc.cursor_id), 0) AS max_cursor
       FROM sync_changes sc
       JOIN trip_members tm ON tm.trip_id = sc.trip_id
       WHERE tm.user_id = $1 AND tm.status = 'active'`,
      [userId]
    );
    return encodeCursor({ c: Number(res.rows[0]?.max_cursor ?? 0) });
  }

  private async loadEntitySnapshot(
    entityType: 'trip' | 'tripMember' | 'itineraryStop' | 'expense',
    entityId: string
  ): Promise<unknown | null> {
    if (entityType === 'trip') {
      const res = await this.db.query<TripRow>('SELECT * FROM trips WHERE id = $1', [entityId]);
      return res.rows[0] ? mapTripRow(res.rows[0]) : null;
    }
    if (entityType === 'tripMember') {
      const res = await this.db.query<{
        id: string;
        trip_id: string;
        user_id: string;
        display_name: string;
        owner_member_id: string;
        status: 'active' | 'inactive';
        joined_at: string | Date;
        left_at: string | Date | null;
        version: number;
      }>(
        `SELECT tm.id, tm.trip_id, tm.user_id, u.display_name, t.owner_member_id,
                tm.status, tm.joined_at, tm.left_at, tm.version
         FROM trip_members tm
         JOIN users u ON u.id = tm.user_id
         JOIN trips t ON t.id = tm.trip_id
         WHERE tm.id = $1`,
        [entityId]
      );
      return res.rows[0] ? mapMemberRow(res.rows[0]) : null;
    }
    if (entityType === 'itineraryStop') {
      const res = await this.db.query<StopRow>('SELECT * FROM itinerary_stops WHERE id = $1', [
        entityId,
      ]);
      return res.rows[0] ? mapStopRow(res.rows[0]) : null;
    }
    const res = await this.db.query<ExpenseRow>('SELECT * FROM expenses WHERE id = $1', [entityId]);
    if (!res.rows[0]) return null;
    const allocs = await this.db.query<{ member_id: string; amount_vnd: string | number }>(
      'SELECT member_id, amount_vnd FROM expense_allocations WHERE expense_id = $1 ORDER BY member_id ASC',
      [entityId]
    );
    return mapExpenseRow(
      res.rows[0],
      allocs.rows.map((a) => ({ memberId: a.member_id, amountVnd: Number(a.amount_vnd) }))
    );
  }
}

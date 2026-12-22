import type { DbClient, DbPool } from '../../db/types.js';
import {
  conflict,
  forbidden,
  notFound,
  validationError,
  type FieldError,
} from '../../errors.js';
import { decodeCursor, encodeCursor } from '../../utils/cursor.js';
import {
  computeEqualVndSplit,
  computeTripSettlement,
  type AllocationEntry,
  type MemberBalance,
  type SuggestedTransfer,
} from '../../utils/settlement.js';
import {
  assertAllowedFields,
  isUuid,
  isValidIsoDateTime,
  validateTrimmedString,
} from '../../utils/validation.js';
import type { RealtimeHub } from '../realtime/realtime.service.js';
import { recordSyncChange } from '../sync/sync-change.js';
import type { TripService } from '../trip/trip.service.js';

export interface ExpenseDto {
  id: string;
  tripId: string;
  stopId: string | null;
  title: string;
  amountVnd: number;
  payerMemberId: string;
  createdByMemberId: string;
  allocations: AllocationEntry[];
  occurredAt: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementDto {
  tripId: string;
  currency: 'VND';
  balances: MemberBalance[];
  transfers: SuggestedTransfer[];
  calculatedAt: string;
}

export interface ExpenseRow {
  id: string;
  trip_id: string;
  stop_id: string | null;
  created_by_member_id: string;
  payer_member_id: string;
  title: string;
  amount_vnd: string | number;
  occurred_at: string | Date;
  version: number;
  created_at: string | Date;
  updated_at: string | Date;
  deleted_at: string | Date | null;
}

interface AllocationRow {
  expense_id: string;
  member_id: string;
  amount_vnd: string | number;
}

export function mapExpenseRow(row: ExpenseRow, allocations: AllocationEntry[]): ExpenseDto {
  return {
    id: row.id,
    tripId: row.trip_id,
    stopId: row.stop_id,
    title: row.title,
    amountVnd: Number(row.amount_vnd),
    payerMemberId: row.payer_member_id,
    createdByMemberId: row.created_by_member_id,
    allocations,
    occurredAt: new Date(row.occurred_at).toISOString(),
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export class ExpenseService {
  constructor(
    private readonly db: DbPool,
    private readonly tripService: TripService,
    private readonly realtime: RealtimeHub
  ) {}

  private async fetchAllocationsMap(
    client: DbClient,
    expenseIds: string[]
  ): Promise<Map<string, AllocationEntry[]>> {
    const map = new Map<string, AllocationEntry[]>();
    if (expenseIds.length === 0) return map;

    const res = await client.query<AllocationRow>(
      `SELECT expense_id, member_id, amount_vnd
       FROM expense_allocations
       WHERE expense_id = ANY($1::uuid[])
       ORDER BY member_id ASC`,
      [expenseIds]
    );

    for (const row of res.rows) {
      const list = map.get(row.expense_id) ?? [];
      list.push({ memberId: row.member_id, amountVnd: Number(row.amount_vnd) });
      map.set(row.expense_id, list);
    }
    return map;
  }

  async listExpenses(
    userId: string,
    tripId: string,
    options: { limit: number; cursor?: string }
  ): Promise<{ items: ExpenseDto[]; nextCursor: string | null }> {
    await this.tripService.requireActiveMember(this.db, tripId, userId);

    let offset = 0;
    if (options.cursor) {
      const parsed = decodeCursor<{ offset?: unknown }>(options.cursor);
      if (typeof parsed.offset === 'number' && Number.isInteger(parsed.offset) && parsed.offset >= 0) {
        offset = parsed.offset;
      }
    }

    const res = await this.db.query<ExpenseRow>(
      `SELECT * FROM expenses
       WHERE trip_id = $1 AND deleted_at IS NULL
       ORDER BY occurred_at DESC, id ASC
       LIMIT $2 OFFSET $3`,
      [tripId, options.limit + 1, offset]
    );

    const hasMore = res.rows.length > options.limit;
    const rows = hasMore ? res.rows.slice(0, options.limit) : res.rows;
    const allocMap = await this.fetchAllocationsMap(
      this.db,
      rows.map((r) => r.id)
    );

    return {
      items: rows.map((r) => mapExpenseRow(r, allocMap.get(r.id) ?? [])),
      nextCursor: hasMore ? encodeCursor({ offset: offset + rows.length }) : null,
    };
  }

  async getExpense(userId: string, tripId: string, expenseId: string): Promise<ExpenseDto> {
    await this.tripService.requireActiveMember(this.db, tripId, userId);

    const res = await this.db.query<ExpenseRow>(
      `SELECT * FROM expenses
       WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [expenseId, tripId]
    );

    if (res.rows.length === 0) {
      throw notFound('NOT_FOUND', 'Không tìm thấy khoản chi.');
    }

    const allocMap = await this.fetchAllocationsMap(this.db, [expenseId]);
    return mapExpenseRow(res.rows[0], allocMap.get(expenseId) ?? []);
  }

  async createExpense(
    userId: string,
    tripId: string,
    body: Record<string, unknown>
  ): Promise<ExpenseDto> {
    const { expense, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.tripService.requireActiveMember(client, tripId, userId);
      const errors: Record<string, FieldError> = {};

      const expenseId = isUuid(body.id) ? body.id.toLowerCase() : null;
      if (!expenseId) {
        errors.id = { code: 'INVALID_UUID', message: 'id phải là UUID hợp lệ.' };
      }

      let stopId: string | null = null;
      if (body.stopId !== undefined && body.stopId !== null) {
        if (!isUuid(body.stopId)) {
          errors.stopId = { code: 'INVALID_UUID', message: 'stopId phải là UUID hợp lệ.' };
        } else {
          stopId = body.stopId.toLowerCase();
        }
      }

      const title = validateTrimmedString(body.title, 'title', 1, 120, errors);

      const amountVnd =
        typeof body.amountVnd === 'number' &&
        Number.isSafeInteger(body.amountVnd) &&
        body.amountVnd > 0
          ? body.amountVnd
          : null;
      if (amountVnd === null) {
        errors.amountVnd = {
          code: 'MUST_BE_POSITIVE',
          message: 'Số tiền phải là số nguyên VND dương.',
        };
      }

      const payerMemberId = isUuid(body.payerMemberId) ? body.payerMemberId.toLowerCase() : null;
      if (!payerMemberId) {
        errors.payerMemberId = {
          code: 'INVALID_UUID',
          message: 'payerMemberId phải là UUID hợp lệ.',
        };
      }

      let occurredAt = new Date().toISOString();
      if (body.occurredAt !== undefined && body.occurredAt !== null) {
        if (!isValidIsoDateTime(body.occurredAt)) {
          errors.occurredAt = {
            code: 'INVALID_DATETIME',
            message: 'occurredAt phải là thời gian ISO 8601 hợp lệ.',
          };
        } else {
          occurredAt = new Date(body.occurredAt).toISOString();
        }
      }

      const splitRaw = body.split as Record<string, unknown> | undefined;
      let splitMemberIds: string[] = [];
      if (!splitRaw || typeof splitRaw !== 'object' || Array.isArray(splitRaw)) {
        errors.split = { code: 'REQUIRED', message: 'split là bắt buộc.' };
      } else {
        if (splitRaw.mode !== 'equal') {
          errors['split.mode'] = {
            code: 'UNSUPPORTED_SPLIT_MODE',
            message: 'MVP chỉ hỗ trợ chế độ chia đều (equal).',
          };
        }
        if (!Array.isArray(splitRaw.memberIds) || splitRaw.memberIds.length === 0) {
          errors['split.memberIds'] = {
            code: 'EMPTY_SPLIT_MEMBERS',
            message: 'Danh sách thành viên chia tiền không được rỗng.',
          };
        } else {
          const seen = new Set<string>();
          for (const rawId of splitRaw.memberIds) {
            if (!isUuid(rawId)) {
              errors['split.memberIds'] = {
                code: 'INVALID_UUID',
                message: 'memberIds phải gồm các UUID hợp lệ.',
              };
              break;
            }
            const lower = rawId.toLowerCase();
            if (seen.has(lower)) {
              errors['split.memberIds'] = {
                code: 'DUPLICATE_MEMBER',
                message: 'Danh sách thành viên chia tiền không được trùng lặp.',
              };
              break;
            }
            seen.add(lower);
            splitMemberIds.push(lower);
          }
        }
      }

      if (
        Object.keys(errors).length > 0 ||
        !expenseId ||
        !title ||
        amountVnd === null ||
        !payerMemberId
      ) {
        throw validationError(errors);
      }

      // Check existing UUID collision
      const existing = await client.query<{ id: string }>('SELECT id FROM expenses WHERE id = $1', [
        expenseId,
      ]);
      if (existing.rows.length > 0) {
        throw conflict('ID_ALREADY_EXISTS', 'UUID khoản chi đã tồn tại.');
      }

      // Validate stop belongs to the same trip if provided
      if (stopId) {
        const stopCheck = await client.query<{ id: string }>(
          `SELECT id FROM itinerary_stops
           WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
           LIMIT 1`,
          [stopId, tripId]
        );
        if (stopCheck.rows.length === 0) {
          throw validationError({
            stopId: {
              code: 'STOP_NOT_FOUND',
              message: 'Điểm dừng không tồn tại hoặc không thuộc chuyến đi này.',
            },
          });
        }
      }

      // Validate payer and all split members are active members of this trip
      const requiredMemberIds = [...new Set([payerMemberId, ...splitMemberIds])];
      const memberRes = await client.query<{ id: string; status: string }>(
        `SELECT id, status
         FROM trip_members
         WHERE trip_id = $1 AND id = ANY($2::uuid[])`,
        [tripId, requiredMemberIds]
      );

      const activeSet = new Set(
        memberRes.rows.filter((r) => r.status === 'active').map((r) => r.id)
      );

      if (!activeSet.has(payerMemberId)) {
        errors.payerMemberId = {
          code: 'INVALID_MEMBER',
          message: 'Người thanh toán phải là thành viên đang hoạt động trong chuyến đi.',
        };
      }
      if (splitMemberIds.some((id) => !activeSet.has(id))) {
        errors['split.memberIds'] = {
          code: 'INVALID_MEMBER',
          message: 'Tất cả người tham gia chia tiền phải là thành viên đang hoạt động trong chuyến đi.',
        };
      }
      if (Object.keys(errors).length > 0) {
        throw validationError(errors);
      }

      const allocations = computeEqualVndSplit(amountVnd, splitMemberIds);

      const inserted = await client.query<ExpenseRow>(
        `INSERT INTO expenses (
           id, trip_id, stop_id, created_by_member_id, payer_member_id,
           title, amount_vnd, occurred_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [expenseId, tripId, stopId, ctx.memberId, payerMemberId, title, amountVnd, occurredAt]
      );

      for (const alloc of allocations) {
        await client.query(
          `INSERT INTO expense_allocations (trip_id, expense_id, member_id, amount_vnd)
           VALUES ($1, $2, $3, $4)`,
          [tripId, expenseId, alloc.memberId, alloc.amountVnd]
        );
      }

      const row = inserted.rows[0];
      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'expense',
        entityId: row.id,
        operation: 'upsert',
        version: Number(row.version),
      });

      return { expense: mapExpenseRow(row, allocations), change };
    });

    this.realtime.publishChange(change);
    return expense;
  }

  async updateExpense(
    userId: string,
    tripId: string,
    expenseId: string,
    expectedVersion: number,
    body: Record<string, unknown>
  ): Promise<ExpenseDto> {
    assertAllowedFields(body, ['title', 'amountVnd']);

    const { expense, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.tripService.requireActiveMember(client, tripId, userId);

      const currentRes = await client.query<ExpenseRow>(
        `SELECT * FROM expenses
         WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [expenseId, tripId]
      );

      if (currentRes.rows.length === 0) {
        throw notFound('NOT_FOUND', 'Không tìm thấy khoản chi.');
      }

      const current = currentRes.rows[0];
      if (current.created_by_member_id !== ctx.memberId) {
        throw forbidden('Chỉ người tạo khoản chi mới có quyền chỉnh sửa.');
      }

      const currentVersion = Number(current.version);
      const currentAllocMap = await this.fetchAllocationsMap(client, [expenseId]);
      const currentAllocs = currentAllocMap.get(expenseId) ?? [];

      if (currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Khoản chi đã được cập nhật trên thiết bị khác.', {
          currentVersion,
          currentEntity: mapExpenseRow(current, currentAllocs) as unknown as Record<string, unknown>,
        });
      }

      const errors: Record<string, FieldError> = {};
      const nextTitle =
        body.title !== undefined
          ? validateTrimmedString(body.title, 'title', 1, 120, errors)
          : current.title;

      let nextAmount = Number(current.amount_vnd);
      if (body.amountVnd !== undefined) {
        if (
          typeof body.amountVnd !== 'number' ||
          !Number.isSafeInteger(body.amountVnd) ||
          body.amountVnd <= 0
        ) {
          errors.amountVnd = {
            code: 'MUST_BE_POSITIVE',
            message: 'Số tiền phải là số nguyên VND dương.',
          };
        } else {
          nextAmount = body.amountVnd;
        }
      }

      if (Object.keys(errors).length > 0 || !nextTitle) {
        throw validationError(errors);
      }

      const existingMemberIds = currentAllocs.map((a) => a.memberId);
      const nextAllocations = computeEqualVndSplit(nextAmount, existingMemberIds);

      const updated = await client.query<ExpenseRow>(
        `UPDATE expenses
         SET title = $1, amount_vnd = $2, version = version + 1, updated_at = now()
         WHERE id = $3 AND trip_id = $4 AND version = $5 AND deleted_at IS NULL
         RETURNING *`,
        [nextTitle, nextAmount, expenseId, tripId, expectedVersion]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Khoản chi đã được cập nhật trên thiết bị khác.');
      }

      for (const alloc of nextAllocations) {
        await client.query(
          `UPDATE expense_allocations
           SET amount_vnd = $1
           WHERE expense_id = $2 AND member_id = $3`,
          [alloc.amountVnd, expenseId, alloc.memberId]
        );
      }

      const row = updated.rows[0];
      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'expense',
        entityId: row.id,
        operation: 'upsert',
        version: Number(row.version),
      });

      return { expense: mapExpenseRow(row, nextAllocations), change };
    });

    this.realtime.publishChange(change);
    return expense;
  }

  async deleteExpense(
    userId: string,
    tripId: string,
    expenseId: string,
    expectedVersion: number
  ): Promise<void> {
    const { change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.tripService.requireActiveMember(client, tripId, userId);

      const currentRes = await client.query<ExpenseRow>(
        `SELECT * FROM expenses
         WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [expenseId, tripId]
      );

      if (currentRes.rows.length === 0) {
        throw notFound('NOT_FOUND', 'Không tìm thấy khoản chi.');
      }

      const current = currentRes.rows[0];
      if (current.created_by_member_id !== ctx.memberId) {
        throw forbidden('Chỉ người tạo khoản chi mới có quyền xóa.');
      }

      const currentVersion = Number(current.version);
      if (currentVersion !== expectedVersion) {
        const currentAllocMap = await this.fetchAllocationsMap(client, [expenseId]);
        throw conflict('VERSION_CONFLICT', 'Khoản chi đã được cập nhật trên thiết bị khác.', {
          currentVersion,
          currentEntity: mapExpenseRow(
            current,
            currentAllocMap.get(expenseId) ?? []
          ) as unknown as Record<string, unknown>,
        });
      }

      const updated = await client.query<{ version: number }>(
        `UPDATE expenses
         SET deleted_at = now(), version = version + 1, updated_at = now()
         WHERE id = $1 AND trip_id = $2 AND version = $3 AND deleted_at IS NULL
         RETURNING version`,
        [expenseId, tripId, expectedVersion]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Khoản chi đã được cập nhật trên thiết bị khác.');
      }

      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'expense',
        entityId: expenseId,
        operation: 'delete',
        version: Number(updated.rows[0].version),
      });

      return { change };
    });

    this.realtime.publishChange(change);
  }

  async getSettlement(userId: string, tripId: string): Promise<SettlementDto> {
    const ctx = await this.tripService.requireActiveMember(this.db, tripId, userId);

    // Include both active and inactive members so leaving a trip never erases historical debts
    const membersRes = await this.db.query<{ id: string }>(
      'SELECT id FROM trip_members WHERE trip_id = $1 ORDER BY id ASC',
      [tripId]
    );
    const expensesRes = await this.db.query<ExpenseRow>(
      'SELECT * FROM expenses WHERE trip_id = $1 AND deleted_at IS NULL',
      [tripId]
    );
    const allocMap = await this.fetchAllocationsMap(
      this.db,
      expensesRes.rows.map((r) => r.id)
    );

    const { balances, transfers } = computeTripSettlement(
      ctx.trip.name,
      membersRes.rows.map((m) => m.id),
      expensesRes.rows.map((e) => ({
        payerMemberId: e.payer_member_id,
        amountVnd: Number(e.amount_vnd),
        allocations: allocMap.get(e.id) ?? [],
      }))
    );

    return {
      tripId,
      currency: 'VND',
      balances,
      transfers,
      calculatedAt: new Date().toISOString(),
    };
  }
}

import type { DbPool } from '../../db/types.js';
import {
  conflict,
  notFound,
  validationError,
  type FieldError,
} from '../../errors.js';
import { decodeCursor, encodeCursor } from '../../utils/cursor.js';
import {
  assertAllowedFields,
  calcTripDayCount,
  formatDateInTimeZone,
  isUuid,
  isValidIsoDateTime,
  validateTrimmedString,
} from '../../utils/validation.js';
import type { RealtimeHub } from '../realtime/realtime.service.js';
import { recordSyncChange, type RecordedSyncChange } from '../sync/sync-change.js';
import { formatIsoDateOnly, type TripService } from '../trip/trip.service.js';

const VALID_STOP_STATUSES = ['planned', 'in_progress', 'completed', 'skipped'] as const;
export type StopStatus = (typeof VALID_STOP_STATUSES)[number];

export interface StopLocation {
  latitude: number;
  longitude: number;
}

export interface StopDto {
  id: string;
  tripId: string;
  day: number;
  position: number;
  name: string;
  note: string;
  scheduledAt: string | null;
  location: StopLocation | null;
  status: StopStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface StopRow {
  id: string;
  trip_id: string;
  created_by_member_id: string;
  day_number: number;
  position: number;
  name: string;
  note: string;
  scheduled_at: string | Date | null;
  latitude: string | number | null;
  longitude: string | number | null;
  status: StopStatus;
  version: number;
  created_at: string | Date;
  updated_at: string | Date;
  deleted_at: string | Date | null;
}

export function mapStopRow(row: StopRow): StopDto {
  const hasLoc = row.latitude !== null && row.longitude !== null;
  return {
    id: row.id,
    tripId: row.trip_id,
    day: Number(row.day_number),
    position: Number(row.position),
    name: row.name,
    note: row.note,
    scheduledAt: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null,
    location: hasLoc
      ? { latitude: Number(row.latitude), longitude: Number(row.longitude) }
      : null,
    status: row.status,
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function validateLocation(
  raw: unknown,
  errors: Record<string, FieldError>
): StopLocation | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    errors.location = { code: 'INVALID_LOCATION', message: 'location phải là object hoặc null.' };
    return null;
  }
  const loc = raw as Record<string, unknown>;
  const lat = loc.latitude;
  const lng = loc.longitude;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    errors.location = {
      code: 'INVALID_COORDINATES',
      message: 'Tọa độ phải có latitude trong [-90, 90] và longitude trong [-180, 180].',
    };
    return null;
  }
  return { latitude: lat, longitude: lng };
}

export class StopService {
  constructor(
    private readonly db: DbPool,
    private readonly tripService: TripService,
    private readonly realtime: RealtimeHub
  ) {}

  async listStops(
    userId: string,
    tripId: string,
    options: { day?: number; limit: number; cursor?: string }
  ): Promise<{ items: StopDto[]; nextCursor: string | null }> {
    await this.tripService.requireActiveMember(this.db, tripId, userId);

    let offset = 0;
    if (options.cursor) {
      const parsed = decodeCursor<{ offset?: unknown }>(options.cursor);
      if (typeof parsed.offset === 'number' && Number.isInteger(parsed.offset) && parsed.offset >= 0) {
        offset = parsed.offset;
      }
    }

    const params: unknown[] = [tripId];
    let dayClause = '';
    if (options.day !== undefined) {
      params.push(options.day);
      dayClause = `AND day_number = $${params.length}`;
    }
    params.push(options.limit + 1, offset);

    const res = await this.db.query<StopRow>(
      `SELECT *
       FROM itinerary_stops
       WHERE trip_id = $1
         AND deleted_at IS NULL
         ${dayClause}
       ORDER BY day_number ASC, position ASC, id ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const hasMore = res.rows.length > options.limit;
    const rows = hasMore ? res.rows.slice(0, options.limit) : res.rows;

    return {
      items: rows.map(mapStopRow),
      nextCursor: hasMore ? encodeCursor({ offset: offset + rows.length }) : null,
    };
  }

  async getStop(userId: string, tripId: string, stopId: string): Promise<StopDto> {
    await this.tripService.requireActiveMember(this.db, tripId, userId);

    const res = await this.db.query<StopRow>(
      `SELECT * FROM itinerary_stops
       WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [stopId, tripId]
    );

    if (res.rows.length === 0) {
      throw notFound('NOT_FOUND', 'Không tìm thấy điểm dừng.');
    }

    return mapStopRow(res.rows[0]);
  }

  async createStop(
    userId: string,
    tripId: string,
    body: Record<string, unknown>
  ): Promise<StopDto> {
    const { stop, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.tripService.requireActiveMember(client, tripId, userId);
      const startDate = formatIsoDateOnly(ctx.trip.start_date);
      const endDate = formatIsoDateOnly(ctx.trip.end_date);
      const maxDays = calcTripDayCount(startDate, endDate);

      const errors: Record<string, FieldError> = {};
      const stopId = isUuid(body.id) ? body.id.toLowerCase() : null;
      if (!stopId) {
        errors.id = { code: 'INVALID_UUID', message: 'id phải là UUID hợp lệ.' };
      }

      const day =
        typeof body.day === 'number' && Number.isInteger(body.day) && body.day >= 1 && body.day <= maxDays
          ? body.day
          : null;
      if (day === null) {
        errors.day = {
          code: 'INVALID_DAY',
          message: `day phải là số nguyên từ 1 đến ${maxDays}.`,
        };
      }

      const name = validateTrimmedString(body.name, 'name', 1, 120, errors);

      let note = '';
      if (body.note !== undefined && body.note !== null) {
        if (typeof body.note !== 'string' || body.note.length > 2000) {
          errors.note = { code: 'INVALID_LENGTH', message: 'note tối đa 2.000 ký tự.' };
        } else {
          note = body.note;
        }
      }

      let scheduledAt: string | null = null;
      if (body.scheduledAt !== undefined && body.scheduledAt !== null) {
        if (!isValidIsoDateTime(body.scheduledAt)) {
          errors.scheduledAt = {
            code: 'INVALID_DATETIME',
            message: 'scheduledAt phải là thời gian ISO 8601 hợp lệ.',
          };
        } else {
          const localDate = formatDateInTimeZone(body.scheduledAt, ctx.trip.time_zone);
          if (localDate < startDate || localDate > endDate) {
            errors.scheduledAt = {
              code: 'OUT_OF_TRIP_RANGE',
              message: 'scheduledAt phải nằm trong khoảng ngày của chuyến đi.',
            };
          } else {
            scheduledAt = new Date(body.scheduledAt).toISOString();
          }
        }
      }

      const location = validateLocation(body.location, errors);

      let status: StopStatus = 'planned';
      if (body.status !== undefined) {
        if (
          typeof body.status !== 'string' ||
          !(VALID_STOP_STATUSES as readonly string[]).includes(body.status)
        ) {
          errors.status = {
            code: 'INVALID_STATUS',
            message: 'status phải là planned, in_progress, completed hoặc skipped.',
          };
        } else {
          status = body.status as StopStatus;
        }
      }

      if (Object.keys(errors).length > 0 || !stopId || day === null || !name) {
        throw validationError(errors);
      }

      const existing = await client.query<{ id: string }>(
        'SELECT id FROM itinerary_stops WHERE id = $1',
        [stopId]
      );
      if (existing.rows.length > 0) {
        throw conflict('ID_ALREADY_EXISTS', 'UUID điểm dừng đã tồn tại.');
      }

      const posRes = await client.query<{ next_pos: string | number }>(
        `SELECT COALESCE(MAX(position) + 1, 0) AS next_pos
         FROM itinerary_stops
         WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL`,
        [tripId, day]
      );
      const position = Number(posRes.rows[0].next_pos);

      const inserted = await client.query<StopRow>(
        `INSERT INTO itinerary_stops (
           id, trip_id, created_by_member_id, day_number, position,
           name, note, scheduled_at, latitude, longitude, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          stopId,
          tripId,
          ctx.memberId,
          day,
          position,
          name,
          note,
          scheduledAt,
          location ? location.latitude : null,
          location ? location.longitude : null,
          status,
        ]
      );

      const row = inserted.rows[0];
      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'itineraryStop',
        entityId: row.id,
        operation: 'upsert',
        version: Number(row.version),
      });

      return { stop: mapStopRow(row), change };
    });

    this.realtime.publishChange(change);
    return stop;
  }

  async updateStop(
    userId: string,
    tripId: string,
    stopId: string,
    expectedVersion: number,
    body: Record<string, unknown>
  ): Promise<StopDto> {
    assertAllowedFields(body, ['name', 'note', 'day', 'scheduledAt', 'location', 'status']);

    const { stop, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.tripService.requireActiveMember(client, tripId, userId);

      const currentRes = await client.query<StopRow>(
        `SELECT * FROM itinerary_stops
         WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [stopId, tripId]
      );

      if (currentRes.rows.length === 0) {
        throw notFound('NOT_FOUND', 'Không tìm thấy điểm dừng.');
      }

      const current = currentRes.rows[0];
      const currentVersion = Number(current.version);
      if (currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Điểm dừng đã được cập nhật trên thiết bị khác.', {
          currentVersion,
          currentEntity: mapStopRow(current) as unknown as Record<string, unknown>,
        });
      }

      const startDate = formatIsoDateOnly(ctx.trip.start_date);
      const endDate = formatIsoDateOnly(ctx.trip.end_date);
      const maxDays = calcTripDayCount(startDate, endDate);
      const errors: Record<string, FieldError> = {};

      const nextName =
        body.name !== undefined
          ? validateTrimmedString(body.name, 'name', 1, 120, errors)
          : current.name;

      let nextNote = current.note;
      if (body.note !== undefined) {
        if (typeof body.note !== 'string' || body.note.length > 2000) {
          errors.note = { code: 'INVALID_LENGTH', message: 'note tối đa 2.000 ký tự.' };
        } else {
          nextNote = body.note;
        }
      }

      let nextDay = Number(current.day_number);
      if (body.day !== undefined) {
        if (
          typeof body.day !== 'number' ||
          !Number.isInteger(body.day) ||
          body.day < 1 ||
          body.day > maxDays
        ) {
          errors.day = {
            code: 'INVALID_DAY',
            message: `day phải là số nguyên từ 1 đến ${maxDays}.`,
          };
        } else {
          nextDay = body.day;
        }
      }

      let nextScheduledAt: string | null = current.scheduled_at
        ? new Date(current.scheduled_at).toISOString()
        : null;
      if (body.scheduledAt !== undefined) {
        if (body.scheduledAt === null) {
          nextScheduledAt = null;
        } else if (!isValidIsoDateTime(body.scheduledAt)) {
          errors.scheduledAt = {
            code: 'INVALID_DATETIME',
            message: 'scheduledAt phải là thời gian ISO 8601 hợp lệ.',
          };
        } else {
          const localDate = formatDateInTimeZone(body.scheduledAt, ctx.trip.time_zone);
          if (localDate < startDate || localDate > endDate) {
            errors.scheduledAt = {
              code: 'OUT_OF_TRIP_RANGE',
              message: 'scheduledAt phải nằm trong khoảng ngày của chuyến đi.',
            };
          } else {
            nextScheduledAt = new Date(body.scheduledAt).toISOString();
          }
        }
      }

      let nextLat = current.latitude !== null ? Number(current.latitude) : null;
      let nextLng = current.longitude !== null ? Number(current.longitude) : null;
      if (body.location !== undefined) {
        const loc = validateLocation(body.location, errors);
        nextLat = loc ? loc.latitude : null;
        nextLng = loc ? loc.longitude : null;
      }

      let nextStatus: StopStatus = current.status;
      if (body.status !== undefined) {
        if (
          typeof body.status !== 'string' ||
          !(VALID_STOP_STATUSES as readonly string[]).includes(body.status)
        ) {
          errors.status = {
            code: 'INVALID_STATUS',
            message: 'status phải là planned, in_progress, completed hoặc skipped.',
          };
        } else {
          nextStatus = body.status as StopStatus;
        }
      }

      if (Object.keys(errors).length > 0 || !nextName) {
        throw validationError(errors);
      }

      let nextPosition = Number(current.position);
      if (nextDay !== Number(current.day_number)) {
        const posRes = await client.query<{ next_pos: string | number }>(
          `SELECT COALESCE(MAX(position) + 1, 0) AS next_pos
           FROM itinerary_stops
           WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL`,
          [tripId, nextDay]
        );
        nextPosition = Number(posRes.rows[0].next_pos);
      }

      const updated = await client.query<StopRow>(
        `UPDATE itinerary_stops
         SET name = $1, note = $2, day_number = $3, position = $4,
             scheduled_at = $5, latitude = $6, longitude = $7, status = $8,
             version = version + 1, updated_at = now()
         WHERE id = $9 AND trip_id = $10 AND version = $11 AND deleted_at IS NULL
         RETURNING *`,
        [
          nextName,
          nextNote,
          nextDay,
          nextPosition,
          nextScheduledAt,
          nextLat,
          nextLng,
          nextStatus,
          stopId,
          tripId,
          expectedVersion,
        ]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Điểm dừng đã được cập nhật trên thiết bị khác.');
      }

      const row = updated.rows[0];
      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'itineraryStop',
        entityId: row.id,
        operation: 'upsert',
        version: Number(row.version),
      });

      return { stop: mapStopRow(row), change };
    });

    this.realtime.publishChange(change);
    return stop;
  }

  async deleteStop(
    userId: string,
    tripId: string,
    stopId: string,
    expectedVersion: number
  ): Promise<void> {
    const { change } = await this.db.withTransaction(async (client) => {
      await this.tripService.requireActiveMember(client, tripId, userId);

      const currentRes = await client.query<StopRow>(
        `SELECT * FROM itinerary_stops
         WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [stopId, tripId]
      );

      if (currentRes.rows.length === 0) {
        throw notFound('NOT_FOUND', 'Không tìm thấy điểm dừng.');
      }

      const current = currentRes.rows[0];
      const currentVersion = Number(current.version);
      if (currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Điểm dừng đã được cập nhật trên thiết bị khác.', {
          currentVersion,
          currentEntity: mapStopRow(current) as unknown as Record<string, unknown>,
        });
      }

      const updated = await client.query<{ version: number }>(
        `UPDATE itinerary_stops
         SET deleted_at = now(), version = version + 1, updated_at = now()
         WHERE id = $1 AND trip_id = $2 AND version = $3 AND deleted_at IS NULL
         RETURNING version`,
        [stopId, tripId, expectedVersion]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Điểm dừng đã được cập nhật trên thiết bị khác.');
      }

      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'itineraryStop',
        entityId: stopId,
        operation: 'delete',
        version: Number(updated.rows[0].version),
      });

      return { change };
    });

    this.realtime.publishChange(change);
  }

  async reorderStops(
    userId: string,
    tripId: string,
    body: Record<string, unknown>
  ): Promise<{ items: Array<{ id: string; position: number; version: number }> }> {
    const { items, changes } = await this.db.withTransaction(async (client) => {
      const ctx = await this.tripService.requireActiveMember(client, tripId, userId);
      const startDate = formatIsoDateOnly(ctx.trip.start_date);
      const endDate = formatIsoDateOnly(ctx.trip.end_date);
      const maxDays = calcTripDayCount(startDate, endDate);

      const errors: Record<string, FieldError> = {};
      const day =
        typeof body.day === 'number' && Number.isInteger(body.day) && body.day >= 1 && body.day <= maxDays
          ? body.day
          : null;
      if (day === null) {
        errors.day = { code: 'INVALID_DAY', message: `day phải là số nguyên từ 1 đến ${maxDays}.` };
      }

      if (!Array.isArray(body.items) || body.items.length === 0) {
        errors.items = { code: 'REQUIRED', message: 'items phải là mảng không rỗng.' };
      }

      if (Object.keys(errors).length > 0 || day === null || !Array.isArray(body.items)) {
        throw validationError(errors);
      }

      const parsedItems: Array<{ stopId: string; position: number; baseVersion: number }> = [];
      const seenIds = new Set<string>();
      const seenPositions = new Set<number>();

      for (let i = 0; i < body.items.length; i++) {
        const entry = body.items[i] as Record<string, unknown>;
        const stopId = isUuid(entry?.stopId) ? entry.stopId.toLowerCase() : null;
        const position =
          typeof entry?.position === 'number' && Number.isInteger(entry.position) && entry.position >= 0
            ? entry.position
            : null;
        const baseVersion =
          typeof entry?.baseVersion === 'number' &&
          Number.isInteger(entry.baseVersion) &&
          entry.baseVersion > 0
            ? entry.baseVersion
            : null;

        if (!stopId || position === null || baseVersion === null) {
          throw validationError({
            [`items[${i}]`]: {
              code: 'INVALID_REORDER_ITEM',
              message: 'Mỗi phần tử cần stopId (UUID), position (>=0) và baseVersion (>0).',
            },
          });
        }
        if (seenIds.has(stopId)) {
          throw validationError({
            items: { code: 'DUPLICATE_STOP_ID', message: 'Danh sách sắp xếp có stopId bị trùng.' },
          });
        }
        if (seenPositions.has(position)) {
          throw validationError({
            items: { code: 'DUPLICATE_POSITION', message: 'Danh sách sắp xếp có position bị trùng.' },
          });
        }
        seenIds.add(stopId);
        seenPositions.add(position);
        parsedItems.push({ stopId, position, baseVersion });
      }

      const currentRows = await client.query<StopRow>(
        `SELECT * FROM itinerary_stops
         WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL
         ORDER BY position ASC`,
        [tripId, day]
      );

      if (currentRows.rows.length !== parsedItems.length) {
        throw conflict(
          'VERSION_CONFLICT',
          'Danh sách điểm dừng trong ngày đã thay đổi; vui lòng tải lại trước khi sắp xếp.'
        );
      }

      const currentById = new Map(currentRows.rows.map((r) => [r.id, r]));
      for (const item of parsedItems) {
        const row = currentById.get(item.stopId);
        if (!row) {
          throw validationError({
            items: {
              code: 'STOP_NOT_IN_DAY',
              message: `Điểm dừng ${item.stopId} không thuộc ngày ${day} của chuyến đi.`,
            },
          });
        }
        if (Number(row.version) !== item.baseVersion) {
          throw conflict(
            'VERSION_CONFLICT',
            'Phiên bản của một hoặc nhiều điểm dừng đã thay đổi; thao tác bị hủy.',
            { currentVersion: Number(row.version) }
          );
        }
      }

      // Phase 1: move all affected stops into a temporary position range to satisfy the immediate unique index
      const tempOffset = 1_000_000;
      for (let i = 0; i < parsedItems.length; i++) {
        await client.query(
          `UPDATE itinerary_stops
           SET position = $1
           WHERE id = $2 AND trip_id = $3 AND deleted_at IS NULL`,
          [tempOffset + i, parsedItems[i].stopId, tripId]
        );
      }

      // Phase 2: write final positions, increment versions, and emit sync_changes
      const updatedItems: Array<{ id: string; position: number; version: number }> = [];
      const changes: RecordedSyncChange[] = [];

      for (const item of parsedItems) {
        const res = await client.query<{ id: string; position: number; version: number }>(
          `UPDATE itinerary_stops
           SET position = $1, version = version + 1, updated_at = now()
           WHERE id = $2 AND trip_id = $3 AND deleted_at IS NULL
           RETURNING id, position, version`,
          [item.position, item.stopId, tripId]
        );
        const row = res.rows[0];
        updatedItems.push({
          id: row.id,
          position: Number(row.position),
          version: Number(row.version),
        });
        changes.push(
          await recordSyncChange(client, {
            tripId,
            entityType: 'itineraryStop',
            entityId: row.id,
            operation: 'upsert',
            version: Number(row.version),
          })
        );
      }

      updatedItems.sort((a, b) => a.position - b.position);
      return { items: updatedItems, changes };
    });

    for (const c of changes) {
      this.realtime.publishChange(c);
    }

    return { items };
  }
}

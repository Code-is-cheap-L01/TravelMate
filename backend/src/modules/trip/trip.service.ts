import crypto from 'node:crypto';
import type { DbClient, DbPool } from '../../db/types.js';
import {
  conflict,
  forbidden,
  gone,
  notFound,
  validationError,
  type FieldError,
} from '../../errors.js';
import { generateInviteCode, sha256Buffer } from '../../utils/crypto.js';
import { decodeCursor, encodeCursor } from '../../utils/cursor.js';
import {
  assertAllowedFields,
  isUuid,
  isValidIanaTimeZone,
  isValidIsoDate,
  validateTrimmedString,
} from '../../utils/validation.js';
import type { RealtimeHub } from '../realtime/realtime.service.js';
import { recordSyncChange, type RecordedSyncChange } from '../sync/sync-change.js';

export interface TripDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  timeZone: string;
  ownerMemberId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TripMemberDto {
  id: string;
  tripId: string;
  userId: string;
  displayName: string;
  role: 'owner' | 'member';
  status: 'active' | 'inactive';
  joinedAt: string;
  leftAt: string | null;
  version: number;
}

export interface InviteDto {
  id: string;
  inviteCode: string;
  expiresAt: string;
  maxUses: number;
}

export interface ActiveMembershipContext {
  tripId: string;
  memberId: string;
  userId: string;
  isOwner: boolean;
  trip: TripRow;
}

export interface TripRow {
  id: string;
  name: string;
  start_date: string | Date;
  end_date: string | Date;
  time_zone: string;
  owner_member_id: string;
  version: number;
  created_at: string | Date;
  updated_at: string | Date;
  archived_at: string | Date | null;
}

interface MemberRow {
  id: string;
  trip_id: string;
  user_id: string;
  display_name: string;
  owner_member_id: string;
  status: 'active' | 'inactive';
  joined_at: string | Date;
  left_at: string | Date | null;
  version: number;
}

export function formatIsoDateOnly(val: string | Date): string {
  if (typeof val === 'string') {
    return val.slice(0, 10);
  }
  return val.toISOString().slice(0, 10);
}

export function mapTripRow(row: TripRow): TripDto {
  return {
    id: row.id,
    name: row.name,
    startDate: formatIsoDateOnly(row.start_date),
    endDate: formatIsoDateOnly(row.end_date),
    timeZone: row.time_zone,
    ownerMemberId: row.owner_member_id,
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function mapMemberRow(row: MemberRow): TripMemberDto {
  return {
    id: row.id,
    tripId: row.trip_id,
    userId: row.user_id,
    displayName: row.display_name,
    role: row.id === row.owner_member_id ? 'owner' : 'member',
    status: row.status,
    joinedAt: new Date(row.joined_at).toISOString(),
    leftAt: row.left_at ? new Date(row.left_at).toISOString() : null,
    version: Number(row.version),
  };
}

export class TripService {
  constructor(
    private readonly db: DbPool,
    private readonly realtime: RealtimeHub
  ) {}

  async requireActiveMember(
    client: DbClient,
    tripId: string,
    userId: string
  ): Promise<ActiveMembershipContext> {
    const res = await client.query<TripRow & { member_id: string }>(
      `SELECT t.*, tm.id AS member_id
       FROM trips t
       JOIN trip_members tm ON tm.trip_id = t.id
       WHERE t.id = $1
         AND t.archived_at IS NULL
         AND tm.user_id = $2
         AND tm.status = 'active'
       LIMIT 1`,
      [tripId, userId]
    );

    if (res.rows.length === 0) {
      throw notFound('NOT_FOUND', 'Không tìm thấy chuyến đi.');
    }

    const row = res.rows[0];
    return {
      tripId: row.id,
      memberId: row.member_id,
      userId,
      isOwner: row.owner_member_id === row.member_id,
      trip: row,
    };
  }

  async createTrip(userId: string, body: Record<string, unknown>): Promise<TripDto> {
    const errors: Record<string, FieldError> = {};
    const tripId = isUuid(body.id) ? body.id.toLowerCase() : null;
    if (!tripId) {
      errors.id = { code: 'INVALID_UUID', message: 'id phải là UUID hợp lệ.' };
    }
    const name = validateTrimmedString(body.name, 'name', 1, 80, errors);

    const startDate = isValidIsoDate(body.startDate) ? body.startDate : null;
    if (!startDate) {
      errors.startDate = { code: 'INVALID_DATE', message: 'startDate phải có định dạng YYYY-MM-DD.' };
    }
    const endDate = isValidIsoDate(body.endDate) ? body.endDate : null;
    if (!endDate) {
      errors.endDate = { code: 'INVALID_DATE', message: 'endDate phải có định dạng YYYY-MM-DD.' };
    }
    if (startDate && endDate && startDate > endDate) {
      errors.endDate = {
        code: 'INVALID_DATE_RANGE',
        message: 'endDate không được trước startDate.',
      };
    }

    const timeZone = isValidIanaTimeZone(body.timeZone) ? body.timeZone : null;
    if (!timeZone) {
      errors.timeZone = {
        code: 'INVALID_TIMEZONE',
        message: 'timeZone phải là IANA timezone hợp lệ.',
      };
    }

    if (Object.keys(errors).length > 0 || !tripId || !name || !startDate || !endDate || !timeZone) {
      throw validationError(errors);
    }

    const { trip, changes } = await this.db.withTransaction(async (client) => {
      const existing = await client.query<{ id: string }>('SELECT id FROM trips WHERE id = $1', [
        tripId,
      ]);
      if (existing.rows.length > 0) {
        throw conflict('ID_ALREADY_EXISTS', 'UUID chuyến đi đã tồn tại.');
      }

      const ownerMemberId = crypto.randomUUID();
      const inserted = await client.query<TripRow>(
        `INSERT INTO trips (id, name, start_date, end_date, time_zone, owner_member_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [tripId, name, startDate, endDate, timeZone, ownerMemberId]
      );

      await client.query(
        `INSERT INTO trip_members (id, trip_id, user_id, status)
         VALUES ($1, $2, $3, 'active')`,
        [ownerMemberId, tripId, userId]
      );

      const tripChange = await recordSyncChange(client, {
        tripId,
        entityType: 'trip',
        entityId: tripId,
        operation: 'upsert',
        version: 1,
      });

      const memberChange = await recordSyncChange(client, {
        tripId,
        entityType: 'tripMember',
        entityId: ownerMemberId,
        operation: 'upsert',
        version: 1,
      });

      return { trip: mapTripRow(inserted.rows[0]), changes: [tripChange, memberChange] };
    });

    for (const c of changes) {
      this.realtime.publishChange(c);
    }

    return trip;
  }

  async listTrips(
    userId: string,
    options: { limit: number; cursor?: string }
  ): Promise<{ items: TripDto[]; nextCursor: string | null }> {
    let offset = 0;
    if (options.cursor) {
      const parsed = decodeCursor<{ offset?: unknown }>(options.cursor);
      if (typeof parsed.offset === 'number' && Number.isInteger(parsed.offset) && parsed.offset >= 0) {
        offset = parsed.offset;
      }
    }

    const res = await this.db.query<TripRow>(
      `SELECT t.*
       FROM trips t
       JOIN trip_members tm ON tm.trip_id = t.id
       WHERE tm.user_id = $1
         AND tm.status = 'active'
         AND t.archived_at IS NULL
       ORDER BY t.created_at DESC, t.id ASC
       LIMIT $2 OFFSET $3`,
      [userId, options.limit + 1, offset]
    );

    const hasMore = res.rows.length > options.limit;
    const rows = hasMore ? res.rows.slice(0, options.limit) : res.rows;

    return {
      items: rows.map(mapTripRow),
      nextCursor: hasMore ? encodeCursor({ offset: offset + rows.length }) : null,
    };
  }

  async getTrip(userId: string, tripId: string): Promise<TripDto> {
    const ctx = await this.requireActiveMember(this.db, tripId, userId);
    return mapTripRow(ctx.trip);
  }

  async updateTrip(
    userId: string,
    tripId: string,
    expectedVersion: number,
    body: Record<string, unknown>
  ): Promise<TripDto> {
    assertAllowedFields(body, ['name', 'startDate', 'endDate', 'timeZone']);

    const { trip, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.requireActiveMember(client, tripId, userId);
      if (!ctx.isOwner) {
        throw forbidden('Chỉ trưởng đoàn (owner) mới có quyền chỉnh sửa chuyến đi.');
      }

      const currentVersion = Number(ctx.trip.version);
      if (currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Chuyến đi đã được cập nhật bởi thao tác khác.', {
          currentVersion,
          currentEntity: mapTripRow(ctx.trip) as unknown as Record<string, unknown>,
        });
      }

      const errors: Record<string, FieldError> = {};
      const nextName =
        body.name !== undefined
          ? validateTrimmedString(body.name, 'name', 1, 80, errors)
          : ctx.trip.name;

      const nextStartDate =
        body.startDate !== undefined
          ? isValidIsoDate(body.startDate)
            ? body.startDate
            : (errors.startDate = {
                code: 'INVALID_DATE',
                message: 'startDate phải có định dạng YYYY-MM-DD.',
              },
              null)
          : formatIsoDateOnly(ctx.trip.start_date);

      const nextEndDate =
        body.endDate !== undefined
          ? isValidIsoDate(body.endDate)
            ? body.endDate
            : (errors.endDate = {
                code: 'INVALID_DATE',
                message: 'endDate phải có định dạng YYYY-MM-DD.',
              },
              null)
          : formatIsoDateOnly(ctx.trip.end_date);

      if (nextStartDate && nextEndDate && nextStartDate > nextEndDate) {
        errors.endDate = {
          code: 'INVALID_DATE_RANGE',
          message: 'endDate không được trước startDate.',
        };
      }

      const nextTimeZone =
        body.timeZone !== undefined
          ? isValidIanaTimeZone(body.timeZone)
            ? body.timeZone
            : (errors.timeZone = {
                code: 'INVALID_TIMEZONE',
                message: 'timeZone phải là IANA timezone hợp lệ.',
              },
              null)
          : ctx.trip.time_zone;

      if (
        Object.keys(errors).length > 0 ||
        !nextName ||
        !nextStartDate ||
        !nextEndDate ||
        !nextTimeZone
      ) {
        throw validationError(errors);
      }

      const updated = await client.query<TripRow>(
        `UPDATE trips
         SET name = $1, start_date = $2, end_date = $3, time_zone = $4,
             version = version + 1, updated_at = now()
         WHERE id = $5 AND version = $6 AND archived_at IS NULL
         RETURNING *`,
        [nextName, nextStartDate, nextEndDate, nextTimeZone, tripId, expectedVersion]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Chuyến đi đã được cập nhật bởi thao tác khác.');
      }

      const row = updated.rows[0];
      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'trip',
        entityId: tripId,
        operation: 'upsert',
        version: Number(row.version),
      });

      return { trip: mapTripRow(row), change };
    });

    this.realtime.publishChange(change);
    return trip;
  }

  async archiveTrip(userId: string, tripId: string, expectedVersion: number): Promise<void> {
    const { change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.requireActiveMember(client, tripId, userId);
      if (!ctx.isOwner) {
        throw forbidden('Chỉ trưởng đoàn (owner) mới có quyền lưu trữ chuyến đi.');
      }

      const currentVersion = Number(ctx.trip.version);
      if (currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Chuyến đi đã được cập nhật bởi thao tác khác.', {
          currentVersion,
          currentEntity: mapTripRow(ctx.trip) as unknown as Record<string, unknown>,
        });
      }

      const updated = await client.query<TripRow>(
        `UPDATE trips
         SET archived_at = now(), version = version + 1, updated_at = now()
         WHERE id = $1 AND version = $2 AND archived_at IS NULL
         RETURNING *`,
        [tripId, expectedVersion]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Chuyến đi đã được cập nhật bởi thao tác khác.');
      }

      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'trip',
        entityId: tripId,
        operation: 'delete',
        version: Number(updated.rows[0].version),
      });

      return { change };
    });

    this.realtime.publishChange(change);
  }

  async transferOwner(
    userId: string,
    tripId: string,
    expectedVersion: number,
    body: Record<string, unknown>
  ): Promise<TripDto> {
    assertAllowedFields(body, ['newOwnerMemberId']);
    const newOwnerMemberId = isUuid(body.newOwnerMemberId)
      ? body.newOwnerMemberId.toLowerCase()
      : null;
    if (!newOwnerMemberId) {
      throw validationError({
        newOwnerMemberId: {
          code: 'INVALID_UUID',
          message: 'newOwnerMemberId phải là UUID hợp lệ.',
        },
      });
    }

    const { trip, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.requireActiveMember(client, tripId, userId);
      if (!ctx.isOwner) {
        throw forbidden('Chỉ trưởng đoàn (owner) mới có quyền chuyển quyền sở hữu.');
      }

      const currentVersion = Number(ctx.trip.version);
      if (currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Chuyến đi đã được cập nhật bởi thao tác khác.', {
          currentVersion,
          currentEntity: mapTripRow(ctx.trip) as unknown as Record<string, unknown>,
        });
      }

      const targetMember = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM trip_members
         WHERE trip_id = $1 AND id = $2
         LIMIT 1`,
        [tripId, newOwnerMemberId]
      );

      if (targetMember.rows.length === 0 || targetMember.rows[0].status !== 'active') {
        throw validationError({
          newOwnerMemberId: {
            code: 'MEMBER_NOT_ACTIVE',
            message: 'Thành viên nhận quyền sở hữu phải đang hoạt động trong chuyến đi.',
          },
        });
      }

      const updated = await client.query<TripRow>(
        `UPDATE trips
         SET owner_member_id = $1, version = version + 1, updated_at = now()
         WHERE id = $2 AND version = $3 AND archived_at IS NULL
         RETURNING *`,
        [newOwnerMemberId, tripId, expectedVersion]
      );

      if (updated.rows.length === 0) {
        throw conflict('VERSION_CONFLICT', 'Chuyến đi đã được cập nhật bởi thao tác khác.');
      }

      const row = updated.rows[0];
      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'trip',
        entityId: tripId,
        operation: 'upsert',
        version: Number(row.version),
      });

      return { trip: mapTripRow(row), change };
    });

    this.realtime.publishChange(change);
    return trip;
  }

  async listMembers(userId: string, tripId: string): Promise<{ items: TripMemberDto[]; nextCursor: null }> {
    await this.requireActiveMember(this.db, tripId, userId);

    const res = await this.db.query<MemberRow>(
      `SELECT tm.id, tm.trip_id, tm.user_id, u.display_name, t.owner_member_id,
              tm.status, tm.joined_at, tm.left_at, tm.version
       FROM trip_members tm
       JOIN users u ON u.id = tm.user_id
       JOIN trips t ON t.id = tm.trip_id
       WHERE tm.trip_id = $1
       ORDER BY tm.joined_at ASC, tm.id ASC`,
      [tripId]
    );

    return {
      items: res.rows.map(mapMemberRow),
      nextCursor: null,
    };
  }

  async createInvite(userId: string, tripId: string): Promise<InviteDto> {
    const ctx = await this.requireActiveMember(this.db, tripId, userId);
    if (!ctx.isOwner) {
      throw forbidden('Chỉ trưởng đoàn (owner) mới có quyền tạo mã mời.');
    }

    const inviteId = crypto.randomUUID();
    const inviteCode = generateInviteCode();
    const codeHash = sha256Buffer(inviteCode);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await this.db.query(
      `INSERT INTO trip_invites (
         id, trip_id, created_by_member_id, code_hash, max_uses, expires_at
       ) VALUES ($1, $2, $3, $4, 1, $5)`,
      [inviteId, tripId, ctx.memberId, codeHash, expiresAt.toISOString()]
    );

    return {
      id: inviteId,
      inviteCode,
      expiresAt: expiresAt.toISOString(),
      maxUses: 1,
    };
  }

  async revokeInvite(userId: string, tripId: string, inviteId: string): Promise<void> {
    const ctx = await this.requireActiveMember(this.db, tripId, userId);
    if (!ctx.isOwner) {
      throw forbidden('Chỉ trưởng đoàn (owner) mới có quyền thu hồi mã mời.');
    }

    const res = await this.db.query<{ id: string }>(
      `UPDATE trip_invites
       SET revoked_at = now()
       WHERE id = $1 AND trip_id = $2 AND revoked_at IS NULL
       RETURNING id`,
      [inviteId, tripId]
    );

    if (res.rows.length === 0) {
      throw notFound('INVITE_NOT_FOUND', 'Không tìm thấy lời mời.');
    }
  }

  async acceptInvite(
    userId: string,
    body: Record<string, unknown>
  ): Promise<{ statusCode: 200 | 201; member: TripMemberDto }> {
    assertAllowedFields(body, ['inviteCode']);
    const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
    if (!inviteCode) {
      throw validationError({
        inviteCode: { code: 'REQUIRED', message: 'inviteCode là bắt buộc.' },
      });
    }

    const codeHash = sha256Buffer(inviteCode);

    const outcome = await this.db.withTransaction(async (client) => {
      const inviteRes = await client.query<{
        id: string;
        trip_id: string;
        used_at: string | Date | null;
        used_by_user_id: string | null;
        expires_at: string | Date;
        revoked_at: string | Date | null;
        archived_at: string | Date | null;
        owner_member_id: string;
      }>(
        `SELECT i.id, i.trip_id, i.used_at, i.used_by_user_id, i.expires_at, i.revoked_at,
                t.archived_at, t.owner_member_id
         FROM trip_invites i
         JOIN trips t ON t.id = i.trip_id
         WHERE i.code_hash = $1
         LIMIT 1`,
        [codeHash]
      );

      if (inviteRes.rows.length === 0) {
        throw notFound('INVITE_NOT_FOUND', 'Mã mời không tồn tại.');
      }

      const invite = inviteRes.rows[0];
      if (invite.archived_at || invite.revoked_at || new Date(invite.expires_at).getTime() <= Date.now()) {
        throw gone('INVITE_UNAVAILABLE', 'Mã mời đã hết hạn hoặc bị thu hồi.');
      }

      if (invite.used_at && invite.used_by_user_id !== userId) {
        throw conflict('INVITE_ALREADY_USED', 'Mã mời đã được sử dụng bởi thành viên khác.');
      }

      // Check existing membership for this user in the trip
      const existingMember = await client.query<MemberRow>(
        `SELECT tm.id, tm.trip_id, tm.user_id, u.display_name, t.owner_member_id,
                tm.status, tm.joined_at, tm.left_at, tm.version
         FROM trip_members tm
         JOIN users u ON u.id = tm.user_id
         JOIN trips t ON t.id = tm.trip_id
         WHERE tm.trip_id = $1 AND tm.user_id = $2
         LIMIT 1`,
        [invite.trip_id, userId]
      );

      if (existingMember.rows.length > 0 && existingMember.rows[0].status === 'active') {
        return {
          statusCode: 200 as const,
          member: mapMemberRow(existingMember.rows[0]),
          change: null as RecordedSyncChange | null,
        };
      }

      let memberRow: MemberRow;
      if (existingMember.rows.length > 0) {
        // Reactivate former member row and increment version per database_schema.md
        const reactivated = await client.query<{ id: string; version: number }>(
          `UPDATE trip_members
           SET status = 'active', left_at = NULL, joined_at = now(),
               version = version + 1, updated_at = now()
           WHERE id = $1
           RETURNING id, version`,
          [existingMember.rows[0].id]
        );
        const reloaded = await client.query<MemberRow>(
          `SELECT tm.id, tm.trip_id, tm.user_id, u.display_name, t.owner_member_id,
                  tm.status, tm.joined_at, tm.left_at, tm.version
           FROM trip_members tm
           JOIN users u ON u.id = tm.user_id
           JOIN trips t ON t.id = tm.trip_id
           WHERE tm.id = $1`,
          [reactivated.rows[0].id]
        );
        memberRow = reloaded.rows[0];
      } else {
        const newMemberId = crypto.randomUUID();
        await client.query(
          `INSERT INTO trip_members (id, trip_id, user_id, status)
           VALUES ($1, $2, $3, 'active')`,
          [newMemberId, invite.trip_id, userId]
        );
        const reloaded = await client.query<MemberRow>(
          `SELECT tm.id, tm.trip_id, tm.user_id, u.display_name, t.owner_member_id,
                  tm.status, tm.joined_at, tm.left_at, tm.version
           FROM trip_members tm
           JOIN users u ON u.id = tm.user_id
           JOIN trips t ON t.id = tm.trip_id
           WHERE tm.id = $1`,
          [newMemberId]
        );
        memberRow = reloaded.rows[0];
      }

      if (!invite.used_at) {
        await client.query(
          `UPDATE trip_invites
           SET used_at = now(), used_by_user_id = $1
           WHERE id = $2`,
          [userId, invite.id]
        );
      }

      const change = await recordSyncChange(client, {
        tripId: invite.trip_id,
        entityType: 'tripMember',
        entityId: memberRow.id,
        operation: 'upsert',
        version: Number(memberRow.version),
      });

      return { statusCode: 201 as const, member: mapMemberRow(memberRow), change };
    });

    if (outcome.change) {
      this.realtime.publishChange(outcome.change);
    }

    return { statusCode: outcome.statusCode, member: outcome.member };
  }

  async removeMember(
    userId: string,
    tripId: string,
    memberId: string,
    expectedVersion?: number
  ): Promise<void> {
    const { targetUserId, change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.requireActiveMember(client, tripId, userId);
      if (!ctx.isOwner) {
        throw forbidden('Chỉ trưởng đoàn (owner) mới có quyền loại thành viên.');
      }

      if (memberId === ctx.trip.owner_member_id) {
        throw conflict(
          'OWNER_TRANSFER_REQUIRED',
          'Trưởng đoàn phải chuyển quyền sở hữu trước khi rời hoặc bị loại khỏi chuyến đi.'
        );
      }

      const target = await client.query<{
        id: string;
        user_id: string;
        status: string;
        version: number;
      }>(
        `SELECT id, user_id, status, version
         FROM trip_members
         WHERE trip_id = $1 AND id = $2
         LIMIT 1`,
        [tripId, memberId]
      );

      if (target.rows.length === 0 || target.rows[0].status !== 'active') {
        throw notFound('NOT_FOUND', 'Không tìm thấy thành viên đang hoạt động trong chuyến đi.');
      }

      const currentVersion = Number(target.rows[0].version);
      if (expectedVersion !== undefined && currentVersion !== expectedVersion) {
        throw conflict('VERSION_CONFLICT', 'Thông tin thành viên đã được cập nhật bởi thao tác khác.', {
          currentVersion,
        });
      }

      const updated = await client.query<{ version: number }>(
        `UPDATE trip_members
         SET status = 'inactive', left_at = now(), version = version + 1, updated_at = now()
         WHERE id = $1
         RETURNING version`,
        [memberId]
      );

      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'tripMember',
        entityId: memberId,
        operation: 'upsert',
        version: Number(updated.rows[0].version),
      });

      return { targetUserId: target.rows[0].user_id, change };
    });

    this.realtime.revokeTripAccess(tripId, targetUserId);
    this.realtime.publishChange(change);
  }

  async leaveTrip(userId: string, tripId: string): Promise<void> {
    const { change } = await this.db.withTransaction(async (client) => {
      const ctx = await this.requireActiveMember(client, tripId, userId);
      if (ctx.isOwner) {
        throw conflict(
          'OWNER_TRANSFER_REQUIRED',
          'Trưởng đoàn phải chuyển quyền sở hữu trước khi tự rời chuyến đi.'
        );
      }

      const updated = await client.query<{ version: number }>(
        `UPDATE trip_members
         SET status = 'inactive', left_at = now(), version = version + 1, updated_at = now()
         WHERE id = $1
         RETURNING version`,
        [ctx.memberId]
      );

      const change = await recordSyncChange(client, {
        tripId,
        entityType: 'tripMember',
        entityId: ctx.memberId,
        operation: 'upsert',
        version: Number(updated.rows[0].version),
      });

      return { change };
    });

    this.realtime.revokeTripAccess(tripId, userId);
    this.realtime.publishChange(change);
  }
}

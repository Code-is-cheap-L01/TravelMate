import crypto from 'node:crypto';
import express, {
  type NextFunction,
  type Request,
  type Response,
  type Router,
} from 'express';
import type { PoolClient } from 'pg';
import { pool } from './db.js';
import type { RealtimeHub } from './realtime.js';

const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const STOP_STATUSES = new Set([
  'planned',
  'in_progress',
  'completed',
  'skipped',
]);

interface AuthContext {
  sessionId: string;
  userId: string;
  displayName: string;
  isGuest: boolean;
}

interface AuthedRequest extends Request {
  auth?: AuthContext;
  requestId?: string;
}

type FieldErrors = Record<string, { code: string; message: string }>;

function sha256Buffer(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function stableJsonHash(value: unknown): Buffer {
  return sha256Buffer(JSON.stringify(value ?? null));
}

function getRequestId(req: AuthedRequest): string {
  if (req.requestId) return req.requestId;
  const header = req.header('X-Request-Id')?.trim();
  req.requestId = header || crypto.randomUUID();
  return req.requestId;
}

function sendError(
  req: AuthedRequest,
  res: Response,
  status: number,
  code: string,
  message: string,
  options?: {
    fields?: FieldErrors;
    currentVersion?: number | null;
    currentEntity?: unknown;
  },
): void {
  const errorBody: Record<string, unknown> = {
    code,
    message,
    fields: options?.fields ?? {},
    requestId: getRequestId(req),
    currentVersion: options?.currentVersion ?? null,
  };
  if (options?.currentEntity !== undefined) {
    errorBody.currentEntity = options.currentEntity;
  }
  res.status(status).json({ error: errorBody });
}

function parseIfMatch(req: Request): number | null {
  const raw = req.header('If-Match')?.trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^W\//i, '').replace(/^"|"$/g, '').trim();
  const num = Number(cleaned);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function isValidDateOnly(value: string): boolean {
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function getTripTotalDays(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const diff = Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd);
  return Math.floor(diff / 86_400_000) + 1;
}

function formatStopRow(row: Record<string, unknown>) {
  const hasLat = row.latitude !== null && row.latitude !== undefined;
  const hasLng = row.longitude !== null && row.longitude !== undefined;
  return {
    id: String(row.id),
    tripId: String(row.tripId),
    day: Number(row.day),
    position: Number(row.position),
    name: String(row.name),
    note: String(row.note ?? ''),
    scheduledAt: row.scheduledAt
      ? new Date(String(row.scheduledAt)).toISOString()
      : null,
    location:
      hasLat && hasLng
        ? {
            latitude: Number(row.latitude),
            longitude: Number(row.longitude),
          }
        : null,
    status: String(row.status),
    version: Number(row.version),
    createdAt: row.createdAt
      ? new Date(String(row.createdAt)).toISOString()
      : undefined,
    updatedAt: row.updatedAt
      ? new Date(String(row.updatedAt)).toISOString()
      : undefined,
  };
}

function formatTripRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    startDate: String(row.startDate),
    endDate: String(row.endDate),
    timeZone: String(row.timeZone),
    ownerMemberId: String(row.ownerMemberId),
    version: Number(row.version),
    createdAt: row.createdAt
      ? new Date(String(row.createdAt)).toISOString()
      : undefined,
    updatedAt: row.updatedAt
      ? new Date(String(row.updatedAt)).toISOString()
      : undefined,
    ...(row.myRole ? { myRole: String(row.myRole) } : {}),
    ...(row.memberCount !== undefined
      ? { memberCount: Number(row.memberCount) }
      : {}),
  };
}

function formatMemberRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    tripId: String(row.tripId),
    userId: String(row.userId),
    displayName: String(row.displayName),
    role: row.isOwner ? 'owner' : 'member',
    status: String(row.status),
    joinedAt: new Date(String(row.joinedAt)).toISOString(),
    leftAt: row.leftAt ? new Date(String(row.leftAt)).toISOString() : null,
    version: Number(row.version),
  };
}

async function checkIdempotency(
  req: AuthedRequest,
  res: Response,
  scopeKey: string,
  payload: unknown,
): Promise<{ handled: boolean; requestHash: Buffer }> {
  const requestHash = stableJsonHash(payload);
  const existing = await pool.query<{
    request_hash: Buffer;
    status_code: number;
    response_body: unknown;
  }>(
    `SELECT request_hash, status_code, response_body
     FROM idempotency_records
     WHERE scope_key = $1`,
    [scopeKey],
  );

  if (!existing.rowCount) {
    return { handled: false, requestHash };
  }

  const row = existing.rows[0];
  if (!row.request_hash.equals(requestHash)) {
    sendError(
      req,
      res,
      409,
      'IDEMPOTENCY_KEY_REUSED',
      'Idempotency-Key đã được dùng cho một yêu cầu khác.',
    );
    return { handled: true, requestHash };
  }

  if (row.status_code === 204) {
    res.status(204).end();
  } else {
    res.status(row.status_code).json(row.response_body);
  }
  return { handled: true, requestHash };
}

async function saveIdempotency(
  client: PoolClient,
  scopeKey: string,
  requestHash: Buffer,
  statusCode: number,
  responseBody: unknown,
): Promise<void> {
  await client.query(
    `INSERT INTO idempotency_records (scope_key, request_hash, status_code, response_body)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (scope_key) DO NOTHING`,
    [
      scopeKey,
      requestHash,
      statusCode,
      statusCode === 204 ? null : JSON.stringify(responseBody),
    ],
  );
}

async function recordSyncChange(
  client: PoolClient,
  tripId: string,
  entityType: 'trip' | 'tripMember' | 'itineraryStop' | 'expense',
  entityId: string,
  operation: 'upsert' | 'delete',
  version: number,
): Promise<{ cursor: string; changedAt: string }> {
  const result = await client.query<{ cursor_id: string; changed_at: Date }>(
    `INSERT INTO sync_changes (trip_id, entity_type, entity_id, operation, version)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (entity_type, entity_id, version) DO UPDATE
       SET changed_at = now()
     RETURNING cursor_id::text AS cursor_id, changed_at`,
    [tripId, entityType, entityId, operation, version],
  );
  return {
    cursor: result.rows[0].cursor_id,
    changedAt: new Date(result.rows[0].changed_at).toISOString(),
  };
}

async function sortDayStopsByScheduledTime(
  client: PoolClient,
  tripId: string,
  day: number,
  primaryStopId: string,
): Promise<number | null> {
  const rowsRes = await client.query<{
    id: string;
    position: number;
    scheduled_at: Date | null;
    version: number;
  }>(
    `SELECT id, position, scheduled_at, version
     FROM itinerary_stops
     WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL
     ORDER BY position ASC
     FOR UPDATE`,
    [tripId, day],
  );

  const rows = rowsRes.rows;
  if (rows.length <= 1) {
    return rows.find((r) => r.id === primaryStopId)?.position ?? null;
  }

  const sorted = [...rows].sort((a, b) => {
    const aTime = a.scheduled_at ? new Date(a.scheduled_at).getTime() : null;
    const bTime = b.scheduled_at ? new Date(b.scheduled_at).getTime() : null;
    if (aTime !== null && bTime !== null) {
      if (aTime !== bTime) return aTime - bTime;
      return a.position - b.position;
    }
    if (aTime !== null) return -1;
    if (bTime !== null) return 1;
    return a.position - b.position;
  });

  const changed = sorted.some((row, idx) => row.position !== idx);
  if (!changed) {
    return sorted.findIndex((r) => r.id === primaryStopId);
  }

  await client.query(
    `UPDATE itinerary_stops
     SET position = position + 100000
     WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL`,
    [tripId, day],
  );

  let primaryFinalPos: number | null = null;
  for (let idx = 0; idx < sorted.length; idx += 1) {
    const row = sorted[idx];
    if (row.id === primaryStopId) {
      primaryFinalPos = idx;
      await client.query(
        `UPDATE itinerary_stops
         SET position = $3
         WHERE id = $1 AND trip_id = $2`,
        [row.id, tripId, idx],
      );
    } else if (row.position !== idx) {
      const upd = await client.query<{ version: number }>(
        `UPDATE itinerary_stops
         SET position = $3, version = version + 1, updated_at = now()
         WHERE id = $1 AND trip_id = $2
         RETURNING version`,
        [row.id, tripId, idx],
      );
      await recordSyncChange(
        client,
        tripId,
        'itineraryStop',
        row.id,
        'upsert',
        upd.rows[0].version,
      );
    } else {
      await client.query(
        `UPDATE itinerary_stops
         SET position = $3
         WHERE id = $1 AND trip_id = $2`,
        [row.id, tripId, idx],
      );
    }
  }

  return primaryFinalPos;
}

async function getActiveMembership(
  client: PoolClient | typeof pool,
  tripId: string,
  userId: string,
): Promise<{
  memberId: string;
  isOwner: boolean;
  tripStartDate: string;
  tripEndDate: string;
  tripTimeZone: string;
  tripVersion: number;
  ownerMemberId: string;
} | null> {
  const res = await client.query<{
    memberId: string;
    isOwner: boolean;
    tripStartDate: string;
    tripEndDate: string;
    tripTimeZone: string;
    tripVersion: number;
    ownerMemberId: string;
  }>(
    `SELECT tm.id AS "memberId",
            (tm.id = t.owner_member_id) AS "isOwner",
            to_char(t.start_date, 'YYYY-MM-DD') AS "tripStartDate",
            to_char(t.end_date, 'YYYY-MM-DD') AS "tripEndDate",
            t.time_zone AS "tripTimeZone",
            t.version AS "tripVersion",
            t.owner_member_id AS "ownerMemberId"
     FROM trip_members tm
     JOIN trips t ON t.id = tm.trip_id
     WHERE tm.trip_id = $1
       AND tm.user_id = $2
       AND tm.status = 'active'
       AND t.archived_at IS NULL`,
    [tripId, userId],
  );
  return res.rowCount ? res.rows[0] : null;
}

export async function canUserReadTrip(
  userId: string,
  tripId: string,
): Promise<boolean> {
  if (!UUID_RE.test(userId) || !UUID_RE.test(tripId)) return false;
  const membership = await getActiveMembership(pool, tripId, userId);
  return Boolean(membership);
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.header('Authorization')?.trim() ?? '';
  if (!header.startsWith('Bearer ')) {
    sendError(
      req,
      res,
      401,
      'UNAUTHENTICATED',
      'Thiếu token xác thực. Vui lòng tạo phiên khách để tiếp tục.',
    );
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    sendError(req, res, 401, 'UNAUTHENTICATED', 'Token xác thực không hợp lệ.');
    return;
  }

  try {
    const tokenHash = sha256Buffer(token);
    const result = await pool.query<{
      session_id: string;
      user_id: string;
      display_name: string;
      is_guest: boolean;
      access_expires_at: Date;
      revoked_at: Date | null;
      rotated_at: Date | null;
    }>(
      `SELECT gs.id AS session_id,
              gs.user_id,
              u.display_name,
              u.is_guest,
              gs.access_expires_at,
              gs.revoked_at,
              gs.rotated_at
       FROM guest_sessions gs
       JOIN users u ON u.id = gs.user_id
       WHERE gs.access_token_hash = $1`,
      [tokenHash],
    );

    if (!result.rowCount) {
      sendError(
        req,
        res,
        401,
        'UNAUTHENTICATED',
        'Phiên đăng nhập không hợp lệ.',
      );
      return;
    }

    const row = result.rows[0];
    if (
      row.revoked_at ||
      row.rotated_at ||
      new Date(row.access_expires_at).getTime() <= Date.now()
    ) {
      sendError(
        req,
        res,
        401,
        'UNAUTHENTICATED',
        'Phiên đăng nhập đã hết hạn.',
      );
      return;
    }

    req.auth = {
      sessionId: row.session_id,
      userId: row.user_id,
      displayName: row.display_name,
      isGuest: row.is_guest,
    };
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    sendError(req, res, 500, 'INTERNAL_ERROR', 'Lỗi xác thực phiên.');
  }
}

export function createModule1Router(realtimeHub: RealtimeHub): Router {
  const router = express.Router();

  // ---------------- AUTH & PROFILE ----------------

  router.post('/auth/guest', async (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const deviceId =
      typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : '';

    const fields: FieldErrors = {};
    if (!deviceId || deviceId.length > 128) {
      fields.deviceId = {
        code: 'INVALID_DEVICE_ID',
        message: 'deviceId không hợp lệ.',
      };
    }
    if (!displayName || displayName.length > 40) {
      fields.displayName = {
        code: 'INVALID_LENGTH',
        message: 'Tên hiển thị phải từ 1 đến 40 ký tự.',
      };
    }
    if (Object.keys(fields).length > 0) {
      sendError(req, res, 422, 'VALIDATION_ERROR', 'Dữ liệu tạo phiên khách không hợp lệ.', {
        fields,
      });
      return;
    }

    const client = await pool.connect();
    try {
      const userId = crypto.randomUUID();
      const sessionId = crypto.randomUUID();
      const familyId = crypto.randomUUID();
      const accessToken = crypto.randomBytes(32).toString('base64url');
      const refreshToken = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_MS);
      const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

      await client.query('BEGIN');
      await client.query(
        `INSERT INTO users (id, display_name, is_guest)
         VALUES ($1, $2, true)`,
        [userId, displayName],
      );
      await client.query(
        `INSERT INTO guest_sessions (
           id, user_id, family_id, device_id,
           access_token_hash, refresh_token_hash,
           access_expires_at, refresh_expires_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          sessionId,
          userId,
          familyId,
          deviceId,
          sha256Buffer(accessToken),
          sha256Buffer(refreshToken),
          expiresAt,
          refreshExpiresAt,
        ],
      );
      await client.query('COMMIT');

      res.status(201).json({
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresAt: expiresAt.toISOString(),
        refreshExpiresAt: refreshExpiresAt.toISOString(),
        user: {
          id: userId,
          displayName,
          isGuest: true,
        },
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('POST /v1/auth/guest failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tạo phiên khách.');
    } finally {
      client.release();
    }
  });

  router.post('/auth/refresh', async (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const refreshToken =
      typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';
    if (!refreshToken) {
      sendError(req, res, 401, 'UNAUTHENTICATED', 'Thiếu refresh token.');
      return;
    }

    const client = await pool.connect();
    try {
      const hash = sha256Buffer(refreshToken);
      const existing = await client.query<{
        id: string;
        user_id: string;
        family_id: string;
        device_id: string;
        refresh_expires_at: Date;
        rotated_at: Date | null;
        revoked_at: Date | null;
      }>(
        `SELECT id, user_id, family_id, device_id, refresh_expires_at, rotated_at, revoked_at
         FROM guest_sessions
         WHERE refresh_token_hash = $1`,
        [hash],
      );

      if (!existing.rowCount) {
        sendError(req, res, 401, 'UNAUTHENTICATED', 'Refresh token không hợp lệ.');
        return;
      }

      const row = existing.rows[0];
      if (row.rotated_at) {
        // Refresh token reuse detected -> revoke whole family
        await client.query(
          'UPDATE guest_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
          [row.family_id],
        );
        sendError(
          req,
          res,
          401,
          'REFRESH_TOKEN_REUSE',
          'Refresh token cũ bị sử dụng lại. Vui lòng tạo phiên mới.',
        );
        return;
      }

      if (
        row.revoked_at ||
        new Date(row.refresh_expires_at).getTime() <= Date.now()
      ) {
        sendError(req, res, 401, 'UNAUTHENTICATED', 'Refresh token đã hết hạn.');
        return;
      }

      const newSessionId = crypto.randomUUID();
      const newAccessToken = crypto.randomBytes(32).toString('base64url');
      const newRefreshToken = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_MS);
      const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

      await client.query('BEGIN');
      await client.query(
        'UPDATE guest_sessions SET rotated_at = now() WHERE id = $1',
        [row.id],
      );
      await client.query(
        `INSERT INTO guest_sessions (
           id, user_id, family_id, device_id,
           access_token_hash, refresh_token_hash,
           access_expires_at, refresh_expires_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          newSessionId,
          row.user_id,
          row.family_id,
          row.device_id,
          sha256Buffer(newAccessToken),
          sha256Buffer(newRefreshToken),
          expiresAt,
          refreshExpiresAt,
        ],
      );
      await client.query('COMMIT');

      res.json({
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        tokenType: 'Bearer',
        expiresAt: expiresAt.toISOString(),
        refreshExpiresAt: refreshExpiresAt.toISOString(),
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('POST /v1/auth/refresh failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể làm mới phiên.');
    } finally {
      client.release();
    }
  });

  router.get('/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const result = await pool.query<{
        id: string;
        display_name: string;
        is_guest: boolean;
        created_at: Date;
      }>(
        'SELECT id, display_name, is_guest, created_at FROM users WHERE id = $1',
        [req.auth!.userId],
      );
      if (!result.rowCount) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
        return;
      }
      const user = result.rows[0];
      res.json({
        id: user.id,
        displayName: user.display_name,
        isGuest: user.is_guest,
        createdAt: new Date(user.created_at).toISOString(),
      });
    } catch (error) {
      console.error('GET /v1/me failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tải hồ sơ.');
    }
  });

  router.patch('/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const allowedKeys = Object.keys(body);
    if (allowedKeys.some((k) => k !== 'displayName')) {
      sendError(
        req,
        res,
        422,
        'VALIDATION_ERROR',
        'Chỉ cho phép cập nhật displayName.',
      );
      return;
    }

    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!displayName || displayName.length > 40) {
      sendError(req, res, 422, 'VALIDATION_ERROR', 'Tên hiển thị không hợp lệ.', {
        fields: {
          displayName: {
            code: 'INVALID_LENGTH',
            message: 'Tên hiển thị phải từ 1 đến 40 ký tự.',
          },
        },
      });
      return;
    }

    try {
      const result = await pool.query<{
        id: string;
        display_name: string;
        is_guest: boolean;
        created_at: Date;
      }>(
        `UPDATE users
         SET display_name = $2, updated_at = now()
         WHERE id = $1
         RETURNING id, display_name, is_guest, created_at`,
        [req.auth!.userId, displayName],
      );
      const user = result.rows[0];
      res.json({
        id: user.id,
        displayName: user.display_name,
        isGuest: user.is_guest,
        createdAt: new Date(user.created_at).toISOString(),
      });
    } catch (error) {
      console.error('PATCH /v1/me failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể cập nhật hồ sơ.');
    }
  });

  // ---------------- REALTIME TICKET ----------------

  router.post(
    '/realtime-ticket',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const ticket = realtimeHub.issueTicket(req.auth!.userId);
      res.status(201).json(ticket);
    },
  );

  // ---------------- TRIPS ----------------

  router.get('/trips', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const result = await pool.query(
        `SELECT t.id,
                t.name,
                to_char(t.start_date, 'YYYY-MM-DD') AS "startDate",
                to_char(t.end_date, 'YYYY-MM-DD') AS "endDate",
                t.time_zone AS "timeZone",
                t.owner_member_id AS "ownerMemberId",
                t.version,
                t.created_at AS "createdAt",
                t.updated_at AS "updatedAt",
                CASE WHEN tm.id = t.owner_member_id THEN 'owner' ELSE 'member' END AS "myRole",
                (
                  SELECT COUNT(*)::int
                  FROM trip_members tm2
                  WHERE tm2.trip_id = t.id AND tm2.status = 'active'
                ) AS "memberCount"
         FROM trips t
         JOIN trip_members tm ON tm.trip_id = t.id
         WHERE tm.user_id = $1
           AND tm.status = 'active'
           AND t.archived_at IS NULL
         ORDER BY t.updated_at DESC, t.created_at DESC`,
        [req.auth!.userId],
      );

      res.json({
        items: result.rows.map(formatTripRow),
        nextCursor: null,
      });
    } catch (error) {
      console.error('GET /v1/trips failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tải danh sách chuyến đi.');
    }
  });

  router.post('/trips', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const idempotencyKey = req.header('Idempotency-Key')?.trim();
    const scopeKey = idempotencyKey
      ? `${req.auth!.userId}:POST:/trips:${idempotencyKey}`
      : null;

    let requestHash: Buffer | null = null;
    if (scopeKey) {
      const check = await checkIdempotency(req, res, scopeKey, body);
      if (check.handled) return;
      requestHash = check.requestHash;
    }

    const tripId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim()
        : crypto.randomUUID();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const startDate =
      typeof body.startDate === 'string' ? body.startDate.trim() : '';
    const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : '';
    const timeZone =
      typeof body.timeZone === 'string' && body.timeZone.trim()
        ? body.timeZone.trim()
        : 'Asia/Ho_Chi_Minh';

    const fields: FieldErrors = {};
    if (!UUID_RE.test(tripId)) {
      fields.id = { code: 'INVALID_UUID', message: 'ID chuyến đi không phải UUID hợp lệ.' };
    }
    if (!name || name.length > 80) {
      fields.name = {
        code: 'INVALID_LENGTH',
        message: 'Tên chuyến đi phải từ 1 đến 80 ký tự.',
      };
    }
    if (!isValidDateOnly(startDate)) {
      fields.startDate = {
        code: 'INVALID_DATE',
        message: 'Ngày bắt đầu phải có định dạng YYYY-MM-DD.',
      };
    }
    if (!isValidDateOnly(endDate)) {
      fields.endDate = {
        code: 'INVALID_DATE',
        message: 'Ngày kết thúc phải có định dạng YYYY-MM-DD.',
      };
    }
    if (!fields.startDate && !fields.endDate && startDate > endDate) {
      fields.endDate = {
        code: 'INVALID_DATE_RANGE',
        message: 'Ngày kết thúc không được trước ngày bắt đầu.',
      };
    }
    if (!isValidTimeZone(timeZone)) {
      fields.timeZone = {
        code: 'INVALID_TIME_ZONE',
        message: 'Múi giờ IANA không hợp lệ.',
      };
    }

    if (Object.keys(fields).length > 0) {
      sendError(req, res, 422, 'VALIDATION_ERROR', 'Thông tin chuyến đi chưa hợp lệ.', {
        fields,
      });
      return;
    }

    const client = await pool.connect();
    try {
      const ownerMemberId = crypto.randomUUID();
      await client.query('BEGIN');

      const tripResult = await client.query(
        `INSERT INTO trips (id, name, start_date, end_date, time_zone, owner_member_id, version)
         VALUES ($1, $2, $3, $4, $5, $6, 1)
         RETURNING id, name,
                   to_char(start_date, 'YYYY-MM-DD') AS "startDate",
                   to_char(end_date, 'YYYY-MM-DD') AS "endDate",
                   time_zone AS "timeZone",
                   owner_member_id AS "ownerMemberId",
                   version,
                   created_at AS "createdAt",
                   updated_at AS "updatedAt"`,
        [tripId, name, startDate, endDate, timeZone, ownerMemberId],
      );

      await client.query(
        `INSERT INTO trip_members (id, trip_id, user_id, status, version)
         VALUES ($1, $2, $3, 'active', 1)`,
        [ownerMemberId, tripId, req.auth!.userId],
      );

      await recordSyncChange(client, tripId, 'trip', tripId, 'upsert', 1);

      const tripResponse = formatTripRow({
        ...tripResult.rows[0],
        myRole: 'owner',
        memberCount: 1,
      });

      if (scopeKey && requestHash) {
        await saveIdempotency(client, scopeKey, requestHash, 201, tripResponse);
      }

      await client.query('COMMIT');
      res.setHeader('ETag', `"${tripResponse.version}"`);
      res.status(201).json(tripResponse);
    } catch (error: unknown) {
      await client.query('ROLLBACK');
      const pgErr = error as { code?: string };
      if (pgErr.code === '23505') {
        sendError(req, res, 409, 'ID_ALREADY_EXISTS', 'ID chuyến đi đã tồn tại.');
        return;
      }
      console.error('POST /v1/trips failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tạo chuyến đi.');
    } finally {
      client.release();
    }
  });

  router.get(
    '/trips/:tripId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      try {
        const membership = await getActiveMembership(pool, tripId, req.auth!.userId);
        if (!membership) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const result = await pool.query(
          `SELECT t.id,
                  t.name,
                  to_char(t.start_date, 'YYYY-MM-DD') AS "startDate",
                  to_char(t.end_date, 'YYYY-MM-DD') AS "endDate",
                  t.time_zone AS "timeZone",
                  t.owner_member_id AS "ownerMemberId",
                  t.version,
                  t.created_at AS "createdAt",
                  t.updated_at AS "updatedAt",
                  (
                    SELECT COUNT(*)::int
                    FROM trip_members tm2
                    WHERE tm2.trip_id = t.id AND tm2.status = 'active'
                  ) AS "memberCount"
           FROM trips t
           WHERE t.id = $1 AND t.archived_at IS NULL`,
          [tripId],
        );

        const trip = formatTripRow({
          ...result.rows[0],
          myRole: membership.isOwner ? 'owner' : 'member',
        });
        res.setHeader('ETag', `"${trip.version}"`);
        res.json(trip);
      } catch (error) {
        console.error('GET /v1/trips/:tripId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tải chi tiết chuyến đi.');
      }
    },
  );

  router.patch(
    '/trips/:tripId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      const expectedVersion = parseIfMatch(req);
      if (!expectedVersion) {
        sendError(
          req,
          res,
          428,
          'PRECONDITION_REQUIRED',
          'Thiếu header If-Match để kiểm tra phiên bản chuyến đi.',
        );
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const idempotencyKey = req.header('Idempotency-Key')?.trim();
      const scopeKey = idempotencyKey
        ? `${req.auth!.userId}:PATCH:/trips/${tripId}:${idempotencyKey}`
        : null;

      let requestHash: Buffer | null = null;
      if (scopeKey) {
        const check = await checkIdempotency(req, res, scopeKey, body);
        if (check.handled) return;
        requestHash = check.requestHash;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (!membership.isOwner) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            403,
            'FORBIDDEN',
            'Chỉ trưởng đoàn (owner) mới được sửa thông tin chuyến đi.',
          );
          return;
        }

        const currentRes = await client.query(
          `SELECT id, name,
                  to_char(start_date, 'YYYY-MM-DD') AS "startDate",
                  to_char(end_date, 'YYYY-MM-DD') AS "endDate",
                  time_zone AS "timeZone",
                  owner_member_id AS "ownerMemberId",
                  version,
                  created_at AS "createdAt",
                  updated_at AS "updatedAt"
           FROM trips
           WHERE id = $1 AND archived_at IS NULL
           FOR UPDATE`,
          [tripId],
        );

        const currentTrip = formatTripRow(currentRes.rows[0]);
        if (currentTrip.version !== expectedVersion) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'VERSION_CONFLICT',
            'Chuyến đi đã được cập nhật từ thiết bị khác. Vui lòng tải lại.',
            {
              currentVersion: currentTrip.version,
              currentEntity: currentTrip,
            },
          );
          return;
        }

        const nextName =
          body.name !== undefined ? String(body.name).trim() : currentTrip.name;
        const nextStartDate =
          body.startDate !== undefined
            ? String(body.startDate).trim()
            : currentTrip.startDate;
        const nextEndDate =
          body.endDate !== undefined
            ? String(body.endDate).trim()
            : currentTrip.endDate;
        const nextTimeZone =
          body.timeZone !== undefined
            ? String(body.timeZone).trim()
            : currentTrip.timeZone;

        const fields: FieldErrors = {};
        if (!nextName || nextName.length > 80) {
          fields.name = {
            code: 'INVALID_LENGTH',
            message: 'Tên chuyến đi phải từ 1 đến 80 ký tự.',
          };
        }
        if (!isValidDateOnly(nextStartDate)) {
          fields.startDate = {
            code: 'INVALID_DATE',
            message: 'Ngày bắt đầu không hợp lệ.',
          };
        }
        if (!isValidDateOnly(nextEndDate)) {
          fields.endDate = {
            code: 'INVALID_DATE',
            message: 'Ngày kết thúc không hợp lệ.',
          };
        }
        if (!fields.startDate && !fields.endDate && nextStartDate > nextEndDate) {
          fields.endDate = {
            code: 'INVALID_DATE_RANGE',
            message: 'Ngày kết thúc không được trước ngày bắt đầu.',
          };
        }
        if (!isValidTimeZone(nextTimeZone)) {
          fields.timeZone = {
            code: 'INVALID_TIME_ZONE',
            message: 'Múi giờ không hợp lệ.',
          };
        }
        if (Object.keys(fields).length > 0) {
          await client.query('ROLLBACK');
          sendError(req, res, 422, 'VALIDATION_ERROR', 'Thông tin chuyến đi không hợp lệ.', {
            fields,
          });
          return;
        }

        const updatedRes = await client.query(
          `UPDATE trips
           SET name = $2,
               start_date = $3,
               end_date = $4,
               time_zone = $5,
               version = version + 1,
               updated_at = now()
           WHERE id = $1
           RETURNING id, name,
                     to_char(start_date, 'YYYY-MM-DD') AS "startDate",
                     to_char(end_date, 'YYYY-MM-DD') AS "endDate",
                     time_zone AS "timeZone",
                     owner_member_id AS "ownerMemberId",
                     version,
                     created_at AS "createdAt",
                     updated_at AS "updatedAt"`,
          [tripId, nextName, nextStartDate, nextEndDate, nextTimeZone],
        );

        const updatedTrip = formatTripRow({
          ...updatedRes.rows[0],
          myRole: 'owner',
        });
        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'trip',
          tripId,
          'upsert',
          updatedTrip.version,
        );

        if (scopeKey && requestHash) {
          await saveIdempotency(client, scopeKey, requestHash, 200, updatedTrip);
        }

        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'trip',
          entityId: tripId,
          operation: 'upsert',
          version: updatedTrip.version,
          updatedAt: syncRecord.changedAt,
        });

        res.setHeader('ETag', `"${updatedTrip.version}"`);
        res.json(updatedTrip);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('PATCH /v1/trips/:tripId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể cập nhật chuyến đi.');
      } finally {
        client.release();
      }
    },
  );

  router.delete(
    '/trips/:tripId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (!membership.isOwner) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            403,
            'FORBIDDEN',
            'Chỉ trưởng đoàn mới có quyền lưu trữ/xóa chuyến đi.',
          );
          return;
        }

        const updated = await client.query<{ version: number }>(
          `UPDATE trips
           SET archived_at = now(), version = version + 1, updated_at = now()
           WHERE id = $1
           RETURNING version`,
          [tripId],
        );

        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'trip',
          tripId,
          'delete',
          updated.rows[0].version,
        );
        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'trip',
          entityId: tripId,
          operation: 'delete',
          version: updated.rows[0].version,
          updatedAt: syncRecord.changedAt,
        });

        res.status(204).end();
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('DELETE /v1/trips/:tripId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể xóa chuyến đi.');
      } finally {
        client.release();
      }
    },
  );

  router.patch(
    '/trips/:tripId/owner',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const newOwnerMemberId =
        typeof body.newOwnerMemberId === 'string'
          ? body.newOwnerMemberId.trim()
          : '';
      const expectedVersion = parseIfMatch(req);

      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }
      if (!expectedVersion) {
        sendError(req, res, 428, 'PRECONDITION_REQUIRED', 'Thiếu If-Match.');
        return;
      }
      if (!UUID_RE.test(newOwnerMemberId)) {
        sendError(req, res, 422, 'VALIDATION_ERROR', 'Thành viên nhận quyền không hợp lệ.');
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (!membership.isOwner) {
          await client.query('ROLLBACK');
          sendError(req, res, 403, 'FORBIDDEN', 'Chỉ trưởng đoàn mới có thể chuyển quyền.');
          return;
        }
        if (membership.tripVersion !== expectedVersion) {
          await client.query('ROLLBACK');
          sendError(req, res, 409, 'VERSION_CONFLICT', 'Phiên bản chuyến đi đã thay đổi.', {
            currentVersion: membership.tripVersion,
          });
          return;
        }

        const targetRes = await client.query(
          `SELECT id FROM trip_members
           WHERE trip_id = $1 AND id = $2 AND status = 'active'`,
          [tripId, newOwnerMemberId],
        );
        if (!targetRes.rowCount) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            422,
            'VALIDATION_ERROR',
            'Thành viên nhận quyền không còn hoạt động trong chuyến đi.',
          );
          return;
        }

        const updatedRes = await client.query(
          `UPDATE trips
           SET owner_member_id = $2, version = version + 1, updated_at = now()
           WHERE id = $1
           RETURNING id, name,
                     to_char(start_date, 'YYYY-MM-DD') AS "startDate",
                     to_char(end_date, 'YYYY-MM-DD') AS "endDate",
                     time_zone AS "timeZone",
                     owner_member_id AS "ownerMemberId",
                     version,
                     created_at AS "createdAt",
                     updated_at AS "updatedAt"`,
          [tripId, newOwnerMemberId],
        );
        const updatedTrip = formatTripRow({
          ...updatedRes.rows[0],
          myRole: newOwnerMemberId === membership.memberId ? 'owner' : 'member',
        });
        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'trip',
          tripId,
          'upsert',
          updatedTrip.version,
        );
        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'trip',
          entityId: tripId,
          operation: 'upsert',
          version: updatedTrip.version,
          updatedAt: syncRecord.changedAt,
        });

        res.setHeader('ETag', `"${updatedTrip.version}"`);
        res.json(updatedTrip);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('PATCH /v1/trips/:tripId/owner failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể chuyển quyền sở hữu.');
      } finally {
        client.release();
      }
    },
  );

  // ---------------- MEMBERS & INVITES ----------------

  router.get(
    '/trips/:tripId/members',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      try {
        const membership = await getActiveMembership(pool, tripId, req.auth!.userId);
        if (!membership) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const result = await pool.query(
          `SELECT tm.id,
                  tm.trip_id AS "tripId",
                  tm.user_id AS "userId",
                  u.display_name AS "displayName",
                  (tm.id = t.owner_member_id) AS "isOwner",
                  tm.status,
                  tm.joined_at AS "joinedAt",
                  tm.left_at AS "leftAt",
                  tm.version
           FROM trip_members tm
           JOIN users u ON u.id = tm.user_id
           JOIN trips t ON t.id = tm.trip_id
           WHERE tm.trip_id = $1
           ORDER BY (tm.id = t.owner_member_id) DESC, tm.status ASC, tm.joined_at ASC`,
          [tripId],
        );

        res.json({
          items: result.rows.map(formatMemberRow),
          nextCursor: null,
        });
      } catch (error) {
        console.error('GET /v1/trips/:tripId/members failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tải danh sách thành viên.');
      }
    },
  );

  router.post(
    '/trips/:tripId/invites',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      try {
        const membership = await getActiveMembership(pool, tripId, req.auth!.userId);
        if (!membership) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (!membership.isOwner) {
          sendError(
            req,
            res,
            403,
            'FORBIDDEN',
            'Chỉ trưởng đoàn (owner) mới được tạo mã mời thành viên.',
          );
          return;
        }

        const inviteId = crypto.randomUUID();
        // >= 128 bit entropy (16 bytes -> 22 base64url chars)
        const inviteCode = crypto.randomBytes(16).toString('base64url');
        const codeHash = sha256Buffer(inviteCode);
        const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

        await pool.query(
          `INSERT INTO trip_invites (
             id, trip_id, created_by_member_id, code_hash, max_uses, expires_at
           )
           VALUES ($1, $2, $3, $4, 1, $5)`,
          [inviteId, tripId, membership.memberId, codeHash, expiresAt],
        );

        res.status(201).json({
          id: inviteId,
          tripId,
          inviteCode,
          expiresAt: expiresAt.toISOString(),
          maxUses: 1,
        });
      } catch (error) {
        console.error('POST /v1/trips/:tripId/invites failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tạo mã mời.');
      }
    },
  );

  router.delete(
    '/trips/:tripId/invites/:inviteId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const inviteId = String(req.params.inviteId);
      if (!UUID_RE.test(tripId) || !UUID_RE.test(inviteId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy lời mời.');
        return;
      }

      try {
        const membership = await getActiveMembership(pool, tripId, req.auth!.userId);
        if (!membership) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (!membership.isOwner) {
          sendError(req, res, 403, 'FORBIDDEN', 'Chỉ trưởng đoàn mới được thu hồi mã mời.');
          return;
        }

        const result = await pool.query(
          `UPDATE trip_invites
           SET revoked_at = now()
           WHERE id = $1 AND trip_id = $2 AND revoked_at IS NULL`,
          [inviteId, tripId],
        );
        if (!result.rowCount) {
          sendError(req, res, 404, 'NOT_FOUND', 'Mã mời không tồn tại hoặc đã bị thu hồi.');
          return;
        }
        res.status(204).end();
      } catch (error) {
        console.error('DELETE /v1/trips/:tripId/invites/:inviteId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể thu hồi mã mời.');
      }
    },
  );

  router.post(
    '/invites/accept',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const inviteCode =
        typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';

      const idempotencyKey = req.header('Idempotency-Key')?.trim();
      const scopeKey = idempotencyKey
        ? `${req.auth!.userId}:POST:/invites/accept:${idempotencyKey}`
        : null;

      let requestHash: Buffer | null = null;
      if (scopeKey) {
        const check = await checkIdempotency(req, res, scopeKey, { inviteCode });
        if (check.handled) return;
        requestHash = check.requestHash;
      }

      if (!inviteCode) {
        sendError(req, res, 422, 'VALIDATION_ERROR', 'Vui lòng nhập mã mời.', {
          fields: {
            inviteCode: { code: 'REQUIRED', message: 'Thiếu mã mời.' },
          },
        });
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const inviteRes = await client.query<{
          id: string;
          trip_id: string;
          used_at: Date | null;
          used_by_user_id: string | null;
          expires_at: Date;
          revoked_at: Date | null;
          archived_at: Date | null;
          owner_member_id: string;
        }>(
          `SELECT ti.id,
                  ti.trip_id,
                  ti.used_at,
                  ti.used_by_user_id,
                  ti.expires_at,
                  ti.revoked_at,
                  t.archived_at,
                  t.owner_member_id
           FROM trip_invites ti
           JOIN trips t ON t.id = ti.trip_id
           WHERE ti.code_hash = $1
           FOR UPDATE`,
          [sha256Buffer(inviteCode)],
        );

        if (!inviteRes.rowCount) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            404,
            'INVITE_NOT_FOUND',
            'Mã mời không tồn tại. Vui lòng kiểm tra lại.',
          );
          return;
        }

        const invite = inviteRes.rows[0];
        if (
          invite.archived_at ||
          invite.revoked_at ||
          new Date(invite.expires_at).getTime() <= Date.now()
        ) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            410,
            'INVITE_UNAVAILABLE',
            'Mã mời đã hết hạn hoặc đã bị thu hồi.',
          );
          return;
        }

        // Check existing membership for this user in this trip
        const existingMemberRes = await client.query(
          `SELECT tm.id,
                  tm.trip_id AS "tripId",
                  tm.user_id AS "userId",
                  u.display_name AS "displayName",
                  (tm.id = $3) AS "isOwner",
                  tm.status,
                  tm.joined_at AS "joinedAt",
                  tm.left_at AS "leftAt",
                  tm.version
           FROM trip_members tm
           JOIN users u ON u.id = tm.user_id
           WHERE tm.trip_id = $1 AND tm.user_id = $2
           FOR UPDATE`,
          [invite.trip_id, req.auth!.userId, invite.owner_member_id],
        );

        if (
          existingMemberRes.rowCount &&
          existingMemberRes.rows[0].status === 'active'
        ) {
          const memberPayload = formatMemberRow(existingMemberRes.rows[0]);
          if (scopeKey && requestHash) {
            await saveIdempotency(
              client,
              scopeKey,
              requestHash,
              200,
              memberPayload,
            );
          }
          await client.query('COMMIT');
          res.status(200).json(memberPayload);
          return;
        }

        if (invite.used_at && invite.used_by_user_id !== req.auth!.userId) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'INVITE_ALREADY_USED',
            'Mã mời này đã được người khác sử dụng.',
          );
          return;
        }

        let memberRow: Record<string, unknown>;
        if (existingMemberRes.rowCount) {
          // Reactivate previously inactive membership
          const reactivated = await client.query(
            `UPDATE trip_members
             SET status = 'active', left_at = NULL, version = version + 1, updated_at = now()
             WHERE id = $1
             RETURNING id, trip_id AS "tripId", user_id AS "userId", status,
                       joined_at AS "joinedAt", left_at AS "leftAt", version`,
            [existingMemberRes.rows[0].id],
          );
          memberRow = {
            ...reactivated.rows[0],
            displayName: req.auth!.displayName,
            isOwner: false,
          };
        } else {
          const newMemberId = crypto.randomUUID();
          const inserted = await client.query(
            `INSERT INTO trip_members (id, trip_id, user_id, status, version)
             VALUES ($1, $2, $3, 'active', 1)
             RETURNING id, trip_id AS "tripId", user_id AS "userId", status,
                       joined_at AS "joinedAt", left_at AS "leftAt", version`,
            [newMemberId, invite.trip_id, req.auth!.userId],
          );
          memberRow = {
            ...inserted.rows[0],
            displayName: req.auth!.displayName,
            isOwner: false,
          };
        }

        await client.query(
          `UPDATE trip_invites
           SET used_at = now(), used_by_user_id = $2
           WHERE id = $1`,
          [invite.id, req.auth!.userId],
        );

        const memberPayload = formatMemberRow(memberRow);
        const syncRecord = await recordSyncChange(
          client,
          invite.trip_id,
          'tripMember',
          memberPayload.id,
          'upsert',
          memberPayload.version,
        );

        if (scopeKey && requestHash) {
          await saveIdempotency(
            client,
            scopeKey,
            requestHash,
            201,
            memberPayload,
          );
        }

        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId: invite.trip_id,
          cursor: syncRecord.cursor,
          entityType: 'tripMember',
          entityId: memberPayload.id,
          operation: 'upsert',
          version: memberPayload.version,
          updatedAt: syncRecord.changedAt,
        });

        res.status(201).json(memberPayload);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('POST /v1/invites/accept failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tham gia chuyến đi.');
      } finally {
        client.release();
      }
    },
  );

  router.delete(
    '/trips/:tripId/members/me',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (membership.isOwner) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'OWNER_TRANSFER_REQUIRED',
            'Trưởng đoàn cần chuyển quyền sở hữu cho thành viên khác trước khi rời chuyến đi.',
          );
          return;
        }

        const updated = await client.query<{ version: number }>(
          `UPDATE trip_members
           SET status = 'inactive', left_at = now(), version = version + 1, updated_at = now()
           WHERE id = $1
           RETURNING version`,
          [membership.memberId],
        );

        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'tripMember',
          membership.memberId,
          'upsert',
          updated.rows[0].version,
        );
        await client.query('COMMIT');

        realtimeHub.revokeTripAccess(tripId, req.auth!.userId);
        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'tripMember',
          entityId: membership.memberId,
          operation: 'upsert',
          version: updated.rows[0].version,
          updatedAt: syncRecord.changedAt,
        });

        res.status(204).end();
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('DELETE /v1/trips/:tripId/members/me failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể rời chuyến đi.');
      } finally {
        client.release();
      }
    },
  );

  router.delete(
    '/trips/:tripId/members/:memberId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const memberId = String(req.params.memberId);
      if (!UUID_RE.test(tripId) || !UUID_RE.test(memberId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy thành viên.');
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }
        if (!membership.isOwner) {
          await client.query('ROLLBACK');
          sendError(req, res, 403, 'FORBIDDEN', 'Chỉ trưởng đoàn mới được loại thành viên.');
          return;
        }
        if (memberId === membership.ownerMemberId) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'OWNER_TRANSFER_REQUIRED',
            'Không thể loại trưởng đoàn khi chưa chuyển quyền sở hữu.',
          );
          return;
        }

        const targetRes = await client.query<{
          id: string;
          user_id: string;
          version: number;
          status: string;
        }>(
          `SELECT id, user_id, version, status
           FROM trip_members
           WHERE id = $1 AND trip_id = $2
           FOR UPDATE`,
          [memberId, tripId],
        );

        if (!targetRes.rowCount || targetRes.rows[0].status !== 'active') {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Thành viên không tồn tại hoặc đã rời chuyến.');
          return;
        }

        const expectedVersion = parseIfMatch(req);
        if (expectedVersion && expectedVersion !== targetRes.rows[0].version) {
          await client.query('ROLLBACK');
          sendError(req, res, 409, 'VERSION_CONFLICT', 'Dữ liệu thành viên đã thay đổi.', {
            currentVersion: targetRes.rows[0].version,
          });
          return;
        }

        const updated = await client.query<{ version: number }>(
          `UPDATE trip_members
           SET status = 'inactive', left_at = now(), version = version + 1, updated_at = now()
           WHERE id = $1
           RETURNING version`,
          [memberId],
        );

        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'tripMember',
          memberId,
          'upsert',
          updated.rows[0].version,
        );
        await client.query('COMMIT');

        realtimeHub.revokeTripAccess(tripId, targetRes.rows[0].user_id);
        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'tripMember',
          entityId: memberId,
          operation: 'upsert',
          version: updated.rows[0].version,
          updatedAt: syncRecord.changedAt,
        });

        res.status(204).end();
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('DELETE /v1/trips/:tripId/members/:memberId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể loại thành viên.');
      } finally {
        client.release();
      }
    },
  );

  // ---------------- ITINERARY STOPS ----------------

  router.get(
    '/trips/:tripId/stops',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      try {
        const membership = await getActiveMembership(pool, tripId, req.auth!.userId);
        if (!membership) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const dayQuery = req.query.day;
        const params: unknown[] = [tripId];
        let dayClause = '';
        if (dayQuery !== undefined && String(dayQuery).trim() !== '') {
          const dayNum = Number(dayQuery);
          if (!Number.isInteger(dayNum) || dayNum < 1) {
            sendError(req, res, 422, 'VALIDATION_ERROR', 'Tham số day phải là số nguyên >= 1.');
            return;
          }
          params.push(dayNum);
          dayClause = 'AND day_number = $2';
        }

        const result = await pool.query(
          `SELECT id,
                  trip_id AS "tripId",
                  day_number AS day,
                  position,
                  name,
                  note,
                  scheduled_at AS "scheduledAt",
                  latitude,
                  longitude,
                  status,
                  version,
                  created_at AS "createdAt",
                  updated_at AS "updatedAt"
           FROM itinerary_stops
           WHERE trip_id = $1 AND deleted_at IS NULL ${dayClause}
           ORDER BY day_number ASC, position ASC, created_at ASC`,
          params,
        );

        res.json({
          items: result.rows.map(formatStopRow),
          nextCursor: null,
        });
      } catch (error) {
        console.error('GET /v1/trips/:tripId/stops failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tải danh sách điểm dừng.');
      }
    },
  );

  router.post(
    '/trips/:tripId/stops',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      if (!UUID_RE.test(tripId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const idempotencyKey = req.header('Idempotency-Key')?.trim();
      const scopeKey = idempotencyKey
        ? `${req.auth!.userId}:POST:/trips/${tripId}/stops:${idempotencyKey}`
        : null;

      let requestHash: Buffer | null = null;
      if (scopeKey) {
        const check = await checkIdempotency(req, res, scopeKey, body);
        if (check.handled) return;
        requestHash = check.requestHash;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const totalDays = getTripTotalDays(
          membership.tripStartDate,
          membership.tripEndDate,
        );
        const stopId =
          typeof body.id === 'string' && body.id.trim()
            ? body.id.trim()
            : crypto.randomUUID();
        const day = Number(body.day);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const note = typeof body.note === 'string' ? body.note.trim() : '';
        const status =
          typeof body.status === 'string' && body.status.trim()
            ? body.status.trim()
            : 'planned';
        const scheduledAtRaw =
          body.scheduledAt === null || body.scheduledAt === undefined || body.scheduledAt === ''
            ? null
            : String(body.scheduledAt);
        const location = (body.location ?? null) as Record<string, unknown> | null;

        const fields: FieldErrors = {};
        if (!UUID_RE.test(stopId)) {
          fields.id = { code: 'INVALID_UUID', message: 'ID điểm dừng không hợp lệ.' };
        }
        if (!Number.isInteger(day) || day < 1 || day > totalDays) {
          fields.day = {
            code: 'DAY_OUT_OF_RANGE',
            message: `Ngày phải từ 1 đến ${totalDays}.`,
          };
        }
        if (!name || name.length > 120) {
          fields.name = {
            code: 'INVALID_LENGTH',
            message: 'Tên điểm dừng phải từ 1 đến 120 ký tự.',
          };
        }
        if (note.length > 2000) {
          fields.note = {
            code: 'MAX_LENGTH',
            message: 'Ghi chú tối đa 2.000 ký tự.',
          };
        }
        if (!STOP_STATUSES.has(status)) {
          fields.status = {
            code: 'INVALID_STATUS',
            message: 'Trạng thái điểm dừng không hợp lệ.',
          };
        }

        let scheduledAt: Date | null = null;
        if (scheduledAtRaw !== null) {
          const parsed = new Date(scheduledAtRaw);
          if (Number.isNaN(parsed.getTime())) {
            fields.scheduledAt = {
              code: 'INVALID_TIMESTAMP',
              message: 'Thời gian dự kiến không hợp lệ.',
            };
          } else {
            scheduledAt = parsed;
          }
        }

        let latitude: number | null = null;
        let longitude: number | null = null;
        if (location !== null) {
          const lat = Number(location.latitude);
          const lng = Number(location.longitude);
          if (
            !Number.isFinite(lat) ||
            lat < -90 ||
            lat > 90 ||
            !Number.isFinite(lng) ||
            lng < -180 ||
            lng > 180
          ) {
            fields.location = {
              code: 'INVALID_COORDINATES',
              message: 'Tọa độ phải có latitude [-90, 90] và longitude [-180, 180].',
            };
          } else {
            latitude = Number(lat.toFixed(6));
            longitude = Number(lng.toFixed(6));
          }
        }

        if (Object.keys(fields).length > 0) {
          await client.query('ROLLBACK');
          sendError(req, res, 422, 'VALIDATION_ERROR', 'Thông tin điểm dừng chưa hợp lệ.', {
            fields,
          });
          return;
        }

        const posRes = await client.query<{ next_pos: number }>(
          `SELECT COALESCE(MAX(position) + 1, 0)::int AS next_pos
           FROM itinerary_stops
           WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL`,
          [tripId, day],
        );
        const position = posRes.rows[0].next_pos;

        const inserted = await client.query(
          `INSERT INTO itinerary_stops (
             id, trip_id, created_by_member_id, day_number, position,
             name, note, scheduled_at, latitude, longitude, status, version
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)
           RETURNING id, trip_id AS "tripId", day_number AS day, position,
                     name, note, scheduled_at AS "scheduledAt", latitude, longitude,
                     status, version, created_at AS "createdAt", updated_at AS "updatedAt"`,
          [
            stopId,
            tripId,
            membership.memberId,
            day,
            position,
            name,
            note,
            scheduledAt,
            latitude,
            longitude,
            status,
          ],
        );

        const stop = formatStopRow(inserted.rows[0]);
        if (scheduledAt !== null) {
          const finalPos = await sortDayStopsByScheduledTime(
            client,
            tripId,
            day,
            stop.id,
          );
          if (finalPos !== null) {
            stop.position = finalPos;
          }
        }
        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'itineraryStop',
          stop.id,
          'upsert',
          stop.version,
        );

        if (scopeKey && requestHash) {
          await saveIdempotency(client, scopeKey, requestHash, 201, stop);
        }

        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'itineraryStop',
          entityId: stop.id,
          operation: 'upsert',
          version: stop.version,
          updatedAt: syncRecord.changedAt,
        });

        res.setHeader('ETag', `"${stop.version}"`);
        res.status(201).json(stop);
      } catch (error: unknown) {
        await client.query('ROLLBACK');
        const pgErr = error as { code?: string };
        if (pgErr.code === '23505') {
          sendError(req, res, 409, 'ID_ALREADY_EXISTS', 'ID điểm dừng đã tồn tại.');
          return;
        }
        console.error('POST /v1/trips/:tripId/stops failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể thêm điểm dừng.');
      } finally {
        client.release();
      }
    },
  );

  router.get(
    '/trips/:tripId/stops/:stopId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const stopId = String(req.params.stopId);
      if (!UUID_RE.test(tripId) || !UUID_RE.test(stopId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy điểm dừng.');
        return;
      }

      try {
        const membership = await getActiveMembership(pool, tripId, req.auth!.userId);
        if (!membership) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const result = await pool.query(
          `SELECT id, trip_id AS "tripId", day_number AS day, position,
                  name, note, scheduled_at AS "scheduledAt", latitude, longitude,
                  status, version, created_at AS "createdAt", updated_at AS "updatedAt"
           FROM itinerary_stops
           WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL`,
          [stopId, tripId],
        );

        if (!result.rowCount) {
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy điểm dừng.');
          return;
        }

        const stop = formatStopRow(result.rows[0]);
        res.setHeader('ETag', `"${stop.version}"`);
        res.json(stop);
      } catch (error) {
        console.error('GET /v1/trips/:tripId/stops/:stopId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể tải điểm dừng.');
      }
    },
  );

  router.patch(
    '/trips/:tripId/stops/:stopId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const stopId = String(req.params.stopId);
      if (!UUID_RE.test(tripId) || !UUID_RE.test(stopId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy điểm dừng.');
        return;
      }

      const expectedVersion = parseIfMatch(req);
      if (!expectedVersion) {
        sendError(req, res, 428, 'PRECONDITION_REQUIRED', 'Thiếu header If-Match.');
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const idempotencyKey = req.header('Idempotency-Key')?.trim();
      const scopeKey = idempotencyKey
        ? `${req.auth!.userId}:PATCH:/trips/${tripId}/stops/${stopId}:${idempotencyKey}`
        : null;

      let requestHash: Buffer | null = null;
      if (scopeKey) {
        const check = await checkIdempotency(req, res, scopeKey, body);
        if (check.handled) return;
        requestHash = check.requestHash;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const currentRes = await client.query(
          `SELECT id, trip_id AS "tripId", day_number AS day, position,
                  name, note, scheduled_at AS "scheduledAt", latitude, longitude,
                  status, version, created_at AS "createdAt", updated_at AS "updatedAt"
           FROM itinerary_stops
           WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
           FOR UPDATE`,
          [stopId, tripId],
        );

        if (!currentRes.rowCount) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Điểm dừng không tồn tại hoặc đã bị xóa.');
          return;
        }

        const currentStop = formatStopRow(currentRes.rows[0]);
        if (currentStop.version !== expectedVersion) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'VERSION_CONFLICT',
            'Điểm dừng này đã được thành viên khác chỉnh sửa. Vui lòng tải lại.',
            {
              currentVersion: currentStop.version,
              currentEntity: currentStop,
            },
          );
          return;
        }

        const totalDays = getTripTotalDays(
          membership.tripStartDate,
          membership.tripEndDate,
        );
        const nextDay =
          body.day !== undefined ? Number(body.day) : currentStop.day;
        const nextName =
          body.name !== undefined ? String(body.name).trim() : currentStop.name;
        const nextNote =
          body.note !== undefined ? String(body.note).trim() : currentStop.note;
        const nextStatus =
          body.status !== undefined
            ? String(body.status).trim()
            : currentStop.status;

        const fields: FieldErrors = {};
        if (!Number.isInteger(nextDay) || nextDay < 1 || nextDay > totalDays) {
          fields.day = {
            code: 'DAY_OUT_OF_RANGE',
            message: `Ngày phải từ 1 đến ${totalDays}.`,
          };
        }
        if (!nextName || nextName.length > 120) {
          fields.name = {
            code: 'INVALID_LENGTH',
            message: 'Tên điểm dừng phải từ 1 đến 120 ký tự.',
          };
        }
        if (nextNote.length > 2000) {
          fields.note = {
            code: 'MAX_LENGTH',
            message: 'Ghi chú tối đa 2.000 ký tự.',
          };
        }
        if (!STOP_STATUSES.has(nextStatus)) {
          fields.status = {
            code: 'INVALID_STATUS',
            message: 'Trạng thái không hợp lệ.',
          };
        }

        let nextScheduledAt: Date | null = currentStop.scheduledAt
          ? new Date(currentStop.scheduledAt)
          : null;
        if (body.scheduledAt !== undefined) {
          if (body.scheduledAt === null || body.scheduledAt === '') {
            nextScheduledAt = null;
          } else {
            const parsed = new Date(String(body.scheduledAt));
            if (Number.isNaN(parsed.getTime())) {
              fields.scheduledAt = {
                code: 'INVALID_TIMESTAMP',
                message: 'Giờ dự kiến không hợp lệ.',
              };
            } else {
              nextScheduledAt = parsed;
            }
          }
        }

        let nextLat = currentStop.location ? currentStop.location.latitude : null;
        let nextLng = currentStop.location ? currentStop.location.longitude : null;
        if (body.location !== undefined) {
          if (body.location === null) {
            nextLat = null;
            nextLng = null;
          } else {
            const loc = body.location as Record<string, unknown>;
            const lat = Number(loc.latitude);
            const lng = Number(loc.longitude);
            if (
              !Number.isFinite(lat) ||
              lat < -90 ||
              lat > 90 ||
              !Number.isFinite(lng) ||
              lng < -180 ||
              lng > 180
            ) {
              fields.location = {
                code: 'INVALID_COORDINATES',
                message: 'Tọa độ không hợp lệ.',
              };
            } else {
              nextLat = Number(lat.toFixed(6));
              nextLng = Number(lng.toFixed(6));
            }
          }
        }

        if (Object.keys(fields).length > 0) {
          await client.query('ROLLBACK');
          sendError(req, res, 422, 'VALIDATION_ERROR', 'Dữ liệu điểm dừng không hợp lệ.', {
            fields,
          });
          return;
        }

        let nextPosition = currentStop.position;
        if (nextDay !== currentStop.day) {
          const posRes = await client.query<{ next_pos: number }>(
            `SELECT COALESCE(MAX(position) + 1, 0)::int AS next_pos
             FROM itinerary_stops
             WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL`,
            [tripId, nextDay],
          );
          nextPosition = posRes.rows[0].next_pos;
        }

        const updatedRes = await client.query(
          `UPDATE itinerary_stops
           SET day_number = $3,
               position = $4,
               name = $5,
               note = $6,
               scheduled_at = $7,
               latitude = $8,
               longitude = $9,
               status = $10,
               version = version + 1,
               updated_at = now()
           WHERE id = $1 AND trip_id = $2
           RETURNING id, trip_id AS "tripId", day_number AS day, position,
                     name, note, scheduled_at AS "scheduledAt", latitude, longitude,
                     status, version, created_at AS "createdAt", updated_at AS "updatedAt"`,
          [
            stopId,
            tripId,
            nextDay,
            nextPosition,
            nextName,
            nextNote,
            nextScheduledAt,
            nextLat,
            nextLng,
            nextStatus,
          ],
        );

        const updatedStop = formatStopRow(updatedRes.rows[0]);
        const timeOrDayChanged =
          body.scheduledAt !== undefined || nextDay !== currentStop.day;
        if (timeOrDayChanged && nextScheduledAt !== null) {
          const finalPos = await sortDayStopsByScheduledTime(
            client,
            tripId,
            nextDay,
            updatedStop.id,
          );
          if (finalPos !== null) {
            updatedStop.position = finalPos;
          }
        }
        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'itineraryStop',
          updatedStop.id,
          'upsert',
          updatedStop.version,
        );

        if (scopeKey && requestHash) {
          await saveIdempotency(client, scopeKey, requestHash, 200, updatedStop);
        }

        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'itineraryStop',
          entityId: updatedStop.id,
          operation: 'upsert',
          version: updatedStop.version,
          updatedAt: syncRecord.changedAt,
        });

        res.setHeader('ETag', `"${updatedStop.version}"`);
        res.json(updatedStop);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('PATCH /v1/trips/:tripId/stops/:stopId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể cập nhật điểm dừng.');
      } finally {
        client.release();
      }
    },
  );

  router.delete(
    '/trips/:tripId/stops/:stopId',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const stopId = String(req.params.stopId);
      if (!UUID_RE.test(tripId) || !UUID_RE.test(stopId)) {
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy điểm dừng.');
        return;
      }

      const expectedVersion = parseIfMatch(req);
      if (!expectedVersion) {
        sendError(req, res, 428, 'PRECONDITION_REQUIRED', 'Thiếu header If-Match.');
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const membership = await getActiveMembership(
          client,
          tripId,
          req.auth!.userId,
        );
        if (!membership) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
          return;
        }

        const currentRes = await client.query<{ version: number }>(
          `SELECT version
           FROM itinerary_stops
           WHERE id = $1 AND trip_id = $2 AND deleted_at IS NULL
           FOR UPDATE`,
          [stopId, tripId],
        );

        if (!currentRes.rowCount) {
          await client.query('ROLLBACK');
          sendError(req, res, 404, 'NOT_FOUND', 'Điểm dừng không tồn tại hoặc đã bị xóa.');
          return;
        }

        if (currentRes.rows[0].version !== expectedVersion) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'VERSION_CONFLICT',
            'Điểm dừng đã được cập nhật trước đó. Vui lòng tải lại.',
            { currentVersion: currentRes.rows[0].version },
          );
          return;
        }

        const deletedRes = await client.query<{ version: number }>(
          `UPDATE itinerary_stops
           SET deleted_at = now(), version = version + 1, updated_at = now()
           WHERE id = $1 AND trip_id = $2
           RETURNING version`,
          [stopId, tripId],
        );

        const syncRecord = await recordSyncChange(
          client,
          tripId,
          'itineraryStop',
          stopId,
          'delete',
          deletedRes.rows[0].version,
        );
        await client.query('COMMIT');

        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: syncRecord.cursor,
          entityType: 'itineraryStop',
          entityId: stopId,
          operation: 'delete',
          version: deletedRes.rows[0].version,
          updatedAt: syncRecord.changedAt,
        });

        res.status(204).end();
      } catch (error) {
        await client.query('ROLLBACK');
        console.error('DELETE /v1/trips/:tripId/stops/:stopId failed:', error);
        sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể xóa điểm dừng.');
      } finally {
        client.release();
      }
    },
  );

  // Atomic reorder: match both `/trips/:tripId/stops:reorder` (API contract) and `/trips/:tripId/stops/reorder`
  async function handleReorderStops(
    req: AuthedRequest,
    res: Response,
    tripId: string,
  ): Promise<void> {
    if (!UUID_RE.test(tripId)) {
      sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const idempotencyKey = req.header('Idempotency-Key')?.trim();
    const scopeKey = idempotencyKey
      ? `${req.auth!.userId}:POST:/trips/${tripId}/stops:reorder:${idempotencyKey}`
      : null;

    let requestHash: Buffer | null = null;
    if (scopeKey) {
      const check = await checkIdempotency(req, res, scopeKey, body);
      if (check.handled) return;
      requestHash = check.requestHash;
    }

    const day = Number(body.day);
    const items = Array.isArray(body.items)
      ? (body.items as Array<Record<string, unknown>>)
      : null;

    if (!Number.isInteger(day) || day < 1 || !items || items.length === 0) {
      sendError(
        req,
        res,
        422,
        'VALIDATION_ERROR',
        'Danh sách sắp xếp điểm dừng không hợp lệ.',
      );
      return;
    }

    const seenIds = new Set<string>();
    const normalizedItems: Array<{
      stopId: string;
      position: number;
      baseVersion: number;
    }> = [];

    for (let i = 0; i < items.length; i += 1) {
      const raw = items[i];
      const stopId = typeof raw.stopId === 'string' ? raw.stopId.trim() : '';
      const position = Number(raw.position);
      const baseVersion = Number(raw.baseVersion);
      if (
        !UUID_RE.test(stopId) ||
        seenIds.has(stopId) ||
        !Number.isInteger(position) ||
        position < 0 ||
        !Number.isInteger(baseVersion) ||
        baseVersion <= 0
      ) {
        sendError(
          req,
          res,
          422,
          'VALIDATION_ERROR',
          'Mỗi phần tử reorder cần stopId duy nhất, position >= 0 và baseVersion > 0.',
        );
        return;
      }
      seenIds.add(stopId);
      normalizedItems.push({ stopId, position, baseVersion });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const membership = await getActiveMembership(
        client,
        tripId,
        req.auth!.userId,
      );
      if (!membership) {
        await client.query('ROLLBACK');
        sendError(req, res, 404, 'NOT_FOUND', 'Không tìm thấy chuyến đi.');
        return;
      }

      const existingRes = await client.query<{
        id: string;
        position: number;
        version: number;
      }>(
        `SELECT id, position, version
         FROM itinerary_stops
         WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL
         ORDER BY position ASC
         FOR UPDATE`,
        [tripId, day],
      );

      const dbMap = new Map(existingRes.rows.map((row) => [row.id, row]));

      if (dbMap.size !== normalizedItems.length) {
        await client.query('ROLLBACK');
        sendError(
          req,
          res,
          409,
          'VERSION_CONFLICT',
          'Danh sách điểm dừng trong ngày đã thay đổi từ thiết bị khác. Vui lòng tải lại.',
        );
        return;
      }

      for (const item of normalizedItems) {
        const dbRow = dbMap.get(item.stopId);
        if (!dbRow) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            422,
            'VALIDATION_ERROR',
            'Điểm dừng không thuộc ngày hoặc chuyến đi này.',
          );
          return;
        }
        if (dbRow.version !== item.baseVersion) {
          await client.query('ROLLBACK');
          sendError(
            req,
            res,
            409,
            'VERSION_CONFLICT',
            'Thứ tự điểm dừng đã bị thay đổi bởi thành viên khác. Vui lòng tải lại.',
            { currentVersion: dbRow.version },
          );
          return;
        }
      }

      // Pass 1: move all active stops in this day to temporary non-colliding positions
      await client.query(
        `UPDATE itinerary_stops
         SET position = position + 100000
         WHERE trip_id = $1 AND day_number = $2 AND deleted_at IS NULL`,
        [tripId, day],
      );

      // Pass 2: assign final positions and bump version atomically
      const updatedStops: Array<{ id: string; position: number; version: number }> =
        [];
      let lastSync: { cursor: string; changedAt: string } | null = null;

      for (const item of normalizedItems) {
        const upd = await client.query<{
          id: string;
          position: number;
          version: number;
        }>(
          `UPDATE itinerary_stops
           SET position = $3, version = version + 1, updated_at = now()
           WHERE id = $1 AND trip_id = $2
           RETURNING id, position, version`,
          [item.stopId, tripId, item.position],
        );
        const row = upd.rows[0];
        updatedStops.push(row);
        lastSync = await recordSyncChange(
          client,
          tripId,
          'itineraryStop',
          row.id,
          'upsert',
          row.version,
        );
      }

      const responseBody = { day, items: updatedStops };
      if (scopeKey && requestHash) {
        await saveIdempotency(client, scopeKey, requestHash, 200, responseBody);
      }

      await client.query('COMMIT');

      if (lastSync && updatedStops.length > 0) {
        realtimeHub.broadcastEntityChanged({
          eventId: crypto.randomUUID(),
          tripId,
          cursor: lastSync.cursor,
          entityType: 'itineraryStop',
          entityId: updatedStops[0].id,
          operation: 'upsert',
          version: updatedStops[0].version,
          updatedAt: lastSync.changedAt,
        });
      }

      res.json(responseBody);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('POST /v1/trips/:tripId/stops:reorder failed:', error);
      sendError(req, res, 500, 'INTERNAL_ERROR', 'Không thể sắp xếp lại lịch trình.');
    } finally {
      client.release();
    }
  }

  router.post(
    /^\/trips\/([^/]+)\/stops:reorder$/,
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const tripId = String(req.params[0] ?? '');
      await handleReorderStops(req, res, tripId);
    },
  );

  router.post(
    '/trips/:tripId/stops/reorder',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      await handleReorderStops(req, res, String(req.params.tripId));
    },
  );

  return router;
}

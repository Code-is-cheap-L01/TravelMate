import crypto from 'node:crypto';
import type { DbPool } from '../../db/types.js';
import { credentials, hashPassword, matchesPassword } from './password.js';
import { badRequest, conflict, unauthorized, validationError, type FieldError } from '../../errors.js';
import { generateOpaqueToken, sha256Buffer } from '../../utils/crypto.js';
import { assertAllowedFields, isUuid, validateTrimmedString } from '../../utils/validation.js';

const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface GuestAuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
  refreshExpiresAt: string;
  user: {
    id: string;
    displayName: string;
    isGuest: boolean;
  };
}

export interface RefreshAuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
  refreshExpiresAt: string;
}

export interface UserProfileResponse {
  id: string;
  displayName: string;
  isGuest: boolean;
  createdAt: string;
}

export class AuthService {
  constructor(private readonly db: DbPool) {}

  async createGuestSession(body: Record<string, unknown>): Promise<GuestAuthResponse> {
    const errors: Record<string, FieldError> = {};
    const deviceId = isUuid(body.deviceId) ? body.deviceId.toLowerCase() : null;
    if (!deviceId) {
      errors.deviceId = { code: 'INVALID_UUID', message: 'deviceId phải là UUID hợp lệ.' };
    }
    const displayName = validateTrimmedString(body.displayName, 'displayName', 1, 40, errors);

    if (Object.keys(errors).length > 0 || !deviceId || !displayName) {
      throw validationError(errors);
    }

    return this.issue(deviceId, crypto.randomUUID(), displayName, 'guest');
  }

  async passwordSession(body: Record<string, unknown>, mode: 'login' | 'register' | 'upgrade', guestId?: string) {
    const { email, password } = credentials(body);
    if (!isUuid(body.deviceId)) throw badRequest('Thiết bị không hợp lệ.');
    if (mode === 'login') {
      const result = await this.db.query<{user_id: string; display_name: string; password_hash: string}>(
        'SELECT c.user_id, u.display_name, c.password_hash FROM account_credentials c JOIN users u ON u.id=c.user_id WHERE c.email=$1',
        [email]
      );
      const row = result.rows[0];
      if (!await matchesPassword(password, row?.password_hash) || !row) {
        throw unauthorized('INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
      }
      return this.issue(body.deviceId, row.user_id, row.display_name, mode);
    }
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!displayName || displayName.length > 40) throw badRequest('Tên cần có từ 1 đến 40 ký tự.');
    if (mode === 'upgrade' && !guestId) throw unauthorized();
    return this.issue(body.deviceId, guestId ?? crypto.randomUUID(), displayName, mode,
      { email, hash: await hashPassword(password) });
  }

  private async issue(deviceId: string, userId: string, displayName: string,
    mode: 'guest' | 'login' | 'register' | 'upgrade', account?: { email: string; hash: string }): Promise<GuestAuthResponse> {
    const familyId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const accessToken = generateOpaqueToken();
    const refreshToken = generateOpaqueToken();
    const now = Date.now();
    const accessExpiresAt = new Date(now + ACCESS_TOKEN_TTL_MS);
    const refreshExpiresAt = new Date(now + REFRESH_TOKEN_TTL_MS);

    await this.db.withTransaction(async (client) => {
      if (mode === 'upgrade') {
        const updated = await client.query(
          'UPDATE users SET is_guest=false, display_name=$2, updated_at=now() WHERE id=$1 AND is_guest RETURNING id',
          [userId, displayName]
        );
        if (!updated.rows.length) throw conflict('ALREADY_REGISTERED', 'Tài khoản đã được nâng cấp.');
        await client.query('UPDATE auth_token_families SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
      } else if (mode !== 'login') {
        await client.query('INSERT INTO users (id, display_name, is_guest) VALUES ($1,$2,$3)',
          [userId, displayName, mode === 'guest']);
      }
      if (account) {
        const added = await client.query(
          'INSERT INTO account_credentials (user_id,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING user_id',
          [userId, account.email, account.hash]
        );
        if (!added.rows.length) throw conflict('EMAIL_TAKEN', 'Email đã được sử dụng. Hãy đăng nhập.');
      }
      await client.query(
        `INSERT INTO auth_token_families (id, user_id, device_id)
         VALUES ($1, $2, $3)`,
        [familyId, userId, deviceId]
      );
      await client.query(
        `INSERT INTO auth_sessions (
           id, family_id, user_id, access_token_hash, refresh_token_hash,
           access_expires_at, refresh_expires_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          sessionId,
          familyId,
          userId,
          sha256Buffer(accessToken),
          sha256Buffer(refreshToken),
          accessExpiresAt.toISOString(),
          refreshExpiresAt.toISOString(),
        ]
      );
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresAt: accessExpiresAt.toISOString(),
      refreshExpiresAt: refreshExpiresAt.toISOString(),
      user: {
        id: userId,
        displayName,
        isGuest: mode === 'guest',
      },
    };
  }

  async refreshSession(body: Record<string, unknown>): Promise<RefreshAuthResponse> {
    const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';
    if (!refreshToken) {
      throw validationError({
        refreshToken: { code: 'REQUIRED', message: 'refreshToken là bắt buộc.' },
      });
    }

    const tokenHash = sha256Buffer(refreshToken);

    const outcome = await this.db.withTransaction(async (client) => {
      const found = await client.query<{
        id: string;
        family_id: string;
        user_id: string;
        refresh_expires_at: string | Date;
        rotated_at: string | Date | null;
        revoked_at: string | Date | null;
        family_revoked_at: string | Date | null;
      }>(
        `SELECT s.id, s.family_id, s.user_id, s.refresh_expires_at,
                s.rotated_at, s.revoked_at, f.revoked_at AS family_revoked_at
         FROM auth_sessions s
         JOIN auth_token_families f ON f.id = s.family_id
         WHERE s.refresh_token_hash = $1
         LIMIT 1`,
        [tokenHash]
      );

      if (found.rows.length === 0) {
        throw unauthorized();
      }

      const session = found.rows[0];
      if (session.family_revoked_at) {
        throw unauthorized();
      }

      // Reuse of an already-rotated refresh token with a different idempotency key revokes the entire family.
      // Return a marker instead of throwing inside the transaction so the revocation commits!
      if (session.rotated_at) {
        await client.query(
          'UPDATE auth_token_families SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
          [session.family_id]
        );
        await client.query(
          'UPDATE auth_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
          [session.family_id]
        );
        return { reused: true as const };
      }

      if (session.revoked_at) {
        throw unauthorized();
      }

      if (new Date(session.refresh_expires_at).getTime() <= Date.now()) {
        throw unauthorized();
      }

      const newSessionId = crypto.randomUUID();
      const newAccessToken = generateOpaqueToken();
      const newRefreshToken = generateOpaqueToken();
      const now = Date.now();
      const accessExpiresAt = new Date(now + ACCESS_TOKEN_TTL_MS);
      const refreshExpiresAt = new Date(now + REFRESH_TOKEN_TTL_MS);

      await client.query(
        'UPDATE auth_sessions SET rotated_at = now(), revoked_at = now() WHERE id = $1',
        [session.id]
      );

      await client.query(
        `INSERT INTO auth_sessions (
           id, family_id, user_id, access_token_hash, refresh_token_hash,
           access_expires_at, refresh_expires_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          newSessionId,
          session.family_id,
          session.user_id,
          sha256Buffer(newAccessToken),
          sha256Buffer(newRefreshToken),
          accessExpiresAt.toISOString(),
          refreshExpiresAt.toISOString(),
        ]
      );

      return {
        reused: false as const,
        tokens: {
          accessToken: newAccessToken,
          refreshToken: newRefreshToken,
          tokenType: 'Bearer' as const,
          expiresAt: accessExpiresAt.toISOString(),
          refreshExpiresAt: refreshExpiresAt.toISOString(),
        },
      };
    });

    if (outcome.reused) {
      throw unauthorized(
        'REFRESH_TOKEN_REUSE',
        'Refresh token đã được sử dụng trước đó; phiên đăng nhập đã bị thu hồi.'
      );
    }

    return outcome.tokens;
  }

  async getMe(userId: string): Promise<UserProfileResponse> {
    const res = await this.db.query<{
      id: string;
      display_name: string;
      is_guest: boolean;
      created_at: string | Date;
    }>(
      'SELECT id, display_name, is_guest, created_at FROM users WHERE id = $1',
      [userId]
    );

    if (res.rows.length === 0) {
      throw unauthorized();
    }

    const row = res.rows[0];
    return {
      id: row.id,
      displayName: row.display_name,
      isGuest: row.is_guest,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async updateMe(userId: string, body: Record<string, unknown>): Promise<UserProfileResponse> {
    assertAllowedFields(body, ['displayName']);
    const errors: Record<string, FieldError> = {};
    const displayName = validateTrimmedString(body.displayName, 'displayName', 1, 40, errors);
    if (Object.keys(errors).length > 0 || !displayName) {
      throw validationError(errors);
    }

    const res = await this.db.query<{
      id: string;
      display_name: string;
      is_guest: boolean;
      created_at: string | Date;
    }>(
      `UPDATE users
       SET display_name = $1, updated_at = now()
       WHERE id = $2
       RETURNING id, display_name, is_guest, created_at`,
      [displayName, userId]
    );

    if (res.rows.length === 0) {
      throw unauthorized();
    }

    const row = res.rows[0];
    return {
      id: row.id,
      displayName: row.display_name,
      isGuest: row.is_guest,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }
}

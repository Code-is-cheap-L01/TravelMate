import type { NextFunction, Request, Response } from 'express';
import type { DbPool } from '../db/types.js';
import { unauthorized } from '../errors.js';
import { sha256Buffer } from '../utils/crypto.js';

interface AuthSessionRow {
  session_id: string;
  family_id: string;
  user_id: string;
  display_name: string;
  is_guest: boolean;
  access_expires_at: string | Date;
  session_revoked_at: string | Date | null;
  family_revoked_at: string | Date | null;
}

export function createAuthMiddleware(db: DbPool) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.header('Authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw unauthorized();
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw unauthorized();
      }

      const tokenHash = sha256Buffer(token);
      const result = await db.query<AuthSessionRow>(
        `SELECT
           s.id AS session_id,
           s.family_id,
           s.user_id,
           u.display_name,
           u.is_guest,
           s.access_expires_at,
           s.revoked_at AS session_revoked_at,
           f.revoked_at AS family_revoked_at
         FROM auth_sessions s
         JOIN auth_token_families f ON f.id = s.family_id
         JOIN users u ON u.id = s.user_id
         WHERE s.access_token_hash = $1
         LIMIT 1`,
        [tokenHash]
      );

      if (result.rows.length === 0) {
        throw unauthorized();
      }

      const row = result.rows[0];
      const expiresAt = new Date(row.access_expires_at).getTime();
      if (row.session_revoked_at || row.family_revoked_at || expiresAt <= Date.now()) {
        throw unauthorized();
      }

      req.authUser = {
        id: row.user_id,
        displayName: row.display_name,
        isGuest: row.is_guest,
        sessionId: row.session_id,
        familyId: row.family_id,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

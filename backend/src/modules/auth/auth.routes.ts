import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AppConfig } from '../../config.js';
import type { DbPool } from '../../db/types.js';
import { executeIdempotent } from '../../middleware/idempotency.js';
import { createRateLimiter } from '../../middleware/rate-limit.js';
import type { AuthService } from './auth.service.js';

const AUTH_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function createAuthRouter(options: {
  db: DbPool;
  config: AppConfig;
  authService: AuthService;
  requireAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}): Router {
  const { db, config, authService, requireAuth } = options;
  const router = Router();

  const authRateLimit = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxAuth,
    keyFn: (req) => {
      const deviceId =
        req.body && typeof req.body.deviceId === 'string' ? req.body.deviceId : 'no-device';
      return `auth:${req.ip ?? 'unknown'}:${deviceId}:${req.path}`;
    },
  });

  const limitPassword = createRateLimiter({ windowMs: config.rateLimitWindowMs, maxRequests: config.rateLimitMaxAuth });
  for (const mode of ['login', 'register', 'upgrade'] as const) {
    router.post('/auth/' + mode, limitPassword, ...(mode === 'upgrade' ? [requireAuth] : []), async (req, res, next) => {
      try {
        const session = await authService.passwordSession(req.body ?? {}, mode, mode === 'upgrade' ? req.authUser?.id : undefined);
        res.set('Cache-Control', 'no-store').status(mode === 'login' ? 200 : 201).json(session);
      } catch (error) { next(error); }
    });
  }

  router.post('/auth/logout', requireAuth, async (req, res, next) => {
    try {
      await db.query('UPDATE auth_token_families SET revoked_at=now() WHERE id=$1', [req.authUser!.familyId]);
      res.sendStatus(204);
    } catch (error) { next(error); }
  });

  router.post('/auth/guest', authRateLimit, async (req, res, next) => {
    try {
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: 'public:auth:guest',
        encryptWithKey: config.authCacheEncryptionKey,
        expiresAt: new Date(Date.now() + AUTH_CACHE_TTL_MS),
        handler: async () => {
          const result = await authService.createGuestSession(req.body ?? {});
          return { statusCode: 201, body: result };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/refresh', authRateLimit, async (req, res, next) => {
    try {
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: 'public:auth:refresh',
        encryptWithKey: config.authCacheEncryptionKey,
        expiresAt: new Date(Date.now() + AUTH_CACHE_TTL_MS),
        handler: async () => {
          const result = await authService.refreshSession(req.body ?? {});
          return { statusCode: 200, body: result };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const profile = await authService.getMe(req.authUser!.id);
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/me', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const profile = await authService.updateMe(userId, req.body ?? {});
          return { statusCode: 200, body: profile };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

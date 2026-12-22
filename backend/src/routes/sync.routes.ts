import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AppConfig } from '../config.js';
import { createRateLimiter } from '../middleware/rate-limit.js';
import type { RealtimeHub } from '../services/realtime.service.js';
import type { SyncService } from '../services/sync.service.js';
import { parseLimit } from '../utils/validation.js';

export function createSyncRouter(options: {
  config: AppConfig;
  syncService: SyncService;
  realtimeHub: RealtimeHub;
  requireAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}): Router {
  const { config, syncService, realtimeHub, requireAuth } = options;
  const router = Router();

  const syncRateLimit = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxSync,
    keyFn: (req) => `sync:${req.authUser?.id ?? req.ip ?? 'unknown'}:${req.path}`,
  });

  router.post('/sync', requireAuth, syncRateLimit, async (req, res, next) => {
    try {
      const result = await syncService.processBatch(req.authUser!.id, req.body ?? {});
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/sync/changes', requireAuth, async (req, res, next) => {
    try {
      const limit = parseLimit(req.query.limit, 100, 100);
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      const result = await syncService.pullChanges(req.authUser!.id, { cursor, limit });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/sync/snapshot', requireAuth, async (req, res, next) => {
    try {
      const snapshot = await syncService.getSnapshot(req.authUser!.id);
      res.status(200).json(snapshot);
    } catch (err) {
      next(err);
    }
  });

  router.post('/realtime-ticket', requireAuth, syncRateLimit, async (req, res, next) => {
    try {
      const ticket = await realtimeHub.issueTicket(req.authUser!.id);
      res.status(201).json(ticket);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

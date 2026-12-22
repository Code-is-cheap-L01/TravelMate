import { Router, type NextFunction, type Request, type Response } from 'express';
import type { DbPool } from '../../db/types.js';
import { badRequest } from '../../errors.js';
import { executeIdempotent } from '../../middleware/idempotency.js';
import type { StopService } from './stop.service.js';
import {
  assertUuidParam,
  formatEtag,
  parseIfMatchVersion,
  parseLimit,
} from '../../utils/validation.js';

export function createStopRouter(options: {
  db: DbPool;
  stopService: StopService;
  requireAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}): Router {
  const { db, stopService, requireAuth } = options;
  const router = Router();

  router.get('/trips/:tripId/stops', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const limit = parseLimit(req.query.limit, 50, 100);
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      let day: number | undefined;
      if (req.query.day !== undefined && req.query.day !== '') {
        const parsed = Number(req.query.day);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          throw badRequest('Tham số day phải là số nguyên dương.');
        }
        day = parsed;
      }
      const result = await stopService.listStops(req.authUser!.id, tripId, { day, limit, cursor });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/trips/:tripId/stops', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const stop = await stopService.createStop(userId, tripId, req.body ?? {});
          return { statusCode: 201, body: stop, etag: formatEtag(stop.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Literal `:reorder` action path (regex avoids Express treating `:reorder` as a route param)
  router.post(/^\/trips\/([^/]+)\/stops:reorder$/, requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params[0], 'tripId');
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const result = await stopService.reorderStops(userId, tripId, req.body ?? {});
          return { statusCode: 200, body: result };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/trips/:tripId/stops/:stopId', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const stopId = assertUuidParam(req.params.stopId, 'stopId');
      const stop = await stopService.getStop(req.authUser!.id, tripId, stopId);
      res.setHeader('ETag', formatEtag(stop.version));
      res.status(200).json(stop);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/trips/:tripId/stops/:stopId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const stopId = assertUuidParam(req.params.stopId, 'stopId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const stop = await stopService.updateStop(
            userId,
            tripId,
            stopId,
            expectedVersion,
            req.body ?? {}
          );
          return { statusCode: 200, body: stop, etag: formatEtag(stop.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/trips/:tripId/stops/:stopId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const stopId = assertUuidParam(req.params.stopId, 'stopId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          await stopService.deleteStop(userId, tripId, stopId, expectedVersion);
          return { statusCode: 204 };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AppConfig } from '../../config.js';
import type { DbPool } from '../../db/types.js';
import { executeIdempotent } from '../../middleware/idempotency.js';
import { createRateLimiter } from '../../middleware/rate-limit.js';
import type { TripService } from './trip.service.js';
import {
  assertUuidParam,
  formatEtag,
  parseIfMatchVersion,
  parseLimit,
} from '../../utils/validation.js';

export function createTripRouter(options: {
  db: DbPool;
  config: AppConfig;
  tripService: TripService;
  requireAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}): Router {
  const { db, config, tripService, requireAuth } = options;
  const router = Router();

  const inviteRateLimit = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxAuth,
    keyFn: (req) => `invite:${req.authUser?.id ?? req.ip ?? 'unknown'}:${req.path}`,
  });

  router.post('/trips', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const trip = await tripService.createTrip(userId, req.body ?? {});
          return { statusCode: 201, body: trip, etag: formatEtag(trip.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/trips', requireAuth, async (req, res, next) => {
    try {
      const limit = parseLimit(req.query.limit, 50, 100);
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      const result = await tripService.listTrips(req.authUser!.id, { limit, cursor });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/trips/:tripId', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const trip = await tripService.getTrip(req.authUser!.id, tripId);
      res.setHeader('ETag', formatEtag(trip.version));
      res.status(200).json(trip);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/trips/:tripId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const trip = await tripService.updateTrip(userId, tripId, expectedVersion, req.body ?? {});
          return { statusCode: 200, body: trip, etag: formatEtag(trip.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/trips/:tripId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          await tripService.archiveTrip(userId, tripId, expectedVersion);
          return { statusCode: 204 };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/trips/:tripId/owner', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const trip = await tripService.transferOwner(
            userId,
            tripId,
            expectedVersion,
            req.body ?? {}
          );
          return { statusCode: 200, body: trip, etag: formatEtag(trip.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/trips/:tripId/members', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const result = await tripService.listMembers(req.authUser!.id, tripId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Must be registered BEFORE /trips/:tripId/members/:memberId
  router.delete('/trips/:tripId/members/me', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          await tripService.leaveTrip(userId, tripId);
          return { statusCode: 204 };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/trips/:tripId/members/:memberId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const memberId = assertUuidParam(req.params.memberId, 'memberId');
      const ifMatchHeader = req.header('If-Match');
      const expectedVersion = ifMatchHeader ? parseIfMatchVersion(ifMatchHeader) : undefined;
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          await tripService.removeMember(userId, tripId, memberId, expectedVersion);
          return { statusCode: 204 };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/trips/:tripId/invites', requireAuth, inviteRateLimit, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const invite = await tripService.createInvite(userId, tripId);
          return { statusCode: 201, body: invite };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/trips/:tripId/invites/:inviteId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const inviteId = assertUuidParam(req.params.inviteId, 'inviteId');
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          await tripService.revokeInvite(userId, tripId, inviteId);
          return { statusCode: 204 };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/invites/accept', requireAuth, inviteRateLimit, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const { statusCode, member } = await tripService.acceptInvite(userId, req.body ?? {});
          return { statusCode, body: member, etag: formatEtag(member.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

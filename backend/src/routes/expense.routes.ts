import { Router, type NextFunction, type Request, type Response } from 'express';
import type { DbPool } from '../db/types.js';
import { executeIdempotent } from '../middleware/idempotency.js';
import type { ExpenseService } from '../services/expense.service.js';
import {
  assertUuidParam,
  formatEtag,
  parseIfMatchVersion,
  parseLimit,
} from '../utils/validation.js';

export function createExpenseRouter(options: {
  db: DbPool;
  expenseService: ExpenseService;
  requireAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}): Router {
  const { db, expenseService, requireAuth } = options;
  const router = Router();

  router.get('/trips/:tripId/expenses', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const limit = parseLimit(req.query.limit, 50, 100);
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      const result = await expenseService.listExpenses(req.authUser!.id, tripId, { limit, cursor });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/trips/:tripId/expenses', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const expense = await expenseService.createExpense(userId, tripId, req.body ?? {});
          return { statusCode: 201, body: expense, etag: formatEtag(expense.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/trips/:tripId/expenses/:expenseId', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const expenseId = assertUuidParam(req.params.expenseId, 'expenseId');
      const expense = await expenseService.getExpense(req.authUser!.id, tripId, expenseId);
      res.setHeader('ETag', formatEtag(expense.version));
      res.status(200).json(expense);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/trips/:tripId/expenses/:expenseId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const expenseId = assertUuidParam(req.params.expenseId, 'expenseId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          const expense = await expenseService.updateExpense(
            userId,
            tripId,
            expenseId,
            expectedVersion,
            req.body ?? {}
          );
          return { statusCode: 200, body: expense, etag: formatEtag(expense.version) };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/trips/:tripId/expenses/:expenseId', requireAuth, async (req, res, next) => {
    try {
      const userId = req.authUser!.id;
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const expenseId = assertUuidParam(req.params.expenseId, 'expenseId');
      const expectedVersion = parseIfMatchVersion(req.header('If-Match'));
      await executeIdempotent({
        db,
        req,
        res,
        scopeKey: `user:${userId}`,
        handler: async () => {
          await expenseService.deleteExpense(userId, tripId, expenseId, expectedVersion);
          return { statusCode: 204 };
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/trips/:tripId/settlement', requireAuth, async (req, res, next) => {
    try {
      const tripId = assertUuidParam(req.params.tripId, 'tripId');
      const settlement = await expenseService.getSettlement(req.authUser!.id, tripId);
      res.status(200).json(settlement);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

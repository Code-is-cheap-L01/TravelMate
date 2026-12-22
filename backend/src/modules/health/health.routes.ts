import { Router } from 'express';
import type { DbPool } from '../../db/types.js';

export function createHealthRouter(db: DbPool): Router {
  const router = Router();

  const handler = async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
    try {
      await db.query('SELECT 1');
      res.status(200).json({
        status: 'ok',
        service: 'travelmate-backend',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'travelmate-backend',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  };

  router.get('/health', handler);
  router.get('/v1/health', handler);
  return router;
}

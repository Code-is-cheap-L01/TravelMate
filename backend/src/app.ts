import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config.js';
import type { DbPool } from './db/types.js';
import { notFound } from './errors.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { errorHandlerMiddleware } from './middleware/error-handler.js';
import { requestIdMiddleware, safeAccessLogMiddleware } from './middleware/request-id.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createExpenseRouter } from './modules/expense/expense.routes.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createStopRouter } from './modules/stop/stop.routes.js';
import { createSyncRouter } from './modules/sync/sync.routes.js';
import { createTripRouter } from './modules/trip/trip.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { ExpenseService } from './modules/expense/expense.service.js';
import { RealtimeHub } from './modules/realtime/realtime.service.js';
import { StopService } from './modules/stop/stop.service.js';
import { SyncService } from './modules/sync/sync.service.js';
import { TripService } from './modules/trip/trip.service.js';

export interface AppInstance {
  app: Express;
  realtimeHub: RealtimeHub;
}

export function createApp(options: { db: DbPool; config: AppConfig }): AppInstance {
  const { db, config } = options;
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
      exposedHeaders: ['ETag', 'X-Request-Id', 'Retry-After'],
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestIdMiddleware);
  app.use(safeAccessLogMiddleware);

  const realtimeHub = new RealtimeHub(db);
  const authService = new AuthService(db);
  const tripService = new TripService(db, realtimeHub);
  const stopService = new StopService(db, tripService, realtimeHub);
  const expenseService = new ExpenseService(db, tripService, realtimeHub);
  const syncService = new SyncService(db, tripService, stopService, expenseService);
  const requireAuth = createAuthMiddleware(db);

  app.use(createHealthRouter(db));

  const v1 = express.Router();
  v1.use(createAuthRouter({ db, config, authService, requireAuth }));
  v1.use(createTripRouter({ db, config, tripService, requireAuth }));
  v1.use(createStopRouter({ db, stopService, requireAuth }));
  v1.use(createExpenseRouter({ db, expenseService, requireAuth }));
  v1.use(createSyncRouter({ config, syncService, realtimeHub, requireAuth }));

  app.use('/v1', v1);

  app.use((_req, _res, next) => {
    next(notFound('NOT_FOUND', 'Endpoint không tồn tại.'));
  });

  app.use(errorHandlerMiddleware);

  return { app, realtimeHub };
}

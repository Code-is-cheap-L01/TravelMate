import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { runMigrations } from '../../src/db/migrate.js';
import { PgliteDatabase } from '../../src/db/pglite-pool.js';
import type { RealtimeHub } from '../../src/modules/realtime/realtime.service.js';

export interface TestContext {
  db: PgliteDatabase;
  app: ReturnType<typeof createApp>['app'];
  realtimeHub: RealtimeHub;
  close: () => Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  const db = await PgliteDatabase.create();
  await runMigrations(db);
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
  const { app, realtimeHub } = createApp({ db, config });

  return {
    db,
    app,
    realtimeHub,
    close: async () => {
      await realtimeHub.close();
      await db.close();
    },
  };
}

export async function createLiveTestServer(): Promise<
  TestContext & { server: http.Server; baseUrl: string; wsUrl: string }
> {
  const ctx = await createTestContext();
  const server = http.createServer(ctx.app);
  ctx.realtimeHub.attach(server);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const wsUrl = `ws://127.0.0.1:${address.port}/v1/realtime`;

  return {
    ...ctx,
    server,
    baseUrl,
    wsUrl,
    close: async () => {
      await ctx.realtimeHub.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await ctx.db.close();
    },
  };
}

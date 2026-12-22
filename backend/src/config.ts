import crypto from 'node:crypto';
import 'dotenv/config';

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  authCacheEncryptionKey: Buffer;
  corsOrigin: string;
  rateLimitWindowMs: number;
  rateLimitMaxAuth: number;
  rateLimitMaxSync: number;
  enableTestSeed: boolean;
}

const DEFAULT_DEV_ENC_KEY = crypto
  .createHash('sha256')
  .update('travelmate-local-dev-ephemeral-key')
  .digest();

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const rawEnv = env.NODE_ENV ?? 'development';
  const nodeEnv: AppConfig['nodeEnv'] =
    rawEnv === 'production' || rawEnv === 'test' ? rawEnv : 'development';

  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('PORT must be a valid TCP port (1-65535)');
  }

  const databaseUrl = (env.DATABASE_URL ?? '').trim();
  if (nodeEnv === 'production' && !databaseUrl) {
    throw new Error('DATABASE_URL is required in production');
  }

  let authCacheEncryptionKey: Buffer;
  const rawKey = (env.AUTH_CACHE_ENCRYPTION_KEY ?? '').trim();
  if (rawKey) {
    if (!/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      throw new Error('AUTH_CACHE_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)');
    }
    authCacheEncryptionKey = Buffer.from(rawKey, 'hex');
  } else if (nodeEnv === 'production') {
    throw new Error('AUTH_CACHE_ENCRYPTION_KEY is required in production');
  } else {
    authCacheEncryptionKey = DEFAULT_DEV_ENC_KEY;
  }

  return {
    nodeEnv,
    port,
    databaseUrl,
    authCacheEncryptionKey,
    corsOrigin: env.CORS_ORIGIN ?? '*',
    rateLimitWindowMs: Number(env.RATE_LIMIT_WINDOW_MS ?? 60_000),
    rateLimitMaxAuth: Number(env.RATE_LIMIT_MAX_AUTH ?? 30),
    rateLimitMaxSync: Number(env.RATE_LIMIT_MAX_SYNC ?? 60),
    enableTestSeed: env.ENABLE_TEST_SEED === 'true',
  };
}

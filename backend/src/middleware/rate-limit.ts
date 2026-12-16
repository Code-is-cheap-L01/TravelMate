import type { NextFunction, Request, Response } from 'express';
import { rateLimited } from '../errors.js';

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyFn?: (req: Request) => string;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV === 'test' && req.header('X-Enable-Rate-Limit-Test') !== '1') {
      next();
      return;
    }

    const now = Date.now();
    const key = options.keyFn
      ? options.keyFn(req)
      : `${req.ip ?? 'unknown'}:${req.path}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(rateLimited());
      return;
    }

    // Periodic lazy cleanup to prevent unbounded growth
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }

    next();
  };
}

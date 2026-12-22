import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      authUser?: {
        id: string;
        displayName: string;
        isGuest: boolean;
        sessionId: string;
        familyId: string;
      };
    }
  }
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('X-Request-Id')?.trim();
  const requestId = incoming && incoming.length <= 128 ? incoming : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function safeAccessLogMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const durationMs = Date.now() - start;
    // Never log Authorization headers, tokens, invite codes, or request/response bodies
    console.info(
      JSON.stringify({
        level: 'info',
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs,
      })
    );
  });
  next();
}

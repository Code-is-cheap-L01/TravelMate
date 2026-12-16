import type { NextFunction, Request, Response } from 'express';
import { AppError, type ErrorResponseBody } from '../errors.js';

export function errorHandlerMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId ?? 'unknown';

  // Malformed JSON body from express.json()
  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as SyntaxError & { status?: number }).status === 400
  ) {
    const body: ErrorResponseBody = {
      error: {
        code: 'BAD_REQUEST',
        message: 'Nội dung JSON không hợp lệ.',
        fields: {},
        requestId,
        currentVersion: null,
      },
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof AppError) {
    const body: ErrorResponseBody = {
      error: {
        code: err.code,
        message: err.message,
        fields: err.fields,
        requestId,
        currentVersion: err.currentVersion,
        ...(err.currentEntity ? { currentEntity: err.currentEntity } : {}),
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  // Never leak stack trace, SQL, or secrets in response body
  if (process.env.NODE_ENV !== 'test') {
    console.error(
      JSON.stringify({
        level: 'error',
        requestId,
        message: err instanceof Error ? err.message : 'Unexpected error',
      })
    );
  }

  const body: ErrorResponseBody = {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau.',
      fields: {},
      requestId,
      currentVersion: null,
    },
  };
  res.status(500).json(body);
}

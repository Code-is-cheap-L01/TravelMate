import type { Request, Response } from 'express';
import type { DbPool } from '../db/types.js';
import { badRequest, conflict } from '../errors.js';
import { decryptJson, encryptJson, hashRequestPayload } from '../utils/crypto.js';

interface IdempotencyRow {
  method: string;
  path: string;
  request_hash: Buffer | Uint8Array;
  status_code: number;
  response_body_encrypted: string | null;
  response_body_json: unknown;
  response_etag: string | null;
  expires_at: string | Date | null;
}

export interface IdempotentExecutionResult {
  statusCode: number;
  body?: unknown;
  etag?: string;
}

export function requireIdempotencyKey(req: Request): string {
  const key = req.header('Idempotency-Key')?.trim();
  if (!key || key.length > 128) {
    throw badRequest('Header Idempotency-Key là bắt buộc cho thao tác ghi dữ liệu.');
  }
  return key;
}

/**
 * Executes a handler with Idempotency-Key deduplication and payload mismatch protection.
 * Supports AES-256-GCM encrypted caching for auth endpoints containing tokens.
 */
export async function executeIdempotent(options: {
  db: DbPool;
  req: Request;
  res: Response;
  scopeKey: string;
  encryptWithKey?: Buffer;
  expiresAt?: Date | null;
  handler: () => Promise<IdempotentExecutionResult>;
}): Promise<void> {
  const { db, req, res, scopeKey, encryptWithKey, expiresAt = null, handler } = options;
  const idempotencyKey = requireIdempotencyKey(req);
  const method = req.method.toUpperCase();
  const path = req.baseUrl + req.path;
  const requestHash = hashRequestPayload(method, path, req.body);

  const existing = await db.query<IdempotencyRow>(
    `SELECT method, path, request_hash, status_code, response_body_encrypted,
            response_body_json, response_etag, expires_at
     FROM idempotency_records
     WHERE scope_key = $1 AND idempotency_key = $2
     LIMIT 1`,
    [scopeKey, idempotencyKey]
  );

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    const isExpired = row.expires_at ? new Date(row.expires_at).getTime() <= Date.now() : false;
    if (!isExpired) {
      const storedHash = Buffer.from(row.request_hash);
      if (row.method !== method || row.path !== path || !storedHash.equals(requestHash)) {
        throw conflict(
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency-Key đã được sử dụng cho yêu cầu khác.'
        );
      }

      if (row.response_etag) {
        res.setHeader('ETag', row.response_etag);
      }
      if (row.status_code === 204) {
        res.status(204).send();
        return;
      }

      const body =
        row.response_body_encrypted && encryptWithKey
          ? decryptJson(row.response_body_encrypted, encryptWithKey)
          : row.response_body_json;

      res.status(row.status_code).json(body);
      return;
    }

    await db.query(
      'DELETE FROM idempotency_records WHERE scope_key = $1 AND idempotency_key = $2',
      [scopeKey, idempotencyKey]
    );
  }

  const outcome = await handler();

  const encryptedBody =
    encryptWithKey && outcome.body !== undefined
      ? encryptJson(outcome.body, encryptWithKey)
      : null;
  const plainJsonBody =
    !encryptWithKey && outcome.body !== undefined ? JSON.stringify(outcome.body) : null;

  await db.query(
    `INSERT INTO idempotency_records (
       scope_key, idempotency_key, method, path, request_hash,
       status_code, response_body_encrypted, response_body_json, response_etag, expires_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
     ON CONFLICT (scope_key, idempotency_key) DO NOTHING`,
    [
      scopeKey,
      idempotencyKey,
      method,
      path,
      requestHash,
      outcome.statusCode,
      encryptedBody,
      plainJsonBody,
      outcome.etag ?? null,
      expiresAt ? expiresAt.toISOString() : null,
    ]
  );

  if (outcome.etag) {
    res.setHeader('ETag', outcome.etag);
  }
  if (outcome.statusCode === 204) {
    res.status(204).send();
    return;
  }
  res.status(outcome.statusCode).json(outcome.body);
}

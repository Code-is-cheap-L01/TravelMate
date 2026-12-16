import crypto from 'node:crypto';

/**
 * Generates an opaque bearer token with 256 bits of cryptographic entropy.
 */
export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Generates an invite code with 128 bits of cryptographic entropy.
 */
export function generateInviteCode(): string {
  return crypto.randomBytes(16).toString('base64url');
}

/**
 * Computes raw 32-byte SHA-256 digest for storing hashed tokens/invites in bytea columns.
 */
export function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Computes stable SHA-256 hash of a request payload for idempotency payload verification.
 */
export function hashRequestPayload(method: string, path: string, body: unknown): Buffer {
  const canonical = JSON.stringify({
    method: method.toUpperCase(),
    path,
    body: sortKeysDeep(body ?? null),
  });
  return sha256Buffer(canonical);
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = sortKeysDeep(obj[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Encrypts sensitive JSON payloads (such as idempotent auth responses) with AES-256-GCM.
 */
export function encryptJson(payload: unknown, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptJson<T = unknown>(encoded: string, key: Buffer): T {
  const parts = encoded.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const data = Buffer.from(dataB64, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

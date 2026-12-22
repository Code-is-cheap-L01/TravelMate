import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptJson, encryptJson, generateInviteCode, generateOpaqueToken } from '../../src/utils/crypto.js';
import {
  calcTripDayCount,
  isValidIanaTimeZone,
  isValidIsoDate,
  parseIfMatchVersion,
} from '../../src/utils/validation.js';

describe('Validation and cryptography utilities', () => {
  it('validates ISO dates and IANA timezones accurately', () => {
    expect(isValidIsoDate('2026-12-20')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('20-12-2026')).toBe(false);
    expect(calcTripDayCount('2026-12-20', '2026-12-22')).toBe(3);

    expect(isValidIanaTimeZone('Asia/Ho_Chi_Minh')).toBe(true);
    expect(isValidIanaTimeZone('Invalid/Timezone_XYZ')).toBe(false);
  });

  it('parses If-Match ETag headers and rejects missing/malformed values', () => {
    expect(parseIfMatchVersion('"7"')).toBe(7);
    expect(parseIfMatchVersion('W/"12"')).toBe(12);
    expect(parseIfMatchVersion('3')).toBe(3);
    expect(() => parseIfMatchVersion(undefined)).toThrow();
    expect(() => parseIfMatchVersion('"abc"')).toThrow();
  });

  it('generates high-entropy opaque tokens and round-trips AES-256-GCM encryption', () => {
    const token = generateOpaqueToken();
    const invite = generateInviteCode();
    expect(Buffer.from(token, 'base64url').length).toBeGreaterThanOrEqual(32);
    expect(Buffer.from(invite, 'base64url').length).toBeGreaterThanOrEqual(16);

    const key = crypto.randomBytes(32);
    const payload = { accessToken: token, userId: crypto.randomUUID() };
    const encrypted = encryptJson(payload, key);
    expect(encrypted).not.toContain(token);
    expect(decryptJson(encrypted, key)).toEqual(payload);
  });
});

import { badRequest, preconditionRequired, validationError, type FieldError } from '../errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function assertUuid(value: unknown, fieldName: string): string {
  if (!isUuid(value)) {
    throw validationError({
      [fieldName]: { code: 'INVALID_UUID', message: `${fieldName} phải là UUID hợp lệ.` },
    });
  }
  return value.toLowerCase();
}

export function assertUuidParam(value: unknown, paramName: string): string {
  if (!isUuid(value)) {
    throw badRequest(`Tham số ${paramName} không phải UUID hợp lệ.`);
  }
  return value.toLowerCase();
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export function isValidIsoDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

export function isValidIanaTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.trim().length === 0) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function calcTripDayCount(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.floor((end - start) / 86_400_000) + 1;
}

/**
 * Formats an instant into YYYY-MM-DD in the given IANA timezone.
 */
export function formatDateInTimeZone(isoDateTime: string, timeZone: string): string {
  const date = new Date(isoDateTime);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

export function validateTrimmedString(
  value: unknown,
  field: string,
  minLen: number,
  maxLen: number,
  errors: Record<string, FieldError>
): string | null {
  if (typeof value !== 'string') {
    errors[field] = { code: 'INVALID_TYPE', message: `${field} phải là chuỗi.` };
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    errors[field] = {
      code: 'INVALID_LENGTH',
      message: `${field} phải dài từ ${minLen} đến ${maxLen} ký tự.`,
    };
    return null;
  }
  return trimmed;
}

export function assertAllowedFields(
  body: Record<string, unknown>,
  allowed: readonly string[]
): void {
  const allowedSet = new Set(allowed);
  const errors: Record<string, FieldError> = {};
  for (const key of Object.keys(body)) {
    if (!allowedSet.has(key)) {
      errors[key] = {
        code: 'FIELD_NOT_ALLOWED',
        message: `Trường '${key}' không được phép cập nhật.`,
      };
    }
  }
  if (Object.keys(errors).length > 0) {
    throw validationError(errors);
  }
}

export function parseIfMatchVersion(headerValue: string | undefined): number {
  if (!headerValue || headerValue.trim().length === 0) {
    throw preconditionRequired();
  }
  const normalized = headerValue.trim().replace(/^W\//i, '').replace(/^"|"$/g, '');
  if (!/^\d+$/.test(normalized)) {
    throw badRequest('Header If-Match phải có định dạng số phiên bản hợp lệ (ví dụ: "1").');
  }
  const version = Number(normalized);
  if (!Number.isSafeInteger(version) || version <= 0) {
    throw badRequest('Header If-Match phải là số nguyên dương.');
  }
  return version;
}

export function formatEtag(version: number): string {
  return `"${version}"`;
}

export function parseLimit(raw: unknown, defaultLimit = 50, maxLimit = 100): number {
  if (raw === undefined || raw === null || raw === '') return defaultLimit;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0 || num > maxLimit) {
    throw badRequest(`Tham số limit phải là số nguyên từ 1 đến ${maxLimit}.`);
  }
  return num;
}

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { badRequest, rateLimited } from '../../errors.js';

export function credentials(body: Record<string, unknown>) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw badRequest('Email không hợp lệ.');
  }
  if (password.length < 8 || password.length > 128 || !password.trim()) {
    throw badRequest('Mật khẩu cần từ 8 đến 128 ký tự.');
  }
  return { email, password };
}

// Limit concurrent memory use on the small Render instance.
let active = 0;
async function derive(password: string, salt: Buffer) {
  if (active >= 2) throw rateLimited();
  active++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
        (err, key) => err ? reject(err) : resolve(key));
    });
  } finally {
    active--;
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return ['scrypt-v1', salt.toString('hex'), hash.toString('hex')].join('$');
}

export async function matchesPassword(password: string, encoded?: string) {
  const [version, salt, hash] = (encoded ?? '').split('$');
  const actual = await derive(password, salt ? Buffer.from(salt, 'hex') : randomBytes(16));
  const expected = Buffer.from(hash || '', 'hex');
  return version === 'scrypt-v1' && expected.length === actual.length && timingSafeEqual(actual, expected);
}

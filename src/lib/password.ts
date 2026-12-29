import { randomBytes, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(derive) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const N = 32768, R = 8, P = 1, LEN = 64;
const OPTS = { N, r: R, p: P, maxmem: 64 * 1024 * 1024 };

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 256;

export function checkPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < PASSWORD_MIN || value.length > PASSWORD_MAX)
    throw new Error(`Use a password of ${PASSWORD_MIN}–${PASSWORD_MAX} characters.`);
  return value;
}

/** Self-describing format: scrypt$N$r$p$salt$hash */
export async function hashPassword(password: string): Promise<string> {
  checkPassword(password);
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, LEN, OPTS);
  return `scrypt$${N}$${R}$${P}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

const DUMMY_SALT = Buffer.alloc(16);

/** Constant-work verification: unknown users/garbage hashes still spend one scrypt. */
export async function verifyPassword(password: string, encoded: string | null | undefined): Promise<boolean> {
  const parts = String(encoded ?? '').split('$');
  const ok = parts.length === 6 && parts[0] === 'scrypt' && Number(parts[1]) === N && Number(parts[2]) === R && Number(parts[3]) === P
    && /^[a-f0-9]{32}$/.test(parts[4]) && /^[a-f0-9]{128}$/.test(parts[5]);
  const computed = await scrypt(password, ok ? Buffer.from(parts[4], 'hex') : DUMMY_SALT, LEN, OPTS);
  return ok && timingSafeEqual(computed, Buffer.from(parts[5], 'hex'));
}

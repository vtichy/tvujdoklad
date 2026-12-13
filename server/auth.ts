import { pbkdf2, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(pbkdf2);
export const secret = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
// Public correlation only: never accepted as an authentication or revocation credential.
export const sessionReference = (token: string) =>
  token.includes('.')
    ? token.split('.')[0]
    : digest('tvujdoklad:session-reference:v1:' + digest(token));
export async function passwordHash(password: string, salt = randomBytes(16).toString('hex')) {
  return `pbkdf2:600000:${salt}:${(await derive(password, salt, 600000, 32, 'sha256')).toString('hex')}`;
}
export async function checkPassword(password: string, hash: string) {
  const pieces = hash.split(':');
  if (pieces.length !== 4 || pieces[0] !== 'pbkdf2' || pieces[1] !== '600000') return false;
  const expected = Buffer.from(hash);
  const actual = Buffer.from(await passwordHash(password, pieces[2]));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function reject(status: number, code: string, message: string): never {
  throw new HttpError(status, code, message);
}
const attempts = new Map<string, { count: number; reset: number }>();
export function rateLimit(key: string, limit: number) {
  const now = Date.now();
  if (attempts.size > 10000)
    for (const [key, entry] of attempts) if (entry.reset < now) attempts.delete(key);
  if (!attempts.has(key) && attempts.size >= 20000)
    reject(429, 'RATE_LIMITED', 'Too many authentication attempts.');
  const entry = attempts.get(key);
  if (!entry || entry.reset < now) attempts.set(key, { count: 1, reset: now + 600000 });
  else {
    if (++entry.count > limit) reject(429, 'RATE_LIMITED', 'Too many authentication attempts.');
  }
}

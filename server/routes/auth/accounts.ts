import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ServerConfig } from '../../config.ts';
import { body, clientAddress } from '../../http.ts';
import type { Store } from '../../store.ts';
import { digest, rateLimit, reject, secret, sessionReference } from '../../auth.ts';
import { mailReady } from '../../mail.ts';

export type Account = { id: string; email: string; password: string; verified_at: number | null };

export function signedInAccount(store: Store, request: IncomingMessage): Account {
  const token = request.headers.cookie
    ?.split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith('dock_session='))
    ?.slice(13);
  if (!token || token.length > 100)
    reject(401, 'AUTHENTICATION_REQUIRED', 'Authentication required.');
  const result = store.db
    .prepare(
      'SELECT a.* FROM account a JOIN session s ON s.account_id=a.id WHERE s.token=? AND s.expires>? AND a.verified_at IS NOT NULL',
    )
    .get(digest(token), Date.now()) as Account | undefined;
  return result ?? reject(401, 'AUTHENTICATION_REQUIRED', 'Authentication required.');
}

export const sessionCookie = (request: IncomingMessage) =>
  request.headers.cookie?.match(/(?:^|;\s*)dock_session=([^;]+)/)?.[1];

const DAY_MS = 86_400_000;
const rememberedSuffix = '.remembered';

/**
 * The token itself says whether its device stays signed in. The database stores the digest of the
 * whole token, so a cookie edited to claim a longer session is not recognized.
 */
export const sessionToken = (reference: string, remembered: boolean) =>
  `${reference}.${secret()}${remembered ? rememberedSuffix : ''}`;
export const isRemembered = (token = '') => token.endsWith(rememberedSuffix);
export const sessionLifetime = (token: string) => (isRemembered(token) ? 30 : 7) * DAY_MS;
/**
 * The cookies of a remembered session last a year, because they are set only at login. A cookie
 * sent again with a later response could arrive after a newer login and replace its cookie.
 */
export const sessionCookieAge = (token: string) => (isRemembered(token) ? 365 : 7) * 86_400;

/** Every use of a remembered session moves its expiry, written at most once a day. */
export function extendSession(store: Store, request: IncomingMessage) {
  const token = sessionCookie(request);
  if (!token || !isRemembered(token)) return;
  const expires = Date.now() + sessionLifetime(token);
  store.db
    .prepare('UPDATE session SET expires=? WHERE token=? AND expires<?')
    .run(expires, digest(token), expires - DAY_MS);
}

export function setSessionCookie(
  config: ServerConfig,
  response: ServerResponse,
  value: string,
  age: number,
) {
  response.setHeader('Set-Cookie', [
    `dock_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${config.secureCookies ? '; Secure' : ''}`,
    `dock_session_ref=${value ? sessionReference(value) : ''}; Path=/; SameSite=Strict; Max-Age=${age}${config.secureCookies ? '; Secure' : ''}`,
  ]);
}

export function accountByEmail(store: Store, email: string) {
  return store.db.prepare('SELECT * FROM account WHERE email=?').get(email) as Account | undefined;
}

/** The request's normalized email and password, rate limited per address and per email. */
export async function credentials(
  config: ServerConfig,
  request: IncomingMessage,
  needsPassword = true,
) {
  const input = (await body(request)) as {
    email?: string;
    password?: string;
    code?: string;
    sessionRef?: unknown;
    remember?: unknown;
    acceptedVersion?: string;
    setup?: { id?: unknown; kind?: unknown; sourceId?: unknown };
  };
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input?.password === 'string' ? input.password : '';
  rateLimit('ip:' + clientAddress(request, config.trustProxy), 100);
  rateLimit('email:' + digest(email), 15);
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    (needsPassword && (password.length < 14 || password.length > 256))
  )
    reject(400, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  return { ...input, email, password };
}

export function requireMail(config: ServerConfig) {
  if (!mailReady(config)) reject(503, 'MAIL_UNAVAILABLE', 'Account email is not configured.');
}

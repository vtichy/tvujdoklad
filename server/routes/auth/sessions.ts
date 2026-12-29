import { randomUUID } from 'node:crypto';
import type { AccountRoute, Route, ServerContext } from '../../app.ts';
import { body, json } from '../../http.ts';
import { checkPassword, digest, passwordHash, reject, sessionReference } from '../../auth.ts';
import { uuid } from '../../validation.ts';
import {
  accountByEmail,
  credentials,
  isRemembered,
  sessionCookie,
  sessionCookieAge,
  sessionLifetime,
  sessionToken,
  setSessionCookie,
} from './accounts.ts';
import { issueChallenge } from './challenges.ts';

/** Signing in and out, and the signed-in account. */
export function sessionRoutes(context: ServerContext) {
  const { config, store } = context;

  const login: Route = async (request, response) => {
    const input = await credentials(config, request);
    const who = accountByEmail(store, input.email);
    const valid = who
      ? await checkPassword(input.password, who.password)
      : (await passwordHash(input.password), false);
    const current = who
      ? (store.db.prepare('SELECT password FROM account WHERE id=?').get(who.id) as {
          password: string;
        })
      : null;
    if (!who || !valid || current?.password !== who.password)
      reject(401, 'INVALID_CREDENTIALS', 'Email or password does not match.');
    if (who.verified_at === null) {
      issueChallenge(context, who, 'verify-email');
      return json(response, 200, { verificationRequired: true });
    }
    if (input.sessionRef !== undefined && !uuid(input.sessionRef))
      reject(400, 'INVALID_SESSION_REFERENCE', 'Invalid login reference.');
    const token = sessionToken(input.sessionRef ?? randomUUID(), input.remember === true);
    store.transaction(() => {
      const previous = sessionCookie(request);
      if (previous) store.db.prepare('DELETE FROM session WHERE token=?').run(digest(previous));
      store.db.prepare('DELETE FROM session WHERE expires<?').run(Date.now());
      store.db
        .prepare('INSERT INTO session VALUES(?,?,?)')
        .run(digest(token), who.id, Date.now() + sessionLifetime(token));
    });
    setSessionCookie(config, response, token, sessionCookieAge(token));
    return json(response, 200, {
      id: who.id,
      email: who.email,
      sessionRef: sessionReference(token),
      remembered: isRemembered(token),
    });
  };

  const logout: Route = async (request, response) => {
    const token = sessionCookie(request) ?? '';
    const hash = digest(token);
    const session = store.db.prepare('SELECT account_id FROM session WHERE token=?').get(hash);
    const expectedAccount = request.headers['x-tvujdoklad-account'];
    const input = (await body(request, 4096)) as { sessionRef?: unknown };
    // The exact public reference must match the cookie. Also enforce the
    // expected account when the caller already knows its identity.
    if (session && expectedAccount && expectedAccount !== session.account_id)
      reject(409, 'ACCOUNT_CHANGED', 'The signed-in account changed.');
    if (session && input.sessionRef !== sessionReference(token))
      reject(409, 'SESSION_CHANGED', 'The signed-in session changed.');
    store.db.prepare('DELETE FROM session WHERE token=?').run(hash);
    // A delayed response must not clear a newer login cookie.
    return json(response, 200, { ok: true });
  };

  const setup: AccountRoute = async (_request, response, who) => {
    const setup =
      store.db
        .prepare('SELECT id,kind,source_id AS sourceId FROM account_setup WHERE account_id=?')
        .get(who.id) ?? null;
    return json(response, 200, { setup });
  };

  const me: AccountRoute = async (request, response, who) =>
    json(response, 200, {
      id: who.id,
      email: who.email,
      sessionRef: sessionReference(sessionCookie(request) ?? ''),
      remembered: isRemembered(sessionCookie(request)),
    });

  return { login, logout, setup, me };
}

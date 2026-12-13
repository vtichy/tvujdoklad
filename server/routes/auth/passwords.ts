import { randomUUID } from 'node:crypto';
import type { AccountRoute, Route, ServerContext } from '../../app.ts';
import { body, json } from '../../http.ts';
import { checkPassword, passwordHash, rateLimit, reject } from '../../auth.ts';
import { maxManifest, objectIds, storedEnvelope, uuid } from '../../validation.ts';
import { requireStorage } from '../storage.ts';
import { accountByEmail, credentials, requireMail, setSessionCookie } from './accounts.ts';
import { consumeChallenge, issueChallenge } from './challenges.ts';

/** A forgotten password reset by email code, and a password change of the signed-in account. */
export function passwordRoutes(context: ServerContext) {
  const { config, store, mail } = context;

  const forgotPassword: Route = async (request, response) => {
    requireMail(config);
    const who = accountByEmail(store, (await credentials(config, request, false)).email);
    if (who) issueChallenge(context, who, 'reset-password');
    return json(response, 200, { ok: true });
  };

  const resetPassword: Route = async (request, response) => {
    const input = await credentials(config, request);
    const who = accountByEmail(store, input.email);
    const hash = await passwordHash(input.password);
    // Consume after derivation: no async gap may let two requests use one code.
    consumeChallenge(store, who, 'reset-password', input.code, (account) => {
      store.db
        .prepare('UPDATE account SET password=?,verified_at=COALESCE(verified_at,?) WHERE id=?')
        .run(hash, Date.now(), account.id);
      store.db.prepare('DELETE FROM session WHERE account_id=?').run(account.id);
      store.db.prepare('DELETE FROM account_challenge WHERE account_id=?').run(account.id);
      store.db
        .prepare('DELETE FROM mail_outbox WHERE account_id=? AND code IS NOT NULL')
        .run(account.id);
      mail.enqueue(account.id, 'password-changed');
    });
    setSessionCookie(config, response, '', 0);
    return json(response, 200, { ok: true });
  };

  const changePassword: AccountRoute = async (request, response, who) => {
    requireStorage(context, who.id);
    const input = (await body(request, maxManifest + 4096)) as {
      currentPassword?: string;
      password?: string;
      envelope?: unknown;
      expected?: string;
      recordIds: unknown;
    };
    if (
      typeof input.currentPassword !== 'string' ||
      typeof input.password !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.password) ||
      !uuid(input.expected)
    )
      reject(400, 'INVALID_CREDENTIALS', 'Invalid credentials.');
    rateLimit('password:' + who.id, 10);
    if (!(await checkPassword(input.currentPassword, who.password)))
      reject(401, 'INVALID_CREDENTIALS', 'Current password does not match.');
    const envelope = storedEnvelope(input.envelope);
    const records = objectIds(input.recordIds);
    const hash = await passwordHash(input.password);
    const revision = randomUUID();
    store.transaction(() => {
      const account = store.db.prepare('SELECT password FROM account WHERE id=?').get(who.id) as {
        password: string;
      };
      if (account.password !== who.password)
        reject(409, 'ACCOUNT_CHANGED', 'Account credentials changed.');
      const current = store.storedVault(who.id);
      if (!current || current.revision !== input.expected)
        reject(409, 'REMOTE_WRITE_CONFLICT', 'The stored archive changed.');
      const database = store.evidence(who.id);
      const previous = database.read();
      if (!previous || envelope.id !== previous.id || envelope.parent !== previous.revision)
        reject(400, 'INVALID_CIPHERTEXT', 'Invalid replacement vault identity.');
      database.write(envelope, previous.revision, {}, undefined, records);
      if (store.usedBytes(who.id) > config.quotaBytes)
        reject(413, 'QUOTA_EXCEEDED', 'Storage quota exceeded.');
      store.saveVault(who.id, revision, current.revision);
      store.db.prepare('UPDATE account SET password=? WHERE id=?').run(hash, who.id);
      store.db.prepare('DELETE FROM session WHERE account_id=?').run(who.id);
      store.db
        .prepare('DELETE FROM account_challenge WHERE account_id=? AND purpose=?')
        .run(who.id, 'reset-password');
      store.db
        .prepare('DELETE FROM mail_outbox WHERE account_id=? AND event=? AND sent_at IS NULL')
        .run(who.id, 'reset-password');
      mail.enqueue(who.id, 'password-changed');
    });
    setSessionCookie(config, response, '', 0);
    return json(response, 200, { revision });
  };

  return { forgotPassword, resetPassword, changePassword };
}

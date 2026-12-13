import { randomUUID } from 'node:crypto';
import type { Route, ServerContext } from '../../app.ts';
import { json } from '../../http.ts';
import { operatorReady } from '../../config.ts';
import { mailReady } from '../../mail.ts';
import { passwordHash, reject } from '../../auth.ts';
import { uuid } from '../../validation.ts';
import { accountByEmail, credentials, requireMail } from './accounts.ts';
import { consumeChallenge, issueChallenge } from './challenges.ts';

/** Registration and email verification. */
export function registrationRoutes(context: ServerContext) {
  const { config, store } = context;

  const register: Route = async (request, response) => {
    if (!config.registrationOpen || (!config.selfHosted && !operatorReady(config)))
      reject(403, 'REGISTRATION_CLOSED', 'Registration is closed.');
    // Only an independent installation may register accounts without verifying their email.
    if (!config.selfHosted) requireMail(config);
    const verifiesEmail = mailReady(config);
    const input = await credentials(config, request);
    if (input.acceptedVersion !== config.legalVersion)
      reject(400, 'TERMS_REQUIRED', 'Accept the current terms.');
    const setup = input.setup ?? { id: randomUUID(), kind: 'new', sourceId: null };
    if (
      !uuid(setup.id) ||
      !['new', 'transfer'].includes(String(setup.kind)) ||
      (setup.kind === 'transfer' ? !uuid(setup.sourceId) : setup.sourceId !== null)
    )
      reject(400, 'INVALID_SETUP', 'Invalid account initialization intent.');
    const id = randomUUID();
    const hash = await passwordHash(input.password);
    try {
      store.transaction(() => {
        store.db
          .prepare('INSERT INTO account VALUES(?,?,?,?,?,?)')
          .run(
            id,
            input.email,
            hash,
            verifiesEmail ? null : Date.now(),
            input.acceptedVersion!,
            Date.now(),
          );
        store.db
          .prepare('INSERT INTO account_setup VALUES(?,?,?,?)')
          .run(id, setup.id as string, setup.kind as string, setup.sourceId as string | null);
      });
    } catch (error) {
      if (store.db.prepare('SELECT id FROM account WHERE email=?').get(input.email))
        reject(409, 'ACCOUNT_EXISTS', 'An account with this email already exists.');
      throw error;
    }
    // An independent installation without mail has no code to send: the account is usable at once.
    if (verifiesEmail)
      issueChallenge(
        context,
        { id, email: input.email, password: hash, verified_at: null },
        'verify-email',
      );
    return json(response, 200, { verificationRequired: verifiesEmail });
  };

  const requestVerification: Route = async (request, response) => {
    requireMail(config);
    const who = accountByEmail(store, (await credentials(config, request, false)).email);
    if (who && who.verified_at === null) issueChallenge(context, who, 'verify-email');
    return json(response, 200, { ok: true });
  };

  const verifyEmail: Route = async (request, response) => {
    const input = await credentials(config, request, false);
    consumeChallenge(
      store,
      accountByEmail(store, input.email),
      'verify-email',
      input.code,
      (account) => {
        store.db.prepare('UPDATE account SET verified_at=? WHERE id=?').run(Date.now(), account.id);
      },
    );
    return json(response, 200, { ok: true });
  };

  return { register, requestVerification, verifyEmail };
}

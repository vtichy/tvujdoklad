import { randomInt } from 'node:crypto';
import type { ServerContext } from '../../app.ts';
import { digest, reject } from '../../auth.ts';
import type { Store } from '../../store.ts';
import { requireMail, type Account } from './accounts.ts';

export type ChallengePurpose = 'verify-email' | 'reset-password';

/** Emails a new one-time code, at most once a minute per account and purpose. */
export function issueChallenge(
  { config, store, mail }: ServerContext,
  who: Account,
  purpose: ChallengePurpose,
) {
  requireMail(config);
  const previous = store.db
    .prepare('SELECT created_at FROM account_challenge WHERE account_id=? AND purpose=?')
    .get(who.id, purpose) as { created_at: number } | undefined;
  if (previous && previous.created_at > Date.now() - 60_000) return;
  const code = randomInt(0, 100_000_000).toString().padStart(8, '0');
  store.transaction(() => {
    store.db
      .prepare('INSERT OR REPLACE INTO account_challenge VALUES(?,?,?,?,0,?)')
      .run(who.id, purpose, digest(code), Date.now() + 15 * 60_000, Date.now());
    store.db
      .prepare('DELETE FROM mail_outbox WHERE account_id=? AND event=? AND sent_at IS NULL')
      .run(who.id, purpose);
    mail.enqueue(who.id, purpose, code);
  });
  void mail.flush();
}

/** Checks the code, counting the attempt, and commits the change together with removing the code. */
export function consumeChallenge(
  store: Store,
  who: Account | undefined,
  purpose: ChallengePurpose,
  code: unknown,
  commit: (account: Account) => void,
) {
  const entry = who
    ? (store.db
        .prepare('SELECT * FROM account_challenge WHERE account_id=? AND purpose=?')
        .get(who.id, purpose) as { digest: string; expires: number; attempts: number } | undefined)
    : undefined;
  if (entry && who)
    store.db
      .prepare('UPDATE account_challenge SET attempts=attempts+1 WHERE account_id=? AND purpose=?')
      .run(who.id, purpose);
  if (
    !who ||
    !entry ||
    entry.expires <= Date.now() ||
    entry.attempts >= 5 ||
    typeof code !== 'string' ||
    !/^\d{8}$/.test(code) ||
    digest(code) !== entry.digest
  )
    reject(400, 'INVALID_EMAIL_CODE', 'The email code is invalid or expired.');
  store.transaction(() => {
    store.db
      .prepare('DELETE FROM account_challenge WHERE account_id=? AND purpose=?')
      .run(who.id, purpose);
    store.db
      .prepare('DELETE FROM mail_outbox WHERE account_id=? AND event=? AND sent_at IS NULL')
      .run(who.id, purpose);
    commit(who);
  });
}

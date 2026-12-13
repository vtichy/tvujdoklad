import { randomUUID } from 'node:crypto';
import type { ServerConfig } from './config.ts';
import type { Store } from './store.ts';

export type MailEvent = 'verify-email' | 'reset-password' | 'password-changed';
const messages: Record<MailEvent, { subject: string; text: string }> = {
  'verify-email': {
    subject: 'Ověřte e-mail k účtu Tvůj Doklad',
    text: 'Pro ověření e-mailu zadejte v aplikaci tento kód. Platí 15 minut. Pokud jste o vytvoření účtu nepožádali, zprávu ignorujte.',
  },
  'reset-password': {
    subject: 'Obnovení hesla k účtu Tvůj Doklad',
    text: 'Pro nastavení nového hesla zadejte v aplikaci tento kód. Platí 15 minut. Pokud jste o změnu nepožádali, zprávu ignorujte. Obnova hesla neodemkne šifrované doklady; k tomu potřebujete obnovovací klíč k evidenci.',
  },
  'password-changed': {
    subject: 'Heslo k účtu Tvůj Doklad bylo změněno',
    text: 'Heslo k vašemu účtu bylo změněno. Pokud jste změnu neprovedli vy, obnovte heslo přes svůj e-mail a kontaktujte podporu.',
  },
};

const scalewayEmailUrl =
  'https://api.scaleway.com/transactional-email/v1alpha1/regions/fr-par/emails';

function sender(from: string) {
  const named = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return named ? { name: named[1], email: named[2] } : { email: from.trim() };
}

function html(text: string) {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped
    .split('\n\n')
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join('');
}

export function mailReady(config: ServerConfig) {
  return Boolean(config.mailKey && config.mailProject && config.mailFrom);
}

export class AccountMail {
  private running = false;
  private readonly store: Store;
  private readonly config: ServerConfig;
  private readonly request: typeof fetch;
  constructor(store: Store, config: ServerConfig, request: typeof fetch = fetch) {
    this.store = store;
    this.config = config;
    this.request = request;
  }
  enqueue(accountId: string, event: MailEvent, code: string | null = null) {
    if (!mailReady(this.config)) return;
    this.store.db
      .prepare('INSERT INTO mail_outbox(id,account_id,event,created_at,code) VALUES(?,?,?,?,?)')
      .run(randomUUID(), accountId, event, Date.now(), code);
  }
  async flush() {
    if (this.running || !mailReady(this.config)) return;
    this.running = true;
    try {
      this.store.db
        .prepare('DELETE FROM mail_outbox WHERE code IS NOT NULL AND created_at<=?')
        .run(Date.now() - 15 * 60_000);
      const rows = this.store.db
        .prepare(
          `SELECT m.id,m.event,m.code,m.attempts,a.email FROM mail_outbox m
        JOIN account a ON a.id=m.account_id WHERE m.sent_at IS NULL AND m.next_attempt<=? ORDER BY m.created_at LIMIT 10`,
        )
        .all(Date.now()) as {
        id: string;
        event: MailEvent;
        code: string | null;
        attempts: number;
        email: string;
      }[];
      for (const row of rows) {
        try {
          const message = messages[row.event];
          if (!message) throw new Error('INVALID_MAIL_EVENT');
          const text = `${message.text}${row.code ? `\n\n${row.code}` : ''}\n\n${this.config.publicUrl}/app`;
          const response = await this.request(scalewayEmailUrl, {
            method: 'POST',
            signal: AbortSignal.timeout(15000),
            headers: { 'X-Auth-Token': this.config.mailKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              project_id: this.config.mailProject,
              from: sender(this.config.mailFrom),
              to: [{ email: row.email }],
              subject: message.subject,
              text,
              html: html(text),
            }),
          });
          if (!response.ok) throw new Error('MAIL_PROVIDER_FAILED');
          this.store.db
            .prepare('UPDATE mail_outbox SET sent_at=?,code=NULL,attempts=attempts+1 WHERE id=?')
            .run(Date.now(), row.id);
        } catch {
          const delay = Math.min(60 * 60_000, 60_000 * 2 ** Math.min(row.attempts, 6));
          this.store.db
            .prepare('UPDATE mail_outbox SET attempts=attempts+1,next_attempt=? WHERE id=?')
            .run(Date.now() + delay, row.id);
        }
      }
    } finally {
      this.running = false;
    }
  }
}

import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { VaultDatabase } from '../core/src/sqlite.ts';
import { sqliteConnection } from '../core/src/node-sqlite.ts';

const RENEWAL_GRACE_MS = 2 * 86_400_000;

export class Store {
  readonly db: DatabaseSync;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path, { timeout: 5000 });
    for (const [table, required] of [
      ['vault', ['account_id', 'revision', 'updated_at']],
      ['account', ['id', 'email', 'password', 'verified_at', 'accepted_version', 'created_at']],
      ['mail_outbox', ['id', 'account_id', 'event', 'code', 'sent_at', 'attempts', 'next_attempt']],
    ] as const) {
      const columns = this.db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((row) => row.name);
      if (
        columns.length &&
        (required.some((name) => !columns.includes(name)) ||
          (table === 'vault' && columns.length !== required.length))
      ) {
        this.db.close();
        throw new Error(
          `Unsupported ${table} database schema. Restore a compatible database before starting the service.`,
        );
      }
    }
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS account (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
        verified_at INTEGER, accepted_version TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS account_setup (
        account_id TEXT PRIMARY KEY REFERENCES account(id), id TEXT NOT NULL,
        kind TEXT NOT NULL, source_id TEXT
      );
      CREATE TABLE IF NOT EXISTS account_challenge (
        account_id TEXT NOT NULL REFERENCES account(id), purpose TEXT NOT NULL,
        digest TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, PRIMARY KEY(account_id,purpose)
      );
      CREATE TABLE IF NOT EXISTS session (
        token TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id), expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS checkout (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id), amount INTEGER NOT NULL,
        payment_id TEXT UNIQUE, paid INTEGER NOT NULL DEFAULT 0, refunded INTEGER NOT NULL DEFAULT 0,
        expires INTEGER
      );
      CREATE TABLE IF NOT EXISTS billing_customer (
        account_id TEXT PRIMARY KEY REFERENCES account(id), customer_id TEXT NOT NULL UNIQUE
      );
      CREATE TABLE IF NOT EXISTS subscription (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id),
        customer_id TEXT NOT NULL, provider_id TEXT UNIQUE,
        first_order_id TEXT NOT NULL UNIQUE REFERENCES checkout(id), amount INTEGER NOT NULL,
        status TEXT NOT NULL, interval TEXT NOT NULL, next_payment TEXT
      );
      CREATE TABLE IF NOT EXISTS mail_outbox (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id), event TEXT NOT NULL,
        created_at INTEGER NOT NULL, code TEXT, sent_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS storage_grant (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id),
        expires INTEGER NOT NULL, reason TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ai_grant (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id),
        expires INTEGER NOT NULL, reason TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ai_usage (
        account_id TEXT NOT NULL REFERENCES account(id), month TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account_id,month)
      );
      CREATE TABLE IF NOT EXISTS vault (
        account_id TEXT PRIMARY KEY REFERENCES account(id), revision TEXT, updated_at INTEGER NOT NULL
      );
    `);
    VaultDatabase.connect(sqliteConnection(this.db), '');
  }
  evidence(accountId: string) {
    return VaultDatabase.connect(sqliteConnection(this.db), accountId);
  }
  transaction<T>(action: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  storedVault(accountId: string) {
    return this.db.prepare('SELECT revision FROM vault WHERE account_id=?').get(accountId) as
      { revision: string | null } | undefined;
  }
  saveVault(accountId: string, revision: string | null, expected: string | null) {
    if ((this.storedVault(accountId)?.revision ?? null) !== expected)
      throw new Error('REMOTE_WRITE_CONFLICT');
    this.db
      .prepare(
        `INSERT INTO vault VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET
      revision=excluded.revision,updated_at=excluded.updated_at`,
      )
      .run(accountId, revision, Date.now());
  }
  usedBytes(accountId: string): number {
    const row = this.db
      .prepare(
        `SELECT
      COALESCE((SELECT SUM(length(iv)+length(data)+length(id)) FROM ciphertext WHERE scope=?),0) +
      COALESCE((SELECT length(CAST(content AS BLOB)) FROM manifest WHERE scope=?),0) AS total`,
      )
      .get(accountId, accountId) as { total: number };
    return row.total;
  }
  paidUntil(accountId: string): number | null {
    const result = this.db
      .prepare(
        'SELECT MAX(expires) AS expires FROM checkout WHERE account_id=? AND paid=1 AND refunded=0',
      )
      .get(accountId) as { expires: number | null };
    return result.expires;
  }
  storageUntil(accountId: string): number | null {
    const grant = this.db
      .prepare('SELECT MAX(expires) AS expires FROM storage_grant WHERE account_id=?')
      .get(accountId) as { expires: number | null };
    // The provider charges a renewal during its due day, so storage outlasts the paid period a little.
    const paid = this.paidUntil(accountId);
    return Math.max(paid ? paid + RENEWAL_GRACE_MS : 0, grant.expires ?? 0) || null;
  }
  aiUntil(accountId: string, allowTest = false): number | null {
    const grant = this.db
      .prepare(
        "SELECT MAX(expires) AS expires FROM ai_grant WHERE account_id=? AND (id NOT LIKE 'test:%' OR ?=1)",
      )
      .get(accountId, Number(allowTest && (this.storageUntil(accountId) ?? 0) > Date.now())) as {
      expires: number | null;
    };
    return grant.expires;
  }
  aiUsage(accountId: string) {
    const month = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Europe/Prague',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date());
    const row = this.db
      .prepare('SELECT attempts FROM ai_usage WHERE account_id=? AND month=?')
      .get(accountId, month) as { attempts: number } | undefined;
    return { month, used: row?.attempts ?? 0 };
  }
  reserveExtraction(accountId: string, limit: number): boolean {
    return this.transaction(() => {
      const current = this.aiUsage(accountId);
      if (current.used >= limit) return false;
      this.db
        .prepare(
          'INSERT INTO ai_usage(account_id,month,attempts) VALUES(?,?,1) ON CONFLICT(account_id,month) DO UPDATE SET attempts=attempts+1',
        )
        .run(accountId, current.month);
      return true;
    });
  }
  async backup(path: string) {
    await backup(this.db, path);
  }
  close() {
    this.db.close();
  }
}

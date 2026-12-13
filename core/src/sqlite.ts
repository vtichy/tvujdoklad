// @ts-expect-error sql.js does not publish declarations for its self-contained WASM build.
import initialize from 'sql.js/dist/sql-wasm-inline.js';
import type { SqlJsStatic, SqlValue } from 'sql.js';
import { MAX_VAULT_BYTES } from './limits.ts';
import {
  fromBase64,
  validateEnvelope,
  toBase64,
  type Sealed,
  type VaultEnvelope,
} from './crypto.ts';

let engine: Promise<SqlJsStatic> | undefined;
const applicationId = 0x54444f4b;
const maxBytes = MAX_VAULT_BYTES;
const tables = {
  manifest: 'CREATE TABLE manifest (scope TEXT PRIMARY KEY NOT NULL, content TEXT NOT NULL)',
  ciphertext: `CREATE TABLE ciphertext (
    scope TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('record','blob')), id TEXT NOT NULL,
    iv BLOB NOT NULL CHECK(length(iv)=12), data BLOB NOT NULL CHECK(length(data)>=16),
    PRIMARY KEY(scope,kind,id)
  )`,
};

export interface VaultConnection {
  run(sql: string, parameters?: SqlValue[]): unknown;
  exec(sql: string, parameters?: SqlValue[]): { values: SqlValue[][] }[];
  export?(): Uint8Array;
  close?(): void;
}

/** The same SQLite schema and transactions run in browsers, Node and the ciphertext service. */
export class VaultDatabase {
  private readonly db: VaultConnection;
  private readonly scope: string;
  private snapshot: VaultEnvelope | null | undefined;
  private constructor(db: VaultConnection, scope = '') {
    this.db = db;
    this.scope = scope;
  }
  static connect(db: VaultConnection, scope: string): VaultDatabase {
    for (const sql of Object.values(tables))
      db.run(sql.replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS'));
    db.run('PRAGMA secure_delete=ON');
    return new VaultDatabase(db, scope);
  }
  static async open(bytes?: Uint8Array): Promise<VaultDatabase> {
    if (
      bytes &&
      (bytes.length > maxBytes ||
        new TextDecoder().decode(bytes.subarray(0, 16)) !== 'SQLite format 3\0')
    )
      throw new Error(bytes.length > maxBytes ? 'VAULT_TOO_LARGE' : 'INVALID_VAULT');
    const SQL = await (engine ??= initialize());
    // SQLite may modify its imported buffer; the source snapshot must stay immutable for CAS.
    const db = new SQL.Database(bytes ? new Uint8Array(bytes) : undefined);
    try {
      if (!bytes) {
        db.run(`PRAGMA application_id=${applicationId}; PRAGMA user_version=2;`);
        for (const sql of Object.values(tables)) db.run(sql);
      } else return VaultDatabase.file(db);
      // Discarded password wrappers must not survive in SQLite free pages.
      db.run('PRAGMA secure_delete=ON');
      return new VaultDatabase(db);
    } catch {
      db.close();
      throw new Error('INVALID_VAULT');
    }
  }
  static file(db: VaultConnection): VaultDatabase {
    if (
      db.exec('PRAGMA application_id')[0]?.values[0][0] !== applicationId ||
      db.exec('PRAGMA user_version')[0]?.values[0][0] !== 2 ||
      db.exec('PRAGMA quick_check')[0]?.values[0][0] !== 'ok'
    )
      throw new Error('INVALID_VAULT');
    const schema =
      db.exec('SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL')[0]?.values ?? [];
    if (
      schema.length !== 2 ||
      schema.some(([name, sql]) => {
        const expected = tables[name as keyof typeof tables];
        return (
          !expected ||
          String(sql).replace(/\s+/g, ' ').trim() !== expected.replace(/\s+/g, ' ').trim()
        );
      })
    )
      throw new Error('INVALID_VAULT');
    db.run('PRAGMA secure_delete=ON');
    return new VaultDatabase(db);
  }
  get id(): string | null {
    if (this.snapshot !== undefined) return this.snapshot?.id ?? null;
    const row = this.db.exec('SELECT content FROM manifest WHERE scope=?', [this.scope])[0]
      ?.values[0];
    return row ? (JSON.parse(String(row[0])) as VaultEnvelope).id : null;
  }
  invalidate() {
    this.snapshot = undefined;
  }
  read(includeBlobs = false): VaultEnvelope | null {
    if (this.snapshot === undefined) {
      const row = this.db.exec('SELECT content FROM manifest WHERE scope=?', [this.scope])[0]
        ?.values[0];
      if (!row) this.snapshot = null;
      else {
        const envelope = JSON.parse(String(row[0])) as VaultEnvelope;
        envelope.records = this.objects('record');
        this.snapshot = validateEnvelope(envelope);
      }
    }
    // Envelopes are replaced, never modified, so a shallow copy protects the cached one.
    const envelope = this.snapshot && { ...this.snapshot, records: { ...this.snapshot.records } };
    if (envelope && includeBlobs) envelope.blobs = this.objects('blob');
    return envelope;
  }
  private objects(kind: string): Record<string, Sealed> {
    const values =
      this.db.exec('SELECT id,iv,data FROM ciphertext WHERE scope=? AND kind=? ORDER BY id', [
        this.scope,
        kind,
      ])[0]?.values ?? [];
    return Object.fromEntries(
      values.map(([id, iv, data]) => [
        String(id),
        {
          iv: toBase64(iv as Uint8Array),
          data: toBase64(data as Uint8Array),
        },
      ]),
    );
  }
  blob(id: string): Sealed | null {
    const row = this.db.exec(
      "SELECT iv,data FROM ciphertext WHERE scope=? AND kind='blob' AND id=?",
      [this.scope, id],
    )[0]?.values[0];
    return row
      ? { iv: toBase64(row[0] as Uint8Array), data: toBase64(row[1] as Uint8Array) }
      : null;
  }
  putBlob(id: string, sealed: Sealed, immutable = false) {
    const current = immutable ? this.blob(id) : null;
    if (current && (current.iv !== sealed.iv || current.data !== sealed.data))
      throw new Error('REMOTE_OBJECT_CONFLICT');
    this.put('blob', id, sealed);
  }
  private put(kind: string, id: string, sealed: Sealed) {
    this.db.run(
      `INSERT INTO ciphertext VALUES(?,?,?,?,?) ON CONFLICT(scope,kind,id) DO UPDATE SET
      iv=excluded.iv,data=excluded.data WHERE iv!=excluded.iv OR data!=excluded.data`,
      [this.scope, kind, id, fromBase64(sealed.iv), fromBase64(sealed.data)],
    );
  }
  write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs: Record<string, Sealed> = {},
    keep?: string[],
    recordIds = Object.keys(envelope.records),
  ) {
    const current = this.read();
    if ((current?.revision ?? null) !== expected) throw new Error('LOCAL_WRITE_CONFLICT');
    const previous = current?.id === envelope.id ? current.records : {};
    envelope = {
      ...envelope,
      records: Object.fromEntries(
        recordIds.map((id) => {
          const sealed = envelope.records[id] ?? previous[id];
          if (!sealed) throw new Error('REMOTE_WRITE_CONFLICT');
          return [id, sealed];
        }),
      ),
    };
    // Stored ciphertext was checked when it was written; only changed records need checking.
    const changed = Object.entries(envelope.records).filter(
      ([id, value]) => previous[id]?.iv !== value.iv || previous[id]?.data !== value.data,
    );
    validateEnvelope({ ...envelope, records: Object.fromEntries(changed) });
    this.snapshot = undefined;
    this.db.run('SAVEPOINT vault_commit');
    try {
      if (current && current.id !== envelope.id)
        this.db.run('DELETE FROM ciphertext WHERE scope=?', [this.scope]);
      for (const id of Object.keys(current?.records ?? {}))
        if (!envelope.records[id])
          this.db.run("DELETE FROM ciphertext WHERE scope=? AND kind='record' AND id=?", [
            this.scope,
            id,
          ]);
      for (const [id, value] of changed) this.put('record', id, value);
      for (const [id, value] of Object.entries({ ...envelope.blobs, ...blobs }))
        this.putBlob(id, value);
      if (keep) {
        const retained = new Set(keep);
        const stored = new Set(
          (
            this.db.exec("SELECT id FROM ciphertext WHERE scope=? AND kind='blob'", [this.scope])[0]
              ?.values ?? []
          ).map(([id]) => String(id)),
        );
        if (keep.some((id) => !stored.has(id))) throw new Error('ATTACHMENT_MISSING');
        for (const id of stored)
          if (!retained.has(id))
            this.db.run("DELETE FROM ciphertext WHERE scope=? AND kind='blob' AND id=?", [
              this.scope,
              id,
            ]);
      }
      const { records: _records, blobs: _blobs, ...manifest } = envelope;
      void _records;
      void _blobs;
      this.db.run(
        'INSERT INTO manifest VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET content=excluded.content',
        [this.scope, JSON.stringify(manifest)],
      );
      this.db.run('RELEASE vault_commit');
      this.snapshot = { ...manifest, records: envelope.records };
    } catch (error) {
      this.db.run('ROLLBACK TO vault_commit');
      this.db.run('RELEASE vault_commit');
      throw error;
    }
  }
  export(): Uint8Array<ArrayBuffer> {
    if (!this.db.export) throw new Error('DATABASE_EXPORT_NOT_SUPPORTED');
    const bytes = new Uint8Array(this.db.export());
    if (bytes.length > maxBytes) throw new Error('VAULT_TOO_LARGE');
    return bytes;
  }
  close() {
    this.db.close?.();
  }
}

export async function encodeArchive(envelope: VaultEnvelope): Promise<Uint8Array<ArrayBuffer>> {
  const database = await VaultDatabase.open();
  try {
    database.write(envelope, null);
    return database.export();
  } finally {
    database.close();
  }
}
export async function decodeArchive(bytes: Uint8Array): Promise<VaultEnvelope> {
  const database = await VaultDatabase.open(bytes);
  try {
    const envelope = database.read(true);
    if (!envelope) throw new Error('VAULT_NOT_FOUND');
    return envelope;
  } finally {
    database.close();
  }
}

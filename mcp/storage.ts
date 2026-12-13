import { open, readFile, realpath, stat, unlink } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { statSync } from 'node:fs';
import type { Sealed, VaultEnvelope } from '../core/src/crypto.ts';
import { sqliteConnection } from '../core/src/node-sqlite.ts';
import { MAX_VAULT_BYTES } from '../core/src/limits.ts';
import { VaultDatabase } from '../core/src/sqlite.ts';
import type { VaultStorage } from '../core/src/vault.ts';

const fileVersion = (value: {
  dev: bigint;
  ino: bigint;
  size: bigint;
  mtimeNs: bigint;
  ctimeNs: bigint;
}) => `${value.dev}:${value.ino}:${value.size}:${value.mtimeNs}:${value.ctimeNs}`;

/** Native SQLite writes pages; advisory ownership and external-file checks protect the archive. */
export class FileStorage implements VaultStorage {
  readonly path: string;
  private readonly native: DatabaseSync;
  private readonly database: VaultDatabase;
  private version: string;
  private backupCreated = false;
  private closed = false;
  private invalidated = false;
  private readonly release: () => Promise<void>;
  private readonly writable: boolean;

  private constructor(
    path: string,
    version: string,
    writable: boolean,
    release: () => Promise<void>,
  ) {
    this.path = path;
    this.version = version;
    this.writable = writable;
    this.release = release;
    this.native = new DatabaseSync(path, { readOnly: !writable, timeout: 5000 });
    try {
      this.database = VaultDatabase.file(sqliteConnection(this.native));
    } catch (error) {
      this.native.close();
      throw error;
    }
  }
  static async acquire(path: string, writable: boolean) {
    path = resolve(await realpath(dirname(path)), basename(path));
    if ((await realpath(path)) !== path) throw new Error('ARCHIVE_LINK_NOT_SUPPORTED');
    const file = await open(path, 'r');
    let version: string;
    try {
      const details = await file.stat({ bigint: true });
      if (!details.isFile() || details.nlink !== 1n) throw new Error('ARCHIVE_LINK_NOT_SUPPORTED');
      if (details.size > BigInt(MAX_VAULT_BYTES)) throw new Error('VAULT_TOO_LARGE');
      version = fileVersion(details);
    } finally {
      await file.close();
    }
    const lockPath = `${path}.mcp-lock`;
    const lock = await open(lockPath, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
      throw new Error(error.code === 'EEXIST' ? 'ARCHIVE_IN_USE' : 'ARCHIVE_LOCK_FAILED');
    });
    const owner = JSON.stringify({ pid: process.pid, token: randomUUID() });
    const release = async () => {
      await lock.close();
      if ((await readFile(lockPath, 'utf8')) === owner) await unlink(lockPath);
    };
    try {
      await lock.writeFile(owner);
      const storage = new FileStorage(path, version, writable, release);
      try {
        await storage.check();
        return storage;
      } catch (error) {
        storage.native.close();
        throw error;
      }
    } catch (error) {
      await release();
      throw error;
    }
  }
  private async check(): Promise<void> {
    if (this.closed) throw new Error('ARCHIVE_CLOSED');
    if (this.invalidated) throw new Error('ARCHIVE_CHANGED_EXTERNALLY');
    const details = await stat(this.path, { bigint: true }).catch(() => null);
    if (!details || details.nlink !== 1n || fileVersion(details) !== this.version) {
      this.invalidated = true;
      throw new Error('ARCHIVE_CHANGED_EXTERNALLY');
    }
  }

  async read() {
    await this.check();
    return this.database.read();
  }
  async readBlob(vaultId: string, id: string) {
    await this.check();
    return this.database.id === vaultId ? this.database.blob(id) : null;
  }
  async clear(): Promise<void> {
    throw new Error('ARCHIVE_DELETE_NOT_SUPPORTED');
  }
  async write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs: Record<string, Sealed> = {},
  ) {
    if (!this.writable) throw new Error('WRITES_NOT_AUTHORIZED');
    // Hold SQLite's writer lock while checking the file and committing the expected revision.
    this.native.exec('BEGIN IMMEDIATE');
    try {
      await this.check();
      if (this.database.id !== envelope.id) throw new Error('LOCAL_WRITE_CONFLICT');
      if (!this.backupCreated) {
        const backup = await open(`${this.path}.${randomUUID()}.backup.vault`, 'wx', 0o600);
        try {
          await backup.writeFile(await readFile(this.path));
          await backup.sync();
        } finally {
          await backup.close();
        }
        this.backupCreated = true;
        await this.check();
      }
      this.database.write(envelope, expected, blobs);
      const pages = this.native.prepare('PRAGMA page_count').get()!.page_count as number;
      const pageSize = this.native.prepare('PRAGMA page_size').get()!.page_size as number;
      if (pages * pageSize > MAX_VAULT_BYTES) throw new Error('VAULT_TOO_LARGE');
      this.native.exec('COMMIT');
      this.version = fileVersion(statSync(this.path, { bigint: true }));
    } catch (error) {
      if (this.native.isTransaction) {
        this.native.exec('ROLLBACK');
        this.database.invalidate();
        if (!this.invalidated) this.version = fileVersion(statSync(this.path, { bigint: true }));
      }
      throw error;
    }
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.native.close();
    } finally {
      await this.release();
    }
  }
}

import type { Sealed, VaultEnvelope } from './crypto.ts';
import { VaultDatabase } from './sqlite.ts';
import type { VaultStorage } from './vault.ts';

export interface ArchiveIO {
  read(): Promise<Uint8Array | null>;
  version?(): Promise<string | undefined>;
  replace(
    bytes: Uint8Array | null,
    expected: Uint8Array | null,
    assertCurrent?: () => void,
  ): Promise<string | void>;
}
export function sameBytes(left: Uint8Array | null, right: Uint8Array | null): boolean {
  if (left === right) return true;
  if (!left || !right || left.length !== right.length) return false;
  let index = 0;
  if (left.byteOffset % 4 === 0 && right.byteOffset % 4 === 0) {
    const words = Math.floor(left.length / 4);
    const a = new Uint32Array(left.buffer, left.byteOffset, words);
    const b = new Uint32Array(right.buffer, right.byteOffset, words);
    for (; index < words; index++) if (a[index] !== b[index]) return false;
    index *= 4;
  }
  for (; index < left.length; index++) if (left[index] !== right[index]) return false;
  return true;
}

export function* changedBlocks(bytes: Uint8Array, previous: Uint8Array | null, blockSize: number) {
  for (let position = 0; position < bytes.length; position += blockSize) {
    const data = bytes.subarray(position, position + blockSize);
    if (!sameBytes(data, previous?.subarray(position, position + blockSize) ?? null))
      yield { position, data };
  }
}

/** Only physical byte persistence varies; SQLite owns every evidence storage operation. */
export class ArchiveStorage implements VaultStorage {
  private readonly io: ArchiveIO;
  private pending: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private loaded: {
    version: string | undefined;
    bytes: Uint8Array;
    database: VaultDatabase;
  } | null = null;
  constructor(bytes?: Uint8Array, io?: ArchiveIO) {
    let value = bytes ? new Uint8Array(bytes) : null;
    let generation = 0;
    this.io = io ?? {
      read: async () => value,
      version: async () => String(generation),
      replace: async (next, expected) => {
        if (!sameBytes(value, expected)) throw new Error('LOCAL_WRITE_CONFLICT');
        value = next ? new Uint8Array(next) : null;
        generation++;
      },
    };
  }
  dispose() {
    this.generation++;
    this.loaded?.database.close();
    this.loaded = null;
  }
  private async database(): Promise<VaultDatabase | null> {
    const generation = this.generation;
    const version = await this.io.version?.();
    if (this.loaded && version !== undefined && version === this.loaded.version)
      return this.loaded.database;
    const bytes = await this.io.read();
    if (this.loaded && sameBytes(bytes, this.loaded.bytes)) {
      this.loaded.version = version;
      this.loaded.bytes = bytes!;
      return this.loaded.database;
    }
    if (generation !== this.generation) throw new Error('LOCAL_VAULT_CHANGED');
    this.loaded?.database.close();
    this.loaded = null;
    if (!bytes) return null;
    const database = await VaultDatabase.open(bytes);
    if (generation !== this.generation) {
      database.close();
      throw new Error('LOCAL_VAULT_CHANGED');
    }
    this.loaded = { version, bytes, database };
    return database;
  }
  private serial<T>(action: () => Promise<T>): Promise<T> {
    const pending = this.pending.then(action, action);
    this.pending = pending.catch(() => {});
    return pending;
  }
  read() {
    return this.serial(async () => (await this.database())?.read() ?? null);
  }
  readBlob(vaultId: string, id: string): Promise<Sealed | null> {
    return this.serial(async () => {
      const database = await this.database();
      return database?.id === vaultId ? database.blob(id) : null;
    });
  }
  clear(expected: string) {
    return this.serial(async () => {
      this.dispose();
      const bytes = await this.io.read();
      if (!bytes) throw new Error('LOCAL_WRITE_CONFLICT');
      const database = await VaultDatabase.open(bytes);
      try {
        if (database.read()?.revision !== expected) throw new Error('LOCAL_WRITE_CONFLICT');
        await this.io.replace(null, bytes);
      } finally {
        database.close();
      }
    });
  }
  write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs: Record<string, Sealed> = {},
    assertCurrent?: () => void,
  ) {
    return this.serial(async () => {
      const database = (await this.database()) ?? (await VaultDatabase.open());
      const previous = this.loaded?.bytes ?? null;
      const generation = this.generation;
      this.loaded = null;
      let retained = false;
      try {
        assertCurrent?.();
        database.write(envelope, expected, blobs);
        const bytes = database.export();
        const version = await this.io.replace(bytes, previous, assertCurrent);
        if (generation === this.generation) {
          this.loaded = { version: version ?? undefined, bytes, database };
          retained = true;
        }
      } finally {
        if (!retained) database.close();
      }
    });
  }
}

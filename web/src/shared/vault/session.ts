import { CloudVaultStorage } from '@tvujdoklad/core/cloud-storage';
import { browserFiles } from './browser-files';
import { ArchiveStorage, changedBlocks } from '@tvujdoklad/core/archive';
import { VaultSession, type VaultStorage } from '@tvujdoklad/core/vault';
import type { VaultEnvelope, Sealed } from '@tvujdoklad/core/crypto';
export { VaultSession, type VaultStorage } from '@tvujdoklad/core/vault';
const localDatabase = 'tvujdoklad-sqlite';
const deviceCredentialSlot = 'device-credential';
const accountCredentialSlot = 'account-credential';
export class BrowserVaultStorage extends ArchiveStorage {
  constructor(deviceCredential?: unknown, database = localDatabase) {
    const versions = new WeakMap<Uint8Array, string>();
    super(undefined, {
      read: async () => {
        const snapshot = await browserArchive(database);
        if (!snapshot.file) return null;
        const bytes = new Uint8Array(await snapshot.file.arrayBuffer());
        versions.set(bytes, snapshot.version);
        return bytes;
      },
      version: () => browserVersion(database),
      replace: async (bytes, expected, assertCurrent) => {
        const version = await browserArchive(database, {
          bytes,
          assertCurrent,
          deviceCredential,
          previous: expected,
          expected: expected ? versions.get(expected) : null,
        });
        if (bytes) versions.set(bytes, version);
        return version;
      },
    });
  }
}
function browserVersion(database: string) {
  return browserFiles(database, 'readonly', (store) => {
    const request = store.get('version');
    return () => request.result ?? 'empty';
  });
}
async function browserArchive(database: string): Promise<{ file: Blob | null; version: string }>;
async function browserArchive(
  database: string,
  change: {
    bytes: Uint8Array | null;
    previous: Uint8Array | null;
    expected: string | null | undefined;
    deviceCredential?: unknown;
    assertCurrent?: () => void;
  },
): Promise<string>;
async function browserArchive(
  database: string,
  change?: {
    bytes: Uint8Array | null;
    previous: Uint8Array | null;
    expected: string | null | undefined;
    deviceCredential?: unknown;
    assertCurrent?: () => void;
  },
): Promise<{ file: Blob | null; version: string } | string> {
  return browserFiles(database, change ? 'readwrite' : 'readonly', (store, abort) => {
    const blocks = IDBKeyRange.bound(0, Number.MAX_SAFE_INTEGER);
    const pages = change ? null : store.getAll(blocks);
    const file = store.get('active');
    const version = store.get('version');
    const nextVersion = crypto.randomUUID();
    version.onsuccess = () => {
      if (!change) return;
      try {
        change.assertCurrent?.();
      } catch (cause) {
        abort(cause instanceof Error ? cause : new Error('LOCAL_STORAGE_FAILED'));
        return;
      }
      const matches =
        change.expected === null
          ? !file.result
          : !!file.result && change.expected === version.result;
      if (!matches) {
        abort(new Error('LOCAL_WRITE_CONFLICT'));
        return;
      }
      if (change.deviceCredential && change.expected === null)
        store.put(change.deviceCredential, deviceCredentialSlot);
      const size = change.bytes?.length ?? 0;
      const blockSize = 256 * 1024;
      if (change.bytes)
        for (const { position, data } of changedBlocks(change.bytes, change.previous, blockSize))
          store.put(new Blob([new Uint8Array(data)]), position / blockSize);
      store.delete(IDBKeyRange.bound(Math.ceil(size / blockSize), Number.MAX_SAFE_INTEGER));
      if (size) store.put(size, 'active');
      else store.delete('active');
      store.put(nextVersion, 'version');
    };
    return () =>
      change
        ? nextVersion
        : {
            file: file.result ? new Blob(pages!.result, { type: 'application/vnd.sqlite3' }) : null,
            version: version.result ?? 'empty',
          };
  });
}

type SaveState = {
  phase: 'saved' | 'saving' | 'error';
  error: unknown;
  downloadNeeded: boolean;
  version: number;
  revision: string | null;
};
let saveState: SaveState = {
  phase: 'saved',
  error: null,
  downloadNeeded: true,
  version: 0,
  revision: null,
};
const listeners = new Set<() => void>();
export const getSaveState = () => saveState;
export const subscribeSave = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
function updateSave(patch: Partial<SaveState>) {
  saveState = { ...saveState, ...patch };
  listeners.forEach((listener) => listener());
}
export function archiveDownloaded(version: number) {
  if (version !== saveState.version || !saveState.revision) return Promise.resolve();
  const revision = saveState.revision;
  updateSave({ downloadNeeded: false });
  if (activeStorage.accountId) return Promise.resolve();
  return browserFiles(activeStorage.databaseName, 'readwrite', (store) => {
    store.put(revision, 'last-archive-download');
    return () => {};
  }).catch(() => {
    /* A missing checkpoint only asks for another backup after reload. */
  });
}
export async function captureLocalSource() {
  if (activeStorage.accountId) throw new Error('ACCOUNT_CHANGED');
  const database = activeStorage.databaseName;
  return { database, version: await browserVersion(database) };
}
export function clearLocalSource(
  source: { database: string; version: string },
  assertCurrent: () => void,
) {
  return browserFiles(source.database, 'readwrite', (store, abort) => {
    const version = store.get('version');
    version.onsuccess = () => {
      try {
        assertCurrent();
        if ((version.result ?? 'empty') !== source.version) throw new Error('LOCAL_WRITE_CONFLICT');
        store.clear();
      } catch (cause) {
        abort(cause as Error);
      }
    };
    return () => {};
  });
}
/** The owner chose to stay signed in on this device and the key is still kept. */
export function hasAccountCredential() {
  return browserFiles<boolean>(localDatabase, 'readonly', (store) => {
    const request = store.getKey(accountCredentialSlot);
    return () => request.result !== undefined;
  });
}
/** A browser that cannot write must still open the evidence, so a failed removal is not an error. */
export function forgetAccountCredential() {
  return browserFiles(localDatabase, 'readwrite', (store) => {
    store.delete(accountCredentialSlot);
    return () => {};
  }).catch(() => undefined);
}
class ActiveVaultStorage implements VaultStorage {
  get databaseName() {
    return this.database;
  }
  /** Where this device keeps the key of the open evidence. Browser and account keys never mix. */
  get credentialSlot() {
    return this.accountId ? accountCredentialSlot : deviceCredentialSlot;
  }
  accountId: string | null = null;
  private epoch = 0;
  private database = localDatabase;
  private writes = { pending: 0, error: null as unknown };
  private browser = new BrowserVaultStorage();
  private active: VaultStorage & { dispose(): void } = this.browser;
  async initializeDevice(envelope: VaultEnvelope, credential: unknown) {
    const destination = new BrowserVaultStorage(credential, this.database);
    const previous = this.active;
    this.active = destination;
    try {
      await this.write(envelope, null);
    } finally {
      if (this.active === destination) this.active = previous;
      destination.dispose();
    }
  }
  useBrowser() {
    this.select(null, localDatabase);
  }
  useCloud(accountId: string, storage: CloudVaultStorage) {
    this.epoch++;
    this.writes = { pending: 0, error: null };
    this.active.dispose();
    this.accountId = accountId;
    this.active = storage;
    updateSave({
      phase: 'saved',
      error: null,
      revision: null,
      downloadNeeded: false,
      version: saveState.version + 1,
    });
  }
  disposeCloud() {
    if (!this.accountId) return;
    this.epoch++;
    this.active.dispose();
    this.select(null, localDatabase);
  }
  async useRegistrationSource(_accountId: string, sourceId: string, assertCurrent: () => void) {
    assertCurrent();
    if (this.accountId) throw new Error('ACCOUNT_CHANGED');
    this.useBrowser();
    if ((await this.read())?.id !== sourceId) throw new Error('SETUP_SOURCE_REQUIRED');
    assertCurrent();
  }
  private select(accountId: string | null, database: string) {
    this.epoch++;
    this.writes = { pending: 0, error: null };
    this.active.dispose();
    this.accountId = accountId;
    this.database = database;
    this.browser = new BrowserVaultStorage(undefined, database);
    this.active = this.browser;
    updateSave({
      phase: 'saved',
      error: null,
      revision: null,
      downloadNeeded: true,
      version: saveState.version + 1,
    });
  }
  async read() {
    const epoch = this.epoch;
    const envelope = await this.active.read();
    if (epoch !== this.epoch) throw new Error('ACCOUNT_CHANGED');
    if (this.accountId) {
      updateSave({ revision: envelope?.revision ?? null, downloadNeeded: false });
      return envelope;
    }
    if (envelope && envelope.revision !== saveState.revision) {
      const downloaded = await browserFiles<string | null>(this.database, 'readonly', (store) => {
        const request = store.get('last-archive-download');
        return () => request.result ?? null;
      });
      if (epoch !== this.epoch) throw new Error('ACCOUNT_CHANGED');
      updateSave({ revision: envelope.revision, downloadNeeded: downloaded !== envelope.revision });
    }
    return envelope;
  }
  readBlob(vaultId: string, id: string) {
    return this.active.readBlob(vaultId, id);
  }
  clear(expected: string) {
    return this.active.clear(expected);
  }
  async write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs?: Record<string, Sealed>,
    assertCurrent?: () => void,
    objects?: string[],
  ) {
    const writes = this.writes;
    const epoch = this.epoch;
    const destination = this.active;
    if (writes.pending === 0) writes.error = null;
    writes.pending++;
    updateSave({ phase: 'saving', error: writes.error });
    try {
      await destination.write(
        envelope,
        expected,
        blobs,
        () => {
          if (epoch !== this.epoch) throw new Error('ACCOUNT_CHANGED');
          assertCurrent?.();
        },
        objects,
      );
      if (epoch !== this.epoch) throw new Error('ACCOUNT_CHANGED');
      updateSave({ revision: envelope.revision });
      if (envelope.revision !== expected)
        updateSave({ downloadNeeded: true, version: saveState.version + 1 });
    } catch (error) {
      writes.error = error;
      throw error;
    } finally {
      writes.pending--;
      if (writes === this.writes)
        updateSave({
          phase: writes.error ? 'error' : writes.pending ? 'saving' : 'saved',
          error: writes.error,
        });
    }
  }
}
export const activeStorage = new ActiveVaultStorage();

function editorClientId() {
  const key = 'tvujdoklad.editor.id';
  try {
    sessionStorage.removeItem('tvujdoklad.open-session');
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
let sessionLifecycle = 0;
export const getSessionLifecycle = () => sessionLifecycle;
export const vaultEditorId = editorClientId();
export const vaultSession = new VaultSession(
  activeStorage,
  (event) => {
    if (event === 'dock:unlocked' || event === 'dock:locked') sessionLifecycle++;
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(event));
  },
  vaultEditorId,
);

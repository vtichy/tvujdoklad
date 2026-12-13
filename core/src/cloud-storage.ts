import type { Sealed, VaultEnvelope } from './crypto.ts';
import type { VaultStorage } from './vault.ts';
import type { RemoteVault, VaultRemote } from './remote.ts';

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
};
export const sameCiphertext = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** A server acknowledgment is the only commit boundary. All cached bytes die with this session. */
export class CloudVaultStorage implements VaultStorage {
  private snapshot: RemoteVault | null;
  private blobs = new Map<string, Sealed>();
  private pending: Promise<unknown> = Promise.resolve();
  private disposed = false;
  readonly remote: VaultRemote;
  private readonly assertSession: () => void;
  constructor(
    remote: VaultRemote,
    snapshot: RemoteVault | null,
    assertSession: () => void = () => {},
  ) {
    this.remote = remote;
    this.assertSession = assertSession;
    this.snapshot = structuredClone(snapshot);
  }
  private check() {
    if (this.disposed) throw new Error('ACCOUNT_CHANGED');
    this.assertSession();
  }
  dispose() {
    this.disposed = true;
    this.snapshot = null;
    this.blobs.clear();
    this.remote.dispose?.();
  }
  async read() {
    this.check();
    return structuredClone(this.snapshot?.envelope ?? null);
  }
  async readBlob(vaultId: string, id: string) {
    this.check();
    if (this.snapshot?.envelope.id !== vaultId) throw new Error('ACCOUNT_CHANGED');
    if (id.startsWith('editor-state:')) return structuredClone(this.snapshot.editor);
    const sealed = this.blobs.get(id) ?? (await this.remote.readBlob(id));
    this.check();
    if (sealed) this.blobs.set(id, sealed);
    return structuredClone(sealed);
  }
  async clear(): Promise<void> {
    throw new Error('CLOUD_DELETE_UNSUPPORTED');
  }
  write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs: Record<string, Sealed> = {},
    assertCurrent?: () => void,
    objects: string[] = [],
  ) {
    // Capture bytes before queueing: no later mutation may change the submitted candidate.
    const candidate = structuredClone(envelope);
    const supplied = structuredClone(blobs);
    const execute = async () => {
      const check = () => {
        this.check();
        assertCurrent?.();
      };
      check();
      const base = this.snapshot;
      if ((base?.envelope.revision ?? null) !== expected) throw new Error('REMOTE_WRITE_CONFLICT');
      if (base && base.envelope.id !== candidate.id) throw new Error('ACCOUNT_CHANGED');
      const editor = Object.entries(supplied).find(([id]) => id.startsWith('editor-state:'))?.[1];
      const { blobs: embedded, ...manifest } = candidate;
      const uploads = { ...embedded, ...supplied };
      for (const [id, sealed] of Object.entries(uploads)) {
        if (id.startsWith('editor-state:')) continue;
        check();
        await this.remote.writeBlob(id, sealed);
      }
      check();
      let revision: string;
      try {
        revision = await this.remote.write(manifest, base?.revision ?? null, objects, editor);
      } catch (cause) {
        check();
        // A lost response is settled by the exact sealed candidate, including draft bytes.
        // Never rerun a financial action or accept a domain revision as a draft receipt.
        const stored = await this.remote.read().catch(() => null);
        check();
        if (
          !stored ||
          !sameCiphertext(stored.envelope, manifest) ||
          !sameCiphertext(stored.editor, editor ?? base?.editor ?? null)
        ) {
          // Another device committed first: later writes continue from its evidence.
          if (stored?.envelope.id === manifest.id) this.snapshot = stored;
          throw cause;
        }
        revision = stored.revision;
      }
      check();
      this.snapshot = { envelope: manifest, revision, editor: editor ?? base?.editor ?? null };
      for (const [id, sealed] of Object.entries(uploads))
        if (!id.startsWith('editor-state:')) this.blobs.set(id, sealed);
      for (const id of this.blobs.keys()) if (!objects.includes(id)) this.blobs.delete(id);
    };
    const result = this.pending.then(execute);
    this.pending = result.catch(() => {});
    return result;
  }
}

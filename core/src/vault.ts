import { decodeArchive, encodeArchive } from './sqlite.ts';
import { MAX_ATTACHMENT_BYTES } from './limits.ts';
import { archiveAttachments, historySnapshot, recordChanges, restoreState } from './history.ts';
import {
  createVault,
  validateEnvelope,
  forgetVaultKey,
  toBase64,
  fromBase64,
  changeVaultPassword,
  sealEditor,
  openEditor,
  decryptAttachment,
  encryptAttachment,
  readVault,
  sealVault,
  sha256,
  unlockVault,
  type Sealed,
  type VaultEnvelope,
} from './crypto.ts';
import { assertLedger, emptyLedger, type LocalLedger } from './model.ts';
import { migrateLedger, oldestLedgerVersion } from './migrations.ts';

export interface VaultStorage {
  read(): Promise<VaultEnvelope | null>;
  clear(expected: string): Promise<void>;
  readBlob(vaultId: string, id: string): Promise<Sealed | null>;
  write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs?: Record<string, Sealed>,
    assertCurrent?: () => void,
    objects?: string[],
  ): Promise<void>;
}
export interface VaultOpeningOptions {
  assertCurrent?: () => void;
  expectedLocal?: Pick<VaultEnvelope, 'id' | 'revision'> | null;
}
export interface VaultResume {
  id: string;
  key: string;
  passwordKey: string;
}
export interface VaultFiles {
  put(id: string, bytes: Uint8Array): Promise<{ sha256: string; sizeBytes: number }>;
}
export interface MutationOptions {
  expectedRevision?: string;
  expectedVaultId?: string;
  restoredTo?: string;
  clearEditor?: boolean;
  operation?: { id: string; fingerprint: string };
}
export class VaultSession {
  private pending: Promise<unknown> = Promise.resolve();
  private pendingWrites = 0;
  private key: CryptoKey | null = null;
  private unacknowledged: {
    operation: NonNullable<MutationOptions['operation']>;
    envelope: VaultEnvelope;
    expected: string;
    blobs: Record<string, Sealed>;
    objects: string[];
    result: unknown;
  } | null = null;
  private pendingEditor: {
    envelope: VaultEnvelope;
    sealed: Sealed;
    value: string;
    objects: string[];
  } | null = null;
  private lifecycleGeneration = 0;
  private readonly editorId: string;
  private editorGeneration = 0;
  private vaultId: string | null = null;
  readonly storage: VaultStorage;
  private readonly notify: (event: string) => void;
  constructor(
    storage: VaultStorage,
    notify: (event: string) => void = () => {},
    editorId: string = crypto.randomUUID(),
  ) {
    this.storage = storage;
    this.notify = notify;
    this.editorId = `editor-state:${editorId}`;
  }
  get unlocked() {
    return this.key !== null;
  }
  get saving() {
    return this.pendingWrites > 0;
  }
  async create(password: string, data = emptyLedger()): Promise<string> {
    const generation = ++this.lifecycleGeneration;
    const current = await this.storage.read();
    this.assertOpening(generation);
    if (current) throw new Error('VAULT_ALREADY_EXISTS');
    if (archiveAttachments(data).length) throw new Error('ATTACHMENTS_REQUIRE_ARCHIVE');
    const result = await createVault(data, password);
    this.assertOpening(generation);
    await this.storage.write(result.envelope, null);
    this.activate(generation, result.key, result.envelope.id);
    return result.recovery;
  }
  async unlock(
    secret: string,
    recovery = false,
    options: VaultOpeningOptions & {
      verifyAttachments?: boolean;
      keyEnvelope?: VaultEnvelope;
    } = {},
  ): Promise<void> {
    options.assertCurrent?.();
    const generation = ++this.lifecycleGeneration;
    const envelope = await this.storage.read();
    this.assertOpening(generation);
    assertLocal(envelope, options);
    if (!envelope) throw new Error('VAULT_NOT_FOUND');
    const keyEnvelope = options.keyEnvelope ?? envelope;
    if (keyEnvelope.id !== envelope.id) throw new Error('REMOTE_VAULT_MISMATCH');
    const result = await unlockVault(keyEnvelope, secret, recovery);
    // A newer password wrapper may open the same key without replacing local work.
    const data = options.keyEnvelope ? await readVault(envelope, result.key) : result.data;
    if (options.verifyAttachments) {
      for (const item of archiveAttachments(data))
        await this.openOriginal(envelope, result.key, item);
    }
    const latest = await this.storage.read();
    assertLocal(latest, { ...options, expectedLocal: envelope });
    this.activate(generation, result.key, envelope.id);
  }
  async resumeToken(): Promise<VaultResume> {
    const { envelope, key } = await this.active();
    return {
      id: envelope.id,
      passwordKey: envelope.passwordKey.data,
      key: toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', key))),
    };
  }
  async resume(token: VaultResume, options: VaultOpeningOptions = {}): Promise<void> {
    options.assertCurrent?.();
    const generation = ++this.lifecycleGeneration;
    const envelope = await this.storage.read();
    this.assertOpening(generation);
    assertLocal(envelope, options);
    if (!envelope || envelope.id !== token.id || envelope.passwordKey.data !== token.passwordKey)
      throw new Error('VAULT_SESSION_EXPIRED');
    const key = await crypto.subtle.importKey(
      'raw',
      fromBase64(token.key),
      { name: 'AES-GCM' },
      true,
      ['encrypt', 'decrypt'],
    );
    await readVault(envelope, key);
    const latest = await this.storage.read();
    assertLocal(latest, { ...options, expectedLocal: envelope });
    this.activate(generation, key, envelope.id);
  }
  lock() {
    this.lifecycleGeneration++;
    this.unacknowledged = null;
    this.pendingEditor = null;
    if (this.key) forgetVaultKey(this.key);
    this.key = null;
    this.vaultId = null;
    this.notify('dock:locked');
  }
  async forget(secret: string, recovery = false): Promise<void> {
    const { envelope } = await this.active();
    await unlockVault(envelope, secret, recovery);
    await this.storage.clear(envelope.revision);
    this.lock();
    this.notify('dock:reset');
  }
  async matchesSecret(secret: string, recovery = false): Promise<boolean> {
    const { envelope } = await this.active();
    try {
      await unlockVault(envelope, secret, recovery);
      return true;
    } catch {
      return false;
    }
  }
  async snapshot(): Promise<{ envelope: VaultEnvelope; data: LocalLedger }> {
    const { envelope, key } = await this.active();
    return { envelope, data: await readVault(envelope, key) };
  }
  async read(): Promise<LocalLedger> {
    return (await this.snapshot()).data;
  }
  async inspect(envelope: VaultEnvelope): Promise<LocalLedger> {
    const { envelope: current, key } = await this.active();
    if (envelope.id !== current.id) throw new Error('REMOTE_VAULT_MISMATCH');
    return readVault(envelope, key);
  }
  async manifest(): Promise<VaultEnvelope> {
    const { envelope } = await this.active();
    return envelope;
  }
  async attachment(id: string): Promise<Uint8Array<ArrayBuffer>> {
    const { envelope, key } = await this.active();
    const data = await readVault(envelope, key);
    const item = data.attachments.find((attachment) => attachment.id === id);
    if (!item) throw new Error('ATTACHMENT_NOT_FOUND');
    return this.openOriginal(envelope, key, item);
  }
  async encryptedAttachment(id: string): Promise<Sealed> {
    const { envelope } = await this.active();
    const value = await this.blob(envelope, id);
    if (!value) throw new Error('ATTACHMENT_MISSING');
    return value;
  }
  async mutate<T>(
    action: (data: LocalLedger, files: VaultFiles) => T | Promise<T>,
    options: MutationOptions = {},
  ): Promise<T> {
    const key = this.key;
    const execute = () => this.commit(action, options, key);
    this.pendingWrites++;
    const result = this.pending.then(execute).finally(() => {
      this.pendingWrites--;
    });
    this.pending = result.catch(() => {});
    return result;
  }
  private async commit<T>(
    action: (data: LocalLedger, files: VaultFiles) => T | Promise<T>,
    options: MutationOptions,
    expectedKey: CryptoKey | null,
  ): Promise<T> {
    const { envelope, key } = await this.active();
    if (key !== expectedKey) throw new Error('VAULT_LOCKED');
    if (this.unacknowledged && options.operation?.id === this.unacknowledged.operation.id) {
      const pending = this.unacknowledged;
      if (options.operation.fingerprint !== pending.operation.fingerprint)
        throw new Error('IDEMPOTENCY_CONFLICT');
      await this.store(pending);
      this.unacknowledged = null;
      this.notify('dock:changed');
      return structuredClone(pending.result) as T;
    }
    const data = await readVault(envelope, key);
    if (options.expectedVaultId !== undefined && options.expectedVaultId !== envelope.id)
      throw new Error('LOCAL_VAULT_CHANGED');
    if (options.operation) {
      const operation = options.operation;
      const receipt = data.operationReceipts.find((item) => item.id === operation.id);
      if (receipt) {
        if (receipt.fingerprint !== operation.fingerprint) throw new Error('IDEMPOTENCY_CONFLICT');
        return structuredClone(receipt.result) as T;
      }
    }
    if (options.expectedRevision !== undefined && options.expectedRevision !== envelope.revision)
      throw new Error('LOCAL_WRITE_CONFLICT');
    const before = historySnapshot(data);
    const blobs: Record<string, Sealed> = {};
    const files: VaultFiles = {
      put: async (id, bytes) => {
        if (bytes.length > MAX_ATTACHMENT_BYTES) throw new Error('ATTACHMENT_TOO_LARGE');
        blobs[id] = await encryptAttachment(key, envelope.id, id, bytes);
        return { sha256: await sha256(bytes), sizeBytes: bytes.length };
      },
    };
    const result = await action(data, files);
    if (options.operation) {
      data.operationReceipts.push({
        ...options.operation,
        result: structuredClone(result ?? null),
      });
    }
    recordChanges(before, data, options.restoredTo);
    if (options.clearEditor) {
      this.pendingEditor = null;
      blobs[this.editorId] = await sealEditor(key, envelope.id, null);
    }
    const sealed = await sealVault(envelope, key, data);
    // Commit the manifest and new encrypted originals together.
    if (key !== this.key || this.vaultId !== envelope.id) throw new Error('VAULT_LOCKED');
    const objects = archiveAttachments(data).map((item) => item.id);
    const candidate = { envelope: sealed, expected: envelope.revision, blobs, objects };
    if (options.operation)
      this.unacknowledged = { operation: options.operation, ...candidate, result };
    await this.store(candidate);
    this.unacknowledged = null;
    this.pendingEditor = null;
    this.notify('dock:changed');
    return result;
  }
  private async store(candidate: {
    envelope: VaultEnvelope;
    expected: string;
    blobs: Record<string, Sealed>;
    objects: string[];
  }) {
    try {
      await this.storage.write(
        candidate.envelope,
        candidate.expected,
        candidate.blobs,
        undefined,
        candidate.objects,
      );
    } catch (cause) {
      // Another device committed first, so this sealed candidate can never apply: a retry
      // starts from the newer evidence, which the screens reload.
      if ((cause as Error).message === 'REMOTE_WRITE_CONFLICT') {
        this.unacknowledged = null;
        this.notify('dock:changed');
      }
      throw cause;
    }
  }
  async restoreVersion(
    id: string,
    expectedRevision: string,
    options: MutationOptions = {},
  ): Promise<void> {
    const { envelope, key } = await this.active();
    await this.mutate(
      async (data) => {
        restoreState(data, id);
        // The restored records may have been saved by any earlier format version.
        migrateLedger(data, oldestLedgerVersion);
        assertLedger(data);
        for (const item of data.attachments) await this.openOriginal(envelope, key, item);
      },
      { ...options, expectedRevision, restoredTo: id, clearEditor: true },
    );
    this.notify('dock:restored');
    this.notify('dock:refresh');
  }
  saveEditor(value: unknown): Promise<void> {
    const generation = ++this.editorGeneration;
    this.pendingWrites++;
    const result = this.pending
      .then(() => this.storeEditor(value, generation))
      .finally(() => {
        this.pendingWrites--;
      });
    this.pending = result.catch(() => {});
    return result;
  }
  private async storeEditor(value: unknown, generation: number): Promise<void> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { envelope, key } = await this.active();
      if (this.pendingEditor) {
        const pending = this.pendingEditor;
        await this.storage.write(
          pending.envelope,
          pending.envelope.revision,
          { [this.editorId]: pending.sealed },
          undefined,
          pending.objects,
        );
        this.pendingEditor = null;
        if (pending.value === JSON.stringify(value)) return;
      }
      const existing = await this.blob(envelope, this.editorId);
      if (
        JSON.stringify(existing ? await openEditor(key, envelope.id, existing) : null) ===
        JSON.stringify(value)
      )
        return;
      const sealed = await sealEditor(key, envelope.id, value);
      if (key !== this.key) throw new Error('VAULT_LOCKED');
      if (generation !== this.editorGeneration) return;
      try {
        const objects = archiveAttachments(await readVault(envelope, key)).map((item) => item.id);
        this.pendingEditor = { envelope, sealed, value: JSON.stringify(value), objects };
        await this.storage.write(
          envelope,
          envelope.revision,
          { [this.editorId]: sealed },
          undefined,
          objects,
        );
        this.pendingEditor = null;
        return;
      } catch (error) {
        if ((error as Error).message !== 'LOCAL_WRITE_CONFLICT' || attempt === 1) throw error;
      }
    }
  }
  async loadEditor(): Promise<unknown> {
    const { envelope, key } = await this.active();
    const sealed = await this.blob(envelope, this.editorId);
    return sealed ? openEditor(key, envelope.id, sealed) : null;
  }
  async export(
    remoteEnvelope?: VaultEnvelope,
    load?: (id: string) => Promise<Sealed | null>,
  ): Promise<Uint8Array<ArrayBuffer>> {
    return encodeArchive(await this.archive(remoteEnvelope, load));
  }
  async archive(
    remoteEnvelope?: VaultEnvelope,
    load?: (id: string) => Promise<Sealed | null>,
  ): Promise<VaultEnvelope> {
    const active = await this.active();
    const envelope = remoteEnvelope ?? active.envelope;
    if (envelope.id !== active.envelope.id) throw new Error('REMOTE_VAULT_MISMATCH');
    const data = await readVault(envelope, active.key);
    const blobs = await this.collectBlobs(
      envelope,
      active.key,
      data,
      load,
      load ? null : active.envelope,
    );
    return { ...envelope, blobs };
  }
  async restore(
    archive: Uint8Array | VaultEnvelope,
    secret: string,
    recovery = false,
    load?: (id: string) => Promise<Sealed | null>,
    replaceExisting = false,
    options: VaultOpeningOptions & {
      approveReplacement?: () => boolean | Promise<boolean>;
      beforeWrite?: (data: LocalLedger) => Promise<unknown>;
      editor?: unknown;
    } = {},
  ): Promise<boolean> {
    options.assertCurrent?.();
    const generation = ++this.lifecycleGeneration;
    const current = await this.storage.read();
    this.assertOpening(generation);
    assertLocal(current, options);
    if (current && !replaceExisting) throw new Error('VAULT_ALREADY_EXISTS');
    const envelope =
      archive instanceof Uint8Array ? await decodeArchive(archive) : validateEnvelope(archive);
    const result = await unlockVault(envelope, secret, recovery);
    const blobs = await this.collectBlobs(envelope, result.key, result.data, load, current);
    this.assertOpening(generation);
    if (current) {
      if (current.id === envelope.id && current.revision === envelope.revision) {
        // Reopening the same revision must retain the encrypted working draft.
        const latest = await this.storage.read();
        this.assertOpening(generation);
        if (latest?.id !== envelope.id || latest.revision !== envelope.revision)
          throw new Error('LOCAL_WRITE_CONFLICT');
        options.assertCurrent?.();
        this.activate(generation, result.key, envelope.id);
        return true;
      }
      options.assertCurrent?.();
      if (options.approveReplacement && !(await options.approveReplacement())) return false;
    }
    this.assertOpening(generation);
    options.assertCurrent?.();
    await options.beforeWrite?.(result.data);

    const editor = await sealEditor(result.key, envelope.id, options.editor ?? null);
    this.assertOpening(generation);
    options.assertCurrent?.();
    this.editorGeneration++;
    // An entered storage write cannot be cancelled; activation is checked again afterward.
    await this.storage.write(
      envelope,
      current?.revision ?? null,
      {
        ...blobs,
        [this.editorId]: editor,
      },
      options.assertCurrent,
      archiveAttachments(result.data).map((item) => item.id),
    );
    options.assertCurrent?.();
    this.activate(generation, result.key, envelope.id);
    return true;
  }
  async replace(
    envelope: VaultEnvelope,
    expected: string,
    load?: (id: string) => Promise<Sealed | null>,
  ): Promise<void> {
    const { envelope: current, key } = await this.active();
    if (current.id !== envelope.id || current.revision !== expected)
      throw new Error('LOCAL_WRITE_CONFLICT');
    const data = await readVault(envelope, key);
    const blobs = await this.collectBlobs(envelope, key, data, load, current);
    await this.storage.write(
      envelope,
      expected,
      blobs,
      undefined,
      archiveAttachments(data).map((item) => item.id),
    );
  }
  async rewrap(password: string, expected: string) {
    const { envelope, key } = await this.active();
    if (envelope.revision !== expected) throw new Error('LOCAL_WRITE_CONFLICT');
    const replacement = await changeVaultPassword(envelope, key, password);
    if (key !== this.key) throw new Error('VAULT_LOCKED');
    return replacement;
  }
  async retainProtection(archive: VaultEnvelope, expected: string) {
    const { envelope, key } = await this.active();
    if (envelope.id !== archive.id || envelope.revision !== expected)
      throw new Error('LOCAL_WRITE_CONFLICT');
    const data = await readVault(archive, key);
    const replacement = await sealVault(
      {
        ...archive,
        kdf: envelope.kdf,
        passwordKey: envelope.passwordKey,
        recoveryKey: envelope.recoveryKey,
      },
      key,
      data,
    );
    if (key !== this.key) throw new Error('VAULT_LOCKED');
    return replacement;
  }
  async changePassword(currentSecret: string, password: string, recovery = false): Promise<string> {
    const { envelope, key } = await this.active();
    const replacement = await changeVaultPassword(envelope, currentSecret, password, recovery);
    if (key !== this.key) throw new Error('VAULT_LOCKED');
    await this.storage.write(
      replacement.envelope,
      envelope.revision,
      undefined,
      undefined,
      archiveAttachments(await readVault(envelope, key)).map((item) => item.id),
    );
    return replacement.recovery;
  }
  private assertOpening(generation: number) {
    if (generation !== this.lifecycleGeneration) throw new Error('VAULT_LOCKED');
  }
  private activate(generation: number, key: CryptoKey, vaultId: string) {
    this.assertOpening(generation);
    if (this.key) forgetVaultKey(this.key);
    this.key = key;
    this.vaultId = vaultId;
    this.notify('dock:unlocked');
  }
  private async active(): Promise<{ envelope: VaultEnvelope; key: CryptoKey }> {
    const key = this.key;
    const vaultId = this.vaultId;
    const generation = this.lifecycleGeneration;
    if (!key || !vaultId) throw new Error('VAULT_LOCKED');
    const envelope = await this.storage.read();
    this.assertOpening(generation);
    if (key !== this.key) throw new Error('VAULT_LOCKED');
    if (!envelope || envelope.id !== vaultId) {
      this.lock();
      throw new Error('VAULT_LOCKED');
    }
    return { envelope, key };
  }
  private async blob(envelope: VaultEnvelope, id: string): Promise<Sealed | null> {
    return envelope.blobs ? (envelope.blobs[id] ?? null) : this.storage.readBlob(envelope.id, id);
  }
  /** Reads and authenticates one encrypted original. */
  private async openOriginal(
    envelope: VaultEnvelope,
    key: CryptoKey,
    item: { id: string; sha256: string },
  ): Promise<Uint8Array<ArrayBuffer>> {
    const sealed = await this.blob(envelope, item.id);
    if (!sealed) throw new Error('ATTACHMENT_MISSING');
    return decryptAttachment(key, envelope.id, item.id, sealed, item.sha256);
  }
  private async collectBlobs(
    envelope: VaultEnvelope,
    key: CryptoKey,
    data: LocalLedger,
    load: ((id: string) => Promise<Sealed | null>) | undefined,
    current: VaultEnvelope | null,
  ): Promise<Record<string, Sealed>> {
    const blobs: Record<string, Sealed> = {};
    for (const item of archiveAttachments(data)) {
      const sealed =
        envelope.blobs?.[item.id] ??
        (current?.id === envelope.id ? await this.blob(current, item.id) : null) ??
        (await load?.(item.id));
      if (!sealed) throw new Error('ATTACHMENT_MISSING');
      await decryptAttachment(key, envelope.id, item.id, sealed, item.sha256);
      blobs[item.id] = sealed;
    }
    return blobs;
  }
}

function assertLocal(envelope: VaultEnvelope | null, options: VaultOpeningOptions) {
  options.assertCurrent?.();
  if (
    options.expectedLocal !== undefined &&
    (envelope?.id !== options.expectedLocal?.id ||
      envelope?.revision !== options.expectedLocal?.revision)
  )
    throw new Error('LOCAL_WRITE_CONFLICT');
}

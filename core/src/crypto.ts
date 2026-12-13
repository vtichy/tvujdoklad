import { assertLedger, type LocalLedger } from './model.ts';
import { migrateLedger } from './migrations.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const iterations = 600_000;
const maxManifestBytes = 20 * 1024 * 1024;
export interface Sealed {
  iv: string;
  data: string;
}
export interface VaultEnvelope {
  format: 'tvujdoklad-vault';
  /**
   * 2: AES-256-GCM records and key wrapping, keys derived by `kdf`. Another algorithm needs a
   * new version; the version is part of every record's authenticated context.
   */
  version: 2;
  id: string;
  revision: string;
  parent: string | null;
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string };
  passwordKey: Sealed;
  recoveryKey: Sealed;
  index: Sealed;
  records: Record<string, Sealed>;
  blobs?: Record<string, Sealed>;
}
export function toBase64(value: Uint8Array): string {
  const native = (value as Uint8Array & { toBase64?: () => string }).toBase64;
  if (native) return native.call(value);
  if (typeof Buffer !== 'undefined')
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64');
  let text = '';
  for (let offset = 0; offset < value.length; offset += 8192)
    text += String.fromCharCode(...value.subarray(offset, offset + 8192));
  return btoa(text);
}
export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index++) bytes[index] = text.charCodeAt(index);
  return bytes;
}
export const randomSecret = () =>
  toBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
export async function sha256(value: Uint8Array | string): Promise<string> {
  const bytes = typeof value === 'string' ? encoder.encode(value) : new Uint8Array(value);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
async function derive(secret: string, salt: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fromBase64(salt), iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function encrypt(key: CryptoKey, bytes: Uint8Array, context: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
    key,
    new Uint8Array(bytes),
  );
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}
async function decrypt(
  key: CryptoKey,
  sealed: Sealed,
  context: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData: encoder.encode(context) },
      key,
      fromBase64(sealed.data),
    ),
  );
}
const context = (vault: VaultEnvelope) => `${vault.format}:${vault.version}:${vault.id}`;
const indexContext = (vault: VaultEnvelope) =>
  `${context(vault)}:${vault.revision}:${vault.parent ?? ''}`;
export function isSealed(value: unknown): value is Sealed {
  const sealed = value as Sealed;
  return (
    !!sealed &&
    typeof sealed.iv === 'string' &&
    typeof sealed.data === 'string' &&
    Object.keys(sealed).sort().join(',') === 'data,iv' &&
    /^[A-Za-z0-9+/]{16}$/.test(sealed.iv) &&
    sealed.data.length >= 24 &&
    sealed.data.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(sealed.data)
  );
}
export function validateEnvelope(input: unknown): VaultEnvelope {
  if (!input || typeof input !== 'object') throw new Error('INVALID_VAULT');
  const value = input as VaultEnvelope;
  if (
    value.format !== 'tvujdoklad-vault' ||
    value.version !== 2 ||
    !/^[\w-]{36}$/.test(value.id) ||
    !/^[\w-]{36}$/.test(value.revision) ||
    (value.parent !== null && !/^[\w-]{36}$/.test(value.parent)) ||
    value.kdf?.name !== 'PBKDF2-SHA256' ||
    value.kdf.iterations !== iterations ||
    fromBase64(value.kdf.salt).length !== 16
  )
    throw new Error('INVALID_VAULT');
  if (!value.records || typeof value.records !== 'object' || Array.isArray(value.records))
    throw new Error('INVALID_VAULT');
  const { blobs: _blobs, records: _records, ...manifest } = value;
  void _blobs;
  void _records;
  if (encoder.encode(JSON.stringify(manifest)).length > maxManifestBytes)
    throw new Error('VAULT_TOO_LARGE');
  for (const sealed of [value.passwordKey, value.recoveryKey, value.index])
    if (!isSealed(sealed)) throw new Error('INVALID_VAULT');
  if (
    [value.passwordKey, value.recoveryKey].some(
      (sealed) => sealed.data.length !== 64 || sealed.data.includes('='),
    )
  )
    throw new Error('INVALID_VAULT');
  for (const [id, sealed] of Object.entries(value.records))
    if (!/^[\w-]{36}$/.test(id) || !isSealed(sealed)) throw new Error('INVALID_VAULT');
  return value;
}
export async function createVault(
  data: LocalLedger,
  password: string,
): Promise<{ envelope: VaultEnvelope; key: CryptoKey; recovery: string }> {
  if (password.length < 14 || password.length > 256) throw new Error('WEAK_VAULT_PASSWORD');
  assertLedger(data);
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, true, [
    'encrypt',
    'decrypt',
  ]);
  const recovery = randomSecret();
  const envelope: VaultEnvelope = {
    format: 'tvujdoklad-vault',
    version: 2,
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    parent: null,
    kdf: {
      name: 'PBKDF2-SHA256',
      iterations,
      salt: toBase64(crypto.getRandomValues(new Uint8Array(16))),
    },
    passwordKey: { iv: '', data: '' },
    recoveryKey: { iv: '', data: '' },
    index: { iv: '', data: '' },
    records: {},
  };
  envelope.passwordKey = await encrypt(
    await derive(password, envelope.kdf.salt),
    rawKey,
    `${context(envelope)}:password`,
  );
  envelope.recoveryKey = await encrypt(
    await derive(recovery, envelope.kdf.salt),
    rawKey,
    `${context(envelope)}:recovery`,
  );
  rawKey.fill(0);
  await sealRecords(envelope, key, data);
  return { envelope, key, recovery };
}
export async function unlockVault(
  envelope: VaultEnvelope,
  secret: string,
  recovery = false,
): Promise<{ key: CryptoKey; data: LocalLedger }> {
  const wrapper = await derive(secret, envelope.kdf.salt);
  let rawKey: Uint8Array;
  try {
    rawKey = await decrypt(
      wrapper,
      recovery ? envelope.recoveryKey : envelope.passwordKey,
      `${context(envelope)}:${recovery ? 'recovery' : 'password'}`,
    );
  } catch {
    throw new Error('VAULT_UNLOCK_FAILED');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(rawKey),
    { name: 'AES-GCM' },
    true,
    ['encrypt', 'decrypt'],
  );
  rawKey.fill(0);
  return { key, data: await readVault(envelope, key) };
}
type RecordIndex = Record<string, string | string[] | Record<string, string>>;
const recordContext = (vault: VaultEnvelope, id: string) => `${context(vault)}:record:${id}`;
async function readIndex(envelope: VaultEnvelope, key: CryptoKey): Promise<RecordIndex> {
  try {
    return JSON.parse(decoder.decode(await decrypt(key, envelope.index, indexContext(envelope))));
  } catch {
    throw new Error('VAULT_INTEGRITY_FAILED');
  }
}
interface CachedRecord {
  sealed: Sealed;
  text: string;
  scope: string;
}
const decryptedRecords = new WeakMap<
  CryptoKey,
  { vaultId: string; records: Map<string, CachedRecord> }
>();
export function forgetVaultKey(key: CryptoKey) {
  decryptedRecords.delete(key);
}
export async function readVault(envelope: VaultEnvelope, key: CryptoKey): Promise<LocalLedger> {
  const index = await readIndex(envelope, key);
  const data: Record<string, unknown> = {};
  const cached = decryptedRecords.get(key);
  const previous = cached?.vaultId === envelope.id ? cached.records : undefined;
  const records = new Map<string, CachedRecord>();
  const read = async (id: string, scope: string) => {
    try {
      const sealed = envelope.records[id];
      if (!sealed) throw new Error('MISSING_RECORD');
      const old = previous?.get(id);
      const text =
        old && old.sealed.iv === sealed.iv && old.sealed.data === sealed.data
          ? old.text
          : decoder.decode(await decrypt(key, sealed, recordContext(envelope, id)));
      records.set(id, { sealed: { ...sealed }, text, scope });
      return JSON.parse(text);
    } catch {
      throw new Error('VAULT_INTEGRITY_FAILED');
    }
  };
  for (const [section, references] of Object.entries(index)) {
    if (typeof references === 'string') data[section] = await read(references, section);
    else if (Array.isArray(references))
      data[section] = await Promise.all(references.map((ref) => read(ref, section)));
    else
      data[section] = Object.fromEntries(
        await Promise.all(
          Object.entries(references).map(async ([id, ref]) => [
            id,
            await read(ref, `${section}:${id}`),
          ]),
        ),
      );
  }
  migrateLedger(data);
  assertLedger(data);
  decryptedRecords.set(key, { vaultId: envelope.id, records });
  return data;
}
async function sealRecords(envelope: VaultEnvelope, key: CryptoKey, data: LocalLedger) {
  const cached = decryptedRecords.get(key);
  const previous =
    cached?.vaultId === envelope.id ? cached.records : new Map<string, CachedRecord>();
  const reusable = new Map(
    [...previous].map(([id, record]) => [`${record.scope}\0${record.text}`, id]),
  );
  const records: Record<string, Sealed> = {};
  const next = new Map<string, CachedRecord>();
  const seal = async (value: unknown, scope: string) => {
    const text = JSON.stringify(value);
    const oldId = reusable.get(`${scope}\0${text}`);
    // New content gets a fresh authenticated reference; unchanged ciphertext is retained.
    const id = oldId ?? crypto.randomUUID();
    const sealed = oldId
      ? previous.get(oldId)!.sealed
      : await encrypt(key, encoder.encode(text), recordContext(envelope, id));
    records[id] = { ...sealed };
    next.set(id, { sealed: { ...sealed }, text, scope });
    return id;
  };
  const index: RecordIndex = {};
  for (const [section, value] of Object.entries(data)) {
    if (Array.isArray(value))
      index[section] = await Promise.all(value.map((item) => seal(item, section)));
    else if (section === 'incomeTaxDrafts' || section === 'exchangeRates')
      index[section] = Object.fromEntries(
        await Promise.all(
          Object.entries(value).map(async ([id, item]) => [
            id,
            await seal(item, `${section}:${id}`),
          ]),
        ),
      );
    else index[section] = await seal(value, section);
  }
  envelope.records = records;
  envelope.index = await encrypt(
    key,
    encoder.encode(JSON.stringify(index)),
    indexContext(envelope),
  );
  decryptedRecords.set(key, { vaultId: envelope.id, records: next });
}
export async function sealVault(
  previous: VaultEnvelope,
  key: CryptoKey,
  data: LocalLedger,
): Promise<VaultEnvelope> {
  assertLedger(data);
  const { blobs: _blobs, ...manifest } = previous;
  void _blobs;
  const envelope = { ...manifest, revision: crypto.randomUUID(), parent: previous.revision };
  await sealRecords(envelope, key, data);
  return envelope;
}

export async function encryptAttachment(
  key: CryptoKey,
  vaultId: string,
  id: string,
  bytes: Uint8Array,
): Promise<Sealed> {
  return encrypt(key, bytes, `tvujdoklad-attachment:1:${vaultId}:${id}`);
}
export async function decryptAttachment(
  key: CryptoKey,
  vaultId: string,
  id: string,
  sealed: Sealed,
  checksum: string,
): Promise<Uint8Array<ArrayBuffer>> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await decrypt(key, sealed, `tvujdoklad-attachment:1:${vaultId}:${id}`);
  } catch {
    throw new Error('ATTACHMENT_INTEGRITY_FAILED');
  }
  if ((await sha256(bytes)) !== checksum) throw new Error('ATTACHMENT_INTEGRITY_FAILED');
  return bytes;
}

export async function sealEditor(key: CryptoKey, vaultId: string, value: unknown): Promise<Sealed> {
  const bytes = encoder.encode(JSON.stringify(value));
  if (bytes.length > 2 * 1024 * 1024) throw new Error('EDITOR_STATE_TOO_LARGE');
  return encrypt(key, bytes, `tvujdoklad-editor:1:${vaultId}`);
}
export async function openEditor(key: CryptoKey, vaultId: string, value: Sealed): Promise<unknown> {
  const bytes = await decrypt(key, value, `tvujdoklad-editor:1:${vaultId}`);
  if (bytes.length > 2 * 1024 * 1024) throw new Error('EDITOR_STATE_TOO_LARGE');
  return JSON.parse(decoder.decode(bytes));
}

/** Rewrap the existing data key; originals and archive identity remain stable across devices. */
export async function changeVaultPassword(
  envelope: VaultEnvelope,
  currentSecret: string | CryptoKey,
  password: string,
  useRecovery = false,
) {
  if (password.length < 14 || password.length > 256) throw new Error('WEAK_VAULT_PASSWORD');
  const { key, data } =
    typeof currentSecret === 'string'
      ? await unlockVault(envelope, currentSecret, useRecovery)
      : { key: currentSecret, data: await readVault(envelope, currentSecret) };
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  const recovery = randomSecret();
  const next = {
    ...envelope,
    kdf: { ...envelope.kdf, salt: toBase64(crypto.getRandomValues(new Uint8Array(16))) },
  };
  try {
    next.passwordKey = await encrypt(
      await derive(password, next.kdf.salt),
      rawKey,
      `${context(next)}:password`,
    );
    next.recoveryKey = await encrypt(
      await derive(recovery, next.kdf.salt),
      rawKey,
      `${context(next)}:recovery`,
    );
  } finally {
    rawKey.fill(0);
  }
  return { envelope: await sealVault(next, key, data), recovery };
}

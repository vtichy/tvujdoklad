import { ArchiveStorage } from '@tvujdoklad/core/archive';
import { randomSecret, type VaultEnvelope } from '@tvujdoklad/core/crypto';
import { emptyLedger } from '@tvujdoklad/core/model';
import { VaultSession, type VaultResume } from '@tvujdoklad/core/vault';
import { browserFiles } from './browser-files';
import { activeStorage, BrowserVaultStorage, getSessionLifecycle, vaultSession } from './session';

interface DeviceCredential {
  id: string;
  initialDataHash?: string;
  deviceKey: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  wrapped: ArrayBuffer;
  bootstrapPasswordKey: string | null;
}
function deviceOperation() {
  const slot = activeStorage.credentialSlot;
  const lifecycle = getSessionLifecycle();
  return {
    slot,
    assertCurrent: () => {
      if (slot !== activeStorage.credentialSlot || lifecycle !== getSessionLifecycle())
        throw new Error('ACCOUNT_CHANGED');
    },
  };
}
const encoder = new TextEncoder();
async function credential(slot = activeStorage.credentialSlot) {
  return browserFiles<DeviceCredential | null>(activeStorage.databaseName, 'readonly', (store) => {
    const request = store.get(slot);
    return () => request.result ?? null;
  });
}
async function prepareDeviceCredential(
  session: VaultSession,
  portable: boolean,
): Promise<DeviceCredential> {
  const token = await session.resumeToken();
  const deviceKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(token.id) },
    deviceKey,
    encoder.encode(JSON.stringify(token)),
  );
  return {
    id: token.id,
    deviceKey,
    iv,
    wrapped,
    bootstrapPasswordKey: portable ? null : token.passwordKey,
  };
}
export async function retainDeviceCredential(session = vaultSession, portable = true) {
  const operation = deviceOperation();
  const saved = await prepareDeviceCredential(session, portable);
  operation.assertCurrent();
  await browserFiles(activeStorage.databaseName, 'readwrite', (store) => {
    operation.assertCurrent();
    store.put(saved, operation.slot);
    return () => {};
  });
  await readDeviceToken(await session.manifest(), operation.slot);
  operation.assertCurrent();
}
async function readDeviceToken(envelope: VaultEnvelope, slot = activeStorage.credentialSlot) {
  const saved = await credential(slot);
  if (!saved || saved.id !== envelope.id) return null;
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: saved.iv, additionalData: encoder.encode(saved.id) },
    saved.deviceKey,
    saved.wrapped,
  );
  const token = JSON.parse(new TextDecoder().decode(bytes)) as VaultResume;
  // A new archive password of browser evidence keeps its device key valid. A new account password
  // must not, so an account key stays bound to the password it was kept under.
  return activeStorage.accountId ? token : { ...token, passwordKey: envelope.passwordKey.data };
}
/** Opens the evidence, in this browser or in the account, with the key kept on this device. */
export async function resumeDeviceEvidence(assertCurrent?: () => void) {
  const operation = deviceOperation();
  const check = () => {
    operation.assertCurrent();
    assertCurrent?.();
  };
  check();
  const envelope = await activeStorage.read();
  check();
  if (!envelope) return false;
  const token = await readDeviceToken(envelope, operation.slot);
  check();
  if (!token) return false;
  await vaultSession.resume(token, { assertCurrent: check });
  return true;
}
export async function deviceEvidenceState() {
  if (activeStorage.accountId) return null;
  const operation = deviceOperation();
  const envelope = await activeStorage.read();
  const saved = await credential(operation.slot);
  operation.assertCurrent();
  return saved && saved.id === envelope?.id
    ? { portable: saved.bootstrapPasswordKey !== envelope!.passwordKey.data }
    : null;
}
let creating: Promise<void> | null = null;
export function createDeviceEvidence() {
  if (!creating)
    creating = initializeDeviceEvidence().finally(() => {
      creating = null;
    });
  return creating;
}
async function dataHash(value: unknown) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
export async function hasOwnBrowserData() {
  const operation = deviceOperation();
  const envelope = await activeStorage.read();
  const saved = await credential(operation.slot);
  operation.assertCurrent();
  if (!envelope) return false;
  if (!saved?.initialDataHash || saved.id !== envelope.id) return true;
  const storage = new BrowserVaultStorage();
  const session = new VaultSession(
    storage,
    undefined,
    sessionStorage.getItem('tvujdoklad.editor.id') ?? '',
  );
  try {
    const token = await readDeviceToken(envelope, operation.slot);
    if (!token) return true;
    await session.resume(token);
    return (
      (await dataHash(await session.read())) !== saved.initialDataHash ||
      Boolean(await (vaultSession.unlocked ? vaultSession : session).loadEditor())
    );
  } finally {
    session.lock();
    storage.dispose();
  }
}
async function initializeDeviceEvidence() {
  const operation = deviceOperation();
  const storage = new ArchiveStorage();
  const staged = new VaultSession(storage);
  try {
    const data = emptyLedger();
    data.profile = {
      ...data.profile,
      identityStatus: 'test',
      vatPeriod: null,
      issuer: {
        ...data.profile.issuer,
        firstName: 'Testovací',
        lastName: 'Podnikatel',
        street: 'Ukázková',
        houseNumber: '0',
        city: 'Testovací město',
        zip: '00000',
        ico: '00000000',
        email: 'podnikatel@example.invalid',
        accountNumber: '0000000000',
        bankCode: '0000',
      },
    };
    // This random bootstrap credential is discarded, never persisted or offered as recovery.
    await staged.create(randomSecret(), data);
    const saved = await prepareDeviceCredential(staged, false);
    saved.initialDataHash = await dataHash(await staged.read());
    // Verify the browser can clone and use a nonexportable key before committing data.
    const cloned = structuredClone(saved);
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: cloned.iv, additionalData: encoder.encode(cloned.id) },
      cloned.deviceKey,
      cloned.wrapped,
    );
    operation.assertCurrent();
    await activeStorage.initializeDevice(await staged.archive(), saved);
    operation.assertCurrent();
    await vaultSession.resume(await staged.resumeToken(), {
      assertCurrent: operation.assertCurrent,
    });
  } catch (cause) {
    if ((cause as Error).message === 'LOCAL_WRITE_CONFLICT') throw cause;
    throw new Error('DEVICE_STORAGE_FAILED', { cause });
  } finally {
    staged.lock();
    storage.dispose();
  }
}

/**
 * Asks the browser not to clear evidence kept only here on its own, as browsers do with sites
 * that are short of space or rarely visited. The browser may decline; downloaded backups
 * protect the evidence either way.
 */
export async function keepDeviceEvidence() {
  try {
    if (!activeStorage.accountId && (await credential())) await navigator.storage?.persist?.();
  } catch {
    // Declined or unsupported: the evidence stays usable, only less protected from clearing.
  }
}

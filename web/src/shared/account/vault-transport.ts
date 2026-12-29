import { preserveEditorBeforeLock } from '../vault/editor-recovery';
import { ArchiveStorage } from '@tvujdoklad/core/archive';
import {
  changeVaultPassword,
  unlockVault,
  sealEditor,
  forgetVaultKey,
  type VaultEnvelope,
  type Sealed,
} from '@tvujdoklad/core/crypto';
import { CloudVaultStorage, sameCiphertext } from '@tvujdoklad/core/cloud-storage';
import { emptyLedger } from '@tvujdoklad/core/model';
import { archiveAttachments } from '@tvujdoklad/core/history';
import { accountCredential } from '@tvujdoklad/core/account';
import { HostedRemote, type RemoteVault } from '@tvujdoklad/core/remote';
import { dockApi, DockApiError, type CloudAccess } from '../api/client';
import { resumeDeviceEvidence, retainDeviceCredential } from '../vault/device-evidence';
import {
  activeStorage,
  captureLocalSource,
  clearLocalSource,
  forgetAccountCredential,
  getSessionLifecycle,
  vaultSession,
  vaultEditorId,
  VaultSession,
} from '../vault/session';
import { getAccountContext, setAccountAccess } from './context';
import { accountSessionReference, isLoggedOutSession, type AccountIdentity } from './session';

function sessionGuard(account: AccountIdentity) {
  return () => {
    if (
      isLoggedOutSession(account.sessionRef) ||
      (accountSessionReference() && accountSessionReference() !== account.sessionRef)
    )
      throw new Error('ACCOUNT_CHANGED');
  };
}
function accountRemote(
  account: AccountIdentity,
  assertCurrent: () => void,
  setupId?: string,
  enforceAccess = false,
) {
  return new HostedRemote(
    async (input, init) => {
      assertCurrent();
      if (enforceAccess && init?.method === 'PUT') {
        const access = getAccountContext();
        if (access.accountId !== account.id || !access.storageEnabled)
          throw new Error('SUBSCRIPTION_REQUIRED');
      }
      const response = await fetch(input, init);
      assertCurrent();
      if (response.status === 401) window.dispatchEvent(new Event('dock:account-expired'));
      assertCurrent();
      return response;
    },
    '/api/storage',
    account.id,
    setupId,
    assertCurrent,
  );
}
async function accountAccess(account: AccountIdentity, assertCurrent: () => void, reading = false) {
  try {
    return await dockApi<CloudAccess>(
      'billing/status',
      undefined,
      undefined,
      account.id,
      assertCurrent,
    );
  } catch (cause) {
    assertCurrent();
    if (!reading || (cause instanceof DockApiError && cause.status < 500)) throw cause;
    return { storageEnabled: false, aiAvailable: false, paidUntil: null };
  }
}
function activate(account: AccountIdentity, stored: RemoteVault, access: CloudAccess) {
  vaultSession.lock();
  const guard = sessionGuard(account);
  activeStorage.useCloud(
    account.id,
    new CloudVaultStorage(accountRemote(account, guard, undefined, true), stored, guard),
  );
  setAccountAccess(access, account.id);
}
async function unlockAccount(
  account: AccountIdentity,
  secret: string,
  recovery: boolean,
  assertCurrent: () => void,
) {
  await vaultSession.unlock(secret, recovery, { assertCurrent });
  // Without the kept key the evidence is open all the same and asks for the password next time.
  if (account.remembered) await retainDeviceCredential().catch(() => undefined);
}
async function activateStored(account: AccountIdentity, assertCurrent: () => void) {
  const stored = await accountRemote(account, assertCurrent).read();
  if (!stored) throw new Error('ACCOUNT_VAULT_MISSING');
  const access = await accountAccess(account, assertCurrent, true);
  await preserveEditorBeforeLock();
  assertCurrent();
  activate(account, stored, access);
  return stored;
}
/** Opens the account without a password on a device whose owner chose to stay signed in. */
export async function resumeAccountEvidence(account: AccountIdentity, assertCurrent: () => void) {
  await activateStored(account, assertCurrent);
  try {
    return await resumeDeviceEvidence(assertCurrent);
  } finally {
    if (!vaultSession.unlocked) activeStorage.disposeCloud();
  }
}
export interface AccountSetup {
  id: string;
  kind: 'new' | 'transfer';
  sourceId: string | null;
}
export interface PreparedAccountEvidence {
  account: AccountIdentity;
  password: string;
  setup: AccountSetup;
  envelope: VaultEnvelope;
  recovery: string;
  sourceRevision: string | null;
  source: Awaited<ReturnType<typeof captureLocalSource>> | null;
  assertCurrent: () => void;
  editor: Sealed;
  confirmed?: RemoteVault;
  cleaned?: boolean;
}
export async function prepareAccountEvidence(
  account: AccountIdentity,
  password: string,
  setup: AccountSetup,
  assertCurrent: () => void,
): Promise<PreparedAccountEvidence> {
  assertCurrent();
  if (await accountRemote(account, assertCurrent).read()) throw new Error('ACCOUNT_VAULT_EXISTS');
  let envelope: VaultEnvelope;
  let recovery: string;
  let source: PreparedAccountEvidence['source'] = null;
  let sourceRevision: string | null = null;
  let editorValue: unknown = null;
  if (setup.kind === 'transfer') {
    if (activeStorage.accountId) throw new Error('SETUP_SOURCE_REQUIRED');
    await preserveEditorBeforeLock();
    source = await captureLocalSource();
    const original = await vaultSession.archive();
    if (original.id !== setup.sourceId) throw new Error('SETUP_SOURCE_REQUIRED');
    const replacement = await vaultSession.rewrap(password, original.revision);
    envelope = { ...replacement.envelope, blobs: original.blobs };
    recovery = replacement.recovery;
    sourceRevision = original.revision;
    editorValue = await vaultSession.loadEditor();
    if ((await captureLocalSource()).version !== source.version)
      throw new Error('LOCAL_WRITE_CONFLICT');
  } else {
    const storage = new ArchiveStorage();
    const session = new VaultSession(storage);
    try {
      recovery = await session.create(password, emptyLedger());
      envelope = await session.archive();
    } finally {
      session.lock();
      storage.dispose();
    }
  }
  const opened = await unlockVault(envelope, password);
  try {
    const editor = await sealEditor(opened.key, envelope.id, editorValue);
    assertCurrent();
    return {
      account,
      password,
      setup,
      envelope,
      recovery,
      sourceRevision,
      source,
      editor,
      assertCurrent,
    };
  } finally {
    forgetVaultKey(opened.key);
  }
}

export async function commitAccountEvidence(prepared: PreparedAccountEvidence) {
  const { account, password, setup, envelope, editor, source, assertCurrent } = prepared;
  assertCurrent();
  const remote = accountRemote(account, assertCurrent, setup.id);
  if (!prepared.confirmed) {
    if (source && (await captureLocalSource()).version !== source.version)
      throw new Error('LOCAL_WRITE_CONFLICT');
    const stored = await remote.read();
    const { blobs: _blobs, ...manifest } = envelope;
    void _blobs;
    if (
      stored &&
      (!sameCiphertext(stored.envelope, manifest) || !sameCiphertext(stored.editor, editor))
    )
      throw new Error('ACCOUNT_VAULT_EXISTS');
    if (!stored) {
      const destination = new CloudVaultStorage(remote, null, assertCurrent);
      try {
        await destination.write(
          envelope,
          null,
          { [`editor-state:${vaultEditorId}`]: editor },
          assertCurrent,
          Object.keys(envelope.blobs ?? {}),
        );
      } finally {
        destination.dispose();
      }
    }
    const confirmed = await remote.read();
    assertCurrent();
    if (
      !confirmed ||
      !sameCiphertext(confirmed.envelope, manifest) ||
      !sameCiphertext(confirmed.editor, editor)
    )
      throw new Error('REMOTE_WRITE_CONFLICT');
    // Verify the actual server copy, including all history originals and the encrypted draft.
    const verification = new CloudVaultStorage(remote, confirmed, assertCurrent);
    const reader = new VaultSession(verification);
    try {
      await reader.unlock(password, false, { assertCurrent, verifyAttachments: true });
      await reader.loadEditor();
      prepared.confirmed = confirmed;
    } finally {
      reader.lock();
      verification.dispose();
    }
  }
  // Retry of a failed cleanup never performs a second upload or chooses an empty source.
  if (source && !prepared.cleaned) {
    await clearLocalSource(source, assertCurrent);
    prepared.cleaned = true;
  }
  assertCurrent();
  const access = await accountAccess(account, assertCurrent, true);
  assertCurrent();
  activate(account, prepared.confirmed, access);
  await unlockAccount(account, password, false, assertCurrent);
}

export async function changeAccountPassword(
  account: AccountIdentity,
  currentPassword: string,
  password: string,
  assertCurrent: () => void,
) {
  const lifecycle = getSessionLifecycle();
  const check = () => {
    assertCurrent();
    if (lifecycle !== getSessionLifecycle()) throw new Error('ACCOUNT_CHANGED');
  };
  await preserveEditorBeforeLock();
  await accountAccess(account, check);
  const remote = accountRemote(account, check);
  const stored = await remote.read();
  const source = await vaultSession.manifest();
  check();
  if (!stored || !sameCiphertext(stored.envelope, source)) throw new Error('REMOTE_WRITE_CONFLICT');
  const replacement = await changeVaultPassword(source, currentPassword, password);
  const currentCredential = await accountCredential(account.email, currentPassword);
  const credential = await accountCredential(account.email, password);
  await dockApi(
    'auth/password',
    {
      currentPassword: currentCredential,
      password: credential,
      envelope: { ...replacement.envelope, records: {} },
      recordIds: Object.keys(replacement.envelope.records),
      expected: stored.revision,
    },
    undefined,
    account.id,
    check,
  );
  check();
  // This endpoint revokes all sessions. Keep no old unlocked copy after its acknowledgment.
  vaultSession.lock();
  activeStorage.disposeCloud();
  setAccountAccess(null, null);
  await forgetAccountCredential();
  return replacement.recovery;
}

export interface PendingAccountRecovery {
  account: AccountIdentity;
  password: string;
  stored: RemoteVault;
  options: { assertCurrent: () => void };
}
export async function openAccountEvidence(
  account: AccountIdentity,
  password: string,
  assertCurrent: () => void,
): Promise<{ status: 'opened' } | { status: 'recovery'; pending: PendingAccountRecovery }> {
  await forgetAccountCredential();
  const stored = await activateStored(account, assertCurrent);
  try {
    await unlockAccount(account, password, false, assertCurrent);
  } catch (cause) {
    if ((cause as Error).message !== 'VAULT_UNLOCK_FAILED') throw cause;
    return {
      status: 'recovery',
      pending: { account, password, stored, options: { assertCurrent } },
    };
  }
  assertCurrent();
  return { status: 'opened' };
}
export async function prepareAccountRecovery(pending: PendingAccountRecovery, recovery: string) {
  const {
    account,
    password,
    stored,
    options: { assertCurrent },
  } = pending;
  const access = await accountAccess(account, assertCurrent, true);
  const remote = accountRemote(account, assertCurrent);
  const storage = new CloudVaultStorage(remote, stored, assertCurrent);
  const reader = new VaultSession(storage);
  let replacement: Awaited<ReturnType<VaultSession['rewrap']>> | null;
  let objects: string[];
  try {
    await reader.unlock(recovery, true, { assertCurrent, verifyAttachments: true });
    objects = archiveAttachments(await reader.read()).map((item) => item.id);
    replacement = access.storageEnabled
      ? await reader.rewrap(password, stored.envelope.revision)
      : null;
  } finally {
    reader.lock();
    storage.dispose();
  }
  return {
    recovery: replacement?.recovery ?? '',
    commit: async () => {
      assertCurrent();
      const currentAccess = await accountAccess(account, assertCurrent, true);
      if (replacement && !currentAccess.storageEnabled) throw new Error('SUBSCRIPTION_REQUIRED');
      const destination = new CloudVaultStorage(remote, stored, assertCurrent);
      try {
        if (replacement)
          await destination.write(
            replacement.envelope,
            stored.envelope.revision,
            undefined,
            assertCurrent,
            objects,
          );
      } finally {
        destination.dispose();
      }
      const latest = await remote.read();
      assertCurrent();
      if (
        !latest ||
        latest.envelope.revision !== (replacement?.envelope.revision ?? stored.envelope.revision)
      )
        throw new Error('REMOTE_WRITE_CONFLICT');
      activate(account, latest, currentAccess);
      await unlockAccount(account, replacement ? password : recovery, !replacement, assertCurrent);
    },
  };
}

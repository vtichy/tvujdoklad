import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_VAULT_BYTES } from '@tvujdoklad/core/limits';
import { clearAccessDraft } from '../../shared/account/access-draft';
import { setAccountAccess } from '../../shared/account/context';
import { accountSessionReference } from '../../shared/account/session';
import { localMessage } from '../../shared/api/messages';
import { openBrowserEvidence } from '../../shared/vault/browser-workflow';
import {
  createDeviceEvidence,
  deviceEvidenceState,
  resumeDeviceEvidence,
  retainDeviceCredential,
} from '../../shared/vault/device-evidence';
import {
  editorState,
  preserveEditorBeforeLock,
  takeClosedEditor,
  type EditorState,
} from '../../shared/vault/editor-recovery';
import { activeStorage, vaultSession } from '../../shared/vault/session';
import { restoreScreenAfterCloud } from '../rememberedScreen';
import type { AccessMode } from './AccessForm';
import { useWorkspaceEvents } from './useWorkspaceEvents';

const opensCloudFirst = () =>
  ['cloud', 'checkout'].some((key) => new URLSearchParams(location.search).has(key)) ||
  Boolean(
    !new URLSearchParams(location.search).has('local') &&
    accountSessionReference() &&
    !vaultSession.unlocked,
  );

/** Access to the evidence: startup, unlocking, restoring a backup and the cloud hand-off. */
export function useVaultGate() {
  const [cloudOpen, setCloudOpen] = useState(opensCloudFirst);
  const startupEpoch = useRef(0);
  const [exists, setExists] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(vaultSession.unlocked);
  const [mode, setMode] = useState<AccessMode>('unlock');
  const [password, setPassword] = useState('');
  const [recover, setRecover] = useState(false);
  const [deviceLocal, setDeviceLocal] = useState(false);
  const [decision, setDecision] = useState(false);
  const [discardLogout, setDiscardLogout] = useState<((discard: boolean) => void) | null>(null);
  const decisionOpener = useRef<HTMLElement | null>(null);
  const pendingDecision = useRef<((approved: boolean) => void) | null>(null);
  const [backup, setBackup] = useState<Uint8Array>(new Uint8Array());
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');
  const [recoveredEditor, setRecoveredEditor] = useState<EditorState | null>(null);

  const cancelPendingDecision = useCallback(() => pendingDecision.current?.(false), []);

  useEffect(() => {
    if (!decision && !busy && decisionOpener.current?.isConnected) decisionOpener.current.focus();
  }, [decision, busy]);
  useWorkspaceEvents({
    cloudIntent: cloudOpen,
    startupEpoch,
    cancelPendingDecision,
    setDeviceLocal,
    setExists,
    setRecoveredEditor,
    setUnlocked,
    setMode,
    setError,
    setClosing,
    setPassword,
    setCloudOpen,
    setDiscardLogout,
  });

  function handleArchiveDecision(approved: boolean) {
    pendingDecision.current?.(approved);
    pendingDecision.current = null;
    setDecision(false);
  }

  function handleLogoutDecision(discard: boolean) {
    discardLogout?.(discard);
    setDiscardLogout(null);
  }

  async function opened() {
    setDeviceLocal(Boolean(await deviceEvidenceState()));
    setRecoveredEditor(
      (activeStorage.accountId ? takeClosedEditor(activeStorage.accountId) : null) ??
        editorState(await vaultSession.loadEditor()),
    );
    setExists(true);
    setPassword('');
    setError('');
    setUnlocked(true);
  }

  async function finishCloud(fallbackScreen?: string, local = false) {
    if (local) {
      setAccountAccess(null, null);
      if (activeStorage.accountId) {
        await preserveEditorBeforeLock();
        vaultSession.lock();
        activeStorage.useBrowser();
      }
    }
    const url = new URL(location.href);
    for (const key of ['cloud', 'signup', 'checkout', 'local']) url.searchParams.delete(key);
    if (local) url.searchParams.set('local', '');
    history.replaceState(null, '', url);
    if (!vaultSession.unlocked && !(await resumeDeviceEvidence())) {
      if (!(await vaultSession.storage.read())) await createDeviceEvidence();
      else {
        setCloudOpen(false);
        setMode('unlock');
        return;
      }
    }
    const editor = editorState(await vaultSession.loadEditor());
    restoreScreenAfterCloud(editor?.screen ?? fallbackScreen);
    clearAccessDraft();
    await opened();
    setCloudOpen(false);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    decisionOpener.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBusy(true);
    setError('');
    try {
      if (mode === 'unlock') {
        if (!(await resumeDeviceEvidence())) await vaultSession.unlock(password, recover);
      } else {
        const restored = await openBrowserEvidence(
          backup,
          password,
          recover,
          undefined,
          undefined,
          () =>
            new Promise<boolean>((resolve) => {
              pendingDecision.current = resolve;
              setDecision(true);
            }),
        );
        if (!restored) return;
        await retainDeviceCredential();
        setDeviceLocal(true);
      }
      await opened();
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError'))
        setError(localMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function loadArchive(file: File) {
    if (file.size > MAX_VAULT_BYTES) throw new Error('VAULT_TOO_LARGE');
    setBackup(new Uint8Array(await file.arrayBuffer()));
    setFileName(file.name);
    setError('');
  }

  function handleArchiveSelected(file: File) {
    setBusy(true);
    void loadArchive(file)
      .catch((cause) => setError(localMessage(cause)))
      .finally(() => setBusy(false));
  }

  function handleToggleRecover() {
    setRecover(!recover);
    setPassword('');
    setError('');
  }

  function handleShowRestore() {
    setMode('restore');
    setError('');
  }

  function handleBackToEvidence() {
    void finishCloud().catch((cause) => setError(localMessage(cause)));
  }

  function handleOpenCloud() {
    setCloudOpen(true);
  }

  function handleCloudComplete() {
    return finishCloud('issued');
  }

  function handleCloudCancel() {
    return finishCloud(undefined, !(activeStorage.accountId && vaultSession.unlocked));
  }

  return {
    cloudOpen,
    exists,
    unlocked,
    mode,
    password,
    recover,
    deviceLocal,
    archiveDecisionOpen: decision,
    logoutDecisionOpen: discardLogout !== null,
    backupLoaded: backup.length > 0,
    fileName,
    busy,
    closing,
    error,
    recoveredEditor,
    setPassword,
    handleArchiveDecision,
    handleLogoutDecision,
    handleSubmit,
    handleArchiveSelected,
    handleToggleRecover,
    handleShowRestore,
    handleBackToEvidence,
    handleOpenCloud,
    handleCloudComplete,
    handleCloudCancel,
  };
}

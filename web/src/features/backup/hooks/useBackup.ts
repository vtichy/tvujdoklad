import { useContext, useEffect, useState, type FormEvent } from 'react';
import type { VaultEnvelope } from '@tvujdoklad/core/crypto';
import { dockApi, type DockConfig } from '../../../shared/api/client';
import { localMessage } from '../../../shared/api/messages';
import { deviceEvidenceState } from '../../../shared/vault/device-evidence';
import { downloadArchive } from '../../../shared/vault/downloads';
import {
  BackupEditorContext,
  preserveEditorBeforeLock,
} from '../../../shared/vault/editor-recovery';
import { archiveDownloaded, getSaveState, vaultSession } from '../../../shared/vault/session';
import type { BackupStep } from '../model/backupSteps';

export interface BackupOptions {
  onClose?: () => void;
  onCloud: () => void;
  cloud: boolean;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Downloading a backup: unsaved editor changes first, then an archive password for device
 * evidence that has none, with its recovery key.
 */
export function useBackup({ onClose, onCloud, cloud, onBusyChange }: BackupOptions) {
  const editor = useContext(BackupEditorContext);
  const [config, setConfig] = useState<DockConfig | null>(null);
  useEffect(() => {
    void dockApi<DockConfig>('auth/config')
      .then(setConfig)
      .catch(() => {});
  }, []);
  const [step, setStep] = useState<BackupStep>('choice');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [prepared, setPrepared] = useState<{
    envelope: VaultEnvelope;
    recovery: string;
    expected: string;
  } | null>(null);
  const [retained, setRetained] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (cause) {
      setError(localMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function startDownload() {
    const device = cloud ? null : await deviceEvidenceState();
    if (device && !device.portable) setStep('password');
    else await download();
  }

  async function download() {
    if (!cloud) await preserveEditorBeforeLock();
    const version = getSaveState().version;
    const bytes = await vaultSession.export();
    downloadArchive(bytes, 'tvuj-doklad.vault');
    await archiveDownloaded(version);
    setPrepared(null);
    setRetained(false);
    setStep('choice');
    setNotice('Stahování zálohy začalo. Zkontrolujte, že se soubor tvuj-doklad.vault uložil.');
    onClose?.();
  }

  /** A forgotten archive password is replaced here; the unlocked evidence needs no old one. */
  function handleNewPassword() {
    setStep('password');
  }

  function handleOpenCloud() {
    const url = new URL(location.href);
    url.searchParams.set('cloud', '');
    url.searchParams.delete('local');
    history.replaceState(null, '', url);
    onClose?.();
    onCloud();
  }

  function handleOpenArchive() {
    onClose?.();
    window.dispatchEvent(new Event('dock:open-archive'));
  }

  function handleDownload() {
    void run(async () => {
      if (editor.hasChanges) setStep('changes');
      else await startDownload();
    });
  }

  function handleSaveAndDownload() {
    void run(async () => {
      if (await editor.saveChanges()) await startDownload();
      else
        setError(
          'Změny se nepodařilo uložit. Vraťte se k formuláři a opravte ho, nebo stáhněte zálohu bez rozepsaných změn.',
        );
    });
  }

  function handleDownloadWithoutChanges() {
    void run(startDownload);
  }

  function handleReturnToForm() {
    onClose?.();
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('Zadaná hesla se neshodují.');
      return;
    }
    await run(async () => {
      await preserveEditorBeforeLock();
      const source = await vaultSession.manifest();
      const replacement = await vaultSession.rewrap(password, source.revision);
      setPrepared({ ...replacement, expected: source.revision });
      setPassword('');
      setConfirmation('');
      setStep('recovery');
    });
  }

  function handleDownloadWithNewPassword() {
    if (!prepared) return;
    void run(async () => {
      await vaultSession.replace(prepared.envelope, prepared.expected);
      await download();
    });
  }

  function handleBack() {
    if (onClose) {
      onClose();
      return;
    }
    setStep('choice');
    setPrepared(null);
    setPassword('');
    setConfirmation('');
    setRetained(false);
    setError('');
  }

  return {
    config,
    step,
    password,
    confirmation,
    recoveryKey: prepared?.recovery ?? null,
    retained,
    busy,
    error,
    notice,
    setPassword,
    setConfirmation,
    setRetained,
    handleOpenCloud,
    handleOpenArchive,
    handleDownload,
    handleNewPassword,
    handleSaveAndDownload,
    handleDownloadWithoutChanges,
    handleReturnToForm,
    handlePasswordSubmit,
    handleDownloadWithNewPassword,
    handleBack,
  };
}

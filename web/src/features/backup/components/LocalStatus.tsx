import { getSaveState, subscribeSave } from '../../../shared/vault/session';
import { BackupDialog } from './BackupDialog';
import { localMessage } from '../../../shared/api/messages';
import { getAccountContext, subscribeAccount } from '../../../shared/account/context';
import { useEffect, useState, useSyncExternalStore } from 'react';

export function LocalStatus({
  onAccount,
  hasDraft = false,
}: {
  onAccount: () => void;
  hasDraft?: boolean;
}) {
  const saved = useSyncExternalStore(subscribeSave, getSaveState);
  const account = useSyncExternalStore(subscribeAccount, getAccountContext);
  const [backupOpen, setBackupOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [update, setUpdate] = useState(false);
  useEffect(() => {
    const network = () => setOnline(navigator.onLine);
    const ready = () => setUpdate(true);
    const backup = () => setBackupOpen(true);
    window.addEventListener('dock:backup', backup);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    window.addEventListener('dock:update-ready', ready);
    return () => {
      window.removeEventListener('dock:backup', backup);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
      window.removeEventListener('dock:update-ready', ready);
    };
  }, []);
  const failed = saved.phase === 'error';
  const saving = saved.phase === 'saving';
  const cloudMode = Boolean(account.accountId);
  // An account without a subscription keeps its evidence readable but stores no new changes.
  const unsubscribed = cloudMode && !account.storageEnabled;
  const needsDownload = !cloudMode && (saved.downloadNeeded || hasDraft);
  const title = failed
    ? 'Uložení selhalo'
    : saving
      ? 'Ukládám…'
      : unsubscribed
        ? 'Změny se do účtu neukládají'
        : hasDraft
          ? 'Rozepsané změny'
          : cloudMode
            ? 'Uloženo v účtu'
            : 'Uloženo jen v tomto prohlížeči';
  const detail = failed
    ? localMessage(saved.error)
    : unsubscribed
      ? 'Předplatné není zaplacené'
      : hasDraft
        ? 'Formulář zatím není uložený'
        : saved.downloadNeeded
          ? 'Poslední změny nejsou v záloze'
          : '';
  return (
    <>
      <section
        hidden={!cloudMode && !needsDownload && !failed && !saving && !update}
        className="local-status"
        aria-label="Ukládání evidence"
      >
        <div
          className={`save-status ${failed ? 'save-status-error' : needsDownload || unsubscribed ? 'save-status-attention' : ''}`}
        >
          <span className="save-status-copy" role={failed ? 'alert' : 'status'} title={detail}>
            <span className="save-status-dot" aria-hidden="true" />
            <span>{title}</span>
            <span className="save-destination">{detail}</span>
          </span>
          <div className="save-status-actions">
            {!online && <span>Bez připojení</span>}
            {unsubscribed && (
              <button className="text-button" onClick={onAccount}>
                Vybrat předplatné
              </button>
            )}
            <button
              className="text-button"
              disabled={saving || (!cloudMode && failed)}
              onClick={() => setBackupOpen(true)}
            >
              Zálohovat
            </button>
          </div>
        </div>
        {failed && <p role="alert">{localMessage(saved.error)}</p>}
        {update && (
          <p className="small">
            Je připravená nová verze aplikace.{' '}
            <button className="text-button" onClick={() => window.location.reload()}>
              Načíst novou verzi
            </button>
          </p>
        )}
      </section>
      {backupOpen && (
        <BackupDialog onClose={() => setBackupOpen(false)} onCloud={onAccount} cloud={cloudMode} />
      )}
    </>
  );
}

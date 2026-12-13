import { useSyncExternalStore } from 'react';
import { getAccountContext, subscribeAccount } from '../../../shared/account/context';
import { Icon } from '../../../shared/ui/Icon';
import { getSaveState, subscribeSave } from '../../../shared/vault/session';
import { BackupView } from './BackupView';

/** Where the evidence is stored and whether its latest changes are in a backup. */
export function DataPanel() {
  const account = useSyncExternalStore(subscribeAccount, getAccountContext);
  const saved = useSyncExternalStore(subscribeSave, getSaveState);
  const cloud = Boolean(account.accountId);
  return (
    <section className="data-page page-narrow">
      <h1 className="page-title">Vaše data</h1>
      <div className="data-storage">
        <span className="data-storage-icon" aria-hidden="true">
          <Icon name={cloud ? 'cloud' : 'device'} size={20} />
        </span>
        <div>
          <strong>{cloud ? 'Evidence je ve vašem účtu' : 'Evidence je v tomto prohlížeči'}</strong>
          <p>
            {cloud
              ? 'Změny se ukládají do účtu a otevřete je na každém zařízení, kde se přihlásíte.'
              : 'Otevírá se bez hesla a jinde než v tomto prohlížeči není.'}
          </p>
        </div>
        {!cloud && saved.downloadNeeded && (
          <span className="chip warning">Poslední změny nejsou v záloze</span>
        )}
      </div>
      <BackupView cloud={cloud} onCloud={() => window.dispatchEvent(new Event('dock:cloud'))} />
    </section>
  );
}

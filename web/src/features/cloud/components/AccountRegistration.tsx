import { useEffect, useRef, useState } from 'react';
import type { AccountIdentity } from '../../../shared/account/session';
import {
  commitAccountEvidence,
  prepareAccountEvidence,
  type AccountSetup,
  type PreparedAccountEvidence,
} from '../../../shared/account/vault-transport';
import { activeStorage, vaultSession } from '../../../shared/vault/session';
import { resumeDeviceEvidence } from '../../../shared/vault/device-evidence';
import { PasswordField, Feedback } from '../../../shared/ui/FormFields';
import { RecoveryKey } from '../../../shared/ui/RecoveryKey';
import { useTask } from '../../../shared/lib/useTask';

export function AccountRegistration({
  account,
  password,
  setup,
  assertCurrent,
  onComplete,
}: {
  account: AccountIdentity;
  password: string;
  setup: AccountSetup;
  assertCurrent: () => void;
  onComplete: () => Promise<void>;
}) {
  const started = useRef(false);
  const [prepared, setPrepared] = useState<PreparedAccountEvidence | null>(null);
  const [sourcePassword, setSourcePassword] = useState('');
  const [sourceLocked, setSourceLocked] = useState(false);
  const { busy, error, run } = useTask();
  async function prepare() {
    assertCurrent();
    // The evidence chosen for transfer may be gone; its owner may then start the account empty.
    const sourceMissing =
      setup.kind === 'transfer' &&
      (await activeStorage.useRegistrationSource(account.id, setup.sourceId!, assertCurrent).then(
        () => false,
        (cause: Error) => {
          if (cause.message !== 'SETUP_SOURCE_REQUIRED') throw cause;
          return true;
        },
      ));
    if (
      sourceMissing &&
      !window.confirm(
        'Evidence, kterou jste chtěli přenést do účtu, v tomto prohlížeči není. Chcete v účtu začít s prázdnou evidencí? Původní evidenci do něj pak dostanete jen ze stažené zálohy.',
      )
    )
      throw new Error('Dokončete registraci v prohlížeči, ve kterém jste ji začali.');
    const intent: AccountSetup = sourceMissing ? { ...setup, kind: 'new', sourceId: null } : setup;
    if (intent.kind === 'transfer') {
      if (!vaultSession.unlocked && !(await resumeDeviceEvidence(assertCurrent))) {
        try {
          await vaultSession.unlock(sourcePassword || password, false, { assertCurrent });
        } catch (cause) {
          assertCurrent();
          if ((cause as Error).message !== 'VAULT_UNLOCK_FAILED' || sourcePassword) throw cause;
          setSourceLocked(true);
          return;
        }
      }
    }
    const result = await prepareAccountEvidence(account, password, intent, assertCurrent);
    assertCurrent();
    setSourcePassword('');
    setSourceLocked(false);
    setPrepared(result);
  }
  useEffect(() => {
    // Effect replay must not prepare a second recovery key for the same registration.
    if (started.current) return;
    started.current = true;
    void run(prepare);
    // An immutable registration context owns this preparation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return prepared ? (
    <RecoveryKey
      recovery={prepared.recovery}
      busy={busy}
      onConfirm={() => {
        void run(async () => {
          await commitAccountEvidence(prepared);
          assertCurrent();
          await onComplete();
        });
      }}
    >
      <Feedback error={error} />
    </RecoveryKey>
  ) : (
    <form
      className="access-step"
      onSubmit={(event) => {
        event.preventDefault();
        void run(prepare);
      }}
    >
      <h2 tabIndex={-1}>
        {sourceLocked ? 'Odemknout převáděnou evidenci' : 'Dokončit registraci'}
      </h2>
      {sourceLocked && (
        <>
          <p className="access-lead">
            Evidence z tohoto prohlížeče se převede do nového účtu. Chrání ji jiné heslo než účet,
            proto ho zadejte.
          </p>
          <PasswordField
            label="Heslo k evidenci"
            value={sourcePassword}
            onChange={setSourcePassword}
          />
        </>
      )}
      <Feedback error={error} />
      <button className="button primary large" disabled={busy}>
        {busy ? 'Připravuji evidenci…' : sourceLocked ? 'Odemknout a pokračovat' : 'Zkusit znovu'}
      </button>
    </form>
  );
}

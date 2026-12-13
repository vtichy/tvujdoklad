import { useState } from 'react';
import { AccountAccess } from './AccountAccess';
import type { AccountIdentity } from '../../../shared/account/session';
import {
  openAccountEvidence,
  prepareAccountRecovery,
  type AccountSetup,
  type PendingAccountRecovery,
} from '../../../shared/account/vault-transport';
import { dockApi, type DockConfig } from '../../../shared/api/client';
import { PasswordField, Feedback } from '../../../shared/ui/FormFields';
import { RecoveryKey } from '../../../shared/ui/RecoveryKey';
import { useTask } from '../../../shared/lib/useTask';

export function AccountEvidenceAccess({
  config,
  initialMode,
  initialEmail,
  registrationSource,
  operation,
  onRegistration,
  onComplete,
}: {
  config: DockConfig | null;
  initialMode: 'login' | 'register';
  initialEmail?: string;
  registrationSource: () => Promise<AccountSetup>;
  operation: (account: AccountIdentity) => () => void;
  onRegistration: (account: AccountIdentity, password: string, setup: AccountSetup) => void;
  onComplete: () => Promise<void>;
}) {
  const [pending, setPending] = useState<PendingAccountRecovery | null>(null);
  const [recovered, setRecovered] = useState<Awaited<
    ReturnType<typeof prepareAccountRecovery>
  > | null>(null);
  const [key, setKey] = useState('');
  const { busy, error, run } = useTask();
  if (recovered)
    return (
      <RecoveryKey
        recovery={recovered.recovery}
        busy={busy}
        onConfirm={() => {
          void run(async () => {
            await recovered.commit();
            await onComplete();
          });
        }}
      >
        <Feedback error={error} />
      </RecoveryKey>
    );
  if (pending)
    return (
      <form
        className="access-step"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const result = await prepareAccountRecovery(pending, key);
            pending.options.assertCurrent();
            setKey('');
            if (result.recovery) setRecovered(result);
            else {
              await result.commit();
              await onComplete();
            }
          });
        }}
      >
        <h2 tabIndex={-1}>Obnovit přístup k dokladům</h2>
        <p className="access-lead">
          Heslo k účtu se změnilo, proto doklady teď otevřete obnovovacím klíčem. Příště už vám bude
          stačit nové heslo k účtu.
        </p>
        <PasswordField label="Obnovovací klíč" value={key} onChange={setKey} />
        <Feedback error={error} />
        <button className="button primary large" disabled={busy}>
          {busy ? 'Otevírám doklady…' : 'Otevřít doklady'}
        </button>
      </form>
    );
  return (
    <AccountAccess
      config={config}
      initialMode={initialMode}
      initialEmail={initialEmail}
      registrationSource={registrationSource}
      loginNotice={
        new URLSearchParams(location.search).has('checkout') && (
          <p className="access-lead">
            Vracíte se z platby. Pro dokončení zadejte znovu heslo k účtu.
          </p>
        )
      }
      onLogin={async (account, password) => {
        const assertCurrent = operation(account);
        try {
          const result = await openAccountEvidence(account, password, assertCurrent);
          assertCurrent();
          if (result.status === 'recovery') setPending(result.pending);
          else await onComplete();
        } catch (cause) {
          assertCurrent();
          if (!(cause instanceof Error && cause.message === 'ACCOUNT_VAULT_MISSING')) throw cause;
          const { setup } = await dockApi<{ setup: AccountSetup | null }>(
            'auth/setup',
            undefined,
            undefined,
            account.id,
            assertCurrent,
          );
          if (!setup) throw cause;
          onRegistration(account, password, setup);
        }
      }}
    />
  );
}

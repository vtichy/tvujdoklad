import { useCallback, useEffect, useRef, useState } from 'react';
import {
  accountLogout,
  accountSessionReference,
  isLoggedOutSession,
  rememberAccountSession,
  type AccountIdentity,
} from '../../../shared/account/session';
import { AccountEvidenceAccess } from './AccountEvidenceAccess';
import { AccountRegistration } from './AccountRegistration';
import { CloudPanel } from './CloudPanel';
import { SubscriptionStep } from './SubscriptionStep';
import { dockApi, DockApiError, type DockConfig } from '../../../shared/api/client';
import { preserveEditorBeforeLock } from '../../../shared/vault/editor-recovery';
import { hasOwnBrowserData } from '../../../shared/vault/device-evidence';
import {
  activeStorage,
  forgetAccountCredential,
  getSessionLifecycle,
  hasAccountCredential,
  vaultSession,
} from '../../../shared/vault/session';
import { resumeAccountEvidence, type AccountSetup } from '../../../shared/account/vault-transport';

export function CloudSetup({
  initialMode = 'login',
  onComplete,
  onCancel,
}: {
  initialMode?: 'register' | 'login';
  onComplete: () => Promise<void>;
  onCancel: () => Promise<void>;
}) {
  const [config, setConfig] = useState<DockConfig | null>(null);
  const [account, setAccount] = useState<AccountIdentity | null>(null);
  const [registration, setRegistration] = useState<{
    account: AccountIdentity;
    password: string;
    setup: AccountSetup;
    assertCurrent: () => void;
    subscribed: boolean;
  } | null>(null);
  const [sessionPossible, setSessionPossible] = useState(Boolean(accountSessionReference()));
  const [opening, setOpening] = useState(sessionPossible && !accountLogout());
  const [version, setVersion] = useState(0);
  const lifetime = useRef(0);
  function operation(identity: AccountIdentity) {
    const expected = lifetime.current;
    return () => {
      if (
        expected !== lifetime.current ||
        isLoggedOutSession(identity.sessionRef) ||
        (accountSessionReference() && accountSessionReference() !== identity.sessionRef)
      )
        throw new DOMException('Account operation canceled', 'AbortError');
    };
  }
  async function completeAccess() {
    if (new URLSearchParams(location.search).has('checkout'))
      setAccount((value) => value && { ...value });
    else await onComplete();
  }
  useEffect(() => {
    const expected = lifetime.current;
    void dockApi<DockConfig>('auth/config')
      .then(setConfig)
      .catch(() => undefined);
    if (!accountLogout())
      void dockApi<AccountIdentity>('auth/me')
        .then(async (identity) => {
          if (
            expected !== lifetime.current ||
            accountLogout() ||
            (accountSessionReference() && accountSessionReference() !== identity.sessionRef)
          )
            return;
          rememberAccountSession(identity);
          setAccount(identity);
          if (
            !activeStorage.accountId &&
            (await hasAccountCredential()) &&
            (await resumeAccountEvidence(identity, operation(identity)))
          )
            await completeAccess();
        })
        .catch((cause) => {
          if (expected !== lifetime.current) return;
          if (cause instanceof DockApiError && cause.status === 401) {
            setSessionPossible(false);
            void forgetAccountCredential();
            if (activeStorage.accountId) window.dispatchEvent(new Event('dock:account-expired'));
            return;
          }
          // Metadata only prefills the form. The submitted access operation owns its errors.
        })
        .finally(() => setOpening(false));
    const closed = () => {
      lifetime.current++;
      setAccount(null);
      setOpening(false);
      setSessionPossible(false);
      setRegistration(null);
      setVersion((value) => value + 1);
    };
    window.addEventListener('dock:account-closing', closed);
    window.addEventListener('dock:account-expired', closed);
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      lifetime.current++;
      window.removeEventListener('dock:account-closing', closed);
      window.removeEventListener('dock:account-expired', closed);
    };
    // The saved session is looked up once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function registrationSource(): Promise<AccountSetup> {
    const database = activeStorage.databaseName;
    const lifecycle = getSessionLifecycle();
    await preserveEditorBeforeLock();
    const local = await activeStorage.read();
    const transfer = !activeStorage.accountId && local && (await hasOwnBrowserData());
    if (database !== activeStorage.databaseName || lifecycle !== getSessionLifecycle())
      throw new Error('ACCOUNT_CHANGED');
    return {
      id: crypto.randomUUID(),
      kind: transfer ? 'transfer' : 'new',
      sourceId: transfer ? local.id : null,
    };
  }
  const handleSubscribed = useCallback(
    () => setRegistration((value) => value && { ...value, subscribed: true }),
    [],
  );
  const accountOpen = account && activeStorage.accountId === account.id && vaultSession.unlocked;
  return (
    <section className="cloud-setup" aria-label="Cloudový účet">
      <nav className="cloud-account-actions" aria-label="Přístup k evidenci">
        <button
          className="text-button"
          onClick={() => {
            lifetime.current++;
            void onCancel();
          }}
        >
          {vaultSession.unlocked ? 'Zpět do evidence' : 'Pokračovat bez účtu'}
        </button>
        {(account || sessionPossible) && !accountLogout() && (
          <button
            className="text-button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('dock:signout', { detail: account?.id }))
            }
          >
            Odhlásit se
          </button>
        )}
      </nav>
      {registration && !registration.subscribed ? (
        <SubscriptionStep
          account={registration.account}
          assertCurrent={registration.assertCurrent}
          transfersBrowserEvidence={registration.setup.kind === 'transfer'}
          onSubscribed={handleSubscribed}
        />
      ) : registration ? (
        <AccountRegistration
          account={registration.account}
          password={registration.password}
          setup={registration.setup}
          assertCurrent={registration.assertCurrent}
          onComplete={onComplete}
        />
      ) : accountOpen ? (
        <CloudPanel account={account} assertCurrent={operation(account)} />
      ) : opening ? (
        <p role="status">Otevírám evidenci…</p>
      ) : (
        <AccountEvidenceAccess
          key={version}
          config={config}
          initialMode={initialMode}
          initialEmail={account?.email}
          registrationSource={registrationSource}
          operation={(identity) => {
            lifetime.current++;
            rememberAccountSession(identity);
            setAccount(identity);
            return operation(identity);
          }}
          onRegistration={(identity, password, setup) => {
            setRegistration({
              account: identity,
              password,
              setup,
              assertCurrent: operation(identity),
              subscribed: Boolean(config?.selfHosted),
            });
          }}
          onComplete={completeAccess}
        />
      )}
    </section>
  );
}

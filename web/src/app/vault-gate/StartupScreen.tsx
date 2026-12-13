import { accountLogout, accountSessionReference } from '../../shared/account/session';
import { Feedback } from '../../shared/ui/FormFields';

interface StartupScreenProps {
  cloudOpen: boolean;
  error: string;
}

/** Shown while the workspace starts, or when the start failed. */
export function StartupScreen({ cloudOpen, error }: StartupScreenProps) {
  return (
    <main className="vault-layout">
      <section className="dock-card vault-card">
        {cloudOpen && !accountLogout() && accountSessionReference() && (
          <button
            className="text-button"
            onClick={() => window.dispatchEvent(new Event('dock:signout'))}
          >
            Odhlásit se
          </button>
        )}
        {error ? (
          <>
            <Feedback error={error} />
            <button className="button primary large" onClick={() => location.reload()}>
              Načíst aplikaci znovu
            </button>
          </>
        ) : (
          <div className="vault-loading" role="status">
            <span className="visually-hidden">Načítám…</span>
            <span className="skeleton" aria-hidden="true" />
            <span className="skeleton" aria-hidden="true" />
            <span className="skeleton" aria-hidden="true" />
          </div>
        )}
      </section>
    </main>
  );
}

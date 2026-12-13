import type { FormEvent } from 'react';
import { PasswordField } from '../../../shared/ui/FormFields';

interface AccountPasswordChangeProps {
  accountPassword: string;
  newAccountPassword: string;
  confirmAccountPassword: string;
  busy: boolean;
  onAccountPasswordChange: (value: string) => void;
  onNewAccountPasswordChange: (value: string) => void;
  onConfirmAccountPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}

export function AccountPasswordChange({
  accountPassword,
  newAccountPassword,
  confirmAccountPassword,
  busy,
  onAccountPasswordChange,
  onNewAccountPasswordChange,
  onConfirmAccountPasswordChange,
  onSubmit,
}: AccountPasswordChangeProps) {
  return (
    <details className="disclosure cloud-password">
      <summary>Změnit heslo k účtu</summary>
      <p>
        Novým heslem se budete přihlašovat i otevírat doklady. Dostanete také nový obnovovací klíč.
        Po změně se odhlásíte na všech zařízeních včetně tohoto. Dříve stažené zálohy se dál
        otevírají původním heslem a klíčem.
      </p>
      <form onSubmit={onSubmit}>
        <PasswordField
          label="Současné heslo k účtu"
          autoComplete="current-password"
          value={accountPassword}
          onChange={onAccountPasswordChange}
        />
        <PasswordField
          label="Nové heslo k účtu"
          newPassword
          value={newAccountPassword}
          onChange={onNewAccountPasswordChange}
        />
        <PasswordField
          label="Znovu nové heslo"
          newPassword
          value={confirmAccountPassword}
          onChange={onConfirmAccountPasswordChange}
        />
        <button className="button primary" disabled={busy}>
          {busy ? 'Měním heslo…' : 'Změnit heslo k účtu'}
        </button>
      </form>
    </details>
  );
}

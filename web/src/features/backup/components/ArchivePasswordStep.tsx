import type { FormEvent } from 'react';
import { PasswordField } from '../../../shared/ui/FormFields';

interface ArchivePasswordStepProps {
  password: string;
  confirmation: string;
  busy: boolean;
  onPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
  onSubmit: (event: FormEvent) => Promise<void>;
}

export function ArchivePasswordStep({
  password,
  confirmation,
  busy,
  onPasswordChange,
  onConfirmationChange,
  onSubmit,
}: ArchivePasswordStepProps) {
  return (
    <form className="backup-step" onSubmit={(event) => void onSubmit(event)}>
      <p>
        Heslem zálohu otevřete, třeba na jiném zařízení. Platí pro tuto i další zálohy z tohoto
        prohlížeče; dříve stažené zálohy otevřete heslem, které platilo při jejich stažení. Evidence
        v tomto prohlížeči se dál otevírá bez hesla.
      </p>
      <PasswordField
        label="Heslo k archivu (alespoň 14 znaků)"
        newPassword
        value={password}
        onChange={onPasswordChange}
      />
      <PasswordField
        label="Heslo k archivu znovu"
        newPassword
        value={confirmation}
        onChange={onConfirmationChange}
      />
      <button className="button primary large" disabled={busy}>
        {busy ? 'Nastavuji heslo…' : 'Nastavit heslo a pokračovat'}
      </button>
    </form>
  );
}

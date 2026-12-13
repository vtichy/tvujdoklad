import type { FormEvent } from 'react';
import { Feedback, PasswordField } from '../../shared/ui/FormFields';
import { ArchivePicker } from './ArchivePicker';

export type AccessMode = 'restore' | 'unlock';

interface AccessFormProps {
  mode: AccessMode;
  deviceLocal: boolean;
  recover: boolean;
  password: string;
  fileName: string;
  backupLoaded: boolean;
  busy: boolean;
  error: string;
  onSubmit: (event: FormEvent) => Promise<void>;
  onPasswordChange: (password: string) => void;
  onArchiveSelected: (file: File) => void;
  onToggleRecover: () => void;
}

const passwordLabel = (mode: AccessMode, recover: boolean) => {
  if (recover) return 'Obnovovací klíč';
  return mode === 'restore' ? 'Heslo k archivu' : 'Heslo k evidenci';
};

const submitLabel = (mode: AccessMode, busy: boolean) => {
  if (busy) return mode === 'unlock' ? 'Odemykám…' : 'Načítám zálohu…';
  return mode === 'unlock' ? 'Odemknout' : 'Načíst zálohu';
};

const recoverToggleLabel = (mode: AccessMode, recover: boolean) => {
  if (recover) return 'Zpět k zadání hesla';
  return mode === 'restore' ? 'Zapomenuté heslo k archivu' : 'Zapomenuté heslo k evidenci';
};

/** Unlocks the evidence in this browser, or restores it from a selected backup. */
export function AccessForm({
  mode,
  deviceLocal,
  recover,
  password,
  fileName,
  backupLoaded,
  busy,
  error,
  onSubmit,
  onPasswordChange,
  onArchiveSelected,
  onToggleRecover,
}: AccessFormProps) {
  const restore = mode === 'restore';
  const needsPassword = !(mode === 'unlock' && deviceLocal);
  return (
    <form className="access-step" onSubmit={(event) => void onSubmit(event)}>
      <h1>{mode === 'unlock' ? 'Odemknout evidenci' : 'Načíst zálohu'}</h1>
      {restore && (
        <p className="access-lead">
          Evidence ze zálohy se uloží do tohoto prohlížeče. Vybraný soubor zůstane beze změny a
          další úpravy se do něj nezapisují.
        </p>
      )}
      {restore && <ArchivePicker fileName={fileName} busy={busy} onSelect={onArchiveSelected} />}
      {needsPassword && (
        <PasswordField
          label={passwordLabel(mode, recover)}
          autoComplete="current-password"
          minLength={1}
          value={password}
          onChange={onPasswordChange}
        />
      )}
      <Feedback error={error} />
      <button className="button primary large full" disabled={busy || (restore && !backupLoaded)}>
        {submitLabel(mode, busy)}
      </button>
      {needsPassword && (
        <>
          {restore && !recover && (
            <p className="access-note">
              Zálohu staženou z cloudového účtu otevřete heslem k účtu, které platilo při jejím
              stažení.
            </p>
          )}
          {recover && (
            <p className="access-note">
              Obnovovací klíč jste si uložili při nastavení hesla. Bez hesla i klíče doklady otevřít
              nelze.
            </p>
          )}
          <button type="button" className="text-button" disabled={busy} onClick={onToggleRecover}>
            {recoverToggleLabel(mode, recover)}
          </button>
        </>
      )}
    </form>
  );
}

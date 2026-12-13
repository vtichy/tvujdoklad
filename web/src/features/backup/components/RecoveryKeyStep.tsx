import { CheckField } from '../../../shared/ui/FormFields';
import { RecoverySecret } from '../../../shared/ui/RecoverySecret';

interface RecoveryKeyStepProps {
  recoveryKey: string;
  retained: boolean;
  busy: boolean;
  onRetainedChange: (retained: boolean) => void;
  onDownload: () => void;
}

export function RecoveryKeyStep({
  recoveryKey,
  retained,
  busy,
  onRetainedChange,
  onDownload,
}: RecoveryKeyStepProps) {
  return (
    <div className="backup-step">
      <p>
        Klíčem otevřete archiv, když zapomenete heslo. Uložte si ho jinam než archiv. Bez hesla i
        klíče archiv otevřít nelze.
      </p>
      <RecoverySecret value={recoveryKey} />
      <CheckField checked={retained} onChange={onRetainedChange}>
        Klíč mám bezpečně uložený.
      </CheckField>
      <button className="button primary large" disabled={busy || !retained} onClick={onDownload}>
        Stáhnout zálohu
      </button>
    </div>
  );
}

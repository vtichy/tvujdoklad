import { RecoverySecret } from '../../../shared/ui/RecoverySecret';

/** The new evidence recovery key after an account password change, shown only once. */
export function RecoveryKeyNotice({ recoveryKey }: { recoveryKey: string }) {
  return (
    <article className="cloud-recovery">
      <h2>Uložte si nový obnovovací klíč</h2>
      <p>
        Dosavadní klíč už evidenci v účtu neotevře. Novým klíčem otevřete doklady, když zapomenete
        heslo k účtu. Uložte si ho na bezpečné místo. Později už se nezobrazí.
      </p>
      <RecoverySecret value={recoveryKey} />
    </article>
  );
}

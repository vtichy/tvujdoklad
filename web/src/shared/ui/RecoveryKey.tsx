import { useEffect, useRef, useState } from 'react';
import { CheckField } from './FormFields';
import { RecoverySecret } from './RecoverySecret';

export function RecoveryKey({
  recovery,
  onConfirm,
  busy,
  children,
}: {
  recovery: string;
  onConfirm: () => void;
  busy: boolean;
  children?: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const [saved, setSaved] = useState(!recovery);
  return (
    <div className="access-step">
      {recovery && (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Uložte si obnovovací klíč
          </h2>
          <p className="access-lead">
            Klíčem otevřete doklady, když zapomenete heslo k účtu. Uložte si ho do správce hesel
            nebo na jiné bezpečné místo. Později už se nezobrazí. Bez hesla i klíče doklady otevřít
            nelze.
          </p>
          <RecoverySecret value={recovery} />
          <CheckField checked={saved} onChange={setSaved}>
            Klíč mám bezpečně uložený.
          </CheckField>
        </>
      )}
      {children}
      <button className="button primary large" disabled={!saved || busy} onClick={onConfirm}>
        {busy ? 'Ukládám evidenci…' : 'Uložit evidenci a pokračovat'}
      </button>
    </div>
  );
}

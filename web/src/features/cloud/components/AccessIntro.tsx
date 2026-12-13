import type { ReactNode } from 'react';
import type { DockConfig } from '../../../shared/api/client';
import { needsEmailCode, type AccessMode } from '../model/accountAccess';

interface AccessIntroProps {
  mode: AccessMode;
  config: DockConfig | null;
  email: string;
  loginNotice?: ReactNode;
}

/** What the current access step does, shown above its form. */
export function AccessIntro({ mode, config, email, loginNotice }: AccessIntroProps) {
  return (
    <>
      {mode === 'login' && loginNotice}
      {mode === 'register' && (
        <p className="access-lead">
          Doklady se budou ukládat do účtu a otevřete je na počítači i v telefonu.
          {config && !config.selfHosted && ' Předplatné si vyberete v dalším kroku.'}
        </p>
      )}
      {mode === 'register' && config && !config.registrationOpen && (
        <p className="notice">Nové účty teď nelze vytvářet. Pokud účet už máte, přihlaste se.</p>
      )}
      {mode === 'forgot' && (
        <p className="access-lead">Na e-mail k účtu přijde kód pro nastavení nového hesla.</p>
      )}
      {needsEmailCode(mode) && (
        <p className="access-lead" role="status">
          {mode === 'verify'
            ? `Zadejte osmimístný kód, který vám přijde na ${email}.`
            : `Pokud k adrese ${email} patří účet, přijde na ni kód pro obnovu hesla.`}{' '}
          Kód platí 15 minut. Pokud nepřišel, podívejte se do nevyžádané pošty.
        </p>
      )}
      {(mode === 'forgot' || mode === 'reset') && (
        <p className="notice">
          Připravte si obnovovací klíč, který jste si uložili při vytvoření účtu. Doklady jsou
          zašifrované původním heslem, proto je po nastavení nového hesla otevřete tímto klíčem. Bez
          klíče i původního hesla je otevřít nelze.
        </p>
      )}
    </>
  );
}

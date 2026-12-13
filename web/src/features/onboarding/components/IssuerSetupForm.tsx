import type { FormEvent } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import { AresSearch } from '../../../shared/ui/AresSearch';
import { CheckField } from '../../../shared/ui/FormFields';
import { Hint } from '../../../shared/ui/Hint';
import { PublishedAccountChoice } from '../../../shared/ui/PublishedAccountChoice';
import type { IssuerSetup } from '../hooks/useIssuerSetup';
import { SetupField } from './SetupField';

interface IssuerSetupFormProps {
  setup: IssuerSetup;
  saving: boolean;
  onSubmit: () => void;
  onTryInvoice: () => void;
}

const vatChoices: Array<[AppProfile['vatPeriod'], string]> = [
  [null, 'Neplátce'],
  ['month', 'Plátce měsíčně'],
  ['quarter', 'Plátce čtvrtletně'],
];

/** The registry search first; the rest appears filled from ARES or empty for typing by hand. */
export function IssuerSetupForm({ setup, saving, onSubmit, onTryInvoice }: IssuerSetupFormProps) {
  const { draft, edit, lookup, registryVat, problems } = setup;
  const publishedAccounts = registryVat?.kind === 'payer' ? registryVat.accounts : [];

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (setup.expanded) onSubmit();
  };

  return (
    <form className="setup-form" noValidate onSubmit={handleSubmit}>
      <AresSearch
        label="Najděte se v rejstříku ARES"
        placeholder="Jméno, adresa nebo IČO"
        onSelect={(company) => void setup.fillFromAres(company)}
      />
      {lookup === 'loading' && (
        <p className="setup-lookup-result" role="status">
          Doplňuji údaje z ARES…
        </p>
      )}
      {lookup === 'filled' && (
        <p className="setup-lookup-result" role="status">
          Údaje jsou doplněné z ARES. Zkontrolujte je a doplňte zbytek.
        </p>
      )}

      {!setup.expanded && (
        <div className="setup-alternatives">
          <button type="button" className="text-button" onClick={setup.expand}>
            Vyplnit ručně
          </button>
          <button type="button" className="text-button" onClick={onTryInvoice}>
            Vyzkoušet fakturu s testovacími údaji
          </button>
        </div>
      )}

      {setup.expanded && (
        <>
          <div className="setup-grid">
            <SetupField
              label="IČO"
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              value={draft.ico}
              problem={problems.ico}
              onChange={(ico) => edit({ ico })}
            />
            <SetupField
              label="Jméno"
              autoComplete="given-name"
              value={draft.firstName}
              problem={problems.firstName}
              onChange={(firstName) => edit({ firstName })}
            />
            <SetupField
              label="Příjmení"
              autoComplete="family-name"
              value={draft.lastName}
              problem={problems.lastName}
              onChange={(lastName) => edit({ lastName })}
            />
            <SetupField
              label="Ulice"
              value={draft.street}
              problem={problems.street}
              onChange={(street) => edit({ street })}
            />
            <div className="setup-pair">
              <SetupField
                label="Číslo popisné"
                value={draft.houseNumber}
                problem={problems.houseNumber}
                onChange={(houseNumber) => edit({ houseNumber })}
              />
              <SetupField
                label="Číslo orientační"
                value={draft.orientationNumber}
                onChange={(orientationNumber) => edit({ orientationNumber })}
              />
            </div>
            <SetupField
              label="PSČ"
              inputMode="numeric"
              autoComplete="postal-code"
              value={draft.zip}
              problem={problems.zip}
              onChange={(zip) => edit({ zip })}
            />
            <SetupField
              label="Město"
              autoComplete="address-level2"
              value={draft.city}
              problem={problems.city}
              onChange={(city) => edit({ city })}
            />
          </div>

          <fieldset className="setup-vat">
            <legend>
              Jste plátce DPH?
              <Hint label="Jak poznám, jestli jsem plátce DPH">
                Plátcem jste od data uvedeného v rozhodnutí o registraci k DPH. V rozhodnutí najdete
                i to, zda podáváte přiznání měsíčně, nebo čtvrtletně. Volbu můžete později změnit v
                Profilu.
              </Hint>
            </legend>
            <div className="segmented" role="group" aria-label="Režim DPH">
              {vatChoices.map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className="btn"
                  aria-pressed={draft.vatPeriod === value}
                  onClick={() => edit({ vatPeriod: value })}
                >
                  {label}
                </button>
              ))}
            </div>
            {registryVat?.kind === 'payer' && (
              <p className="setup-vat-note">
                Podle registru plátců DPH jste plátce. Zkontrolujte, zda podáváte přiznání měsíčně,
                nebo čtvrtletně.
              </p>
            )}
            {registryVat?.kind === 'unverified' && (
              <p className="setup-vat-note">
                Registr plátců DPH teď neodpovídá. Režim DPH a bankovní účet vyplňte ručně.
              </p>
            )}
            {draft.vatPeriod !== null && (
              <SetupField
                label="DIČ"
                autoComplete="off"
                value={draft.dic}
                problem={problems.dic}
                onChange={(dic) => edit({ dic })}
              />
            )}
          </fieldset>

          <div className="setup-grid">
            <SetupField
              label="Údaj o zápisu v rejstříku"
              maxLength={200}
              value={draft.registerEntry}
              placeholder="Fyzická osoba zapsaná v živnostenském rejstříku."
              hint={
                <Hint label="Co je údaj o zápisu">
                  Tiskne se na faktury pod IČO. Živnostníci uvádějí zápis v živnostenském rejstříku,
                  ostatní evidenci, ve které jsou jako podnikatelé zapsáni. Pokud v žádné nejste,
                  nechte pole prázdné.
                </Hint>
              }
              onChange={(registerEntry) => edit({ registerEntry })}
            />
          </div>

          <div className="setup-grid">
            <SetupField
              label="Číslo účtu"
              inputMode="numeric"
              autoComplete="off"
              value={draft.accountNumber}
              problem={problems.accountNumber}
              hint={
                <Hint label="Proč vyplnit bankovní účet">
                  Účet se tiskne na faktury a do QR kódu pro platbu. Můžete ho doplnit i později v
                  Profilu.
                </Hint>
              }
              onChange={(accountNumber) => edit({ accountNumber })}
            />
            <SetupField
              label="Kód banky"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={draft.bankCode}
              problem={problems.bankCode}
              onChange={(bankCode) => edit({ bankCode })}
            />
          </div>
          {publishedAccounts.length > 1 && (
            <PublishedAccountChoice
              accounts={publishedAccounts}
              current={draft}
              onSelect={({ accountNumber, bankCode }) => edit({ accountNumber, bankCode })}
            />
          )}

          <div className="setup-confirm">
            <CheckField checked={setup.confirmed} onChange={setup.setConfirmed}>
              Údaje vystavitele a bankovní účet jsou moje vlastní a mám je zkontrolované.
            </CheckField>
            {setup.confirmationMissing && (
              <p className="field-error" role="alert">
                Před uložením potvrďte, že jsou údaje vaše a správné.
              </p>
            )}
          </div>

          <div className="setup-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Ukládám…' : 'Uložit údaje'}
            </button>
            <button type="button" className="text-button" onClick={onTryInvoice}>
              Vyzkoušet fakturu s testovacími údaji
            </button>
          </div>
        </>
      )}
    </form>
  );
}

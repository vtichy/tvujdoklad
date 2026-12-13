import { incomeTaxExportAvailable } from '@tvujdoklad/core/income-tax';
import { useIncomeTaxDraft } from '../hooks/useIncomeTaxDraft';
import { incomeTaxSteps, reviewStep } from '../model/incomeTaxSteps';
import { DeductionsStep } from './DeductionsStep';
import { IncomesStep } from './IncomesStep';
import { IncomeTaxActions } from './IncomeTaxActions';
import { InsuranceSummary } from './InsuranceSummary';
import { ReviewStep } from './ReviewStep';
import { Icon } from '../../../shared/ui/Icon';

export function IncomeTaxPanel({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const tax = useIncomeTaxDraft(onDirtyChange);
  const { ledger, receipts, draft, step, result, busy, refreshing } = tax;
  if (!ledger || !receipts)
    return (
      <section className="income-tax">
        <h2 className="page-title">Daň z příjmů</h2>
        <p className="page-lead" role="status">
          {tax.error || 'Načítám podklady…'}
        </p>
      </section>
    );

  const reviewing = step === reviewStep;
  const snapshotCurrent = !refreshing && tax.snapshotReady;
  const failure = tax.error || (reviewing && tax.calculationError);
  return (
    <section className="income-tax">
      <div className="section-head income-tax-head">
        <div>
          <h2>Daň z příjmů</h2>
          <p className="page-lead">
            Průvodce spočítá daň z úhrad vydaných dokladů a z údajů, které doplníte. Částky
            zadávejte v Kč.
          </p>
        </div>
        <a className="text-button" href="/docs#dan-z-prijmu" target="_blank" rel="noreferrer">
          Rozsah a nápověda
          <Icon name="external" size={14} />
        </a>
      </div>
      <nav className="income-tax-steps" aria-label="Kroky přiznání">
        <ol>
          {incomeTaxSteps.map((label, index) => (
            <li
              key={label}
              className={index < step ? 'done' : undefined}
              aria-current={step === index ? 'step' : undefined}
            >
              <span className="income-tax-step-mark" aria-hidden="true">
                {index < step ? <Icon name="check" size={14} /> : index + 1}
              </span>
              <span>
                <span className="visually-hidden">
                  Krok {index + 1} ze {incomeTaxSteps.length}
                  {index < step ? ', hotovo' : ''}:{' '}
                </span>
                {label}
              </span>
            </li>
          ))}
        </ol>
      </nav>
      <form className="income-tax-form" onSubmit={tax.handleNext}>
        <fieldset disabled={busy || refreshing} className="income-tax-content">
          <legend className="sr-only">Přiznání k dani z příjmů</legend>
          <h3 ref={tax.heading} tabIndex={-1}>
            {incomeTaxSteps[step]}
          </h3>
          {step === 0 && <IncomesStep draft={draft} receipts={receipts} onPatch={tax.patch} />}
          {step === 1 && <DeductionsStep draft={draft} onPatch={tax.patch} />}
          {reviewing && (
            <ReviewStep
              draft={draft}
              result={result}
              issuer={ledger.profile.issuer}
              reviewed={tax.reviewed}
              canReview={tax.snapshotReady}
              onPatch={tax.patch}
              onReviewedChange={tax.setReviewed}
            />
          )}
        </fieldset>
        {failure && (
          <p className="notice error" role="alert">
            {failure}
          </p>
        )}
        {tax.notice && (
          <p className="notice" role="status">
            {tax.notice}
          </p>
        )}
        {reviewing && !incomeTaxExportAvailable && (
          <p className="notice">
            Výpočet za rok 2026 si můžete uložit. Soubor přiznání půjde stáhnout, až formulář MOJE
            daně začne tento rok přijímat a export bude ověřený.
          </p>
        )}
        <IncomeTaxActions
          step={step}
          busy={busy}
          canExport={snapshotCurrent && tax.reviewed && Boolean(result)}
          onBack={tax.handleBack}
          onSaveDraft={tax.handleSaveDraft}
          onExport={tax.handleExport}
        />
        <p className="income-tax-save-state" data-dirty={tax.dirty || undefined}>
          {tax.dirty
            ? 'Přiznání má neuložené změny. Uložíte je tlačítkem Uložit rozpracované nebo přechodem na další krok.'
            : 'Uložené přiznání je součástí evidence i jejích záloh.'}
        </p>
      </form>
      {reviewing && result && (
        <InsuranceSummary
          key={`${draft.year}-${result.businessIncome}-${result.businessExpenses}`}
          testProfile={ledger.profile.identityStatus === 'test'}
          year={draft.year}
          result={result}
          reviewed={!busy && snapshotCurrent && tax.reviewed}
        />
      )}
    </section>
  );
}

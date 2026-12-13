import type { IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import type { AppIssuerProfile } from '@tvujdoklad/core/types';
import { formatMoney } from '../../../shared/lib/money';
import { incomeTaxSummaryRows, type IncomeTaxResult } from '../model/incomeTaxSteps';
import { IncomeTaxActivity } from './IncomeTaxActivity';

interface ReviewStepProps {
  draft: IncomeTaxDraft;
  result: IncomeTaxResult | null;
  issuer: AppIssuerProfile;
  reviewed: boolean;
  canReview: boolean;
  onPatch: (change: Partial<IncomeTaxDraft>) => void;
  onReviewedChange: (reviewed: boolean) => void;
}

export function ReviewStep({
  draft,
  result,
  issuer,
  reviewed,
  canReview,
  onPatch,
  onReviewedChange,
}: ReviewStepProps) {
  return (
    <>
      <p className="income-tax-scope">
        Zkontrolujte příjmy, odpočty a osobní údaje. Stažením souboru přiznání nepodáváte.
      </p>
      {result && (
        <dl className="income-tax-summary">
          {incomeTaxSummaryRows(result).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{formatMoney(value)}</dd>
            </div>
          ))}
          <div className="income-tax-total">
            <dt>{result.balance < 0 ? 'Přeplatek' : 'Zbývá doplatit'}</dt>
            <dd>{formatMoney(Math.abs(result.balance))}</dd>
          </div>
        </dl>
      )}
      {result && result.loss > 0 && (
        <p className="income-tax-note">Daňová ztráta: {formatMoney(result.loss)}.</p>
      )}
      {result && result.balance < 0 && (
        <p className="income-tax-note">
          O vrácení přeplatku požádáte až v MOJE daně. Soubor z aplikace žádost neobsahuje.
        </p>
      )}
      <section className="income-tax-section">
        <h4>Údaje pro přiznání</h4>
        <p className="income-tax-person">
          <strong>
            {issuer.firstName} {issuer.lastName}
          </strong>
          {issuer.street} {issuer.houseNumber}, {issuer.city}
          <small>Jméno, adresu a finanční úřad průvodce přebírá z Profilu.</small>
        </p>
        <div className="income-tax-grid">
          <label>
            Státní příslušnost
            <input
              maxLength={15}
              value={draft.citizenship}
              onChange={(event) => onPatch({ citizenship: event.target.value })}
            />
          </label>
          <label>
            Rodné číslo
            <input
              inputMode="numeric"
              maxLength={11}
              value={draft.birthNumber}
              onChange={(event) => onPatch({ birthNumber: event.target.value })}
              autoComplete="off"
            />
          </label>
          {result && result.businessIncome > 0 && (
            <IncomeTaxActivity
              value={draft.activityCode}
              onChange={(activityCode) => onPatch({ activityCode })}
            />
          )}
        </div>
      </section>
      <label className="income-tax-check income-tax-confirm">
        <input
          type="checkbox"
          disabled={!canReview}
          checked={reviewed}
          onChange={(event) => onReviewedChange(event.target.checked)}
        />
        <span>
          Údaje jsem zkontroloval(a). Vím, že výpočet zahrnuje jen tuzemské příjmy českého daňového
          rezidenta, jednu sazbu výdajového paušálu, základní slevu na poplatníka a zadané odpočty.
          Zvýhodnění na děti, další slevy a přílohy doplním v MOJE daně, kde přiznání také
          zkontroluji a podám.
        </span>
      </label>
      <p className="income-tax-scope">
        <a href="/docs#dan-z-prijmu" target="_blank" rel="noreferrer">
          Co výpočet zahrnuje a co je potřeba doplnit
        </a>
      </p>
    </>
  );
}

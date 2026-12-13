import type { IncomeTaxDraft, incomeTaxReceipts } from '@tvujdoklad/core/income-tax';
import { formatMoney } from '../../../shared/lib/money';
import { Hint } from '../../../shared/ui/Hint';
import { AmountField } from './AmountField';
import { OtherIncomeFields } from './OtherIncomeFields';

interface IncomesStepProps {
  draft: IncomeTaxDraft;
  receipts: ReturnType<typeof incomeTaxReceipts>;
  onPatch: (change: Partial<IncomeTaxDraft>) => void;
}

export function IncomesStep({ draft, receipts, onPatch }: IncomesStepProps) {
  return (
    <>
      <div className="income-tax-grid">
        <label>
          Rok přiznání
          <input value={draft.year} readOnly />
        </label>
        <label>
          Druh přiznání
          <select
            value={draft.filingType}
            onChange={(event) =>
              onPatch({ filingType: event.target.value as IncomeTaxDraft['filingType'] })
            }
          >
            <option value="regular">Řádné</option>
            <option value="corrective">Opravné (před uplynutím lhůty)</option>
          </select>
        </label>
      </div>
      <p className="income-tax-scope">
        Pro české daňové rezidenty s tuzemskými příjmy a jednou sazbou výdajového paušálu.{' '}
        <a href="/docs#dan-z-prijmu" target="_blank" rel="noreferrer">
          Co průvodce nepočítá
        </a>
      </p>
      {draft.year === 2026 && (
        <p className="notice">
          Za rok 2026 zatím průvodce jen počítá. Soubor přiznání stáhnout nelze, protože formulář
          MOJE daně tento rok ještě nepřijímá.
        </p>
      )}
      <section className="income-tax-section">
        <h4>
          Podnikání · § 7
          <Hint label="Co je § 7">
            Příjmy ze samostatné činnosti, tedy z vašeho podnikání. Průvodce vychází z úhrad
            vydaných dokladů zapsaných v části Úhrady.
          </Hint>
        </h4>
        <div className="income-tax-receipts">
          <span>Úhrady vydaných dokladů za rok {draft.year}, bez DPH</span>
          <strong>
            {receipts.total === null ? 'Vyžaduje přepočet měny' : formatMoney(receipts.total)}
          </strong>
        </div>
        <details className="disclosure income-tax-receipts-detail">
          <summary>Zkontrolovat zahrnuté úhrady ({receipts.rows.length})</summary>
          {receipts.rows.length ? (
            <ul className="income-tax-receipt-list">
              {receipts.rows.map((row) => (
                <li key={row.paymentId}>
                  <span>
                    {row.number}
                    <small>{row.date}</small>
                  </span>
                  <strong>
                    {row.amount === null ? 'Cizí měna, doplňte Kč' : formatMoney(row.amount)}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              Za tento rok nejsou zapsané žádné úhrady. Zapište je v části Úhrady, nebo zadejte
              roční příjmy do pole níže.
            </p>
          )}
        </details>
        <div className="income-tax-grid">
          <AmountField
            field="businessIncome"
            label="Celkové příjmy z podnikání (nepovinné)"
            hint="Vyplňte jen tehdy, když se příjmy liší od součtu úhrad výše. Zadaná částka součet nahradí."
            draft={draft}
            onPatch={onPatch}
          />
          <div className="income-tax-field">
            {/* The hint button sits outside the label so the label keeps pointing at the select. */}
            <span className="income-tax-field-label">
              <label htmlFor="income-tax-expense-percent">Výdajový paušál</label>
              <Hint label="Jak funguje výdajový paušál">
                Výdaje neprokazujete doklady. Odečtou se procentem z příjmů podle druhu činnosti: 60
                % u většiny živností, 40 % u jiných samostatných činností. Průvodce počítá s jednou
                sazbou pro všechny příjmy z podnikání.
              </Hint>
            </span>
            <select
              id="income-tax-expense-percent"
              aria-label="Výdajový paušál"
              value={draft.expensePercent ?? ''}
              onChange={(event) =>
                onPatch({
                  expensePercent: event.target.value
                    ? (Number(event.target.value) as IncomeTaxDraft['expensePercent'])
                    : null,
                })
              }
            >
              <option value="">Vyberte podle činnosti</option>
              <option value="80">80 % · řemeslná živnost, zemědělství</option>
              <option value="60">60 % · ostatní živnosti</option>
              <option value="40">40 % · jiné samostatné činnosti</option>
              <option value="30">30 % · nájem obchodního majetku</option>
            </select>
          </div>
        </div>
      </section>
      <section className="income-tax-section">
        <h4>Další příjmy</h4>
        <details
          className="disclosure income-tax-disclosure"
          open={draft.employment > 0 || undefined}
        >
          <summary>Zaměstnání · § 6</summary>
          <div className="income-tax-grid">
            <AmountField
              field="employment"
              label="Zdanitelné příjmy ze zaměstnání"
              draft={draft}
              onPatch={onPatch}
            />
            <AmountField
              field="employmentAdvances"
              label="Zálohy sražené zaměstnavateli"
              draft={draft}
              onPatch={onPatch}
            />
          </div>
        </details>
        <details className="disclosure income-tax-disclosure" open={draft.capital > 0 || undefined}>
          <summary>Kapitálový majetek · § 8</summary>
          <AmountField
            field="capital"
            label="Zdanitelný základ z kapitálového majetku"
            draft={draft}
            onPatch={onPatch}
          />
        </details>
        <details
          className="disclosure income-tax-disclosure"
          open={draft.rent > 0 || draft.rentExpenses > 0 || undefined}
        >
          <summary>Nájem · § 9</summary>
          <div className="income-tax-grid">
            <AmountField
              field="rent"
              label="Příjmy z nájmu celkem"
              draft={draft}
              onPatch={onPatch}
            />
            <AmountField
              field="propertyRent"
              label="Z toho nájem nemovitostí"
              draft={draft}
              onPatch={onPatch}
            />
          </div>
          <label className="income-tax-check">
            <input
              type="checkbox"
              checked={draft.rentPercent}
              onChange={(event) => onPatch({ rentPercent: event.target.checked })}
            />
            Uplatnit 30% výdajový paušál (nejvýše 600 000 Kč)
          </label>
          {!draft.rentPercent && (
            <AmountField
              field="rentExpenses"
              label="Daňově uznatelné výdaje na nájem"
              draft={draft}
              onPatch={onPatch}
            />
          )}
          <label className="income-tax-check">
            <input
              type="checkbox"
              checked={draft.rentJointOwnership}
              onChange={(event) => onPatch({ rentJointOwnership: event.target.checked })}
            />
            Příjem plyne ze společného jmění manželů
          </label>
        </details>
        <OtherIncomeFields value={draft.other} onChange={(other) => onPatch({ other })} />
      </section>
    </>
  );
}

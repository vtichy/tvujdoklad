import type { IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import { Hint } from '../../../shared/ui/Hint';
import { AmountField } from './AmountField';

interface DeductionsStepProps {
  draft: IncomeTaxDraft;
  onPatch: (change: Partial<IncomeTaxDraft>) => void;
}

export function DeductionsStep({ draft, onPatch }: DeductionsStepProps) {
  return (
    <>
      <p className="income-tax-scope">
        Základní slevu na poplatníka průvodce odečte sám.
        <Hint label="Co je sleva na poplatníka">
          Základní sleva na dani, na kterou má nárok každý poplatník. Průvodce ji odečte od
          vypočtené daně. Zvýhodnění na děti a další slevy doplníte v MOJE daně.
        </Hint>{' '}
        Vyplňte jen odpočty, které uplatňujete. Ostatní nechte prázdné.
      </p>
      <section className="income-tax-section">
        <h4>Dary a bydlení</h4>
        <div className="income-tax-grid">
          <AmountField
            field="gifts"
            label="Hodnota uznatelných darů"
            draft={draft}
            onPatch={onPatch}
          />
          <AmountField
            field="mortgage"
            label="Uplatňované úroky na bytovou potřebu"
            draft={draft}
            onPatch={onPatch}
          />
        </div>
        {draft.mortgage > 0 && (
          <div className="income-tax-grid">
            <label>
              Počet měsíců placení úroků
              <input
                type="number"
                min="1"
                max="12"
                step="1"
                value={draft.mortgageMonths}
                onChange={(event) => onPatch({ mortgageMonths: Number(event.target.value) })}
              />
            </label>
            <label className="income-tax-check">
              <input
                type="checkbox"
                checked={draft.mortgageBefore2021}
                onChange={(event) => onPatch({ mortgageBefore2021: event.target.checked })}
              />
              Bytová potřeba obstaraná před rokem 2021
            </label>
          </div>
        )}
      </section>
      <section className="income-tax-section">
        <h4>Spoření na stáří a pojištění</h4>
        <div className="income-tax-grid">
          <AmountField
            field="pension"
            label="Penzijní produkty (odpočet)"
            draft={draft}
            onPatch={onPatch}
          />
          <AmountField
            field="lifeInsurance"
            label="Soukromé životní pojištění (odpočet)"
            draft={draft}
            onPatch={onPatch}
          />
          <AmountField
            field="investment"
            label="Dlouhodobý investiční produkt (DIP) (odpočet)"
            draft={draft}
            onPatch={onPatch}
          />
          <AmountField
            field="careInsurance"
            label="Pojištění dlouhodobé péče (odpočet)"
            draft={draft}
            onPatch={onPatch}
          />
        </div>
      </section>
      <section className="income-tax-section">
        <h4>Zaplacené zálohy</h4>
        <AmountField
          field="advances"
          label="Zálohy na daň z příjmů zaplacené finančnímu úřadu"
          draft={draft}
          onPatch={onPatch}
        />
      </section>
    </>
  );
}

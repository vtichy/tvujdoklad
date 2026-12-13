import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { HintedField } from './HintedField';

interface InvoiceVatFieldsProps {
  invoice: LedgerInvoice;
  onChange: (patch: Partial<LedgerInvoice>) => void;
}

/** VAT handling of a received document: its regime, the self-assessed rate and the deduction. */
export function InvoiceVatFields({ invoice: inv, onChange }: InvoiceVatFieldsProps) {
  return (
    <>
      <HintedField
        hintLabel="Jak zvolit režim DPH"
        hint="Běžný doklad je tuzemský nákup s českou DPH, nebo bez DPH od neplátce či u osvobozeného plnění, například pojištění; položky s 0 % do přiznání nevstoupí. Tuzemské přenesení daňové povinnosti, typicky stavební práce, aplikace neumí: takový doklad sem nezapisujte, daň by v přiznání chyběla. U služby nebo zboží od dodavatele z jiné země EU a u služby od dodavatele mimo EU bývá doklad bez DPH a daň si vyměříte sami českou sazbou. Dodavatele z EU poznáte podle DIČ s kódem země, například IE nebo DE. Zahraniční dodavatel bez takového DIČ patří do poslední volby, i když sídlí v EU."
      >
        <label>
          Režim DPH
          <select
            value={inv.vatRegime}
            onChange={(e) => onChange({ vatRegime: e.target.value as LedgerInvoice['vatRegime'] })}
          >
            <option value="standard">Běžný doklad</option>
            <option value="euService">
              Služba od dodavatele s DIČ jiné země EU, samovyměření DPH
            </option>
            <option value="euGoods">Pořízení zboží z EU se samovyměřením DPH</option>
            <option value="nonEuService">
              Služba od zahraničního dodavatele bez DIČ z EU, samovyměření DPH
            </option>
          </select>
        </label>
      </HintedField>
      {inv.vatRegime !== 'standard' && (
        <HintedField
          hintLabel="Jakou sazbu zvolit"
          hint="Sazba, kterou má stejná služba nebo zboží v Česku. Skoro vždy je to 21 %; 12 % platí například pro potraviny."
        >
          <label>
            Česká sazba pro samovyměření
            <select
              value={String(inv.reverseChargeVatRatePercent)}
              onChange={(e) => onChange({ reverseChargeVatRatePercent: Number(e.target.value) })}
            >
              <option value="21">21 %</option>
              <option value="12">12 %</option>
            </select>
          </label>
        </HintedField>
      )}
      <HintedField
        hintLabel="Co je poměrný odpočet"
        hint="Kolik procent nákupu používáte pro podnikání. Například domácí internet, který slouží i rodině: při polovičním pracovním využití zadejte 50 a z DPH 100 Kč si odečtete 50 Kč. Nákup jen pro podnikání nechte na 100, nákup bez nároku na odpočet dejte na 0. U samovyměření procento snižuje jen odpočet, daň se přizná celá."
      >
        <label>
          Poměrný odpočet DPH (%)
          <input
            type="number"
            aria-label="Poměrný odpočet DPH"
            min={0}
            max={100}
            step={1}
            value={Number((inv.vatDeductionRatio * 100).toFixed(8))}
            onChange={(event) => onChange({ vatDeductionRatio: Number(event.target.value) / 100 })}
          />
        </label>
      </HintedField>
    </>
  );
}

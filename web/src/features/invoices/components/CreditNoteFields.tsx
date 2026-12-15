import { CzechDateInput } from '../../../shared/ui/CzechDateInput';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { formatMoney } from '../../../shared/lib/money';

type CreditNoteFieldsProps = {
  invoice: LedgerInvoice;
  invoices: LedgerInvoice[];
  onChange: (patch: Partial<LedgerInvoice>) => void;
};

export function CreditNoteFields({ invoice, invoices, onChange }: CreditNoteFieldsProps) {
  const originals = invoices.filter(
    (item) =>
      item.kind === invoice.kind && item.documentType !== 'creditNote' && item.totalWithVat > 0,
  );
  const selectOriginal = (id: string) => {
    const source = originals.find((item) => item.id === id);
    if (!source) return;
    onChange({
      originalInvoiceId: source.id,
      vatPayer: source.vatPayer,
      partnerId: source.partnerId,
      currency: source.currency,
      vatRegime: source.vatRegime,
      reverseChargeVatRatePercent: source.reverseChargeVatRatePercent,
      vatDeductionRatio: source.vatDeductionRatio,
      orderNumber: source.orderNumber,
      textBeforeLines: `Oprava dokladu ${source.number}`,
    });
  };

  return (
    <section className="editor-section" aria-labelledby="credit-note-title">
      <h4 id="credit-note-title" className="editor-section-title">
        Oprava
      </h4>
      <div className="form-grid">
        <label className="full">
          Původní doklad
          <select
            value={invoice.originalInvoiceId ?? ''}
            onChange={(event) => selectOriginal(event.target.value)}
          >
            <option value="">Vyberte doklad</option>
            {originals.map((item) => (
              <option key={item.id} value={item.id}>
                {item.number} · {item.partnerName} · {formatMoney(item.totalWithVat, item.currency)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {invoice.vatPayer ? 'Datum opravy pro DPH' : 'Datum opravy'}
          <CzechDateInput
            key={`${invoice.id}:correctionDate`}
            value={invoice.correctionDate ?? ''}
            onChange={(iso) => onChange({ correctionDate: iso, taxableDate: iso })}
          />
        </label>
        <label>
          Důvod opravy
          <input
            value={invoice.correctionReason ?? ''}
            onChange={(event) => onChange({ correctionReason: event.target.value })}
          />
        </label>
        <p className="field-help full">
          {invoice.vatPayer &&
            'Datum opravy je den, kdy nastal důvod opravy, například vrácení zboží nebo dohoda o slevě. Není to den, kdy jste peníze vrátili. U pořízení z EU se použije kurz původního dokladu. '}
          Částky dobropisu jsou záporné.
        </p>
      </div>
    </section>
  );
}

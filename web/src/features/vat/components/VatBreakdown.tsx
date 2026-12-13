import type { VatCalculateResponse } from '@tvujdoklad/core/types';
import {
  filterVatDocuments,
  vatDocumentKindLabel,
  vatDocumentKinds,
  vatDocumentsOfKind,
  type VatDocumentKind,
  type VatDocumentRate,
} from '../model/vatReport';
import { VatDocuments } from './VatDocuments';

/** The documents included in the calculation; the filter outlives a recalculation, so the panel holds it. */
export function VatBreakdown({
  result,
  rates,
  kind,
  search,
  onKindChange,
  onSearchChange,
  onOpenInvoice,
}: {
  result: VatCalculateResponse;
  rates: Record<string, VatDocumentRate>;
  kind: VatDocumentKind;
  search: string;
  onKindChange: (kind: VatDocumentKind) => void;
  onSearchChange: (search: string) => void;
  onOpenInvoice: (id: string) => void;
}) {
  const included = result.includedInvoices;
  const rows = filterVatDocuments(included, kind, search);
  return (
    <section className="vat-breakdown" aria-labelledby="vat-breakdown-title">
      <div className="vat-breakdown-head">
        <h3 id="vat-breakdown-title">Doklady v období</h3>
        <span className="chip plain">Zahrnuto do výpočtu: {included.length}</span>
      </div>
      <div className="vat-document-filters">
        <div className="segmented-control" role="group" aria-label="Druh podkladů">
          {vatDocumentKinds.map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={kind === option}
              onClick={() => onKindChange(option)}
            >
              {vatDocumentKindLabel(option)} ({vatDocumentsOfKind(included, option).length})
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Hledat v podkladech pro DPH"
          placeholder="Číslo dokladu nebo partner"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>
      {rows.length === 0 ? (
        <p className="vat-breakdown-empty">
          {included.length === 0
            ? 'V tomto období nemáte žádný doklad, který by vstoupil do výpočtu DPH.'
            : 'Filtru neodpovídá žádný doklad.'}
        </p>
      ) : (
        <VatDocuments entries={rows} rates={rates} onOpen={onOpenInvoice} />
      )}
    </section>
  );
}

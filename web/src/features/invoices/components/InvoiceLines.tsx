import { isIssuedEuService } from '@tvujdoklad/core/ledger';
import { useState } from 'react';
import type { AppLedgerDefaults, LedgerInvoice } from '@tvujdoklad/core/types';
import {
  appendInvoiceLine,
  invoiceLineKey,
  patchInvoiceLine,
  removeInvoiceLine,
  type UnitPriceInputMode,
} from '../model/invoiceLines';
import { Icon } from '../../../shared/ui/Icon';
import { InvoiceLineRow } from './InvoiceLineRow';
import { InvoiceLinesTotals } from './InvoiceLinesTotals';

export function InvoiceLines({
  invoice,
  defaults,
  onChange,
}: {
  invoice: LedgerInvoice;
  defaults: AppLedgerDefaults;
  onChange: (invoice: LedgerInvoice) => void;
}) {
  const [unitPriceInputMode, setUnitPriceInputMode] = useState<UnitPriceInputMode>('withoutVat');
  const euReverseCharge = isIssuedEuService(invoice);
  const showVat = invoice.vatPayer && !euReverseCharge;
  const priceMode = showVat ? unitPriceInputMode : 'withoutVat';
  return (
    <section className="editor-section line-items-panel" aria-labelledby="invoice-lines-title">
      <div className="line-items-panel-head">
        <h4 id="invoice-lines-title" className="editor-section-title">
          Položky
        </h4>
        <div className="toolbar toolbar-tight line-items-actions" aria-label="Nastavení položek">
          {showVat && (
            <div className="segmented" role="group" aria-label="Režim jednotkové ceny">
              <button
                type="button"
                className={`btn${priceMode === 'withoutVat' ? ' btn-primary' : ''}`}
                aria-pressed={priceMode === 'withoutVat'}
                onClick={() => setUnitPriceInputMode('withoutVat')}
              >
                Bez DPH
              </button>
              <button
                type="button"
                className={`btn${priceMode === 'withVat' ? ' btn-primary' : ''}`}
                aria-pressed={priceMode === 'withVat'}
                onClick={() => setUnitPriceInputMode('withVat')}
              >
                S DPH
              </button>
            </div>
          )}
        </div>
      </div>
      <ol
        className={`invoice-lines${showVat ? '' : ' invoice-lines--nonpayer'}`}
        aria-label="Položky faktury"
      >
        {invoice.lines.map((line, index) => {
          const lineKey = invoiceLineKey(invoice.id, line, index);
          return (
            <InvoiceLineRow
              key={lineKey}
              line={line}
              index={index}
              lineKey={lineKey}
              currency={invoice.currency}
              showVat={showVat}
              zeroRate={invoice.kind === 'received'}
              priceMode={priceMode}
              defaultVatRatePercent={defaults.defaultVatRatePercent}
              onPatch={(patch) => onChange(patchInvoiceLine(invoice, index, patch))}
              onRemove={() => onChange(removeInvoiceLine(invoice, index))}
            />
          );
        })}
      </ol>
      <div className="line-items-foot">
        <button
          type="button"
          className="btn"
          onClick={() => onChange(appendInvoiceLine(invoice, defaults))}
        >
          <Icon name="plus" size={16} />
          Přidat položku
        </button>
        <InvoiceLinesTotals invoice={invoice} />
      </div>
    </section>
  );
}

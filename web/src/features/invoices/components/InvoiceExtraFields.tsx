import { useState } from 'react';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { hasExtraDetails } from '../model/invoiceEditor';

interface InvoiceExtraFieldsProps {
  invoice: LedgerInvoice;
  defaultTextBeforeLines: string;
  onChange: (patch: Partial<LedgerInvoice>) => void;
}

/**
 * Rarely used fields. The disclosure starts open when one of them already holds an own value, so
 * nothing the owner entered is hidden.
 */
export function InvoiceExtraFields({
  invoice: inv,
  defaultTextBeforeLines,
  onChange,
}: InvoiceExtraFieldsProps) {
  const isReceipt = inv.documentType === 'receipt';
  // Decided once per document: clearing a field while typing must not close the section.
  const [startsOpen] = useState(() => hasExtraDetails(inv, defaultTextBeforeLines));
  return (
    <details className="disclosure invoice-extra" open={startsOpen || undefined}>
      <summary>
        {isReceipt
          ? 'Poznámka'
          : inv.kind === 'issued'
            ? 'Další údaje: objednávka, symboly, poznámka a text nad položkami'
            : 'Další údaje: symboly a poznámka'}
      </summary>
      <div className="form-grid form-grid--compact">
        {inv.kind === 'issued' && (
          <label>
            Číslo objednávky
            <input
              maxLength={60}
              value={inv.orderNumber ?? ''}
              onChange={(e) => onChange({ orderNumber: e.target.value })}
            />
          </label>
        )}
        {!isReceipt && (
          <label>
            Konstantní symbol
            <input
              inputMode="numeric"
              value={inv.constantSymbol}
              onChange={(e) => onChange({ constantSymbol: e.target.value })}
            />
          </label>
        )}
        {!isReceipt && (
          <label>
            Specifický symbol
            <input
              inputMode="numeric"
              value={inv.specificSymbol}
              onChange={(e) => onChange({ specificSymbol: e.target.value })}
            />
          </label>
        )}
        <label className="full">
          Poznámka
          <textarea value={inv.note} onChange={(e) => onChange({ note: e.target.value })} />
        </label>
        {inv.kind === 'issued' && (
          <label className="full">
            Text nad položkami
            <textarea
              value={inv.textBeforeLines ?? ''}
              onChange={(e) => onChange({ textBeforeLines: e.target.value })}
              placeholder="Např. Fakturujeme Vám za konzultace v říjnu."
            />
          </label>
        )}
      </div>
    </details>
  );
}

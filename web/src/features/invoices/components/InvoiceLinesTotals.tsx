import { isIssuedEuService, isIssuedServiceAbroad } from '@tvujdoklad/core/ledger';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { invoiceTotalsFromLines } from '@tvujdoklad/core/money';
import { formatMoney } from '../../../shared/lib/money';
import { payableTotalLabel } from '../model/invoiceLines';

export function InvoiceLinesTotals({ invoice }: { invoice: LedgerInvoice }) {
  const serviceAbroad = isIssuedServiceAbroad(invoice);
  const showVat = invoice.vatPayer && !serviceAbroad;
  const lineTotals = invoiceTotalsFromLines(invoice.lines);
  return (
    <footer className="line-items-totals" aria-label="Součet položek">
      <div className="line-items-totals-card">
        <h4 className="visually-hidden">Součet položek</h4>
        <div className="line-items-totals-rows">
          {showVat && (
            <div className="line-items-totals-row">
              <span>Bez DPH</span>
              <strong>{formatMoney(lineTotals.totalWithoutVat, invoice.currency)}</strong>
            </div>
          )}
          {showVat && (
            <div className="line-items-totals-row">
              <span>DPH</span>
              <strong>{formatMoney(lineTotals.vatAmount, invoice.currency)}</strong>
            </div>
          )}
          {serviceAbroad && (
            <div className="line-items-totals-row">
              <span>Režim DPH</span>
              <strong>
                {isIssuedEuService(invoice) ? 'Daň odvede zákazník' : 'Bez české DPH'}
              </strong>
            </div>
          )}
          <div className="line-items-totals-row">
            <span>Zaokrouhlení</span>
            <strong>
              {formatMoney(Number(invoice.roundingDifference) || 0, invoice.currency)}
            </strong>
          </div>
          <div className="line-items-totals-row line-items-totals-row-grand">
            <span>{payableTotalLabel(invoice)}</span>
            <strong>{formatMoney(invoice.totalWithVat, invoice.currency)}</strong>
          </div>
        </div>
      </div>
    </footer>
  );
}

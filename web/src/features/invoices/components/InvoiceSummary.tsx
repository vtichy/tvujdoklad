import { remaining } from '@tvujdoklad/core/ledger';
import type { LedgerData, LedgerInvoice } from '@tvujdoklad/core/types';
import { calendarDateToIsoStorage, formatDateForUi } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/money';
import type { InvoicePdfState } from '../hooks/useInvoicePdf';
import { invoiceListStatus } from '../model/invoiceList';

interface InvoiceSummaryProps {
  invoice: LedgerInvoice;
  data: LedgerData;
  vatPayer: boolean;
  preparedPdf: InvoicePdfState['prepared'];
}

/** Totals, what remains to be paid and the link to a PDF prepared for this document. */
export function InvoiceSummary({ invoice, data, vatPayer, preparedPdf }: InvoiceSummaryProps) {
  const outstandingAmount = Math.max(0, remaining(data, invoice));
  const status =
    invoice.kind === 'issued'
      ? invoiceListStatus(data, invoice, calendarDateToIsoStorage(new Date()))
      : null;
  return (
    <>
      {!vatPayer && invoice.vatPayer && (
        <p className="muted-inline">
          Doklad vznikl, když jste byli plátcem DPH, a ponechává si tehdejší údaje o DPH.
        </p>
      )}
      <dl className="invoice-at-a-glance">
        <div>
          <dt>{invoice.vatPayer ? 'Celkem s DPH' : 'Celkem'}</dt>
          <dd>{formatMoney(invoice.totalWithVat, invoice.currency)}</dd>
        </div>
        {invoice.kind === 'issued' && invoice.documentType !== 'creditNote' && (
          <div>
            <dt>Zbývá uhradit</dt>
            <dd>{formatMoney(outstandingAmount, invoice.currency)}</dd>
          </div>
        )}
        {invoice.dueDate && (
          <div>
            <dt>Splatnost</dt>
            <dd>{formatDateForUi(invoice.dueDate)}</dd>
          </div>
        )}
        {status && (
          <div>
            <dt>Stav</dt>
            <dd>
              <span className={`chip ${status.tone === 'neutral' ? '' : status.tone}`}>
                {status.label}
              </span>
            </dd>
          </div>
        )}
      </dl>
      {preparedPdf?.invoiceId === invoice.id && (
        <p className="pdf-download-ready" role="status">
          <a href={preparedPdf.url} download={preparedPdf.name}>
            Stáhnout připravené PDF
          </a>
        </p>
      )}
    </>
  );
}

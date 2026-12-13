import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import { invoiceIsPaid } from '../../../shared/ledger/invoice-helpers';
import { formatDateForUi } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/money';
import { Hint } from '../../../shared/ui/Hint';
import { relatedDocuments } from '../model/invoiceEditor';

interface InvoiceRelatedActionsProps {
  invoice: LedgerInvoice;
  invoices: LedgerInvoice[];
  onCreateCreditNote: () => void;
  onRecordSettlement: () => void;
  onOpenRelated: (invoice: LedgerInvoice) => void;
}

/** Credit notes, settlement and links between a document and its corrections. */
export function InvoiceRelatedActions({
  invoice,
  invoices,
  onCreateCreditNote,
  onRecordSettlement,
  onOpenRelated,
}: InvoiceRelatedActionsProps) {
  const stored = !isLocalDraftId(invoice.id);
  const isCreditNote = invoice.documentType === 'creditNote';
  const paid = invoiceIsPaid(invoice);
  const { original, corrections } = relatedDocuments(invoices, invoice);
  const canCredit = stored && !isCreditNote && invoice.totalWithVat > 0;
  const canSettle = invoice.kind === 'issued' && stored && !paid;
  if (!canCredit && !canSettle && !paid && !original && corrections.length === 0) return null;
  return (
    <div className="toolbar invoice-related">
      {canSettle && (
        <button type="button" className="btn" onClick={onRecordSettlement}>
          {isCreditNote ? 'Zapsat vrácení peněz' : 'Zapsat úhradu'}
        </button>
      )}
      {canCredit && (
        <span className="invoice-related-hinted">
          <button type="button" className="btn" onClick={onCreateCreditNote}>
            Vytvořit dobropis
          </button>
          <Hint label="Co je dobropis">
            Dobropis je opravný doklad k už vystavené faktuře, například při slevě nebo vrácení
            zboží. Původní fakturu nemění a jeho částky jsou záporné.
          </Hint>
        </span>
      )}
      {paid && (
        <span className="invoice-related-note">
          {isCreditNote ? 'Peníze vráceny' : 'Uhrazeno'} {formatDateForUi(invoice.paymentDate)}
        </span>
      )}
      {original && (
        <button type="button" className="text-button" onClick={() => onOpenRelated(original)}>
          Původní doklad: {original.number}
        </button>
      )}
      {corrections.map((note) => (
        <button
          type="button"
          className="text-button"
          key={note.id}
          onClick={() => onOpenRelated(note)}
        >
          Dobropis {note.number}: {formatMoney(note.totalWithVat, note.currency)}
        </button>
      ))}
    </div>
  );
}

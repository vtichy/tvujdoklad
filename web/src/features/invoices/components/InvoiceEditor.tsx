import type { AppLedgerDefaults, LedgerData } from '@tvujdoklad/core/types';
import { Icon } from '../../../shared/ui/Icon';
import type { InvoiceAttachmentsState } from '../hooks/useInvoiceAttachments';
import type { InvoiceEditorState } from '../hooks/useInvoiceEditor';
import type { InvoicePdfState } from '../hooks/useInvoicePdf';
import { CreditNoteFields } from './CreditNoteFields';
import { InvoiceAttachments } from './InvoiceAttachments';
import { InvoiceDetailsFields } from './InvoiceDetailsFields';
import { InvoiceEditorHeader } from './InvoiceEditorHeader';
import { InvoiceLines } from './InvoiceLines';
import { InvoiceRelatedActions } from './InvoiceRelatedActions';
import { InvoiceSummary } from './InvoiceSummary';

interface InvoiceEditorProps {
  editor: InvoiceEditorState;
  attachments: InvoiceAttachmentsState;
  pdf: InvoicePdfState;
  data: LedgerData;
  defaults: AppLedgerDefaults;
  vatPayer: boolean;
  onBackToList: () => void;
}

export function InvoiceEditor({
  editor,
  attachments,
  pdf,
  data,
  defaults,
  vatPayer,
  onBackToList,
}: InvoiceEditorProps) {
  const invoice = editor.draft;
  if (!invoice)
    return (
      <div className="empty-state editor-placeholder">
        <span className="empty-state-icon">
          <Icon name="document" />
        </span>
        <p>Vyberte doklad ze seznamu, nebo vytvořte nový.</p>
      </div>
    );

  return (
    <div className="card editor-card">
      <input
        ref={attachments.inputRef}
        type="file"
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => void attachments.upload(e)}
      />
      <InvoiceEditorHeader
        invoice={invoice}
        dirty={editor.dirty}
        saving={editor.saving}
        pdfBusy={pdf.busy}
        onBackToList={onBackToList}
        onSave={() => void editor.save()}
        onCancel={() => editor.cancel()}
        onCopy={() => editor.copyAsNewDraft()}
        onPdf={() => pdf.request(invoice)}
        onDelete={() => void editor.remove()}
      />

      <div className="invoice-overview">
        <InvoiceSummary
          invoice={invoice}
          data={data}
          vatPayer={vatPayer}
          preparedPdf={pdf.prepared}
        />
        <InvoiceRelatedActions
          invoice={invoice}
          invoices={data.invoices}
          onCreateCreditNote={editor.createCreditNote}
          onRecordSettlement={editor.recordSettlement}
          onOpenRelated={editor.openRelated}
        />
      </div>

      {invoice.documentType === 'creditNote' && (
        <CreditNoteFields invoice={invoice} invoices={data.invoices} onChange={editor.patch} />
      )}

      <InvoiceDetailsFields
        invoice={invoice}
        contacts={data.contacts}
        issuer={editor.issuer}
        defaultVatRatePercent={defaults.defaultVatRatePercent}
        defaultTextBeforeLines={defaults.invoiceTextBeforeLines}
        onChange={editor.patch}
        onLinkContact={editor.linkContact}
      />

      <InvoiceLines
        key={invoice.id}
        invoice={invoice}
        defaults={defaults}
        onChange={editor.patch}
      />

      <InvoiceAttachments
        invoice={invoice}
        onChooseFiles={attachments.chooseFiles}
        onDelete={(attachmentId) => void attachments.remove(attachmentId)}
      />
    </div>
  );
}

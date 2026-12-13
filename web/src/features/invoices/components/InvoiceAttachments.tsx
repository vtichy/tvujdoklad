import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import { openStoredAttachment } from '../../../shared/ledger/invoice-helpers';
import { formatDateForUi } from '../../../shared/lib/dates';
import { IconAttachment, IconUpload } from '../../../shared/ui/editorIcons';
import { attachmentSizeKb } from '../model/invoiceEditor';

interface InvoiceAttachmentsProps {
  invoice: LedgerInvoice;
  onChooseFiles: () => void;
  onDelete: (attachmentId: string) => void;
}

/** The originals attached to a stored document. */
export function InvoiceAttachments({ invoice, onChooseFiles, onDelete }: InvoiceAttachmentsProps) {
  const canUpload = !isLocalDraftId(invoice.id);
  const latestAttachment = invoice.attachments[0];
  return (
    <section
      className="editor-section attachments-card"
      aria-labelledby="invoice-attachments-title"
    >
      <div className="attachments-head">
        <div>
          <h4 id="invoice-attachments-title" className="editor-section-title">
            Přílohy
          </h4>
          <p className="attachments-subtitle">
            {canUpload
              ? 'Originál dokladu jako PDF nebo fotografie.'
              : 'Přílohy lze nahrát po uložení dokladu.'}
          </p>
        </div>
        <div className="toolbar attachments-actions">
          <button
            type="button"
            className="btn"
            disabled={!canUpload}
            title={
              canUpload
                ? 'Nahrát přílohy'
                : isLocalDraftId(invoice.id)
                  ? 'Nejprve uložte doklad'
                  : 'Nejprve uložte nebo zrušte neuložené změny'
            }
            onClick={onChooseFiles}
          >
            <IconUpload />
            Nahrát přílohy
          </button>
          <button
            type="button"
            className="btn"
            disabled={!latestAttachment}
            title={
              latestAttachment
                ? 'Otevřít naposledy přidanou přílohu'
                : 'Doklad zatím nemá uložené přílohy'
            }
            onClick={() => latestAttachment && openStoredAttachment(invoice, latestAttachment.id)}
          >
            <IconAttachment />
            Otevřít poslední přílohu
          </button>
        </div>
      </div>
      {invoice.attachments.length === 0 ? (
        canUpload && <p className="attachments-empty">Doklad zatím nemá žádnou přílohu.</p>
      ) : (
        <div className="attachments-list">
          {invoice.attachments.map((attachment) => (
            <div key={attachment.id} className="attachments-item">
              <div className="attachments-item-main">
                <strong>{attachment.fileName}</strong>
                <span>
                  {attachmentSizeKb(attachment.sizeBytes)} kB
                  {' · '}
                  {formatDateForUi(attachment.createdAt)}
                </span>
              </div>
              <div className="toolbar attachments-item-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => openStoredAttachment(invoice, attachment.id)}
                >
                  Otevřít
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={!canUpload}
                  onClick={() => onDelete(attachment.id)}
                >
                  Smazat
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

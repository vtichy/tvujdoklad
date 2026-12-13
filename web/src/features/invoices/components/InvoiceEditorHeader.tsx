import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import {
  IconArrowLeft,
  IconCopy,
  IconPdf,
  IconSave,
  IconTrash,
  IconUndo,
} from '../../../shared/ui/editorIcons';
import { invoiceEditorTitle, invoiceListTitle } from '../model/invoiceEditor';

interface InvoiceEditorHeaderProps {
  invoice: LedgerInvoice;
  dirty: boolean;
  saving: boolean;
  pdfBusy: boolean;
  onBackToList: () => void;
  onSave: () => void;
  onCancel: () => void;
  onCopy: () => void;
  onPdf: () => void;
  onDelete: () => void;
}

/** The document identity with its draft state and the named editor actions. */
export function InvoiceEditorHeader({
  invoice,
  dirty,
  saving,
  pdfBusy,
  onBackToList,
  onSave,
  onCancel,
  onCopy,
  onPdf,
  onDelete,
}: InvoiceEditorHeaderProps) {
  const unsaved = dirty || isLocalDraftId(invoice.id);
  const canPdf = invoice.kind === 'issued' && !unsaved;
  return (
    <>
      <button type="button" className="text-button invoice-mobile-back" onClick={onBackToList}>
        <IconArrowLeft />
        {invoiceListTitle(invoice)}
      </button>
      <div className="section-head section-head--invoice-editor editor-head">
        <h3 className="invoice-editor-title">
          {invoiceEditorTitle(invoice)}
          <span className="invoice-editor-title-suffix">
            {invoice.number?.trim() || 'bez čísla'}
          </span>
          {unsaved ? <span className="badge-draft">Koncept</span> : null}
        </h3>
        <div className="toolbar toolbar-invoice-editor" role="toolbar" aria-label="Úpravy dokladu">
          <button
            type="button"
            className="btn btn-primary"
            aria-label="Uložit"
            title={unsaved ? 'Uložit' : 'Doklad nemá neuložené změny'}
            disabled={!unsaved || saving}
            onClick={onSave}
          >
            <IconSave />
            <span className="action-caption">Uložit</span>
          </button>
          <button
            type="button"
            className="btn"
            aria-label="Zrušit úpravy"
            title={dirty ? 'Zrušit úpravy' : 'Doklad nemá neuložené změny'}
            disabled={!dirty}
            onClick={onCancel}
          >
            <IconUndo />
            <span className="action-caption">Zrušit</span>
          </button>
          <button
            type="button"
            className="btn"
            aria-label={pdfBusy ? 'Připravuji PDF' : 'Stáhnout PDF'}
            title={canPdf ? 'Stáhnout PDF' : 'PDF lze stáhnout jen u uložené vydané faktury'}
            disabled={!canPdf || pdfBusy}
            onClick={onPdf}
          >
            <IconPdf />
            <span className="action-caption">{pdfBusy ? 'Připravuji…' : 'PDF'}</span>
          </button>
          <button
            type="button"
            className="btn"
            aria-label="Vytvořit kopii dokladu"
            title="Vytvořit kopii dokladu"
            onClick={onCopy}
          >
            <IconCopy />
            <span className="action-caption">Kopie</span>
          </button>
          <span className="toolbar-invoice-sep" aria-hidden="true" />
          <button
            type="button"
            className="btn btn-danger"
            aria-label="Smazat doklad"
            title="Smazat doklad"
            onClick={onDelete}
          >
            <IconTrash />
            <span className="action-caption">Smazat</span>
          </button>
        </div>
      </div>
    </>
  );
}

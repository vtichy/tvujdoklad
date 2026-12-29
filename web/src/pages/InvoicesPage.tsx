import type { AppLedgerDefaults, LedgerData } from '@tvujdoklad/core/types';
import { DocumentImport } from '../features/document-import';
import {
  InvoiceEditor,
  InvoiceList,
  documentListTitles,
  listDocumentKind,
  type DocumentList,
  type InvoiceAttachmentsState,
  type InvoiceEditorState,
  type InvoiceListState,
  type InvoicePdfState,
} from '../features/invoices';
import { splitLayoutClassName } from '../shared/ui/splitLayout';

interface InvoicesPageProps {
  list: DocumentList;
  invoices: InvoiceListState;
  editor: InvoiceEditorState;
  attachments: InvoiceAttachmentsState;
  pdf: InvoicePdfState;
  data: LedgerData;
  defaults: AppLedgerDefaults;
  vatPayer: boolean;
  detailFirst: boolean;
  canImport: boolean;
  /** Where an owner without AI import learns how to get it. */
  onOpenImportAccess: () => void;
}

/** Issued invoices, received invoices or receipts: the list beside the open document. */
export function InvoicesPage({
  list,
  invoices,
  editor,
  attachments,
  pdf,
  data,
  defaults,
  vatPayer,
  detailFirst,
  canImport,
  onOpenImportAccess,
}: InvoicesPageProps) {
  const { kind, documentType } = listDocumentKind(list);
  return (
    <section
      className={splitLayoutClassName(invoices.listCollapsed, detailFirst && Boolean(editor.draft))}
    >
      <InvoiceList
        list={list}
        invoices={invoices}
        data={data}
        onCreate={() => editor.create(kind, documentType)}
        importAction={
          <DocumentImport
            kind={kind}
            documentType={documentType}
            listTitle={documentListTitles[list]}
            enabled={canImport}
            onCloud={onOpenImportAccess}
            onImported={editor.showImported}
          />
        }
      />
      <div className="pane-editor">
        <InvoiceEditor
          editor={editor}
          attachments={attachments}
          pdf={pdf}
          data={data}
          defaults={defaults}
          vatPayer={vatPayer}
          onBackToList={invoices.backToList}
        />
      </div>
    </section>
  );
}

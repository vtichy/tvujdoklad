import { useRef, type ChangeEvent } from 'react';
import { normalizeInvoice } from '@tvujdoklad/core/invoice-draft';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { isLocalDraftId, type EditorController } from '../../../shared/editor/useEditorController';
import { apiDeleteInvoiceAttachment, apiPostInvoiceAttachment } from '../../../shared/ledger/store';

interface InvoiceAttachmentOptions {
  editors: EditorController;
  refreshLedger: () => Promise<void>;
  onMessage: (message: string) => void;
}

export type InvoiceAttachmentsState = ReturnType<typeof useInvoiceAttachments>;

/** Uploads and deletes the originals attached to the stored document being edited. */
export function useInvoiceAttachments({
  editors,
  refreshLedger,
  onMessage,
}: InvoiceAttachmentOptions) {
  const inputRef = useRef<HTMLInputElement>(null);

  const chooseFiles = () => inputRef.current?.click();

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const current = editors.current.invoice.value;
    if (files.length === 0 || !current) return;
    if (isLocalDraftId(current.id)) {
      onMessage('Přílohy lze nahrát až k uloženému dokladu. Nejprve doklad uložte.');
      return;
    }
    onMessage('');
    try {
      let saved: LedgerInvoice | null = null;
      for (const file of files) {
        saved = await apiPostInvoiceAttachment(current.id, file);
      }
      await refreshLedger();
      if (saved) editors.updateAttachments(current.id, normalizeInvoice(saved).attachments);
      onMessage(files.length === 1 ? 'Příloha uložena.' : `Přílohy uloženy: ${files.length}.`);
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Přílohu se nepodařilo uložit. Zkuste to znovu.');
    }
  };

  const remove = async (attachmentId: string) => {
    const current = editors.current.invoice.value;
    if (!current || isLocalDraftId(current.id)) return;
    if (!window.confirm('Smazat tuto přílohu? Vrátit ji půjde jen z Historie změn.')) return;
    try {
      await apiDeleteInvoiceAttachment(current.id, attachmentId);
      await refreshLedger();
      const latest = editors.current.invoice.value;
      if (latest?.id === current.id)
        editors.updateAttachments(
          current.id,
          latest.attachments.filter((attachment) => attachment.id !== attachmentId),
        );
      onMessage('Příloha smazána.');
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Přílohu se nepodařilo smazat. Zkuste to znovu.');
    }
  };

  return { inputRef, chooseFiles, upload, remove };
}

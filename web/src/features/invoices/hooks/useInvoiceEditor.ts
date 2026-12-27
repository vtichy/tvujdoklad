import { useRef, useState } from 'react';
import {
  copyInvoiceDraft,
  createCreditNoteDraft,
  normalizeInvoice,
} from '@tvujdoklad/core/invoice-draft';
import type {
  AppProfile,
  Contact,
  DocumentType,
  LedgerData,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import {
  invoiceScreen,
  isLocalDraftId,
  makeLocalDraftId,
  type EditorController,
  type WorkingRecord,
} from '../../../shared/editor/useEditorController';
import { emptyInvoice, emptyInvoiceLine } from '../../../shared/ledger/drafts';
import { apiDeleteInvoice, apiPutContact, apiPutInvoice } from '../../../shared/ledger/store';
import { formatContactZip } from '../../../shared/lib/address';
import { calendarDateToIsoStorage, isoDateAfterDays } from '../../../shared/lib/dates';
import {
  invoiceSavePayload,
  newDocumentDescription,
  newPartnerOf,
  partnerPatch,
  settlementPayment,
} from '../model/invoiceEditor';
import type { DocumentList } from '../model/invoiceList';
import { validateLedgerInvoice } from '../model/validation';

interface InvoiceEditorOptions {
  editors: EditorController;
  record: WorkingRecord<LedgerInvoice>;
  data: LedgerData;
  profile: AppProfile;
  vatPayer: boolean;
  /** The document shown in the editor, as resolved by the list. */
  resolvedId: string;
  select: (id: string) => boolean;
  onScreen: (screen: DocumentList | 'payments') => void;
  refreshLedger: () => Promise<void>;
  onMessage: (message: string) => void;
}

export type InvoiceEditorState = ReturnType<typeof useInvoiceEditor>;

/** The document being edited and every action started from its editor. */
export function useInvoiceEditor({
  editors,
  record,
  data,
  profile,
  vatPayer,
  resolvedId,
  select,
  onScreen,
  refreshLedger,
  onMessage,
}: InvoiceEditorOptions) {
  const { value: draft, dirty } = record;
  const [saving, setSaving] = useState(false);
  const saveBusy = useRef(false);

  const validate = (invoice: LedgerInvoice) => {
    const problems = validateLedgerInvoice(normalizeInvoice(invoice));
    if (problems.length > 0) throw new Error(problems.join(' '));
  };

  /** A new partner is saved as a contact first, so the document can refer to it. */
  const linkNewPartner = async (invoice: LedgerInvoice): Promise<LedgerInvoice> => {
    const partner = newPartnerOf(invoice);
    if (!partner) return invoice;
    const contact = await apiPutContact({
      ...partner,
      zip: formatContactZip(partner.zip, partner.country),
    });
    await refreshLedger();
    const linked = { ...invoice, ...partnerPatch(contact) };
    if (editors.current.invoice.value?.id !== invoice.id) return linked;
    // The editor holds the link too, so a failed document save retries without another contact.
    editors.edit('invoice', partnerPatch(contact));
    return editors.current.invoice.value ?? linked;
  };

  const patch = (change: Partial<LedgerInvoice>) => editors.edit('invoice', change);

  const cancel = () => {
    const current = editors.current.invoice.value;
    if (current && isLocalDraftId(current.id) && !window.confirm('Zahodit neuložený koncept?'))
      return;
    const invoice = data.invoices.find((item) => item.id === resolvedId);
    editors.discard('invoice', invoice ?? null);
  };

  const save = async () => {
    const current = editors.current.invoice.value;
    if (!current || saveBusy.current) return;
    saveBusy.current = true;
    setSaving(true);
    try {
      validate(current);
      const submitted = await linkNewPartner(current);
      validate(submitted);
      const saved = await apiPutInvoice(normalizeInvoice(invoiceSavePayload(submitted)));
      await refreshLedger();
      editors.saved('invoice', submitted, normalizeInvoice(saved));
      onMessage('Uloženo.');
    } catch (e) {
      onMessage(
        e instanceof Error
          ? e.message
          : 'Uložení se nepodařilo. Zkontrolujte údaje a zkuste to znovu.',
      );
    } finally {
      saveBusy.current = false;
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!draft?.id) return;
    if (!window.confirm('Opravdu smazat tuto fakturu?')) return;
    if (isLocalDraftId(draft.id)) {
      editors.discard('invoice');
      onMessage('Koncept odstraněn.');
      return;
    }
    try {
      await apiDeleteInvoice(draft.id);
      editors.removed('invoice', draft.id);
      await refreshLedger();
      onMessage('Doklad je smazaný.');
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Smazání se nepodařilo. Zkuste to znovu.');
    }
  };

  const linkContact = (contact: Contact) => {
    if (!draft) return;
    // A new invoice follows the payment terms of the customer it is addressed to.
    const terms =
      isLocalDraftId(draft.id) && draft.kind === 'issued'
        ? { dueDate: isoDateAfterDays(draft.issueDate, contact.dueDays) }
        : {};
    patch({ ...partnerPatch(contact), ...terms });
  };

  const create = (kind: LedgerInvoice['kind'], documentType: DocumentType = 'invoice') => {
    const current = editors.current.invoice.value;
    if (editors.current.invoice.dirty) {
      if (current && isLocalDraftId(current.id)) {
        if (!window.confirm('Zahodit neuložený doklad a začít nový?')) return;
      } else if (current) {
        if (!window.confirm('Zahodit neuložené změny dokladu?')) return;
      }
    } else if (
      current &&
      isLocalDraftId(current.id) &&
      current.kind === kind &&
      current.documentType === documentType
    ) {
      if (!window.confirm('Zahodit neuložený doklad a začít nový?')) return;
    }

    const defaults = {
      ...profile.defaults,
      defaultVatRatePercent: vatPayer ? profile.defaults.defaultVatRatePercent : 0,
    };
    const invoice: LedgerInvoice = normalizeInvoice({
      ...emptyInvoice(kind, defaults),
      vatPayer,
      vatDeductionRatio: vatPayer ? 1 : 0,
      id: makeLocalDraftId(),
      documentType,
      description: newDocumentDescription(kind, documentType),
      lines: [emptyInvoiceLine(1, defaults)],
    });
    editors.start('invoice', invoice);
    onScreen(invoiceScreen(invoice));
  };

  const copyAsNewDraft = () => {
    const current = editors.current.invoice.value;
    if (!current) return;
    const source = structuredClone(current);
    if (
      editors.current.invoice.dirty &&
      !isLocalDraftId(source.id) &&
      !window.confirm(
        'Zahodit neuložené změny aktuálního dokladu a vytvořit kopii jako nový koncept?',
      )
    )
      return;
    const copy = copyInvoiceDraft(
      source,
      makeLocalDraftId(),
      profile,
      calendarDateToIsoStorage(new Date()),
    );
    editors.start('invoice', copy);
    onScreen(invoiceScreen(copy));
    onMessage('Kopie faktury je připravená. Upravte údaje a uložte ji.');
  };

  const createCreditNote = () => {
    const original = editors.current.invoice.value;
    if (!original || isLocalDraftId(original.id) || original.documentType === 'creditNote') return;
    if (editors.current.invoice.dirty) {
      onMessage('Nejdříve uložte změny původního dokladu.');
      return;
    }
    const note = createCreditNoteDraft(
      original,
      makeLocalDraftId(),
      calendarDateToIsoStorage(new Date()),
    );
    editors.start('invoice', note);
    onScreen(invoiceScreen(note));
    onMessage('Vyplňte číslo dobropisu a datum opravy. Pro částečné vrácení upravte položky.');
  };

  const recordSettlement = () => {
    const invoice = editors.current.invoice.value;
    if (!invoice || invoice.kind !== 'issued' || isLocalDraftId(invoice.id)) return;
    if (editors.current.invoice.dirty) {
      onMessage('Nejdříve uložte změny dokladu.');
      return;
    }
    editors.start(
      'payment',
      settlementPayment(data, invoice, makeLocalDraftId(), calendarDateToIsoStorage(new Date())),
    );
    onScreen('payments');
  };

  const openRelated = (invoice: LedgerInvoice) => {
    if (editors.current.invoice.dirty) {
      onMessage('Nejdříve uložte změny dokladu.');
      return;
    }
    onScreen(invoiceScreen(invoice));
    select(invoice.id);
  };

  /** An imported document opens unless another one has unsaved changes. */
  const showImported = async (invoice: LedgerInvoice) => {
    await refreshLedger();
    if (!editors.current.invoice.dirty) {
      editors.select('invoice', invoice.id, invoice);
    }
  };

  return {
    draft,
    dirty,
    saving,
    issuer: profile.issuer,
    patch,
    cancel,
    save,
    remove,
    linkContact,
    create,
    copyAsNewDraft,
    createCreditNote,
    recordSettlement,
    openRelated,
    showImported,
  };
}

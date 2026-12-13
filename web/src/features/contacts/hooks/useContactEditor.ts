import { useDeferredValue, useMemo, useState } from 'react';
import type { AppLedgerDefaults, Contact, LedgerData } from '@tvujdoklad/core/types';
import {
  isLocalDraftId,
  makeLocalDraftId,
  type EditorController,
  type WorkingRecord,
} from '../../../shared/editor/useEditorController';
import { formatCzechZip } from '../../../shared/lib/address';
import { apiDeleteContact, apiPutContact } from '../../../shared/ledger/store';
import { normalizeIco, type AresCompany } from '../../../shared/api/ares';
import { emptyContact } from '../model/drafts';
import {
  aresContactPatch,
  invoiceCountsByContact,
  isContactDeleteBlocked,
  resolveContactId,
  visibleContacts,
} from '../model/contacts';
import { useAresLookup } from './useAresLookup';

interface ContactEditorOptions {
  editors: EditorController;
  record: WorkingRecord<Contact>;
  data: LedgerData;
  defaults: AppLedgerDefaults;
  detailFirst: boolean;
  refreshLedger: () => Promise<void>;
  onMessage: (message: string) => void;
}

export type ContactEditorState = ReturnType<typeof useContactEditor>;

/** The contact list and the contact being edited, with its ARES lookup. */
export function useContactEditor({
  editors,
  record,
  data,
  defaults,
  detailFirst,
  refreshLedger,
  onMessage,
}: ContactEditorOptions) {
  const { selectedId, value: draft, dirty, localDrafts } = record;
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [listCollapsed, setListCollapsed] = useState(false);
  const ares = useAresLookup(editors, draft);

  const visible = useMemo(
    () => visibleContacts({ contacts: data.contacts, localDrafts, draft, search: deferredSearch }),
    [data.contacts, localDrafts, deferredSearch, draft],
  );
  const invoiceCounts = useMemo(() => invoiceCountsByContact(data.invoices), [data.invoices]);
  const resolvedId = resolveContactId(selectedId, visible, detailFirst);
  const deleteBlocked = isContactDeleteBlocked(draft, data.invoices);

  const persist = async (contact: Contact) => {
    const saved = await apiPutContact({ ...contact, zip: formatCzechZip(contact.zip) });
    await refreshLedger();
    return saved;
  };

  /** A named contact saved and selected at once, for a document that needs a partner. */
  const createPlaceholder = async (companyName: string) => {
    const contact = await persist({ ...emptyContact(defaults), companyName });
    editors.select('contact', contact.id, contact);
    return contact;
  };

  const select = (id: string) => {
    if (
      id !== resolvedId &&
      editors.current.contact.dirty &&
      !window.confirm('Zahodit neuložené změny kontaktu?')
    )
      return;
    editors.select(
      'contact',
      id,
      localDrafts.find((item) => item.id === id) ??
        data.contacts.find((item) => item.id === id) ??
        null,
    );
  };

  const create = () => {
    const contact: Contact = {
      ...emptyContact(defaults),
      id: makeLocalDraftId(),
      companyName: 'Nový kontakt',
    };
    editors.start('contact', contact, true);
    ares.clearStatus();
  };

  const patch = (field: keyof Contact, value: string | number) => {
    editors.edit('contact', { [field]: value });
  };

  const changeIco = (value: string) => {
    ares.clearStatus();
    patch('ico', normalizeIco(value));
  };

  const fillFromAres = (company: AresCompany) => {
    const contact = editors.current.contact.value;
    if (!contact) return;
    ares.clearStatus();
    editors.edit('contact', aresContactPatch(contact, company));
  };

  const save = async () => {
    const contactDraft = editors.current.contact.value;
    if (!contactDraft) return;
    try {
      const payload = isLocalDraftId(contactDraft.id) ? { ...contactDraft, id: '' } : contactDraft;
      const saved = await persist(payload);
      editors.saved('contact', contactDraft, saved);
      onMessage('Uloženo.');
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Uložení selhalo.');
    }
  };

  const cancel = () => {
    const current = editors.current.contact.value;
    if (current && isLocalDraftId(current.id) && !window.confirm('Zahodit neuložený koncept?'))
      return;
    editors.discard('contact', data.contacts.find((item) => item.id === resolvedId) ?? null);
    ares.clearStatus();
  };

  const remove = async () => {
    if (!draft) return;
    if (deleteBlocked) return;
    if (!window.confirm('Opravdu smazat tento kontakt?')) return;
    if (isLocalDraftId(draft.id)) {
      editors.discard('contact');
      onMessage('Koncept odstraněn.');
      return;
    }
    try {
      await apiDeleteContact(draft.id);
      editors.removed('contact', draft.id);
      await refreshLedger();
      onMessage('Kontakt smazán.');
    } catch (e) {
      onMessage(e instanceof Error ? e.message : 'Smazání se nepodařilo. Zkuste to znovu.');
    }
  };

  const backToList = () => {
    if (editors.current.contact.dirty && !window.confirm('Zahodit neuložené změny kontaktu?'))
      return;
    editors.discard('contact');
    setListCollapsed(false);
    window.scrollTo({ top: 0 });
  };

  return {
    draft,
    dirty,
    hasStoredOrDraftContacts: data.contacts.length > 0 || localDrafts.length > 0,
    search,
    setSearch,
    listCollapsed,
    toggleList: () => setListCollapsed((collapsed) => !collapsed),
    visible,
    invoiceCounts,
    resolvedId,
    deleteBlocked,
    ares,
    createPlaceholder,
    select,
    create,
    patch,
    changeIco,
    fillFromAres,
    save,
    cancel,
    remove,
    backToList,
  };
}

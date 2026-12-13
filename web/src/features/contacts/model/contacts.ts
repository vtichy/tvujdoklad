import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import { formatCzechZip } from '../../../shared/lib/address';
import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import type { AresCompany } from '../../../shared/api/ares';

interface ContactListSource {
  contacts: Contact[];
  localDrafts: Contact[];
  /** The contact being edited replaces its stored row. */
  draft: Contact | null;
  search: string;
}

/** Unsaved drafts first, then stored contacts by name; matched by name, city, IČO, DIČ or e-mail. */
export function visibleContacts({ contacts, localDrafts, draft, search }: ContactListSource) {
  const term = search.trim().toLowerCase();
  const matches = (contact: Contact) =>
    !term ||
    [contact.companyName, contact.city, contact.ico, contact.dic, contact.email]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(term));
  const shown = (contact: Contact) => (draft && draft.id === contact.id ? draft : contact);
  const rows = [...localDrafts.filter(matches).map(shown), ...contacts.filter(matches).map(shown)];
  return rows.sort((a, b) => {
    const aLocal = isLocalDraftId(a.id) ? 0 : 1;
    const bLocal = isLocalDraftId(b.id) ? 0 : 1;
    if (aLocal !== bLocal) return aLocal - bLocal;
    return (a.companyName || '').localeCompare(b.companyName || '', 'cs');
  });
}

/** The selected contact while it is listed; a wide layout otherwise opens the first one. */
export function resolveContactId(selectedId: string, visible: Contact[], detailFirst: boolean) {
  if (selectedId && visible.some((contact) => contact.id === selectedId)) return selectedId;
  return !detailFirst ? visible[0]?.id || '' : '';
}

export function invoiceCountsByContact(invoices: LedgerInvoice[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const invoice of invoices)
    counts.set(invoice.partnerId, (counts.get(invoice.partnerId) ?? 0) + 1);
  return counts;
}

export function linkedDokladCountLabel(count: number): string {
  if (count === 1) return '1 doklad';
  if (count >= 2 && count <= 4) return `${count} doklady`;
  return `${count} dokladů`;
}

/** A stored contact that documents refer to cannot be deleted. */
export function isContactDeleteBlocked(draft: Contact | null, invoices: LedgerInvoice[]) {
  return (
    draft != null &&
    !isLocalDraftId(draft.id) &&
    invoices.some((invoice) => invoice.partnerId === draft.id)
  );
}

/** ARES fills what it knows and keeps the user's values where it has none. */
export function aresContactPatch(contact: Contact, company: AresCompany): Partial<Contact> {
  return {
    ico: company.ico,
    companyName: company.companyName || contact.companyName,
    dic: company.dic || contact.dic,
    street: company.street || contact.street,
    zip: formatCzechZip(company.zip || contact.zip),
    city: company.city || contact.city,
    country: company.country || contact.country,
  };
}

import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';

const suggestionLimit = 6;

/**
 * Saved contacts offered for a document: those matching the typed name, IČO, DIČ or city, or
 * without text the partners most recently used on this kind of document.
 */
export function suggestedContacts(
  contacts: Contact[],
  invoices: LedgerInvoice[],
  kind: LedgerInvoice['kind'],
  query: string,
): Contact[] {
  const term = query.trim().toLocaleLowerCase('cs');
  const byName = (a: Contact, b: Contact) => a.companyName.localeCompare(b.companyName, 'cs');

  if (term) {
    const matches = (contact: Contact) =>
      [contact.companyName, contact.ico, contact.dic, contact.city].some((value) =>
        value.toLocaleLowerCase('cs').includes(term),
      );
    return contacts.filter(matches).sort(byName).slice(0, suggestionLimit);
  }

  const lastUsed = new Map<string, string>();
  for (const invoice of invoices) {
    if (invoice.kind !== kind) continue;
    const latest = lastUsed.get(invoice.partnerId) ?? '';
    if (invoice.issueDate > latest) lastUsed.set(invoice.partnerId, invoice.issueDate);
  }
  const byLastUse = (a: Contact, b: Contact) =>
    (lastUsed.get(b.id) ?? '').localeCompare(lastUsed.get(a.id) ?? '') || byName(a, b);
  return [...contacts].sort(byLastUse).slice(0, suggestionLimit);
}

/** The saved contact with this IČO, so the same business is not added twice. */
export const contactWithIco = (contacts: Contact[], ico: string) =>
  ico.trim() ? contacts.find((contact) => contact.ico === ico.trim()) : undefined;

/** Street and town of a partner on one line, for a suggestion or the chosen partner. */
export const partnerAddress = (partner: Pick<Contact, 'street' | 'zip' | 'city'>) =>
  [partner.street, `${partner.zip} ${partner.city}`.trim()].filter(Boolean).join(', ');

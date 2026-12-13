import { attachmentUrl } from '../vault/downloads';
import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';

export function openStoredAttachment(inv: LedgerInvoice, attachmentId: string) {
  void attachmentUrl(inv.id, attachmentId)
    .then((url) => {
      const link = document.createElement('a');
      link.href = url;
      link.download =
        inv.attachments.find((item) => item.id === attachmentId)?.fileName ?? 'attachment';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    })
    .catch(() => alert('Přílohu se nepodařilo otevřít. Odemkněte evidenci a zkuste to znovu.'));
}

/** Only issued documents are settled by payments; the ledger view marks them paid. */
export const invoiceIsPaid = (invoice: LedgerInvoice) =>
  invoice.kind === 'issued' && invoice.status === 'paid';

export function optionalNumField(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '';
  return String(value).replace('.', ',');
}

export function parseOptionalNumber(raw: string): number | null {
  const text = raw.trim();
  if (text === '') return null;
  const parsed = Number(text.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatContactOptionLabel(contact: Contact, showVat = true): string {
  const name = contact.companyName?.trim() || '-';
  const bits: string[] = [];
  const ico = contact.ico?.trim();
  const dic = contact.dic?.trim();
  if (ico) bits.push(`IČO ${ico}`);
  if (showVat && dic) bits.push(`DIČ ${dic}`);
  return bits.length ? `${name} · ${bits.join(' · ')}` : name;
}

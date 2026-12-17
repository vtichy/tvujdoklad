import { describe, expect, it } from 'vitest';
import type { LedgerData, LedgerInvoice, LedgerPayment } from '@tvujdoklad/core/types';
import { emptyInvoice, emptyInvoiceLine } from '../../../shared/ledger/drafts';
import { formatMoney } from '../../../shared/lib/money';
import {
  documentListTitles,
  inDocumentList,
  invoiceListItemClassName,
  invoiceListStatus,
  invoicePaymentLabel,
  listDocumentKind,
  resolveInvoiceId,
  visibleInvoices,
} from './invoiceList';

const invoice = (overrides: Partial<LedgerInvoice>): LedgerInvoice => ({
  ...emptyInvoice(overrides.kind ?? 'issued'),
  id: 'i1',
  number: '2026001',
  partnerName: 'Alfa s.r.o.',
  description: 'Konzultace',
  totalWithVat: 1000,
  ...overrides,
});
const payment = (amount: number): LedgerPayment => ({
  id: `p${amount}`,
  invoiceId: 'i1',
  amount,
  paymentDate: '2026-03-01',
  note: '',
});
const ledger = (payments: LedgerPayment[]): LedgerData => ({
  contacts: [],
  invoices: [],
  payments,
});

const issued = invoice({});
const received = invoice({ id: 'i2', kind: 'received', number: 'R-7' });
const receipt = invoice({ id: 'i3', kind: 'received', documentType: 'receipt', number: 'U-1' });
const creditNote = invoice({ id: 'i4', documentType: 'creditNote', number: 'D-1' });

describe('document lists', () => {
  it('lists each kind of document on its own screen', () => {
    expect(inDocumentList('issued', issued)).toBe(true);
    expect(inDocumentList('issued', creditNote)).toBe(true);
    expect(inDocumentList('received', received)).toBe(true);
    expect(inDocumentList('received', receipt)).toBe(false);
    expect(inDocumentList('receipts', receipt)).toBe(true);
    expect(inDocumentList('receipts', issued)).toBe(false);
    expect(inDocumentList(null, receipt)).toBe(true);
  });

  it('creates and imports the kind of document its list shows', () => {
    expect(listDocumentKind('issued')).toEqual({ kind: 'issued', documentType: 'invoice' });
    expect(listDocumentKind('received')).toEqual({ kind: 'received', documentType: 'invoice' });
    expect(listDocumentKind('receipts')).toEqual({ kind: 'received', documentType: 'receipt' });
    expect(documentListTitles.receipts).toBe('Účtenky');
  });
});

describe('visible documents', () => {
  const source = {
    invoices: [issued, received, receipt],
    localDrafts: [] as LedgerInvoice[],
    draft: null,
    search: '',
    list: 'received' as const,
  };

  it('shows only the documents of the current list', () => {
    expect(visibleInvoices(source).map((row) => row.id)).toEqual(['i2']);
  });

  it('finds documents by partner, number, order number or line description', () => {
    const withLine = invoice({
      id: 'i5',
      orderNumber: 'OBJ-2026-77',
      partnerName: 'Beta a.s.',
      lines: [{ ...emptyInvoiceLine(1), description: 'Hosting serveru' }],
    });
    const search = (term: string) =>
      visibleInvoices({
        ...source,
        invoices: [issued, withLine],
        list: 'issued',
        search: term,
      }).map((row) => row.id);
    expect(search('  BETA ')).toEqual(['i5']);
    expect(search('2026001')).toEqual(['i1', 'i5']);
    expect(search('obj-2026-77')).toEqual(['i5']);
    expect(search('hosting')).toEqual(['i5']);
    expect(search('nic')).toEqual([]);
  });

  it('lists stored documents from the newest issue date, then by descending number', () => {
    const rows = visibleInvoices({
      ...source,
      invoices: [
        invoice({ id: 'older', issueDate: '2026-11-02', number: 'V-2026-0111' }),
        invoice({ id: 'ninth', issueDate: '2026-11-30', number: 'V-2026-9' }),
        invoice({ id: 'tenth', issueDate: '2026-11-30', number: 'V-2026-10' }),
      ],
      list: 'issued',
    });
    expect(rows.map((row) => row.id)).toEqual(['tenth', 'ninth', 'older']);
  });

  it('lists unsaved drafts first and shows the edited draft in place of its row', () => {
    const local = invoice({ id: 'local:a', description: 'Koncept' });
    const edited = { ...local, description: 'Upravený koncept' };
    const rows = visibleInvoices({
      ...source,
      invoices: [issued],
      localDrafts: [local],
      draft: edited,
      list: 'issued',
    });
    expect(rows).toEqual([edited, issued]);
  });

  it('keeps the stored row while its unsaved changes are being edited', () => {
    const rows = visibleInvoices({
      ...source,
      invoices: [issued],
      draft: { ...issued, description: 'Změna' },
      list: 'issued',
    });
    expect(rows).toEqual([issued]);
  });
});

describe('selected document', () => {
  it('opens the first listed document on a wide layout only', () => {
    expect(resolveInvoiceId('', [issued, received], false)).toBe('i1');
    expect(resolveInvoiceId('', [issued, received], true)).toBe('');
    expect(resolveInvoiceId('i2', [issued], false)).toBe('i2');
    expect(resolveInvoiceId('', [], false)).toBe('');
  });
});

describe('list rows', () => {
  it('describes how much of an issued document is paid', () => {
    expect(invoicePaymentLabel(ledger([]), issued)).toBe('Neuhrazeno');
    expect(invoicePaymentLabel(ledger([payment(400)]), issued)).toBe(
      `Uhrazeno částečně · zbývá ${formatMoney(600, 'CZK')}`,
    );
    expect(invoicePaymentLabel(ledger([]), { ...issued, status: 'paid' })).toBe('Uhrazeno');
    expect(invoicePaymentLabel(ledger([]), creditNote)).toBe('Dobropis');
  });

  it('marks settlement only on issued documents and always marks the selected row', () => {
    expect(invoiceListItemClassName(issued, 'issued', false)).toBe(
      'list-item list-item--unsettled',
    );
    expect(invoiceListItemClassName({ ...issued, status: 'paid' }, 'issued', true)).toBe(
      'list-item list-item--settled selected',
    );
    expect(invoiceListItemClassName(received, 'received', true)).toBe('list-item selected');
  });

  it('states the payment status of an issued document in words', () => {
    const due = { ...issued, dueDate: '2026-03-10' };
    expect(invoiceListStatus(ledger([]), due, '2026-03-10')).toEqual({
      tone: 'neutral',
      label: 'Neuhrazeno',
      detail: null,
    });
    expect(invoiceListStatus(ledger([]), { ...issued, status: 'paid' }, '2026-12-01')).toEqual({
      tone: 'success',
      label: 'Uhrazeno',
      detail: null,
    });
  });

  it('marks an unpaid document past its due date as overdue', () => {
    const due = { ...issued, dueDate: '2026-03-10' };
    expect(invoiceListStatus(ledger([]), due, '2026-03-11').label).toBe('Po splatnosti');
    expect(invoiceListStatus(ledger([]), { ...issued, dueDate: '' }, '2026-03-11').label).toBe(
      'Neuhrazeno',
    );
  });

  it('shows what remains on a partly paid document and warns once it is overdue', () => {
    const due = { ...issued, dueDate: '2026-03-10' };
    expect(invoiceListStatus(ledger([payment(400)]), due, '2026-03-01')).toEqual({
      tone: 'warning',
      label: 'Uhrazeno částečně',
      detail: `zbývá ${formatMoney(600, 'CZK')}`,
    });
    expect(invoiceListStatus(ledger([payment(400)]), due, '2026-04-01').tone).toBe('danger');
  });

  it('names a credit note and tells when its money was returned', () => {
    expect(invoiceListStatus(ledger([]), creditNote, '2026-03-01').label).toBe('Dobropis');
    expect(
      invoiceListStatus(ledger([]), { ...creditNote, status: 'paid' }, '2026-03-01').label,
    ).toBe('Peníze vráceny');
  });
});

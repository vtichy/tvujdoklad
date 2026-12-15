import { describe, expect, it } from 'vitest';
import type { LedgerInvoice, LedgerPayment } from '@tvujdoklad/core/types';
import {
  advancePaymentTaxableDate,
  payableInvoices,
  paymentDraftProblem,
  paymentInvoiceLabel,
  paymentListInvoiceLabel,
  resolvePaymentId,
  visiblePayments,
} from './payments';

const invoice = (overrides: Partial<LedgerInvoice>) =>
  ({
    id: 'i1',
    kind: 'issued',
    status: 'issued',
    number: '2026001',
    partnerName: 'Alfa s.r.o.',
    description: 'Konzultace',
    ...overrides,
  }) as LedgerInvoice;
const payment = (overrides: Partial<LedgerPayment>): LedgerPayment => ({
  id: 'p1',
  invoiceId: 'i1',
  amount: 100,
  paymentDate: '2026-03-01',
  note: '',
  ...overrides,
});

const issued = invoice({});
const received = invoice({ id: 'i2', kind: 'received', status: 'received', number: 'R-7' });
const invoiceById = new Map([
  [issued.id, issued],
  [received.id, received],
]);

describe('payment list', () => {
  it('lists the newest payments first', () => {
    const rows = visiblePayments({
      payments: [
        payment({ id: 'p1', paymentDate: '2026-01-10' }),
        payment({ id: 'p2', paymentDate: '2026-03-01' }),
        payment({ id: 'p3', paymentDate: '2026-03-01' }),
      ],
      localDrafts: [],
      draft: null,
      search: '',
      invoiceById,
    });
    expect(rows.map((row) => row.id)).toEqual(['p3', 'p2', 'p1']);
  });

  it('finds payments by note or by the number and partner of the paid document', () => {
    const search = (term: string) =>
      visiblePayments({
        payments: [
          payment({ id: 'p1', note: 'Bankovní převod' }),
          payment({ id: 'p2', invoiceId: 'x' }),
        ],
        localDrafts: [],
        draft: null,
        search: term,
        invoiceById,
      }).map((row) => row.id);
    expect(search('PŘEVOD')).toEqual(['p1']);
    expect(search('alfa')).toEqual(['p1']);
    expect(search('2026001')).toEqual(['p1']);
    expect(search('nic')).toEqual([]);
  });

  it('shows the edited values of the payment being edited', () => {
    const draft = payment({ id: 'local:1', amount: 50 });
    const rows = visiblePayments({
      payments: [],
      localDrafts: [payment({ id: 'local:1' })],
      draft,
      search: '',
      invoiceById,
    });
    expect(rows).toEqual([draft]);
  });

  it('opens the newest payment on a wide layout until one is chosen', () => {
    const rows = [payment({ id: 'p2' }), payment({ id: 'p1' })];
    expect(resolvePaymentId('', rows, false)).toBe('p2');
    expect(resolvePaymentId('p1', rows, false)).toBe('p1');
    expect(resolvePaymentId('', rows, true)).toBe('');
    expect(resolvePaymentId('', [], false)).toBe('');
  });

  it('describes the paid document in the list and in the detail', () => {
    const withoutPartner = invoice({ partnerName: '' });
    expect(paymentListInvoiceLabel(payment({}), issued)).toBe('2026001 · Alfa s.r.o.');
    expect(paymentListInvoiceLabel(payment({}), withoutPartner)).toBe('2026001 · ');
    expect(paymentInvoiceLabel(payment({}), withoutPartner)).toBe('2026001 · Konzultace');
  });

  it('falls back to the document id when the paid document is missing', () => {
    expect(paymentListInvoiceLabel(payment({ invoiceId: 'gone' }), undefined)).toBe('gone');
    expect(paymentInvoiceLabel(payment({ invoiceId: 'gone' }), undefined)).toBe('gone');
  });
});

describe('new payment', () => {
  it('offers only issued documents that are not paid yet', () => {
    const paid = invoice({ id: 'i3', status: 'paid' });
    expect(payableInvoices([issued, received, paid])).toEqual([issued]);
  });

  it('accepts a dated payment of an issued document', () => {
    expect(paymentDraftProblem(payment({}), invoiceById)).toBeNull();
  });

  it('asks for a document, a valid date and an issued document', () => {
    expect(paymentDraftProblem(payment({ invoiceId: ' ' }), invoiceById)).toBe('Vyberte fakturu.');
    expect(paymentDraftProblem(payment({ paymentDate: '31.4.2026' }), invoiceById)).toBe(
      'Vyplňte datum úhrady ve tvaru dd.mm.rrrr.',
    );
    expect(paymentDraftProblem(payment({ invoiceId: 'i2' }), invoiceById)).toBe(
      'Vyberte doklad, ke kterému úhrada patří.',
    );
  });

  it('refuses an amount that is not a number', () => {
    expect(paymentDraftProblem(payment({ amount: Number.NaN }), invoiceById)).toBe(
      'Vyplňte částku úhrady.',
    );
  });

  it('flags a positive payment dated before DUZP on a VAT-payer issued invoice', () => {
    const vatInvoice = invoice({
      id: 'vat1',
      vatPayer: true,
      documentType: 'invoice',
      taxableDate: '2026-11-22',
    });
    const creditNote = invoice({
      id: 'cn1',
      vatPayer: true,
      documentType: 'creditNote',
      taxableDate: '2026-11-22',
    });
    const nonVat = invoice({
      id: 'nv1',
      vatPayer: false,
      documentType: 'invoice',
      taxableDate: '2026-11-22',
    });
    const map = new Map([
      [vatInvoice.id, vatInvoice],
      [creditNote.id, creditNote],
      [nonVat.id, nonVat],
    ]);

    expect(
      advancePaymentTaxableDate(payment({ invoiceId: 'vat1', paymentDate: '2026-11-01' }), map),
    ).toBe('2026-11-22');
    expect(
      advancePaymentTaxableDate(payment({ invoiceId: 'vat1', paymentDate: '2026-11-22' }), map),
    ).toBeNull();
    expect(
      advancePaymentTaxableDate(payment({ invoiceId: 'cn1', paymentDate: '2026-11-01' }), map),
    ).toBeNull();
    expect(
      advancePaymentTaxableDate(payment({ invoiceId: 'nv1', paymentDate: '2026-11-01' }), map),
    ).toBeNull();
  });
});

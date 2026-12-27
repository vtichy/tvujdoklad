import { describe, expect, it } from 'vitest';
import { recomputeLine } from '@tvujdoklad/core/invoice-draft';
import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import { emptyInvoice, emptyInvoiceLine } from '../../../shared/ledger/drafts';
import {
  attachmentSizeKb,
  documentTypePatch,
  hasExtraDetails,
  invoiceEditorTitle,
  invoiceLanguagePatch,
  invoiceListTitle,
  invoiceSavePayload,
  issuedVatRegimePatch,
  newDocumentDescription,
  partnerPatch,
  relatedDocuments,
  settlementPayment,
  taxableDateLabel,
} from './invoiceEditor';

const invoice = (overrides: Partial<LedgerInvoice>): LedgerInvoice => ({
  ...emptyInvoice(overrides.kind ?? 'issued'),
  id: 'i1',
  number: '2026001',
  taxableDate: '2026-03-01',
  totalWithVat: 1210,
  ...overrides,
});
const contact = {
  id: 'c1',
  companyName: 'Alfa s.r.o.',
  ico: '12345678',
  dic: 'CZ12345678',
} as Contact;

describe('saving a document', () => {
  const line = recomputeLine({
    ...emptyInvoiceLine(1),
    quantity: 2,
    unitPriceWithoutVat: 500,
    vatRatePercent: 21,
  });

  it('stores an unsaved draft under its own id with totals from its lines', () => {
    const payload = invoiceSavePayload(
      invoice({ id: 'local:abc', lines: [line], roundingDifference: 0.4, totalWithVat: 0 }),
    );
    expect(payload.id).toBe('abc');
    expect(payload.totalWithoutVat).toBe(1000);
    expect(payload.vatAmount).toBe(210);
    expect(payload.totalWithVat).toBe(1210.4);
  });

  it('copies the partner fields from a contact', () => {
    expect(partnerPatch(contact)).toEqual({
      partnerId: 'c1',
      partnerName: 'Alfa s.r.o.',
      partnerIco: '12345678',
      partnerDic: 'CZ12345678',
      partner: null,
    });
  });
});

describe('document type', () => {
  it('prefills the correction when a document becomes a credit note', () => {
    expect(documentTypePatch(invoice({}), 'creditNote')).toEqual({
      documentType: 'creditNote',
      originalInvoiceId: null,
      correctionDate: '2026-03-01',
      correctionReason: 'Vrácení zboží',
    });
  });

  it('clears the correction when a credit note becomes an invoice', () => {
    const note = invoice({
      documentType: 'creditNote',
      originalInvoiceId: 'i0',
      correctionDate: '2026-04-01',
      correctionReason: 'Sleva',
    });
    expect(documentTypePatch(note, 'invoice')).toEqual({
      documentType: 'invoice',
      originalInvoiceId: null,
      correctionDate: null,
      correctionReason: '',
    });
    expect(documentTypePatch(note, 'creditNote').correctionReason).toBe('Sleva');
  });
});

describe('related documents', () => {
  const original = invoice({});
  const note = invoice({ id: 'n1', documentType: 'creditNote', originalInvoiceId: 'i1' });

  it('settles what remains of an issued document', () => {
    const data = {
      contacts: [],
      invoices: [],
      payments: [{ id: 'p1', invoiceId: 'i1', amount: 210, paymentDate: '2026-03-02', note: '' }],
    };
    expect(settlementPayment(data, original, 'local:p', '2026-03-10')).toEqual({
      id: 'local:p',
      invoiceId: 'i1',
      amount: 1000,
      paymentDate: '2026-03-10',
      note: '',
    });
  });

  it('notes the refund of a credit note', () => {
    const data = { contacts: [], invoices: [], payments: [] };
    const refund = settlementPayment(data, { ...note, number: 'D-1' }, 'local:p', '2026-03-10');
    expect(refund.note).toBe('Vratka k D-1');
  });

  it('links a credit note and the document it corrects', () => {
    expect(relatedDocuments([original, note], original)).toEqual({
      original: undefined,
      corrections: [note],
    });
    expect(relatedDocuments([original, note], note)).toEqual({
      original,
      corrections: [],
    });
  });
});

describe('editor labels', () => {
  it('names the document and the list it belongs to', () => {
    const receipt = invoice({ kind: 'received', documentType: 'receipt' });
    expect(invoiceEditorTitle(invoice({}))).toBe('Vydaná faktura');
    expect(invoiceEditorTitle(invoice({ kind: 'received' }))).toBe('Přijatá faktura');
    expect(invoiceEditorTitle(receipt)).toBe('Účtenka');
    expect(invoiceEditorTitle(invoice({ documentType: 'creditNote' }))).toBe('Dobropis');
    expect(invoiceListTitle(invoice({}))).toBe('Vydané faktury');
    expect(invoiceListTitle(receipt)).toBe('Účtenky');
  });

  it('describes a new document by its kind until the user replaces it', () => {
    expect(newDocumentDescription('issued', 'invoice')).toBe('Nová vydaná faktura');
    expect(newDocumentDescription('received', 'invoice')).toBe('Nová přijatá faktura');
    expect(newDocumentDescription('received', 'receipt')).toBe('Nová účtenka');
  });

  it('names the taxable date after the VAT regime', () => {
    expect(taxableDateLabel({ kind: 'received', vatRegime: 'standard' })).toBe(
      'Datum plnění (DUZP)',
    );
    expect(taxableDateLabel({ kind: 'received', vatRegime: 'euGoods' })).toBe(
      'Datum pořízení zboží',
    );
    expect(taxableDateLabel({ kind: 'received', vatRegime: 'euService' })).toBe(
      'Datum povinnosti přiznat daň',
    );
  });

  it('rounds attachment sizes to whole kilobytes of at least one', () => {
    expect(attachmentSizeKb(0)).toBe(1);
    expect(attachmentSizeKb(2600)).toBe(3);
  });
});

describe('rarely used fields', () => {
  const plain = invoice({
    note: '',
    constantSymbol: '',
    specificSymbol: '',
    orderNumber: '',
    textBeforeLines: '',
  });

  it('stay closed while they hold nothing or only the default text above the lines', () => {
    expect(hasExtraDetails(plain, 'Fakturujeme Vám:')).toBe(false);
    expect(
      hasExtraDetails({ ...plain, textBeforeLines: 'Fakturujeme Vám: ' }, 'Fakturujeme Vám:'),
    ).toBe(false);
  });

  it('open for a note, a symbol, an order number or an own text above the lines', () => {
    expect(hasExtraDetails({ ...plain, note: 'Sleva' }, '')).toBe(true);
    expect(hasExtraDetails({ ...plain, constantSymbol: '0308' }, '')).toBe(true);
    expect(hasExtraDetails({ ...plain, specificSymbol: '7' }, '')).toBe(true);
    expect(hasExtraDetails({ ...plain, orderNumber: 'PO-2026-1' }, '')).toBe(true);
    expect(hasExtraDetails({ ...plain, textBeforeLines: 'Za říjen' }, 'Fakturujeme Vám:')).toBe(
      true,
    );
  });

  it('ignore issued-only extra fields on a received document', () => {
    expect(hasExtraDetails({ ...plain, kind: 'received', textBeforeLines: 'Za říjen' }, '')).toBe(
      false,
    );
    expect(hasExtraDetails({ ...plain, kind: 'received', orderNumber: 'PO-2026-1' }, '')).toBe(
      false,
    );
  });
});

describe('issued EU B2B service and English PDF transitions', () => {
  const taxedLine = recomputeLine({
    ...emptyInvoiceLine(1),
    quantity: 2,
    unitPriceWithoutVat: 500,
    vatRatePercent: 21,
  });

  it('switches an issued invoice to EU reverse charge with 0 % lines, EUR and English defaults, and restores domestic CZK', () => {
    const domestic = invoice({
      currency: 'CZK',
      language: 'cs',
      textBeforeLines: 'Fakturujeme Vám za dodané služby:',
      lines: [taxedLine],
    });
    const toEu = issuedVatRegimePatch(
      domestic,
      'euService',
      21,
      'Fakturujeme Vám za dodané služby:',
    );
    expect(toEu.vatRegime).toBe('euService');
    expect(toEu.currency).toBe('EUR');
    expect(toEu.language).toBe('en');
    expect(toEu.lines?.[0]?.vatRatePercent).toBe(0);
    expect(toEu.vatAmount).toBe(0);
    expect(toEu.totalWithVat).toBe(1000);

    const backDomestic = issuedVatRegimePatch(
      { ...domestic, ...toEu },
      'standard',
      21,
      'Fakturujeme Vám za dodané služby:',
    );
    expect(backDomestic.vatRegime).toBe('standard');
    expect(backDomestic.currency).toBe('CZK');
    expect(backDomestic.lines?.[0]?.vatRatePercent).toBe(21);
    expect(backDomestic.vatAmount).toBe(210);
  });

  it('switches a service invoice between EUR for the EU and USD outside it, without VAT in both', () => {
    const intro = 'Fakturujeme Vám za dodané služby:';
    const domestic = invoice({ currency: 'CZK', textBeforeLines: intro, lines: [taxedLine] });
    const outsideEu = {
      ...domestic,
      ...issuedVatRegimePatch(domestic, 'nonEuService', 21, intro),
    };
    expect(outsideEu).toMatchObject({
      vatRegime: 'nonEuService',
      currency: 'USD',
      language: 'en',
      vatAmount: 0,
      totalWithVat: 1000,
    });
    expect(issuedVatRegimePatch(outsideEu, 'euService', 21, intro)).toMatchObject({
      vatRegime: 'euService',
      currency: 'EUR',
      totalWithVat: 1000,
    });
  });

  it('swaps only default intro text when switching PDF language, preserving custom text', () => {
    const withDefault = invoice({
      language: 'cs',
      textBeforeLines: 'Fakturujeme Vám za dodané služby:',
    });
    expect(invoiceLanguagePatch(withDefault, 'en', 'Fakturujeme Vám za dodané služby:')).toEqual({
      language: 'en',
      textBeforeLines: 'We are invoicing you for the services provided:',
    });

    const withCustom = invoice({ language: 'cs', textBeforeLines: 'Custom project note' });
    expect(invoiceLanguagePatch(withCustom, 'en', 'Fakturujeme Vám za dodané služby:')).toEqual({
      language: 'en',
    });
  });
});

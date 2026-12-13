import { describe, expect, it } from 'vitest';
import {
  createCreditNoteDraft,
  normalizeInvoice,
  recomputeLine,
} from '@tvujdoklad/core/invoice-draft';

import { emptyInvoice, emptyInvoiceLine } from '../../shared/ledger/drafts';
import { validateLedgerInvoice } from './model/validation';

describe('credit notes', () => {
  const original = () =>
    normalizeInvoice({
      ...emptyInvoice('received'),
      id: 'original',
      number: '999/09/2026',
      partnerId: 'supplier',
      description: 'Display',
      currency: 'PLN',
      vatRegime: 'euGoods',
      issueDate: '2026-09-28',
      taxableDate: '2026-09-28',
      receivedDate: '2026-09-28',
      lines: [
        recomputeLine({
          ...emptyInvoiceLine(1),
          quantity: 1,
          unitPriceWithoutVat: 745.98,
          vatRatePercent: 0,
        }),
      ],
    });

  it('creates an editable full return preserving original metadata and exact negative amounts', () => {
    const source = original();
    const note = createCreditNoteDraft(source, 'draft-credit', '2026-10-09');
    note.number = 'K1990/2026';
    expect(note.originalInvoiceId).toBe(source.id);
    expect(note.documentType).toBe('creditNote');
    expect(note.vatRegime).toBe('euGoods');
    expect(note.correctionDate).toBe('2026-10-09');
    expect(note.lines[0].quantity).toBe(-1);
    expect(note.totalWithVat).toBe(-745.98);
    expect(validateLedgerInvoice(note)).toEqual([]);
    expect(source.totalWithVat).toBe(745.98);
    expect(normalizeInvoice(note).documentType).toBe('creditNote');
  });

  it('accepts partial returns and refuses missing link, date, reason and positive credit totals', () => {
    const note = createCreditNoteDraft(original(), 'draft-credit', '2026-10-09');
    note.number = 'PARTIAL';
    note.lines = [recomputeLine({ ...note.lines[0], quantity: -0.5 })];
    expect(validateLedgerInvoice(normalizeInvoice(note))).toEqual([]);
    expect(
      validateLedgerInvoice({
        ...note,
        originalInvoiceId: null,
        correctionDate: null,
        correctionReason: '',
        totalWithVat: 1,
      }),
    ).toEqual(
      expect.arrayContaining([
        'Vyberte původní doklad, ke kterému dobropis patří.',
        'Vyplňte datum opravy; podle něj se dobropis zařadí do období DPH.',
        'Vyplňte důvod opravy.',
        'Dobropis musí vyjít záporně. Vracené položky zadejte se záporným množstvím.',
      ]),
    );
  });

  it('reverses discount lines within a full net-negative return in each VAT band', () => {
    const source = normalizeInvoice({
      ...original(),
      currency: 'CZK',
      vatRegime: 'standard',
      roundingDifference: 0.03,
      lines: [
        [100, 21],
        [-10, 21],
        [50, 12],
        [-5, 12],
      ].map(([price, rate], index) =>
        recomputeLine({
          ...emptyInvoiceLine(index + 1),
          description: price < 0 ? 'Sleva' : 'Zboží',
          quantity: 1,
          unitPriceWithoutVat: price,
          vatRatePercent: rate,
        }),
      ),
    });
    const note = createCreditNoteDraft(source, 'discount-return', '2026-10-09');
    note.number = 'RETURN-DISCOUNT';
    expect(validateLedgerInvoice(note)).toEqual([]);
    expect(note.totalWithVat).toBe(-source.totalWithVat);
    expect(note.roundingDifference).toBe(-0.03);
    note.lines.forEach((line, index) => {
      expect(line.lineTotalWithoutVat).toBe(-source.lines[index].lineTotalWithoutVat!);
      expect(line.lineVatAmount).toBe(-source.lines[index].lineVatAmount!);
    });
    expect(note.lines[1].lineTotalWithoutVat).toBe(10);
  });

  it('rejects an increase in one VAT band even when the overall credit is negative', () => {
    const note = normalizeInvoice({
      ...createCreditNoteDraft(original(), 'mixed-credit', '2026-10-09'),
      number: 'MIXED',
      lines: [
        [-100, 21],
        [10, 12],
      ].map(([price, rate], index) =>
        recomputeLine({
          ...emptyInvoiceLine(index + 1),
          quantity: 1,
          unitPriceWithoutVat: price,
          vatRatePercent: rate,
        }),
      ),
    });
    expect(validateLedgerInvoice(note)).toContain(
      'Položky dobropisu v sazbě 12 % musí původní částky snižovat.',
    );
  });

  it('preserves unsupported imported VAT rates so they cannot silently become 21 percent', () => {
    const source = original();
    const invoice = normalizeInvoice({
      ...source,
      lines: [{ ...source.lines[0], vatRatePercent: 23 }],
    });
    expect(invoice.lines[0].vatRatePercent).toBe(23);
    expect(validateLedgerInvoice(invoice)).toContain(
      'Řádek 1: sazba DPH musí být 0 %, 12 % nebo 21 %.',
    );
  });

  it('rounds positive and negative half-haléř VAT symmetrically', () => {
    const positive = recomputeLine({
      ...emptyInvoiceLine(1),
      quantity: 1,
      unitPriceWithoutVat: 1.5,
      vatRatePercent: 21,
    });
    const negative = recomputeLine({ ...positive, quantity: -1 });
    expect(negative.lineVatAmount).toBe(-positive.lineVatAmount!);
    expect(negative.lineTotalWithVat).toBe(-positive.lineTotalWithVat!);
  });
});

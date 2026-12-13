import { describe, expect, it } from 'vitest';
import {
  grossLineTotalPatch,
  grossUnitPricePatch,
  recomputeLine,
} from '@tvujdoklad/core/invoice-draft';
import {
  defaultAppProfile,
  type AppLedgerDefaults,
  type InvoiceLine,
  type LedgerInvoice,
} from '@tvujdoklad/core/types';
import { emptyInvoice, emptyInvoiceLine } from '../../../shared/ledger/drafts';
import {
  appendInvoiceLine,
  invoiceLineKey,
  isUnsupportedVatRate,
  lineUnitPriceWithVat,
  patchInvoiceLine,
  payableTotalLabel,
  removeInvoiceLine,
  unitPriceLabel,
} from './invoiceLines';

const line = (overrides: Partial<InvoiceLine>): InvoiceLine =>
  recomputeLine({
    ...emptyInvoiceLine(1),
    unitPriceWithoutVat: 100,
    vatRatePercent: 21,
    ...overrides,
  });
const invoice = (overrides: Partial<LedgerInvoice>): LedgerInvoice => ({
  ...emptyInvoice(overrides.kind ?? 'issued'),
  id: 'i1',
  vatPayer: true,
  ...overrides,
});
const defaults: AppLedgerDefaults = {
  ...defaultAppProfile().defaults,
  defaultVatRatePercent: 12,
  lineUnit: 'hod',
};

describe('editing invoice lines', () => {
  it('keys a saved line by its id and an unsaved line by its position', () => {
    expect(invoiceLineKey('i1', line({ id: 'l7' }), 0)).toBe('l7');
    expect(invoiceLineKey('i1', line({ id: '' }), 2)).toBe('i1-line-2');
  });

  it('recalculates the amounts of the changed line', () => {
    const draft = invoice({ lines: [line({ id: 'a' }), line({ id: 'b' })] });

    const changed = patchInvoiceLine(draft, 1, { quantity: 3 });

    expect(changed.lines[0]).toEqual(draft.lines[0]);
    expect(changed.lines[1]).toMatchObject({ quantity: 3, lineTotalWithVat: 363 });
    expect(changed.totalWithVat).toBe(484);
  });

  it('charges exactly the unit price entered with VAT', () => {
    const draft = invoice({ lines: [line({})] });

    const priced = patchInvoiceLine(draft, 0, grossUnitPricePatch(draft.lines[0], 100));

    expect(priced.lines[0]).toMatchObject({
      lineTotalWithoutVat: 82.64,
      lineVatAmount: 17.36,
      lineTotalWithVat: 100,
    });
    expect(priced.totalWithVat).toBe(100);
  });

  it('keeps an entered total with VAT when only the description changes', () => {
    const draft = invoice({ lines: [line({})] });
    const priced = patchInvoiceLine(draft, 0, grossLineTotalPatch(draft.lines[0], 100));

    const reworded = patchInvoiceLine(priced, 0, { description: 'Konzultace' });

    expect(reworded.lines[0]).toMatchObject({ lineVatAmount: 17.36, lineTotalWithVat: 100 });
  });

  it('adds a line with the default rate for a VAT payer', () => {
    const changed = appendInvoiceLine(invoice({ lines: [line({})] }), defaults);

    expect(changed.lines).toHaveLength(2);
    expect(changed.lines[1]).toMatchObject({ sortOrder: 2, unit: 'hod', vatRatePercent: 12 });
  });

  it('adds a line without VAT for a non-payer', () => {
    const changed = appendInvoiceLine(invoice({ vatPayer: false, lines: [] }), defaults);

    expect(changed.lines[0].vatRatePercent).toBe(0);
  });

  it('renumbers the remaining lines after a removal', () => {
    const draft = invoice({
      lines: [
        line({ id: 'a', sortOrder: 1 }),
        line({ id: 'b', sortOrder: 2 }),
        line({ id: 'c', sortOrder: 3 }),
      ],
    });

    const changed = removeInvoiceLine(draft, 0);

    expect(changed.lines.map(({ id, sortOrder }) => [id, sortOrder])).toEqual([
      ['b', 1],
      ['c', 2],
    ]);
  });

  it('derives the unit price with VAT from the net price and rate', () => {
    expect(lineUnitPriceWithVat(line({ unitPriceWithoutVat: 200, vatRatePercent: 21 }))).toBe(242);
  });

  it('flags a stored rate that is no longer offered', () => {
    expect(isUnsupportedVatRate(line({ vatRatePercent: 15 }))).toBe(true);
    expect(isUnsupportedVatRate(line({ vatRatePercent: 21 }))).toBe(false);
  });
});

describe('invoice line labels', () => {
  it('names the unit price by the entry mode and VAT registration', () => {
    expect(unitPriceLabel('withVat', true)).toBe('Cena s DPH');
    expect(unitPriceLabel('withoutVat', true)).toBe('Cena bez DPH');
    expect(unitPriceLabel('withoutVat', false)).toBe('Cena');
  });

  it('names the payable total by the document kind and type', () => {
    expect(payableTotalLabel(invoice({ kind: 'issued' }))).toBe('K úhradě');
    expect(payableTotalLabel(invoice({ kind: 'issued', documentType: 'creditNote' }))).toBe(
      'K vrácení',
    );
    expect(payableTotalLabel(invoice({ kind: 'received' }))).toBe('Celkem');
    expect(payableTotalLabel(invoice({ kind: 'received', documentType: 'creditNote' }))).toBe(
      'Oprava celkem',
    );
  });
});

import { describe, expect, it } from 'vitest';
import type { DataChange, HistoryEntry } from '@tvujdoklad/core/history';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import {
  changeDifferences,
  changeTitle,
  displayValue,
  entryTitle,
  invoiceNamesById,
  recordFields,
} from './changeDescription';

const change = (section: DataChange['section'], before: unknown, after: unknown): DataChange =>
  ({ section, id: null, before, after, beforeIndex: null, afterIndex: null }) as DataChange;
const entry = (changes: DataChange[], restoredTo: string | null = null): HistoryEntry => ({
  id: 'entry',
  at: '2026-03-01T10:00:00.000Z',
  changes,
  restoredTo,
});
const noNames = new Map<string, string>();

describe('recorded values', () => {
  it('reads the fields of a record and none of anything else', () => {
    expect(recordFields({ number: 'F1' })).toEqual({ number: 'F1' });
    expect(recordFields(null)).toEqual({});
    expect(recordFields('F1')).toEqual({});
  });

  it('shows an empty value as not filled in', () => {
    expect(displayValue(null)).toBe('Nevyplněno');
    expect(displayValue('')).toBe('Nevyplněno');
  });

  it('shows yes or no, Czech numbers and Czech dates', () => {
    expect(displayValue(true)).toBe('Ano');
    expect(displayValue(12)).toBe('12');
    expect(displayValue('2026-03-31')).toBe('31.03.2026');
  });

  it('names known enum values in Czech', () => {
    expect(displayValue('creditNote')).toBe('Dobropis');
    expect(displayValue('Konzultace')).toBe('Konzultace');
  });
});

describe('change differences', () => {
  it('lists a changed field with its value before and after', () => {
    expect(changeDifferences({ city: 'Praha' }, { city: 'Brno' })).toEqual([
      { label: 'Město', before: 'Praha', after: 'Brno' },
    ]);
  });

  it('skips unchanged and technical fields', () => {
    expect(
      changeDifferences(
        { id: 'a', localRevision: '1', city: 'Brno' },
        { id: 'b', localRevision: '2', city: 'Brno' },
      ),
    ).toEqual([]);
  });

  it('labels invoice lines by their position', () => {
    expect(changeDifferences({ lines: [{ quantity: 1 }] }, { lines: [{ quantity: 2 }] })).toEqual([
      { label: 'Položky · položka 1 · Množství', before: '1', after: '2' },
    ]);
  });

  it('flattens the profile groups into their field labels', () => {
    expect(changeDifferences({ issuer: { ico: '1' } }, { issuer: { ico: '2' } })).toEqual([
      { label: 'IČO', before: '1', after: '2' },
    ]);
  });

  it('labels an exchange rate by its currency and date', () => {
    expect(changeDifferences({}, { 'EUR:2026-03-01': 25 })).toEqual([
      { label: 'EUR · 2026-03-01', before: 'Nevyplněno', after: '25' },
    ]);
  });
});

describe('change titles', () => {
  it('names the action and the record', () => {
    expect(changeTitle(change('contacts', null, { companyName: 'Alfa s.r.o.' }), noNames)).toBe(
      'Přidán kontakt · Alfa s.r.o.',
    );
    expect(changeTitle(change('invoices', { number: 'F1' }, null), noNames)).toBe(
      'Smazán doklad · F1',
    );
  });

  it('names a payment by the number of its invoice', () => {
    const names = new Map([['invoice-1', 'F2026-001']]);
    expect(
      changeTitle(
        change('payments', { invoiceId: 'invoice-1' }, { invoiceId: 'invoice-1', amount: 5 }),
        names,
      ),
    ).toBe('Upravena úhrada · F2026-001');
  });

  it('leaves out a record without a name', () => {
    expect(changeTitle(change('profile', {}, {}), noNames)).toBe('Změněn profil');
  });

  it('names an export by its kind and period', () => {
    const report = { kind: 'dph', period: { type: 'quarter', quarter: 1, year: 2026 } };
    expect(changeTitle(change('exports', null, report), noNames)).toBe(
      'Připraven export DPH · 1. čtvrtletí 2026',
    );
    const income = { kind: 'dpfo', period: { type: 'year', year: 2025 } };
    expect(changeTitle(change('exports', income, null), noNames)).toBe(
      'Odstraněn export daně z příjmů · 2025',
    );
  });

  it('names an entry by its invoice change before other changes', () => {
    const contact = change('contacts', null, { companyName: 'Alfa' });
    const invoice = change('invoices', null, { number: 'F1' });
    expect(entryTitle(entry([contact, invoice]), noNames)).toBe('Vytvořen doklad · F1');
  });

  it('names a restore as a return to an older version', () => {
    expect(entryTitle(entry([], 'older'), noNames)).toBe('Obnovena starší verze evidence');
  });
});

describe('invoice names', () => {
  it('keeps the number of a deleted invoice and prefers the current number', () => {
    const history = [
      entry([change('invoices', null, { id: 'a', number: 'OLD' })]),
      entry([change('invoices', { id: 'b', number: 'GONE' }, null)]),
    ];
    const invoices = [{ id: 'a', number: 'NEW' }] as LedgerInvoice[];
    expect(invoiceNamesById(history, invoices)).toEqual(
      new Map([
        ['a', 'NEW'],
        ['b', 'GONE'],
      ]),
    );
  });
});

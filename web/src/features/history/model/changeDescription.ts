import type { DataChange, HistoryEntry } from '@tvujdoklad/core/history';
import { countryName } from '@tvujdoklad/core/country';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { fieldLabels, hiddenFields, valueLabels } from './changeLabels';

export interface ChangeDifference {
  label: string;
  before: string;
  after: string;
}

/** The fields of a recorded value, or none when it is not an object. */
export function recordFields(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value)) : {};
}

/** A recorded value as the owner reads it: Czech dates, numbers, yes/no and enum names. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Nevyplněno';
  if (typeof value === 'boolean') return value ? 'Ano' : 'Ne';
  if (typeof value === 'number') return value.toLocaleString('cs-CZ', { maximumFractionDigits: 6 });
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)))
      return new Date(value).toLocaleString('cs-CZ');
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('.');
    return valueLabels[value] ?? value;
  }
  return String(value);
}

const fieldValue = (key: string, value: unknown) => {
  if (key === 'year') return String(value ?? 'Nevyplněno');
  if (['country', 'contactCountry'].includes(key) && typeof value === 'string')
    return displayValue(countryName(value, 'cs'));
  return displayValue(value);
};

/** Every changed visible field, nested objects and list items labelled by their path. */
export function changeDifferences(
  before: unknown,
  after: unknown,
  prefix = '',
): ChangeDifference[] {
  if (Array.isArray(before) || Array.isArray(after)) {
    const a = Array.isArray(before) ? before : [],
      b = Array.isArray(after) ? after : [];
    return Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
      changeDifferences(a[i], b[i], `${prefix}${prefix ? ' · ' : ''}položka ${i + 1}`),
    ).flat();
  }
  const a = recordFields(before),
    b = recordFields(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => {
    if (hiddenFields.has(key) || JSON.stringify(a[key]) === JSON.stringify(b[key])) return [];
    const label =
      fieldLabels[key] ?? (/^(EUR|PLN|USD):/.test(key) ? key.replace(':', ' · ') : 'Údaj');
    if ((a[key] && typeof a[key] === 'object') || (b[key] && typeof b[key] === 'object'))
      return changeDifferences(
        a[key],
        b[key],
        ['issuer', 'defaults', 'dphXml', 'payload'].includes(key)
          ? prefix
          : [prefix, key === 'lines' ? 'Položky' : key === 'attachments' ? 'Přílohy' : label]
              .filter(Boolean)
              .join(' · '),
      );
    return [
      {
        label: [prefix, label].filter(Boolean).join(' · '),
        before: fieldValue(key, a[key]),
        after: fieldValue(key, b[key]),
      },
    ];
  });
}

const sectionActions = {
  incomeTaxDrafts: [
    'Uloženo přiznání k dani z příjmů',
    'Upraveno přiznání k dani z příjmů',
    'Odstraněno přiznání k dani z příjmů',
  ],
  exports: ['Připraven export DPH/KH', 'Změněn export DPH/KH', 'Odstraněn export DPH/KH'],
  contacts: ['Přidán kontakt', 'Upraven kontakt', 'Smazán kontakt'],
  invoices: ['Vytvořen doklad', 'Upraven doklad', 'Smazán doklad'],
  payments: ['Zapsána úhrada', 'Upravena úhrada', 'Smazána úhrada'],
  attachments: ['Přidána příloha', 'Upravena příloha', 'Smazána příloha'],
  profile: ['Změněn profil', 'Změněn profil', 'Změněn profil'],
  exchangeRates: ['Uloženy měnové kurzy', 'Změněny měnové kurzy', 'Odstraněny měnové kurzy'],
};

function exportTitle(change: DataChange) {
  const row = recordFields(change.after ?? change.before);
  const period = recordFields(row.period);
  const label =
    period.type === 'year'
      ? String(period.year)
      : period.type === 'month'
        ? new Date(Number(period.year), Number(period.month) - 1, 1).toLocaleDateString('cs-CZ', {
            month: 'long',
            year: 'numeric',
          })
        : `${period.quarter}. čtvrtletí ${period.year}`;
  const kindName =
    row.kind === 'dpfo'
      ? 'daně z příjmů'
      : row.kind === 'dph'
        ? 'DPH'
        : row.kind === 'shv'
          ? 'souhrnného hlášení'
          : 'KH';
  return `${change.after === null ? 'Odstraněn' : 'Připraven'} export ${kindName} · ${label}`;
}

/** What happened in one change and to which record, such as "Upraven kontakt · Alfa s.r.o.". */
export function changeTitle(change: DataChange, invoiceNames: Map<string, string>) {
  if (change.section === 'exports') return exportTitle(change);
  const row = recordFields(change.after ?? change.before);
  const name = displayValue(
    row.number ??
      row.companyName ??
      row.fileName ??
      (typeof row.invoiceId === 'string' ? invoiceNames.get(row.invoiceId) : ''),
  );
  const action = change.before === null ? 0 : change.after === null ? 2 : 1;
  return `${sectionActions[change.section][action]}${name === 'Nevyplněno' ? '' : ` · ${name}`}`;
}

/** An entry is named by its invoice change when it has one, otherwise by its first change. */
export function entryTitle(entry: HistoryEntry, invoiceNames: Map<string, string>) {
  if (entry.restoredTo) return 'Obnovena starší verze evidence';
  return changeTitle(
    entry.changes.find((change) => change.section === 'invoices') ?? entry.changes[0],
    invoiceNames,
  );
}

/**
 * Invoice numbers by id, so payments and attachments of a deleted invoice still name it.
 * Current invoices win over their recorded versions.
 */
export function invoiceNamesById(history: HistoryEntry[], invoices: LedgerInvoice[]) {
  const names = new Map<string, string>();
  for (const entry of history)
    for (const change of entry.changes)
      if (change.section === 'invoices') {
        const invoice = recordFields(change.after ?? change.before);
        if (typeof invoice.id === 'string')
          names.set(invoice.id, String(invoice.number ?? invoice.description));
      }
  for (const invoice of invoices) names.set(invoice.id, invoice.number);
  return names;
}

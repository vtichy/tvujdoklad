import { countryCode, countryName } from './country.ts';
import { unitPriceMatchingBase } from './money.ts';

/**
 * Evidence carries the version of the format it was saved in. Opening older evidence upgrades it
 * in memory, one version at a time; the upgraded form is stored with the owner's next change.
 * Evidence from a newer program is left alone and refused by validation.
 *
 * To change the format: raise `ledgerVersion`, add the step from the previous version below and
 * cover it in `core/test/migrations.test.ts`. A step fills in or reshapes what the older version
 * lacked and leaves records already in the newer shape untouched, because a state restored from
 * history mixes records saved by different versions.
 */
export const oldestLedgerVersion = 2;
export const ledgerVersion = 8;

// Older shapes are described only by the fields a step touches.
type Evidence = {
  version: number;
  profile: { issuer: { country: string }; defaults: Record<string, unknown> };
  contacts: { id: string; country: string }[];
  invoices: {
    kind: string;
    partnerId: string;
    partner?: object | null;
    issuer?: object | null;
    language?: string;
    orderNumber?: string;
    lines: { quantity: number; unitPriceWithoutVat: number; lineTotalWithoutVat: number }[];
  }[];
};

const steps: Record<number, (data: Evidence) => void> = {
  // 3: every document holds the partner it was saved with, an issued one also the supplier;
  // invoices are issued in CZK only, so the default currency is gone.
  2: (data) => {
    for (const invoice of data.invoices) {
      const contact = data.contacts.find((item) => item.id === invoice.partnerId);
      // In a state restored from history the contact and the profile may already hold codes.
      const copy = <T extends { country: string }>(party: T) => ({
        ...party,
        country: countryName(party.country, 'cs'),
      });
      invoice.partner ??= contact ? copy(contact) : null;
      invoice.issuer ??= invoice.kind === 'issued' ? copy(data.profile.issuer) : null;
    }
    delete data.profile.defaults.currency;
  },
  // 4: invoices carry a PDF language ('cs' | 'en'); older documents default to Czech.
  3: (data) => {
    for (const invoice of data.invoices) {
      invoice.language ??= 'cs';
    }
  },
  // 5: issued invoices carry an optional customer order number; older documents default to empty.
  4: (data) => {
    for (const invoice of data.invoices) {
      invoice.orderNumber ??= '';
    }
  },
  // 6: the profile holds the VAT deduction ratio for imported vehicle documents. Older evidence
  // gets the full deduction, which every import used before.
  5: (data) => {
    data.profile.defaults.vehicleVatDeductionRatio ??= 1;
  },
  // 7: the unit price of a received document gives the line base. Imports used to keep a printed
  // price with VAT or before a discount. The amounts of the line stay as they are.
  6: (data) => {
    for (const invoice of data.invoices.filter((item) => item.kind === 'received'))
      for (const line of invoice.lines) line.unitPriceWithoutVat = unitPriceMatchingBase(line);
  },
  // 8: contacts and the profile hold country codes. Text that names no known country stays for the
  // owner to correct. Documents keep the text they were issued with, so their PDF does not change.
  7: (data) => {
    const code = (country: string) => {
      // As typed text "SR" meant Slovakia; as a code, which only version 8 stores, it is Suriname.
      if (data.version < 8 && country.trim() === 'SR') return 'SK';
      return countryCode(country) ?? country;
    };
    for (const party of [...data.contacts, data.profile.issuer])
      party.country = code(party.country);
    data.profile.defaults.contactCountry = code(data.profile.defaults.contactCountry as string);
  },
};

/** Upgrades evidence to the current format; `from` is the oldest version its records may have. */
export function migrateLedger(value: unknown, from?: number) {
  const data = value as Evidence;
  const version = from ?? data?.version;
  if (!Number.isInteger(version) || version < oldestLedgerVersion || version > ledgerVersion)
    return;
  for (let step = version; step < ledgerVersion; step++) steps[step](data);
  data.version = ledgerVersion;
}

import { countryCode } from '@tvujdoklad/core/country';
import { computeLineMoneyFromInputs } from '@tvujdoklad/core/money';
import type {
  AppLedgerDefaults,
  Contact,
  InvoiceLine,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import type { AresCompany } from '../api/ares';
import { formatCzechZip } from '../lib/address';
import { calendarDateToIsoStorage, isoDateAfterDays } from '../lib/dates';

export const emptyInvoiceLine = (order: number, defaults?: AppLedgerDefaults): InvoiceLine => {
  const quantity = 1;
  const unitPriceWithoutVat = 0;
  const vatRatePercent = defaults?.defaultVatRatePercent ?? 21;
  const unit = defaults?.lineUnit?.trim() || 'ks';
  const lineDesc = defaults?.lineDescription?.trim() || 'Položka';
  return {
    id: '',
    sortOrder: order,
    description: lineDesc,
    quantity,
    unit,
    unitPriceWithoutVat,
    vatRatePercent,
    ...computeLineMoneyFromInputs({ quantity, unitPriceWithoutVat, vatRatePercent }),
  };
};

export const emptyInvoice = (
  kind: LedgerInvoice['kind'],
  defaults?: AppLedgerDefaults,
): LedgerInvoice => {
  const today = calendarDateToIsoStorage(new Date());
  return {
    id: '',
    localRevision: null,
    vatPayer: true,
    kind,
    documentType: 'invoice',
    originalInvoiceId: null,
    correctionDate: null,
    correctionReason: '',
    number: '',
    orderNumber: '',
    description: '',
    partnerId: '',
    partnerName: '',
    partnerIco: '',
    partnerDic: '',
    partner: null,
    issuer: null,
    constantSymbol: '',
    specificSymbol: '',
    vatRegime: 'standard',
    reverseChargeVatRatePercent: 21,
    issueDate: today,
    // A purchase keeps the supplier's due date; only the owner's invoices follow their terms.
    dueDate: kind === 'issued' ? isoDateAfterDays(today, defaults?.dueDays ?? 0) : today,
    taxableDate: today,
    paymentDate: null,
    receivedDate: today,
    totalWithoutVat: 0,
    vatAmount: 0,
    totalWithVat: 0,
    roundingDifference: 0,
    currency: 'CZK',
    language: 'cs',
    status: kind === 'issued' ? 'issued' : 'draft',
    variableSymbol: '',
    vatDeductionRatio: 1,
    attachments: [],
    note: '',
    textBeforeLines:
      kind === 'issued'
        ? defaults?.invoiceTextBeforeLines?.trim() || 'Fakturujeme Vám za dodané služby:'
        : '',
    lines: [],
  };
};

export const emptyContact = (defaults?: AppLedgerDefaults): Contact => ({
  id: '',
  localRevision: null,
  companyName: '',
  ico: '',
  dic: '',
  street: '',
  zip: '',
  city: '',
  country: defaults ? (countryCode(defaults.contactCountry) ?? '') : 'CZ',
  email: '',
  phone: '',
  website: '',
  accountNumber: '',
  bankCode: '',
  iban: '',
  swift: '',
  dueDays: defaults?.dueDays ?? 14,
});

/** ARES fills what it knows and keeps the user's values where it has none. */
export function aresContactPatch(contact: Contact, company: AresCompany): Partial<Contact> {
  return {
    ico: company.ico,
    companyName: company.companyName || contact.companyName,
    dic: company.dic || contact.dic,
    street: company.street || contact.street,
    zip: formatCzechZip(company.zip || contact.zip),
    city: company.city || contact.city,
    country: company.country || contact.country,
  };
}

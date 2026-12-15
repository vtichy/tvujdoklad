import { computeLineMoneyFromInputs } from '@tvujdoklad/core/money';
import type { AppLedgerDefaults, InvoiceLine, LedgerInvoice } from '@tvujdoklad/core/types';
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

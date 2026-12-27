import { includesDate, isTaxPeriod } from './period.ts';
import type { TaxPeriod } from './types.ts';
import { Decimal } from 'decimal.js';
import type {
  AppProfile,
  LedgerInvoice,
  VatCalculateResponse,
  VatIncludedInvoice,
} from './types.ts';
import { decimal, money, sum } from './money.ts';
import {
  today,
  periodDate,
  validateCorrection,
  isIssuedEuService,
  isIssuedNonEuService,
  isIssuedServiceAbroad,
} from './ledger.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';
import { isValidCzechVatId, isValidEuVatId, stripXmlControlChars } from './vat-id.ts';
import templates from './vat-templates.json' with { type: 'json' };

export const xmlEscape = (value: string) =>
  stripXmlControlChars(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const xmlDate = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
const render = (template: string, params: Record<string, string>) =>
  template.replace(/\{([a-zA-Z0-9_]+)}/g, (match, key: string) => params[key] ?? match);
export function declarant(profile: AppProfile, includeContact = true): string {
  const p = profile.issuer;
  const d = profile.dphXml;
  const dic = p.dic.trim().toUpperCase().replace(/^CZ/, '');
  const zip = p.zip.replaceAll(' ', '');
  const phone = p.phone.replace(/\s/g, '');
  if (
    !/^[0-9]{8,10}$/.test(dic) ||
    /^0+$/.test(dic) ||
    ![p.firstName, p.lastName, p.street, p.city].every((item) => item.trim()) ||
    !/^[0-9]{5}$/.test(zip) ||
    !/^[0-9]{1,3}$/.test(d.taxOfficeCode) ||
    !/^[0-9]{1,4}$/.test(d.taxOfficeOfficeCode)
  )
    fail('INVALID_VAT_PROFILE');
  const fields = {
    c_orient: p.orientationNumber.trim(),
    c_pop: p.houseNumber.trim(),
    c_pracufo: d.taxOfficeOfficeCode,
    c_ufo: d.taxOfficeCode,
    dic,
    jmeno: p.firstName.trim(),
    naz_obce: p.city.trim(),
    prijmeni: p.lastName.trim(),
    psc: zip,
    sest_jmeno: p.firstName.trim(),
    sest_prijmeni: p.lastName.trim(),
    sest_telef: phone,
    stat: p.country.trim() || 'Česká republika',
    typ_ds: 'F',
    ulice: p.street.trim(),
    ...(includeContact ? { c_telef: phone, email: p.email.trim() } : {}),
  };
  return Object.entries(fields)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}="${xmlEscape(value)}"`)
    .join('\n               ');
}
// Section B.2 identifies a purchase by the supplier's tax point; receipt only decides the period.
function controlStatementDate(row: TaxRow): string {
  const { invoice } = row;
  const receivedDomesticDocument =
    invoice.kind === 'received' &&
    invoice.vatRegime === 'standard' &&
    invoice.documentType !== 'creditNote';
  return receivedDomesticDocument ? invoice.taxableDate : row.date;
}
// A deduction is claimed on the day its return is filed, at the latest on the 25th of the month
// after the period. Claims arising from 2025 expire with the second following calendar year;
// older claims keep three years from the month after the period in which they arose.
function deductionExpired(invoice: LedgerInvoice, period: TaxPeriod): boolean {
  if (
    invoice.kind !== 'received' ||
    invoice.documentType === 'creditNote' ||
    invoice.vatDeductionRatio === 0
  )
    return false;
  const arose = invoice.vatRegime === 'standard' ? invoice.taxableDate : periodDate(invoice);
  const year = Number(arose.slice(0, 4));
  const month = Number(arose.slice(5, 7));
  const lastMonth = (months: number) =>
    period.type === 'quarter' ? Math.ceil(months / 3) * 3 : months;
  const periodEndMonth =
    period.year * 12 + (period.type === 'quarter' ? period.quarter * 3 : period.month);
  if (year >= 2025) return periodEndMonth > (year + 2) * 12 + 11;
  return periodEndMonth >= year * 12 + lastMonth(month) + 36;
}
function validate(invoice: LedgerInvoice, period: TaxPeriod) {
  const stop = (code: string): never => fail(code, invoice.number);
  if (deductionExpired(invoice, period)) stop('VAT_DEDUCTION_EXPIRED');
  const dic = invoice.partnerDic.trim().toUpperCase();
  const detailed = Math.abs(invoice.totalWithVat) > 10000;
  const aggregatePurchase =
    invoice.kind === 'received' && invoice.vatRegime === 'standard' && !detailed;
  if (
    (!aggregatePurchase && !invoice.number.trim()) ||
    invoice.number.length > 60 ||
    Array.from(invoice.number).some((char) => char.charCodeAt(0) < 32)
  )
    stop('INVALID_VAT_DOCUMENT_NUMBER');
  if (invoice.vatDeductionRatio < 0 || invoice.vatDeductionRatio > 1) stop('INVALID_VAT_DEDUCTION');
  if (
    invoice.kind === 'received' &&
    invoice.vatRegime === 'standard' &&
    invoice.vatDeductionRatio === 0
  )
    return;
  if (
    !invoice.lines.length ||
    invoice.lines.some((line) => ![0, 12, 21].includes(line.vatRatePercent ?? 0))
  )
    stop('UNSUPPORTED_VAT_RATE');
  const hasTax = invoice.lines.some((line) => line.lineVatAmount);
  const hasBase = invoice.lines.some((line) => line.lineTotalWithoutVat);
  if (isIssuedServiceAbroad(invoice)) {
    if (isIssuedEuService(invoice) && !isValidEuVatId(dic, false))
      stop('INVALID_EU_SERVICE_PARTNER');
    if (hasTax || invoice.lines.some((line) => (line.vatRatePercent ?? 0) !== 0))
      stop('SERVICE_ABROAD_MUST_BE_ZERO_VAT');
  } else if (invoice.vatRegime !== 'standard') {
    // Only a supplier registered for VAT in another member state belongs to the EU rows; any
    // other supplier not established here is self-assessed as a service from outside the EU.
    const euVatId = isValidEuVatId(dic, invoice.vatRegime === 'euGoods');
    if (
      invoice.kind !== 'received' ||
      isValidCzechVatId(dic) ||
      euVatId === (invoice.vatRegime === 'nonEuService')
    )
      stop('INVALID_EU_REVERSE_CHARGE_PARTNER');
    if (hasTax) stop('REVERSE_CHARGE_HAS_FOREIGN_VAT');
    if (![12, 21].includes(invoice.reverseChargeVatRatePercent))
      stop('INVALID_REVERSE_CHARGE_VAT_RATE');
  } else if (invoice.kind === 'issued') {
    if (hasBase && invoice.currency !== 'CZK') stop('VAT_CZK_AMOUNTS_REQUIRED');
    if (invoice.lines.some((line) => !line.vatRatePercent && line.lineTotalWithoutVat))
      stop('UNSUPPORTED_ZERO_RATE_SALE');
    if (hasTax && dic && !isValidCzechVatId(dic)) stop('MISSING_VAT_PARTNER_DIC');
  } else {
    if (hasBase && dic && !dic.startsWith('CZ')) stop('FOREIGN_STANDARD_VAT');
    if (
      (hasTax ||
        invoice.lines.some(
          (line) => [12, 21].includes(line.vatRatePercent ?? 0) && line.lineTotalWithoutVat,
        )) &&
      invoice.currency !== 'CZK'
    )
      stop('VAT_CZK_AMOUNTS_REQUIRED');
    if (hasTax && detailed && !isValidCzechVatId(dic)) stop('MISSING_VAT_PARTNER_DIC');
  }
}
interface TaxRow {
  invoice: LedgerInvoice;
  date: string;
  euServiceBase: number;
  nonEuServiceBase: number;
  base21: number;
  tax21: number;
  base12: number;
  tax12: number;
  inputBase21: number;
  inputTax21: number;
  inputBase12: number;
  inputTax12: number;
}
export function reconcileVat(input: {
  dphOutputBase21: number;
  dphOutputTax21: number;
  dphOutputBase12: number;
  dphOutputTax12: number;
  dphInputBase21: number;
  dphInputTax21: number;
  dphInputBase12: number;
  dphInputTax12: number;
  dphSelfAssessedBase: number;
  khOutputBase21: number;
  khOutputTax21: number;
  khOutputBase12: number;
  khOutputTax12: number;
  khInputBase21: number;
  khInputTax21: number;
  khInputBase12: number;
  khInputTax12: number;
  khA2Base: number;
  returnOutput: number;
  returnInput: number;
  taxDue: number;
  excessDeduction: number;
}): void {
  const pairs: [number, number][] = [
    [input.dphOutputBase21, input.khOutputBase21],
    [input.dphOutputTax21, input.khOutputTax21],
    [input.dphOutputBase12, input.khOutputBase12],
    [input.dphOutputTax12, input.khOutputTax12],
    [input.dphInputBase21, input.khInputBase21],
    [input.dphInputTax21, input.khInputTax21],
    [input.dphInputBase12, input.khInputBase12],
    [input.dphInputTax12, input.khInputTax12],
    [input.dphSelfAssessedBase, input.khA2Base],
    [sum([input.returnOutput, -input.returnInput]), sum([input.taxDue, -input.excessDeduction])],
  ];
  if (pairs.some(([expected, actual]) => !decimal(expected).equals(actual)))
    fail('VAT_RECONCILIATION_MISMATCH');
}

function assertNoAdvancePayments(data: LocalLedger, period: TaxPeriod) {
  for (const invoice of data.invoices) {
    if (
      invoice.kind !== 'issued' ||
      !invoice.vatPayer ||
      invoice.status === 'draft' ||
      invoice.documentType === 'creditNote'
    )
      continue;
    const advances = data.payments
      .filter(
        (payment) =>
          payment.invoiceId === invoice.id &&
          payment.amount > 0 &&
          payment.paymentDate < invoice.taxableDate,
      )
      .sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));
    if (
      advances.length > 0 &&
      (includesDate(period, periodDate(invoice)) ||
        advances.some((payment) => includesDate(period, payment.paymentDate)))
    ) {
      const relevant =
        advances.find((payment) => includesDate(period, payment.paymentDate)) ?? advances[0]!;
      fail('VAT_ADVANCE_PAYMENT', invoice.number, relevant.paymentDate);
    }
  }
}

export function previewVat(data: LocalLedger, period: TaxPeriod) {
  if (data.profile.vatPeriod !== null && period.type !== data.profile.vatPeriod)
    fail('VAT_PERIOD_PROFILE_MISMATCH');
  return calculateVat(data, period);
}

export function calculateVat(data: LocalLedger, period: TaxPeriod): VatCalculateResponse {
  if (data.profile.vatPeriod === null) fail('VAT_NOT_REGISTERED');
  if (!isTaxPeriod(period)) fail('INVALID_VAT_PERIOD');
  const year = period.year;
  const quarter = period.type === 'quarter' ? period.quarter : Math.ceil(period.month / 3);
  const person = declarant(data.profile);
  const personShv = declarant(data.profile, false);
  assertNoAdvancePayments(data, period);
  const selected = data.invoices.filter(
    (invoice) =>
      invoice.vatPayer && invoice.status !== 'draft' && includesDate(period, periodDate(invoice)),
  );
  const keys = new Set<string>();
  selected.forEach((invoice) => {
    validate(invoice, period);
    if (invoice.documentType === 'creditNote') validateCorrection(data, invoice);
    const key = `${invoice.kind}:${invoice.partnerId}:${invoice.number.trim().toUpperCase()}`;
    if (invoice.number.trim()) {
      if (keys.has(key)) fail('DUPLICATE_VAT_DOCUMENT');
      keys.add(key);
    }
  });
  const rows: TaxRow[] = selected
    .map((invoice) => {
      const issuedServiceAbroad = isIssuedServiceAbroad(invoice);
      const selfAssessed = invoice.vatRegime !== 'standard' && invoice.kind === 'received';
      const ratio = invoice.kind === 'received' ? invoice.vatDeductionRatio : 1;
      let rate = decimal(1);
      if ((selfAssessed || issuedServiceAbroad) && invoice.currency !== 'CZK') {
        const original =
          invoice.documentType === 'creditNote'
            ? data.invoices.find((item) => item.id === invoice.originalInvoiceId)
            : invoice;
        if (!original) fail('CORRECTION_ORIGINAL_NOT_FOUND');
        const rawRate = data.exchangeRates[`${invoice.currency}:${periodDate(original)}`];
        if (!rawRate || !decimal(rawRate).isPositive())
          fail('EXCHANGE_RATE_NOT_FOUND', invoice.number);
        rate = decimal(rawRate);
      }
      const serviceAbroadBase = issuedServiceAbroad
        ? money(decimal(sum(invoice.lines.map((line) => line.lineTotalWithoutVat))).mul(rate))
        : 0;
      const band = (vat: number) =>
        issuedServiceAbroad
          ? []
          : invoice.lines.filter(
              (line) =>
                (line.vatRatePercent ?? 0) === vat ||
                (selfAssessed &&
                  !line.vatRatePercent &&
                  invoice.reverseChargeVatRatePercent === vat),
            );
      const base = (vat: number) =>
        money(decimal(sum(band(vat).map((line) => line.lineTotalWithoutVat))).mul(rate));
      const tax = (vat: number) =>
        selfAssessed
          ? money(decimal(base(vat)).mul(vat).div(100))
          : sum(band(vat).map((line) => line.lineVatAmount));
      const apply = (value: number) => money(decimal(value).mul(ratio));
      return {
        invoice,
        date: periodDate(invoice),
        euServiceBase: isIssuedEuService(invoice) ? serviceAbroadBase : 0,
        nonEuServiceBase: isIssuedNonEuService(invoice) ? serviceAbroadBase : 0,
        base21: selfAssessed || invoice.kind === 'issued' ? base(21) : apply(base(21)),
        tax21: selfAssessed || invoice.kind === 'issued' ? tax(21) : apply(tax(21)),
        base12: selfAssessed || invoice.kind === 'issued' ? base(12) : apply(base(12)),
        tax12: selfAssessed || invoice.kind === 'issued' ? tax(12) : apply(tax(12)),
        inputBase21: apply(base(21)),
        inputTax21: apply(tax(21)),
        inputBase12: apply(base(12)),
        inputTax12: apply(tax(12)),
      };
    })
    .filter(
      (row) =>
        (row.invoice.vatRegime !== 'standard' ||
          row.invoice.kind !== 'received' ||
          row.invoice.vatDeductionRatio > 0) &&
        [
          row.base21,
          row.tax21,
          row.base12,
          row.tax12,
          row.euServiceBase,
          row.nonEuServiceBase,
        ].some((value) => value !== 0),
    );
  const issued = rows.filter(
    (row) => row.invoice.kind === 'issued' && row.invoice.vatRegime === 'standard',
  );
  const issuedEuServices = rows.filter((row) => isIssuedEuService(row.invoice));
  const issuedNonEuServices = rows.filter((row) => isIssuedNonEuService(row.invoice));
  const received = rows.filter(
    (row) => row.invoice.kind === 'received' && row.invoice.vatRegime === 'standard',
  );
  const selfAssessed = rows.filter(
    (row) => row.invoice.kind === 'received' && row.invoice.vatRegime !== 'standard',
  );
  const goods = selfAssessed.filter((row) => row.invoice.vatRegime === 'euGoods');
  const services = selfAssessed.filter((row) => row.invoice.vatRegime === 'euService');
  const nonEuServices = selfAssessed.filter((row) => row.invoice.vatRegime === 'nonEuService');
  const total = (items: TaxRow[], key: keyof Omit<TaxRow, 'invoice' | 'date'>) =>
    sum(items.map((row) => row[key]));
  const crowns = (value: number) =>
    decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0);
  const p: Record<string, string> = {
    datum_podpisu: xmlDate(today()),
    rok: String(year),
    ctvrtleti: String(quarter),
    declarant: person,
    trans: rows.length ? 'A' : 'N',
    pln_sluzby: crowns(total(issuedEuServices, 'euServiceBase')),
    pln_ost: crowns(total(issuedNonEuServices, 'nonEuServiceBase')),
  };
  const rowFields: [string, TaxRow[], keyof Omit<TaxRow, 'invoice' | 'date'>][] = [
    ['obrat23', issued, 'base21'],
    ['dan23', issued, 'tax21'],
    ['obrat5', issued, 'base12'],
    ['dan5', issued, 'tax12'],
    ['p_zb23', goods, 'base21'],
    ['dan_pzb23', goods, 'tax21'],
    ['p_zb5', goods, 'base12'],
    ['dan_pzb5', goods, 'tax12'],
    ['p_sl23_e', services, 'base21'],
    ['dan_psl23_e', services, 'tax21'],
    ['p_sl5_e', services, 'base12'],
    ['dan_psl5_e', services, 'tax12'],
    ['p_sl23_z', nonEuServices, 'base21'],
    ['dan_psl23_z', nonEuServices, 'tax21'],
    ['p_sl5_z', nonEuServices, 'base12'],
    ['dan_psl5_z', nonEuServices, 'tax12'],
    ['pln23', received, 'base21'],
    ['odp_tuz23_nar', received, 'tax21'],
    ['pln5', received, 'base12'],
    ['odp_tuz5_nar', received, 'tax12'],
    ['nar_zdp23', selfAssessed, 'inputBase21'],
    ['od_zdp23', selfAssessed, 'inputTax21'],
    ['nar_zdp5', selfAssessed, 'inputBase12'],
    ['od_zdp5', selfAssessed, 'inputTax12'],
  ];
  rowFields.forEach(([key, items, field]) => {
    p[key] = crowns(total(items, field));
  });
  for (const key of ['odp_tuz23', 'odp_tuz5', 'odkr_zdp23', 'odkr_zdp5', 'odp_sum_kr'])
    p[key] = '0';
  const returnOutput = sum(
    [
      'dan23',
      'dan5',
      'dan_pzb23',
      'dan_pzb5',
      'dan_psl23_e',
      'dan_psl5_e',
      'dan_psl23_z',
      'dan_psl5_z',
    ].map((key) => p[key]),
  );
  const returnInput = sum(
    ['odp_tuz23_nar', 'odp_tuz5_nar', 'od_zdp23', 'od_zdp5'].map((key) => p[key]),
  );
  const balance = sum([returnOutput, -returnInput]);
  Object.assign(p, {
    odp_sum_nar: String(returnInput),
    dan_na_vystupu: String(returnOutput),
    dan_na_vstupu: String(returnInput),
    vlastni_dan: String(Math.max(balance, 0)),
    nadmerny_odpocet: String(Math.max(-balance, 0)),
  });
  const detailedIssued = issued.filter(
    (row) => Math.abs(row.invoice.totalWithVat) > 10000 && row.invoice.partnerDic.trim(),
  );
  const smallIssued = issued.filter((row) => !detailedIssued.includes(row));
  const detailedReceived = received.filter((row) => Math.abs(row.invoice.totalWithVat) > 10000);
  const smallReceived = received.filter((row) => !detailedReceived.includes(row));
  const khRow = (row: TaxRow, index: number, template: string) =>
    render(template, {
      radek: String(index + 1),
      cislo: xmlEscape(row.invoice.number),
      datum: xmlDate(controlStatementDate(row)),
      dic: xmlEscape(row.invoice.partnerDic.trim().toUpperCase().replace(/^CZ/, '')),
      k_stat: row.invoice.partnerDic.trim().toUpperCase().slice(0, 2),
      vatid: xmlEscape(row.invoice.partnerDic.trim().toUpperCase().slice(2)),
      zakl_dane1: decimal(row.base21).toFixed(2),
      dan1: decimal(row.tax21).toFixed(2),
      zakl_dane2: decimal(row.base12).toFixed(2),
      dan2: decimal(row.tax12).toFixed(2),
      pomer: row.invoice.vatDeductionRatio < 1 ? 'A' : 'N',
    });
  const kh: Record<string, string> = {
    ...p,
    faktury_eu_prijate: [...goods, ...services, ...nonEuServices]
      .map((row, index) =>
        khRow(
          row,
          index,
          row.invoice.vatRegime === 'nonEuService'
            ? templates.fakturaMimoEuPrijataTemplate
            : templates.fakturaEuPrijataTemplate,
        ),
      )
      .join('\n        '),
    faktury_vydane: detailedIssued
      .map((row, index) => khRow(row, index, templates.fakturaVydanaTemplate))
      .join('\n        '),
    faktury_prijate: detailedReceived
      .map((row, index) => khRow(row, index, templates.fakturaPrijataTemplate))
      .join('\n        '),
    celk_zd_a2: decimal(
      sum([total(selfAssessed, 'base21'), total(selfAssessed, 'base12')]),
    ).toFixed(2),
    zaklad_dane_na_vystupu23: decimal(total(issued, 'base21')).toFixed(2),
    zaklad_dane_na_vystupu5: decimal(total(issued, 'base12')).toFixed(2),
    zaklad_dane_na_vstupu23: decimal(total(received, 'base21')).toFixed(2),
    zaklad_dane_na_vstupu5: decimal(total(received, 'base12')).toFixed(2),
  };
  for (const [label, items] of [
    ['vydane', smallIssued],
    ['prijate', smallReceived],
  ] as const)
    for (const [field, key] of [
      ['dan1', 'tax21'],
      ['dan2', 'tax12'],
      ['zaklad1', 'base21'],
      ['zaklad2', 'base12'],
    ] as const)
      kh[`souhrn_${label}_${field}`] = decimal(total(items, key)).toFixed(2);
  const includedInvoices: VatIncludedInvoice[] = rows
    .map((row) => ({
      invoiceId: row.invoice.id,
      kind: row.invoice.kind,
      vatMode: row.invoice.vatRegime,
      number: row.invoice.number,
      partnerName: row.invoice.partnerName,
      partnerDic: row.invoice.partnerDic.trim().toUpperCase(),
      issueDate: row.invoice.issueDate,
      taxableDate:
        row.invoice.documentType === 'creditNote'
          ? row.invoice.correctionDate!
          : row.invoice.taxableDate,
      receivedDate: row.invoice.receivedDate,
      periodDate: row.date,
      sourceCurrency: row.invoice.currency,
      calculationCurrency: 'CZK' as const,
      vatDeductionRatio: row.invoice.vatDeductionRatio,
      totalWithoutVat: row.invoice.totalWithoutVat,
      vatAmount: row.invoice.vatAmount,
      totalWithVat: row.invoice.totalWithVat,
      euServiceBase: row.euServiceBase,
      nonEuServiceBase: row.nonEuServiceBase,
      outputBase21:
        row.invoice.kind === 'issued' || row.invoice.vatRegime !== 'standard' ? row.base21 : 0,
      outputVat21:
        row.invoice.kind === 'issued' || row.invoice.vatRegime !== 'standard' ? row.tax21 : 0,
      outputBase12:
        row.invoice.kind === 'issued' || row.invoice.vatRegime !== 'standard' ? row.base12 : 0,
      outputVat12:
        row.invoice.kind === 'issued' || row.invoice.vatRegime !== 'standard' ? row.tax12 : 0,
      inputBase21: row.invoice.kind === 'received' ? row.inputBase21 : 0,
      inputVat21: row.invoice.kind === 'received' ? row.inputTax21 : 0,
      inputBase12: row.invoice.kind === 'received' ? row.inputBase12 : 0,
      inputVat12: row.invoice.kind === 'received' ? row.inputTax12 : 0,
    }))
    .sort(
      (a, b) =>
        a.periodDate.localeCompare(b.periodDate) ||
        a.kind.localeCompare(b.kind) ||
        a.number.localeCompare(b.number) ||
        a.invoiceId.localeCompare(b.invoiceId),
    );
  const shvMap = new Map<
    string,
    { k_stat: string; c_vat: string; count: number; exactBase: number }
  >();
  for (const row of issuedEuServices) {
    const dic = row.invoice.partnerDic.trim().toUpperCase();
    const k_stat = dic.slice(0, 2);
    const c_vat = dic.slice(2);
    const key = `${k_stat}:${c_vat}`;
    const existing = shvMap.get(key);
    if (existing) {
      existing.count += 1;
      existing.exactBase = sum([existing.exactBase, row.euServiceBase]);
    } else {
      shvMap.set(key, { k_stat, c_vat, count: 1, exactBase: row.euServiceBase });
    }
  }
  const shvGroups = [...shvMap.values()]
    .sort((a, b) => a.k_stat.localeCompare(b.k_stat) || a.c_vat.localeCompare(b.c_vat))
    .map((group) => ({
      ...group,
      // Form 25 5525 instructions v7: SHV partner totals round UP to whole CZK after grouping.
      roundedBase: decimal(group.exactBase).toDecimalPlaces(0, Decimal.ROUND_CEIL).toNumber(),
    }));
  const shv: Record<string, string> = {
    ...p,
    declarant_shv: personShv,
    poc_radku: String(shvGroups.length),
    pln_poc_celk: String(issuedEuServices.length),
    suma_pln: String(sum(shvGroups.map((group) => group.roundedBase))),
    radky_shv: shvGroups
      .map((group, index) =>
        render(templates.shvRadekTemplate, {
          radek: String(index + 1),
          k_stat: xmlEscape(group.k_stat),
          c_vat: xmlEscape(group.c_vat),
          pln_pocet: String(group.count),
          pln_hodnota: String(group.roundedBase),
        }),
      )
      .join('\n        '),
  };
  const periodXml = (xml: string) =>
    period.type === 'quarter' ? xml : xml.replace(`ctvrt="${quarter}"`, `mesic="${period.month}"`);
  const taxDue = Math.max(balance, 0);
  const excessDeduction = Math.max(-balance, 0);
  reconcileVat({
    dphOutputBase21: total(issued, 'base21'),
    dphOutputTax21: total(issued, 'tax21'),
    dphOutputBase12: total(issued, 'base12'),
    dphOutputTax12: total(issued, 'tax12'),
    dphInputBase21: total(received, 'base21'),
    dphInputTax21: total(received, 'tax21'),
    dphInputBase12: total(received, 'base12'),
    dphInputTax12: total(received, 'tax12'),
    dphSelfAssessedBase: sum([
      total(goods, 'base21'),
      total(goods, 'base12'),
      total(services, 'base21'),
      total(services, 'base12'),
      total(nonEuServices, 'base21'),
      total(nonEuServices, 'base12'),
    ]),
    khOutputBase21: sum([total(detailedIssued, 'base21'), total(smallIssued, 'base21')]),
    khOutputTax21: sum([total(detailedIssued, 'tax21'), total(smallIssued, 'tax21')]),
    khOutputBase12: sum([total(detailedIssued, 'base12'), total(smallIssued, 'base12')]),
    khOutputTax12: sum([total(detailedIssued, 'tax12'), total(smallIssued, 'tax12')]),
    khInputBase21: sum([total(detailedReceived, 'base21'), total(smallReceived, 'base21')]),
    khInputTax21: sum([total(detailedReceived, 'tax21'), total(smallReceived, 'tax21')]),
    khInputBase12: sum([total(detailedReceived, 'base12'), total(smallReceived, 'base12')]),
    khInputTax12: sum([total(detailedReceived, 'tax12'), total(smallReceived, 'tax12')]),
    khA2Base: sum([total(selfAssessed, 'base21'), total(selfAssessed, 'base12')]),
    returnOutput,
    returnInput,
    taxDue,
    excessDeduction,
  });
  return {
    period,
    returnOutputVat: returnOutput,
    returnInputVat: returnInput,
    euServicesOutputBase: Number(p.pln_sluzby),
    nonEuServicesOutputBase: Number(p.pln_ost),
    taxDue,
    excessDeduction,
    khRequired: issued.length + received.length + selfAssessed.length > 0,
    shvRequired: issuedEuServices.length > 0,
    includedInvoices,
    dphXml: periodXml(render(templates.dphTemplate, p)),
    khXml: periodXml(render(templates.khTemplate, kh).replace(/^\s*$[\n\r]+/gm, '')),
    shvXml: periodXml(render(templates.shvTemplate, shv).replace(/^\s*$[\n\r]+/gm, '')),
  };
}

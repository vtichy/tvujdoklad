import { Decimal } from 'decimal.js';
import type { InvoiceLine } from './types.ts';
export const decimal = (value: Decimal.Value | null | undefined) => new Decimal(value ?? 0);
export const money = (value: Decimal.Value) =>
  decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
export const whole = (value: number) =>
  decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
export const sum = (values: (Decimal.Value | null | undefined)[]) =>
  money(values.reduce<Decimal>((total, value) => total.plus(decimal(value)), decimal(0)));
export const VAT_RATE_CHOICES = [0, 12, 21] as const;

export function normalizeVatRatePercent(
  rate: number | null | undefined,
  preferredFallback = 21,
): number {
  const fb = VAT_RATE_CHOICES.includes(preferredFallback as (typeof VAT_RATE_CHOICES)[number])
    ? preferredFallback
    : 21;
  const n = rate != null && Number.isFinite(Number(rate)) ? Number(rate) : fb;
  // Preserve an imported/historical rate so validation can flag it instead of silently changing tax bands.
  return n;
}

function decimalPlaces(value: number): number {
  const text = Math.abs(value).toString().toLowerCase();
  const [coefficient, exponentText] = text.split('e');
  const fractionLength = coefficient.split('.')[1]?.length ?? 0;
  const exponent = Number(exponentText ?? 0);
  return Math.max(0, fractionLength - exponent);
}

export function moneyAmountsEqual(left: number, right: number): boolean {
  return Number.isFinite(left) && Number.isFinite(right) && money(left) === money(right);
}

export function lineTotalsAreExact(line: {
  lineTotalWithoutVat: number;
  lineVatAmount: number;
  lineTotalWithVat: number;
}): boolean {
  return (
    [line.lineTotalWithoutVat, line.lineVatAmount, line.lineTotalWithVat].every(Number.isFinite) &&
    moneyAmountsEqual(line.lineTotalWithoutVat + line.lineVatAmount, line.lineTotalWithVat)
  );
}

export function lineBaseMatchesRoundedUnitPrice(line: {
  quantity: number;
  unitPriceWithoutVat: number;
  lineTotalWithoutVat: number;
}): boolean {
  if (![line.quantity, line.unitPriceWithoutVat, line.lineTotalWithoutVat].every(Number.isFinite))
    return false;

  // Printed unit prices are commonly rounded. Allow at most the rounding error implied by
  // their displayed precision, capped at five halers so this remains a useful import check.
  // A unit price calculated from the base has six decimal places. The cap rises only as far as
  // that rounding needs, which is above five halers from about 90,000 units.
  const quantity = Math.abs(line.quantity);
  const unitHalfStep = 0.5 * 10 ** -decimalPlaces(line.unitPriceWithoutVat);
  const cap = Math.max(0.05, quantity * 0.0000005 + 0.005);
  const baseTolerance = Math.min(cap, quantity * unitHalfStep + 0.005);
  return (
    Math.abs(line.quantity * line.unitPriceWithoutVat - line.lineTotalWithoutVat) <= baseTolerance
  );
}

/**
 * The unit price that gives the line base. Documents often print the unit price with VAT or before
 * a discount; such a price is replaced by the one calculated from the base.
 */
export function unitPriceMatchingBase(line: {
  quantity: number;
  unitPriceWithoutVat: number | null;
  lineTotalWithoutVat: number;
}): number {
  const { quantity, unitPriceWithoutVat, lineTotalWithoutVat } = line;
  return unitPriceWithoutVat !== null &&
    lineBaseMatchesRoundedUnitPrice({ quantity, unitPriceWithoutVat, lineTotalWithoutVat })
    ? unitPriceWithoutVat
    : roundUnitPrice(decimal(lineTotalWithoutVat).div(quantity).toNumber());
}

function roundUnitPrice(value: number): number {
  return decimal(value).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toNumber();
}

export function computeLineMoneyFromInputs(line: {
  quantity: number;
  unitPriceWithoutVat: number;
  vatRatePercent: number;
}): { lineTotalWithoutVat: number; lineVatAmount: number; lineTotalWithVat: number } {
  const quantity = Number(line.quantity) || 0;
  const unitPriceWithoutVat = Number(line.unitPriceWithoutVat) || 0;
  const vatRatePercent = normalizeVatRatePercent(line.vatRatePercent);
  const lineTotalWithoutVat = money(decimal(quantity).times(unitPriceWithoutVat));
  const lineVatAmount = money(decimal(lineTotalWithoutVat).times(vatRatePercent).div(100));
  const lineTotalWithVat = sum([lineTotalWithoutVat, lineVatAmount]);
  return { lineTotalWithoutVat, lineVatAmount, lineTotalWithVat };
}

export function computeLineMoneyFromGrossTotal(
  lineTotalWithVatInput: number,
  vatRateInput: number | null | undefined,
) {
  const lineTotalWithVat = money(Number(lineTotalWithVatInput) || 0);
  const vatRatePercent = normalizeVatRatePercent(vatRateInput);
  const lineTotalWithoutVat =
    vatRatePercent === 0
      ? lineTotalWithVat
      : money(decimal(lineTotalWithVat).div(decimal(vatRatePercent).div(100).plus(1)));
  const lineVatAmount = money(decimal(lineTotalWithVat).minus(lineTotalWithoutVat));
  return { lineTotalWithoutVat, lineVatAmount, lineTotalWithVat };
}

export function unitPriceWithVatFromInputs(line: {
  unitPriceWithoutVat: number | null | undefined;
  vatRatePercent: number | null | undefined;
}): number {
  const unitPriceWithoutVat = Number(line.unitPriceWithoutVat) || 0;
  const vatRatePercent = normalizeVatRatePercent(line.vatRatePercent);
  return money(decimal(unitPriceWithoutVat).times(decimal(vatRatePercent).div(100).plus(1)));
}

export function unitPriceWithoutVatFromGrossInput(line: {
  unitPriceWithVat: number;
  vatRatePercent: number | null | undefined;
}): number {
  const unitPriceWithVat = Number(line.unitPriceWithVat) || 0;
  const vatRatePercent = normalizeVatRatePercent(line.vatRatePercent);
  return roundUnitPrice(
    decimal(unitPriceWithVat).div(decimal(vatRatePercent).div(100).plus(1)).toNumber(),
  );
}

export const invoiceTotalsFromLines = (lines: InvoiceLine[]) => ({
  totalWithoutVat: sum(lines.map((line) => line.lineTotalWithoutVat)),
  vatAmount: sum(lines.map((line) => line.lineVatAmount)),
  totalWithVat: sum(lines.map((line) => line.lineTotalWithVat)),
});

/** Preserve the payable line amount when a new document belongs to a nonpayer. */
export function lineWithoutVat(line: InvoiceLine): InvoiceLine {
  return {
    ...line,
    unitPriceWithoutVat:
      line.lineTotalWithVat === null || !line.quantity
        ? line.unitPriceWithoutVat
        : decimal(line.lineTotalWithVat).div(line.quantity).toNumber(),
    vatRatePercent: 0,
    lineTotalWithoutVat: line.lineTotalWithVat,
    lineVatAmount: 0,
  };
}

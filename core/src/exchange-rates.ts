import { includesDate, isTaxPeriod } from './period.ts';
import type { InvoiceCurrency, TaxPeriod } from './types.ts';
import { decimal } from './money.ts';
import { periodDate, validDate } from './ledger.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';
import type { VaultSession } from './vault.ts';

export function rateRequirements(data: LocalLedger, period: TaxPeriod) {
  if (!isTaxPeriod(period)) throw new Error('INVALID_VAT_PERIOD');
  const result = new Map<
    string,
    { key: string; documents: { id: string; number: string; originalNumber: string | null }[] }
  >();
  for (const invoice of data.invoices) {
    if (
      invoice.status === 'draft' ||
      invoice.vatRegime === 'standard' ||
      invoice.currency === 'CZK'
    )
      continue;
    if (!includesDate(period, periodDate(invoice))) continue;
    const original =
      invoice.documentType === 'creditNote'
        ? data.invoices.find((item) => item.id === invoice.originalInvoiceId)
        : invoice;
    if (!original) continue;
    const key = `${original.currency}:${periodDate(original)}`;
    const requirement = result.get(key) ?? { key, documents: [] };
    requirement.documents.push({
      id: invoice.id,
      number: invoice.number,
      originalNumber: invoice.documentType === 'creditNote' ? original.number : null,
    });
    result.set(key, requirement);
  }
  return [...result.values()].sort((a, b) => a.key.localeCompare(b.key));
}
export function requiredRates(data: LocalLedger, period: TaxPeriod) {
  return rateRequirements(data, period).map((item) => item.key);
}
export function parseRates(value: unknown, date: string): Record<string, string> {
  if (!value || typeof value !== 'object' || !('rates' in value) || !Array.isArray(value.rates))
    throw new Error('EXCHANGE_RATE_NOT_FOUND');
  const rates: Record<string, string> = {};
  for (const entry of value.rates) {
    if (!entry || typeof entry !== 'object') continue;
    const { currencyCode, rate, amount, validFor } = entry;
    if (
      !['EUR', 'PLN', 'USD'].includes(currencyCode) ||
      typeof validFor !== 'string' ||
      !validDate(validFor) ||
      validFor > date ||
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      typeof rate !== 'number' ||
      !Number.isFinite(rate) ||
      rate <= 0
    )
      continue;
    rates[`${currencyCode}:${date}`] = decimal(rate).div(amount).toString();
  }
  return rates;
}
export async function ensureRates(
  session: VaultSession,
  period: TaxPeriod,
  request: typeof fetch = fetch,
) {
  const { data, envelope } = await session.snapshot();
  const missing = requiredRates(data, period).filter((key) => !data.exchangeRates[key]);
  const loaded: Record<string, string> = {};
  for (const date of new Set(missing.map((key) => key.split(':')[1]))) {
    try {
      const response = await request(`/api/exchange-rates?date=${date}`, {
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('EXCHANGE_RATE_NOT_FOUND');
      Object.assign(loaded, parseRates(await response.json(), date));
    } catch {
      throw new Error('EXCHANGE_RATE_NOT_FOUND');
    }
  }
  if (missing.some((key) => !loaded[key])) throw new Error('EXCHANGE_RATE_NOT_FOUND');
  if (missing.length)
    await session.mutate(
      (current) => {
        for (const key of missing)
          if (!current.exchangeRates[key]) current.exchangeRates[key] = loaded[key];
      },
      { expectedVaultId: envelope.id },
    );
}

export function setRate(
  data: LocalLedger,
  currency: Exclude<InvoiceCurrency, 'CZK'>,
  date: string,
  czkPerUnit: string,
) {
  if (!validDate(date) || !/^\d+(?:\.\d+)?$/.test(czkPerUnit) || !decimal(czkPerUnit).isPositive())
    fail('INVALID_EXCHANGE_RATE');
  const key = `${currency}:${date}`;
  data.exchangeRates[key] = decimal(czkPerUnit).toString();
  return { key, czkPerUnit: data.exchangeRates[key] };
}

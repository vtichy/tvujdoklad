import type { InvoiceCurrency } from '@tvujdoklad/core/types';

const moneyFormatter = (locale: string) =>
  new Intl.NumberFormat(locale.trim() || 'cs-CZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** UI label: Kč, €, zł or $ (DB/API use CZK / EUR / PLN / USD). */
export function currencyDisplaySymbol(code: InvoiceCurrency): string {
  return { CZK: 'Kč', EUR: '€', PLN: 'zł', USD: '$' }[code];
}

export const formatMoney = (
  value: number,
  currencyCode: string | InvoiceCurrency = 'CZK',
  locale = 'cs-CZ',
) => {
  const n = Number(value);
  const sym = currencyDisplaySymbol(currencyCode as InvoiceCurrency);
  return `${moneyFormatter(locale).format(Number.isFinite(n) ? n : 0)} ${sym}`;
};

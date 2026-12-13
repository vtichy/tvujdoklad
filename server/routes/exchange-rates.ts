import type { Route, ServerContext } from '../app.ts';
import { clientAddress, json } from '../http.ts';
import { rateLimit, reject } from '../auth.ts';

const rateCache = new Map<string, { value: unknown; expires: number }>();

export function exchangeRateRoutes({ config }: ServerContext) {
  const dailyRates: Route = async (request, response, url) => {
    const date = url.searchParams.get('date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
      reject(400, 'BAD_REQUEST', 'Provide a valid exchange rate date.');
    const cached = rateCache.get(date);
    if (cached && cached.expires > Date.now()) return json(response, 200, cached.value);
    rateLimit('exchange-rates:' + clientAddress(request, config.trustProxy), 60);
    const result = await fetch(`https://api.cnb.cz/cnbapi/exrates/daily?date=${date}`, {
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    });
    if (!result.ok)
      reject(502, 'EXCHANGE_RATE_NOT_FOUND', 'The central bank exchange rate is unavailable.');
    const value = await result.json();
    if (rateCache.size >= 500) rateCache.delete(rateCache.keys().next().value!);
    rateCache.set(date, { value, expires: Date.now() + 86400000 });
    return json(response, 200, value);
  };

  return { 'GET /api/exchange-rates': dailyRates } satisfies Record<string, Route>;
}

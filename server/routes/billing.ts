import { subscriptionAmount, providerAmount } from '../../core/src/subscription.ts';
import type { AccountRoute, Route, ServerContext } from '../app.ts';
import { body, clientAddress, json } from '../http.ts';
import { rateLimit, reject } from '../auth.ts';
import { billingTestMode } from '../config.ts';
import { aiEntitled, aiProvider, extractionReady } from '../extraction.ts';
import { uuid } from '../validation.ts';

export function billingRoutes({ config, store, billing }: ServerContext) {
  const webhook: Route = async (request, response) => {
    // Every notification costs a provider lookup, so one sender cannot trigger them without bound.
    rateLimit('webhook:' + clientAddress(request, config.trustProxy), 600);
    if (!request.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))
      reject(415, 'INVALID_CONTENT_TYPE', 'Invalid webhook content type.');
    const parts: Buffer[] = [];
    let length = 0;
    for await (const part of request) {
      length += part.length;
      if (length > 1024) reject(413, 'PAYLOAD_TOO_LARGE', 'Webhook exceeds the size limit.');
      parts.push(part);
    }
    await billing.update(new URLSearchParams(Buffer.concat(parts).toString()).get('id') ?? '');
    return json(response, 200, { ok: true });
  };

  const status: AccountRoute = async (_request, response, who) => {
    const subscription = await billing.status(who.id);
    // Operator grants enable storage without a payment, so the paid period is reported apart.
    const paidUntil = store.paidUntil(who.id);
    return json(response, 200, {
      billingTestMode: billingTestMode(config),
      paidUntil: paidUntil ? new Date(paidUntil).toISOString() : null,
      subscription,
      storageEnabled: config.selfHosted || (store.storageUntil(who.id) ?? 0) > Date.now(),
      aiAvailable: extractionReady(config) && aiEntitled(config, store, who.id),
      aiProvider: aiProvider(config),
      usedBytes: store.usedBytes(who.id),
      quotaBytes: config.quotaBytes,
      aiQuota: { ...store.aiUsage(who.id), limit: config.aiMonthlyLimit },
    });
  };

  const cancel: AccountRoute = async (request, response, who) => {
    await body(request);
    return json(response, 200, await billing.cancel(who.id));
  };

  const confirm: AccountRoute = async (request, response, who) => {
    const input = (await body(request)) as { orderId?: unknown };
    if (!uuid(input.orderId)) reject(400, 'INVALID_PAYMENT', 'Invalid order reference.');
    return json(response, 200, await billing.confirm(who.id, input.orderId));
  };

  const checkout: AccountRoute = async (request, response, who) => {
    const input = (await body(request)) as {
      acceptedVersion?: string;
      plan?: unknown;
      amount?: unknown;
      currency?: unknown;
    };
    if (input.acceptedVersion !== config.legalVersion)
      reject(400, 'TERMS_REQUIRED', 'Accept the current terms.');
    if (input.plan !== 'monthly' && input.plan !== 'annual')
      reject(400, 'INVALID_PLAN', 'Invalid billing plan.');
    const amount = subscriptionAmount(config, input.plan);
    if (input.currency !== 'CZK' || input.amount !== providerAmount(amount))
      reject(409, 'PRICE_CHANGED', 'Confirm the current price before checkout.');
    return json(response, 200, await billing.checkout(who.id, input.plan, amount));
  };

  return {
    publicRoutes: { 'POST /api/billing/webhook': webhook } satisfies Record<string, Route>,
    accountRoutes: {
      'GET /api/billing/status': status,
      'POST /api/billing/cancel': cancel,
      'POST /api/billing/confirm': confirm,
      'POST /api/billing/checkout': checkout,
    } satisfies Record<string, AccountRoute>,
  };
}

import { providerAmount } from '../core/src/subscription.ts';
import { reject } from './auth.ts';
import type { ServerConfig } from './config.ts';

export interface Payment {
  mode: 'test' | 'live';
  id: string;
  status: string;
  amount: { currency: string; value: string };
  customerId: string;
  subscriptionId?: string;
  sequenceType: string;
  paidAt?: string;
  amountRefunded?: { value: string };
  amountChargedBack?: { value: string };
  metadata?: { orderId?: string; accountId: string; subscriptionKey: string };
  _links?: { checkout?: { href: string } };
}
export interface ProviderSubscription {
  id: string;
  status: string;
  amount: { currency: string; value: string };
  interval: string;
  nextPaymentDate?: string | null;
}
/** The local subscription fields the provider needs to charge it. */
export interface BilledSubscription {
  id: string;
  account_id: string;
  customer_id: string;
  amount: number;
  interval: string;
}

const planDescription = (interval: string) =>
  interval === '12 months' ? 'Tvůj Doklad, roční cloud' : 'Tvůj Doklad, měsíční cloud';

/** Mollie API calls. Responses are untrusted until the caller verifies them. */
export class PaymentProvider {
  private readonly config: ServerConfig;
  private readonly request: typeof fetch;
  constructor(config: ServerConfig, request: typeof fetch) {
    this.config = config;
    this.request = request;
  }

  // An opaque reference is sufficient; no ledger content or account email is sent.
  createCustomer(accountId: string) {
    return this.call<{ id: string }>('/customers', { name: accountId }, 'customer-' + accountId);
  }

  payment(paymentId: string) {
    return this.call<Payment>('/payments/' + paymentId);
  }

  createFirstPayment(subscription: BilledSubscription, orderId: string) {
    return this.call<Payment>(
      '/payments',
      {
        amount: { currency: 'CZK', value: providerAmount(subscription.amount) },
        description: planDescription(subscription.interval),
        locale: 'cs_CZ',
        customerId: subscription.customer_id,
        sequenceType: 'first',
        method: 'creditcard',
        redirectUrl: this.config.publicUrl + '/app?checkout=' + orderId,
        webhookUrl: this.config.publicUrl + '/api/billing/webhook',
        metadata: { orderId, accountId: subscription.account_id, subscriptionKey: subscription.id },
      },
      orderId,
    );
  }

  createSubscription(subscription: BilledSubscription, startDate: string) {
    return this.call<ProviderSubscription>(
      `/customers/${subscription.customer_id}/subscriptions`,
      {
        amount: { currency: 'CZK', value: providerAmount(subscription.amount) },
        interval: subscription.interval,
        startDate,
        description: planDescription(subscription.interval),
        method: 'creditcard',
        webhookUrl: this.config.publicUrl + '/api/billing/webhook',
        metadata: { accountId: subscription.account_id, subscriptionKey: subscription.id },
      },
      'subscription-' + subscription.id,
    );
  }

  subscription(customerId: string, subscriptionId: string) {
    return this.call<ProviderSubscription>(
      `/customers/${customerId}/subscriptions/${subscriptionId}`,
    );
  }

  async subscriptionPayments(customerId: string, subscriptionId: string) {
    const page = await this.call<{ _embedded?: { payments?: Payment[] } }>(
      `/customers/${customerId}/subscriptions/${subscriptionId}/payments`,
    );
    return page._embedded?.payments ?? [];
  }

  cancelSubscription(customerId: string, subscriptionId: string) {
    return this.call<ProviderSubscription>(
      `/customers/${customerId}/subscriptions/${subscriptionId}`,
      undefined,
      undefined,
      'DELETE',
    );
  }

  private async call<T>(
    path: string,
    body?: unknown,
    idempotencyKey?: string,
    method?: string,
  ): Promise<T> {
    const response = await this.request('https://api.mollie.com/v2' + path, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${this.config.mollieKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) reject(502, 'PAYMENT_PROVIDER_ERROR', 'Payment provider request failed.');
    return response.json() as Promise<T>;
  }
}

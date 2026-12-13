import { providerAmount, type BillingPlan } from '../core/src/subscription.ts';
import { randomUUID } from 'node:crypto';
import { Store } from './store.ts';
import { billingReady, billingTestMode, type ServerConfig } from './config.ts';
import { reject } from './auth.ts';
import { PaymentProvider, type Payment, type ProviderSubscription } from './billing-provider.ts';

interface Subscription {
  id: string;
  account_id: string;
  customer_id: string;
  provider_id: string | null;
  first_order_id: string;
  amount: number;
  interval: string;
  status: string;
  next_payment: string | null;
}
interface Order {
  id: string;
  account_id: string;
  amount: number;
  payment_id: string | null;
  paid: number;
  refunded: number;
  expires: number | null;
}

function nextPeriod(timestamp: string, interval: string) {
  const paid = new Date(timestamp);
  if (!Number.isFinite(paid.getTime()))
    reject(502, 'PAYMENT_PROVIDER_ERROR', 'Invalid payment date.');
  const next = new Date(
    Date.UTC(paid.getUTCFullYear(), paid.getUTCMonth() + (interval === '12 months' ? 12 : 1), 1),
  );
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(paid.getUTCDate(), lastDay));
  return next.getTime();
}

export class Billing {
  private readonly store: Store;
  private readonly config: ServerConfig;
  private readonly provider: PaymentProvider;
  private readonly operations = new Map<string, Promise<unknown>>();
  constructor(store: Store, config: ServerConfig, request: typeof fetch) {
    this.store = store;
    this.config = config;
    this.provider = new PaymentProvider(config, request);
  }
  private async serial<T>(accountId: string, action: () => Promise<T>): Promise<T> {
    const previous = this.operations.get(accountId) ?? Promise.resolve();
    const operation = previous.catch(() => {}).then(action);
    this.operations.set(accountId, operation);
    try {
      return await operation;
    } finally {
      if (this.operations.get(accountId) === operation) this.operations.delete(accountId);
    }
  }
  private requireBilling() {
    if (!billingReady(this.config)) reject(503, 'BILLING_DISABLED', 'Billing is not configured.');
  }
  private latest(accountId: string) {
    return this.store.db
      .prepare('SELECT * FROM subscription WHERE account_id=? ORDER BY rowid DESC LIMIT 1')
      .get(accountId) as Subscription | undefined;
  }
  private order(id: string) {
    return this.store.db.prepare('SELECT * FROM checkout WHERE id=?').get(id) as unknown as Order;
  }
  private async customer(accountId: string) {
    const existing = this.store.db
      .prepare('SELECT customer_id FROM billing_customer WHERE account_id=?')
      .get(accountId) as { customer_id: string } | undefined;
    if (existing) return existing.customer_id;
    const customer = await this.provider.createCustomer(accountId);
    if (!/^cst_[A-Za-z0-9]+$/.test(customer.id))
      reject(502, 'PAYMENT_PROVIDER_ERROR', 'Invalid customer reference.');
    this.store.db.prepare('INSERT INTO billing_customer VALUES(?,?)').run(accountId, customer.id);
    return customer.id;
  }
  private async createPayment(subscription: Subscription) {
    const payment = await this.provider.createFirstPayment(
      subscription,
      subscription.first_order_id,
    );
    if (!/^tr_[A-Za-z0-9]+$/.test(payment.id))
      reject(502, 'PAYMENT_PROVIDER_ERROR', 'Invalid checkout response.');
    this.store.db
      .prepare('UPDATE checkout SET payment_id=? WHERE id=?')
      .run(payment.id, subscription.first_order_id);
    return payment;
  }

  private checkoutResult(subscription: Subscription, checkoutUrl: string | null) {
    if (!checkoutUrl) reject(502, 'PAYMENT_PROVIDER_ERROR', 'Missing checkout URL.');
    return {
      checkoutUrl,
      orderId: subscription.first_order_id,
      amount: providerAmount(subscription.amount),
      currency: 'CZK',
      plan: subscription.interval === '12 months' ? 'annual' : 'monthly',
    };
  }

  async checkout(accountId: string, plan: BillingPlan, amount: number) {
    this.requireBilling();
    const interval = plan === 'annual' ? '12 months' : '1 month';
    return this.serial(accountId, async () => {
      let subscription = this.latest(accountId);
      if (subscription?.status === 'pending') {
        const order = this.order(subscription.first_order_id);
        // Retry an interrupted creation with the same provider idempotency key.
        const payment = order.payment_id
          ? await this.provider.payment(order.payment_id)
          : await this.createPayment(subscription);
        const result = await this.processPayment(subscription, payment);
        if (['open', 'pending', 'authorized'].includes(result.status)) {
          // An unfinished payment keeps its price and plan until it is paid or expires.
          const sameOffer = subscription.amount === amount && subscription.interval === interval;
          if (result.status !== 'open' || !sameOffer)
            reject(409, 'PAYMENT_PENDING', 'Wait for the previous payment to settle.');
          return this.checkoutResult(subscription, result.checkoutUrl);
        }
        subscription = this.latest(accountId);
      }
      if (subscription) await this.reconcile(subscription);
      if ((this.store.paidUntil(accountId) ?? 0) > Date.now())
        reject(409, 'SUBSCRIPTION_ACTIVE', 'Paid access is already active.');
      // A renewal that failed leaves a subscription without paid access; a new order replaces it.
      if (subscription && ['active', 'suspended'].includes(subscription.status)) {
        await this.stop(subscription);
        subscription = this.latest(accountId);
      }
      if (!subscription || subscription.status !== 'pending') {
        const customerId = await this.customer(accountId);
        const orderId = randomUUID();
        subscription = {
          id: randomUUID(),
          account_id: accountId,
          customer_id: customerId,
          provider_id: null,
          first_order_id: orderId,
          amount,
          interval,
          status: 'pending',
          next_payment: null,
        };
        this.store.transaction(() => {
          this.store.db
            .prepare('INSERT INTO checkout(id,account_id,amount) VALUES(?,?,?)')
            .run(orderId, accountId, subscription!.amount);
          this.store.db
            .prepare(
              'INSERT INTO subscription(id,account_id,customer_id,provider_id,first_order_id,amount,status,interval,next_payment) VALUES(?,?,?,?,?,?,?,?,?)',
            )
            .run(
              subscription!.id,
              accountId,
              customerId,
              null,
              orderId,
              subscription!.amount,
              'pending',
              subscription!.interval,
              null,
            );
        });
      }
      const payment = await this.createPayment(subscription);
      const result = await this.processPayment(subscription, payment);
      return this.checkoutResult(subscription, result.checkoutUrl);
    });
  }
  async confirm(accountId: string, orderId: string) {
    const order = this.store.db
      .prepare('SELECT payment_id FROM checkout WHERE id=? AND account_id=?')
      .get(orderId, accountId) as { payment_id: string | null } | undefined;
    if (!order?.payment_id) reject(404, 'ORDER_NOT_FOUND', 'Payment not found.');
    return this.update(order.payment_id, { deferActivation: true });
  }
  async update(paymentId: string, { deferActivation = false } = {}) {
    this.requireBilling();
    if (!/^tr_[A-Za-z0-9]+$/.test(paymentId))
      reject(400, 'INVALID_PAYMENT', 'Invalid payment reference.');
    const payment = await this.provider.payment(paymentId);
    if (payment.id !== paymentId) reject(409, 'PAYMENT_MISMATCH', 'Payment verification failed.');
    const subscription = this.store.db
      .prepare('SELECT * FROM subscription WHERE id=?')
      .get(payment.metadata?.subscriptionKey ?? '') as Subscription | undefined;
    if (!subscription) reject(404, 'NOT_FOUND', 'Subscription not found.');
    return this.serial(subscription.account_id, async () => {
      const current = this.store.db
        .prepare('SELECT * FROM subscription WHERE id=?')
        .get(subscription.id) as unknown as Subscription;
      return this.processPayment(current, payment, deferActivation);
    });
  }
  private async processPayment(
    subscription: Subscription,
    payment: Payment,
    deferActivation = false,
  ) {
    const first = !payment.subscriptionId;
    if (
      payment.mode !== (billingTestMode(this.config) ? 'test' : 'live') ||
      payment.customerId !== subscription.customer_id ||
      payment.metadata?.accountId !== subscription.account_id ||
      payment.metadata?.subscriptionKey !== subscription.id ||
      payment.amount?.currency !== 'CZK' ||
      payment.amount.value !== providerAmount(subscription.amount) ||
      (first
        ? payment.sequenceType !== 'first' ||
          payment.metadata?.orderId !== subscription.first_order_id ||
          this.order(subscription.first_order_id).payment_id !== payment.id
        : payment.sequenceType !== 'recurring' ||
          payment.subscriptionId !== subscription.provider_id)
    )
      reject(409, 'PAYMENT_MISMATCH', 'Payment verification failed.');
    let order = this.store.db
      .prepare('SELECT * FROM checkout WHERE payment_id=?')
      .get(payment.id) as Order | undefined;
    if (!order) {
      const orderId = randomUUID();
      this.store.db
        .prepare('INSERT INTO checkout(id,account_id,amount,payment_id) VALUES(?,?,?,?)')
        .run(orderId, subscription.account_id, subscription.amount, payment.id);
      order = this.order(orderId);
    }
    const refunded =
      Number(payment.amountRefunded?.value ?? 0) > 0 ||
      Number(payment.amountChargedBack?.value ?? 0) > 0 ||
      ['refunded', 'charged_back'].includes(payment.status);
    const current = order;
    this.store.transaction(() => {
      if (refunded)
        this.store.db.prepare('UPDATE checkout SET refunded=1 WHERE id=?').run(current.id);
      else if (payment.status === 'paid' && !current.paid && !current.refunded) {
        if (!payment.paidAt) reject(502, 'PAYMENT_PROVIDER_ERROR', 'Paid payment has no date.');
        this.store.db
          .prepare('UPDATE checkout SET paid=1,expires=? WHERE id=?')
          .run(nextPeriod(payment.paidAt, subscription.interval), current.id);
      }
      const updated = this.order(current.id);
      // Test access is an explicit operator-funded entitlement, never a live payment grant.
      const aiGrantId = (payment.mode === 'test' ? 'test:payment:' : 'payment:') + current.id;
      if (updated.refunded) this.store.db.prepare('DELETE FROM ai_grant WHERE id=?').run(aiGrantId);
      else if (
        updated.paid &&
        updated.expires &&
        (payment.mode === 'live' || this.config.aiTestEntitlements)
      )
        this.store.db
          .prepare('INSERT OR REPLACE INTO ai_grant VALUES(?,?,?,?)')
          .run(
            aiGrantId,
            subscription.account_id,
            updated.expires,
            payment.mode === 'live'
              ? 'Verified live payment'
              : 'Operator-funded verified test checkout',
          );
    });
    order = this.order(current.id);
    if (order.refunded) await this.stop(subscription);
    else if (first && order.paid) {
      try {
        await this.activate(subscription);
      } catch (cause) {
        // Confirmation reports this verified payment; webhook retries still require activation.
        if (!deferActivation) throw cause;
        console.warn('Subscription activation deferred after verified payment.');
      }
    } else if (first && ['canceled', 'expired', 'failed'].includes(payment.status))
      this.store.db
        .prepare("UPDATE subscription SET status='canceled' WHERE id=? AND status='pending'")
        .run(subscription.id);
    const status = order.refunded ? 'refunded' : payment.status;
    const checkoutUrl = payment._links?.checkout?.href;
    return {
      status,
      checkoutUrl: status === 'open' && checkoutUrl?.startsWith('https://') ? checkoutUrl : null,
    };
  }
  private accept(subscription: Subscription, remote: ProviderSubscription) {
    if (
      !/^sub_[A-Za-z0-9]+$/.test(remote.id) ||
      (subscription.provider_id && remote.id !== subscription.provider_id) ||
      remote.amount?.currency !== 'CZK' ||
      remote.amount.value !== providerAmount(subscription.amount) ||
      remote.interval !== subscription.interval ||
      !['pending', 'active', 'canceled', 'suspended', 'completed'].includes(remote.status)
    )
      reject(502, 'PAYMENT_PROVIDER_ERROR', 'Invalid subscription response.');
    const next = remote.nextPaymentDate ?? null;
    if (next && !/^\d{4}-\d{2}-\d{2}$/.test(next))
      reject(502, 'PAYMENT_PROVIDER_ERROR', 'Invalid subscription date.');
    this.store.db
      .prepare('UPDATE subscription SET provider_id=?,status=?,next_payment=? WHERE id=?')
      .run(remote.id, remote.status, next, subscription.id);
  }
  private async activate(subscription: Subscription) {
    if (subscription.provider_id || subscription.status !== 'pending') return;
    const order = this.order(subscription.first_order_id);
    if (!order.paid || order.refunded || !order.expires) return;
    const startDate = new Date(Math.max(order.expires, Date.now() + 86400000))
      .toISOString()
      .slice(0, 10);
    const remote = await this.provider.createSubscription(subscription, startDate);
    this.accept(subscription, remote);
  }
  /** Records renewals whose webhook never arrived once the paid period has run out. */
  private async reconcile(subscription: Subscription) {
    if (
      !subscription.provider_id ||
      (this.store.paidUntil(subscription.account_id) ?? 0) > Date.now()
    )
      return;
    const payments = await this.provider.subscriptionPayments(
      subscription.customer_id,
      subscription.provider_id,
    );
    for (const payment of payments)
      if (payment.status === 'paid') await this.processPayment(subscription, payment);
  }
  private async stop(subscription: Subscription) {
    if (subscription.provider_id && !['canceled', 'completed'].includes(subscription.status)) {
      const remote = await this.provider.cancelSubscription(
        subscription.customer_id,
        subscription.provider_id,
      );
      this.accept(subscription, remote);
      if (remote.status !== 'canceled')
        reject(502, 'PAYMENT_PROVIDER_ERROR', 'Subscription cancellation was not confirmed.');
    } else
      this.store.db
        .prepare("UPDATE subscription SET status='canceled',next_payment=NULL WHERE id=?")
        .run(subscription.id);
  }
  async cancel(accountId: string) {
    this.requireBilling();
    return this.serial(accountId, async () => {
      const subscription = this.latest(accountId);
      if (subscription) await this.stop(subscription);
      return { canceled: true };
    });
  }
  async status(accountId: string) {
    const subscription = this.latest(accountId);
    if (!subscription) return null;
    // Display provider cancellations and failed renewals, not merely the last webhook state.
    let verified = false;
    try {
      if (billingReady(this.config)) {
        await this.serial(accountId, async () => {
          const current = this.latest(accountId)!;
          if (!current.provider_id) await this.activate(current);
          else if (!['canceled', 'completed'].includes(current.status)) {
            this.accept(
              current,
              await this.provider.subscription(current.customer_id, current.provider_id),
            );
            await this.reconcile(current);
          }
        });
        verified = true;
      }
    } catch {
      console.warn('Subscription status refresh failed; retaining paid access.');
    }
    const current = this.latest(accountId)!;
    return {
      status: current.status,
      verified,
      nextPaymentDate: current.next_payment,
      priceCzk: current.amount / 100,
      plan: current.interval === '12 months' ? 'annual' : 'monthly',
    };
  }
}

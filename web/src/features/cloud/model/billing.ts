import type { CloudAccess, CloudStatus, DockConfig } from '../../../shared/api/client';

import type { BillingPlan } from '@tvujdoklad/core/subscription';
export type { BillingPlan };
export type Subscription = NonNullable<CloudStatus['subscription']>;
export interface BillingOrder {
  status: string;
  checkoutUrl: string | null;
}

const closedOrderStatuses = ['canceled', 'expired', 'failed', 'refunded'];
const renewableStatuses = ['active', 'pending', 'suspended'];

export const isPaidUntil = (paidUntil: string | null, now: number) =>
  paidUntil !== null && Date.parse(paidUntil) > now;

/**
 * What the account screen says about the subscription. Storage granted without a payment needs
 * no explanation; an account that never paid is told what starts after the payment.
 */
export const accountStatusText = (access: CloudAccess, now: number) => {
  const { paidUntil } = access;
  const date = paidUntil && new Date(paidUntil).toLocaleDateString('cs-CZ');
  if (isPaidUntil(paidUntil, now)) return `Předplatné máte zaplacené do ${date}.`;
  if (access.storageEnabled) return '';
  return date
    ? `Předplatné skončilo ${date}. Nové změny se do účtu neukládají, uložené doklady si ale můžete stáhnout.`
    : 'Předplatné zatím nemáte. Změny se do účtu začnou ukládat po zaplacení, uložené doklady si ale můžete stáhnout.';
};

/** A started checkout whose order has not been closed yet. */
export const isPaymentPending = (orderId: string | null, order: BillingOrder | null) =>
  Boolean(orderId) && !closedOrderStatuses.includes(order?.status ?? '');

/** The order no longer needs a continuation once it is paid or gone. */
export const isOrderSettled = (order: BillingOrder) =>
  order.status === 'paid' || order.status === 'expired';

export const orderOutcomeText = (status: string) => {
  if (status === 'canceled') return 'Platba byla zrušena. Předplatné můžete objednat znovu.';
  if (status === 'refunded') return 'Platba byla vrácena.';
  return 'Platba nebyla dokončena. Předplatné můžete objednat znovu.';
};

export const subscriptionStatusText = (subscription: Subscription, paid: boolean) => {
  if (subscription.verified === false)
    return 'Automatické obnovení se nepodařilo ověřit. Načtěte stav předplatného znovu.';
  if (subscription.status === 'canceled')
    return paid
      ? 'Automatické obnovení je zrušené. Cloud můžete používat do konce zaplaceného období.'
      : 'Automatické obnovení je zrušené.';
  if (subscription.status === 'suspended')
    return 'Automatické obnovení je pozastavené. Pokud ho chcete obnovit, napište provozovateli.';
  if (subscription.nextPaymentDate)
    return `Další platba ${subscription.priceCzk.toLocaleString('cs-CZ')} Kč včetně DPH proběhne ${new Date(subscription.nextPaymentDate).toLocaleDateString('cs-CZ')}.`;
  return 'Automatické obnovení zatím není potvrzené. Načtěte stav předplatného později znovu.';
};

export const canCancelRenewal = (subscription: Subscription) =>
  renewableStatuses.includes(subscription.status);

/** Price of one plan period without and with VAT. */
export const planPrice = (config: DockConfig, plan: BillingPlan) =>
  plan === 'monthly'
    ? { withoutVat: config.syncPriceCzk, withVat: config.monthlyTotalCzk }
    : { withoutVat: config.annualPriceCzk, withVat: config.annualTotalCzk };

/** Both plan totals are known, so an order can show what it costs. */
export const hasPlanTotals = (config: DockConfig) =>
  Number.isFinite(config.monthlyTotalCzk) && Number.isFinite(config.annualTotalCzk);

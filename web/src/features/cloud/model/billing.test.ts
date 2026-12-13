import { describe, expect, it } from 'vitest';
import type { DockConfig } from '../../../shared/api/client';
import {
  accountStatusText,
  canCancelRenewal,
  hasPlanTotals,
  isOrderSettled,
  isPaidUntil,
  isPaymentPending,
  orderOutcomeText,
  planPrice,
  subscriptionStatusText,
  type Subscription,
} from './billing';

const now = Date.parse('2026-06-15T12:00:00Z');
const subscription: Subscription = {
  status: 'active',
  nextPaymentDate: null,
  priceCzk: 1210,
  plan: 'annual',
};
const config = {
  syncPriceCzk: 100,
  monthlyTotalCzk: 121,
  annualPriceCzk: 1000,
  annualTotalCzk: 1210,
} as DockConfig;

describe('cloud subscription', () => {
  it('is paid until a future date', () => {
    expect(isPaidUntil('2026-07-01T00:00:00Z', now)).toBe(true);
  });

  it('is unpaid after the paid date or without one', () => {
    expect(isPaidUntil('2026-06-01T00:00:00Z', now)).toBe(false);
    expect(isPaidUntil(null, now)).toBe(false);
  });

  it('waits for a started payment until its order closes', () => {
    expect(isPaymentPending('order', null)).toBe(true);
    expect(isPaymentPending('order', { status: 'pending', checkoutUrl: null })).toBe(true);
    expect(isPaymentPending('order', { status: 'failed', checkoutUrl: null })).toBe(false);
    expect(isPaymentPending(null, null)).toBe(false);
  });

  it('settles a paid or expired order', () => {
    expect(isOrderSettled({ status: 'paid', checkoutUrl: null })).toBe(true);
    expect(isOrderSettled({ status: 'expired', checkoutUrl: null })).toBe(true);
    expect(isOrderSettled({ status: 'pending', checkoutUrl: null })).toBe(false);
  });

  it('explains how an unfinished order ended', () => {
    expect(orderOutcomeText('canceled')).toBe(
      'Platba byla zrušena. Předplatné můžete objednat znovu.',
    );
    expect(orderOutcomeText('refunded')).toBe('Platba byla vrácena.');
    expect(orderOutcomeText('failed')).toBe(
      'Platba nebyla dokončena. Předplatné můžete objednat znovu.',
    );
  });

  it('asks to reload an unverified renewal', () => {
    expect(subscriptionStatusText({ ...subscription, verified: false }, true)).toBe(
      'Automatické obnovení se nepodařilo ověřit. Načtěte stav předplatného znovu.',
    );
  });

  it('keeps the paid period after a canceled renewal', () => {
    expect(subscriptionStatusText({ ...subscription, status: 'canceled' }, true)).toBe(
      'Automatické obnovení je zrušené. Cloud můžete používat do konce zaplaceného období.',
    );
    expect(subscriptionStatusText({ ...subscription, status: 'canceled' }, false)).toBe(
      'Automatické obnovení je zrušené.',
    );
  });

  it('announces the next payment of an active renewal', () => {
    const renewal = { ...subscription, priceCzk: 990, nextPaymentDate: '2027-01-01' };
    expect(subscriptionStatusText(renewal, true)).toBe(
      `Další platba 990 Kč včetně DPH proběhne ${new Date('2027-01-01').toLocaleDateString('cs-CZ')}.`,
    );
  });

  it('lets the owner cancel an active, pending or suspended renewal only', () => {
    expect(canCancelRenewal(subscription)).toBe(true);
    expect(canCancelRenewal({ ...subscription, status: 'suspended' })).toBe(true);
    expect(canCancelRenewal({ ...subscription, status: 'canceled' })).toBe(false);
  });

  it('prices each plan period without and with VAT', () => {
    expect(planPrice(config, 'monthly')).toEqual({ withoutVat: 100, withVat: 121 });
    expect(planPrice(config, 'annual')).toEqual({ withoutVat: 1000, withVat: 1210 });
  });

  it('needs both plan totals to show the price', () => {
    expect(hasPlanTotals(config)).toBe(true);
    expect(hasPlanTotals({ ...config, annualTotalCzk: Number.NaN })).toBe(false);
  });
});

describe('account subscription status', () => {
  const unpaid = { storageEnabled: false, aiAvailable: false, paidUntil: null };

  it('tells a never paid account what starts after the payment', () => {
    expect(accountStatusText(unpaid, now)).toContain('zatím nemáte');
  });

  it('tells when an expired subscription ended', () => {
    const expired = { ...unpaid, paidUntil: '2026-06-01T00:00:00Z' };
    expect(accountStatusText(expired, now)).toContain('skončilo');
  });

  it('says nothing about storage granted without a payment', () => {
    expect(accountStatusText({ ...unpaid, storageEnabled: true }, now)).toBe('');
  });
});

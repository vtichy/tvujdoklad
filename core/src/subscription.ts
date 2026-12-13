export type BillingPlan = 'monthly' | 'annual';

export function subscriptionAmount(
  prices: { monthlyPriceCzk: number; annualPriceCzk: number; vatRate: number },
  plan: BillingPlan,
) {
  const netCzk = plan === 'annual' ? prices.annualPriceCzk : prices.monthlyPriceCzk;
  return Math.round(netCzk * (100 + prices.vatRate));
}

/** The exact CZK amount shown to the customer, serialized in the provider's format. */
export const providerAmount = (halere: number) => (halere / 100).toFixed(2);

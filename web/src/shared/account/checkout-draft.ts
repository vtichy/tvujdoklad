const checkoutDraftKey = 'tvujdoklad.cloud-setup';

/** The non-secret continuation of a checkout, kept while the owner pays at the payment provider. */
export interface CheckoutDraft {
  accountId: string;
  plan: string;
  orderId: string;
}

/** The pending order of the account, or null when none was saved for it. */
export function savedCheckoutOrderId(accountId: string): string | null {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(checkoutDraftKey) ?? 'null');
  } catch {
    saved = null;
  }
  return saved?.accountId === accountId && typeof saved.orderId === 'string' ? saved.orderId : null;
}

/** Saves the continuation and makes the data screen the one the payment provider returns to. */
export function saveCheckoutDraft({ accountId, plan, orderId }: CheckoutDraft) {
  localStorage.setItem(checkoutDraftKey, JSON.stringify({ accountId, plan, orderId }));
  sessionStorage.setItem('tvujdoklad.screen', 'data');
}

export function clearCheckoutDraft() {
  localStorage.removeItem(checkoutDraftKey);
}

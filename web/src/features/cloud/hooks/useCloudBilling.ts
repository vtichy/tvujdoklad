import { useCallback, useEffect, useState } from 'react';
import {
  clearCheckoutDraft,
  saveCheckoutDraft,
  savedCheckoutOrderId,
} from '../../../shared/account/checkout-draft';
import { setAccountAccess } from '../../../shared/account/context';
import type { AccountIdentity } from '../../../shared/account/session';
import {
  dockApi,
  DockApiError,
  type CloudStatus,
  type DockConfig,
} from '../../../shared/api/client';
import type { useTask } from '../../../shared/lib/useTask';
import { preserveEditorBeforeLock } from '../../../shared/vault/editor-recovery';
import { planPrice, isOrderSettled, type BillingOrder, type BillingPlan } from '../model/billing';

function savedOrderId(accountId: string): string | null {
  return new URLSearchParams(location.search).get('checkout') ?? savedCheckoutOrderId(accountId);
}

/**
 * The account's subscription and its pending checkout, reporting progress through the panel's
 * task. The status reloads whenever the owner returns to the page. While the open evidence still
 * belongs to the browser, `ownsOpenEvidence` is false and the status stays out of the workspace.
 */
export function useCloudBilling(
  account: AccountIdentity,
  assertCurrent: () => void,
  task: Pick<ReturnType<typeof useTask>, 'run' | 'setMessage'>,
  ownsOpenEvidence = true,
) {
  const { run, setMessage } = task;
  const [access, setAccess] = useState<CloudStatus | null>(null);
  const [config, setConfig] = useState<DockConfig | null>(null);
  const [order, setOrder] = useState<BillingOrder | null>(null);
  const [consent, setConsent] = useState<string | null>(null);
  const [plan, selectPlan] = useState<BillingPlan>('monthly');
  const amount = config ? planPrice(config, plan).withVat.toFixed(2) : null;
  const quote = JSON.stringify([
    plan,
    amount,
    'CZK',
    config?.legalVersion,
    config?.billingTestMode,
  ]);
  const accepted = consent === quote;
  function setPlan(next: BillingPlan) {
    setConsent(null);
    selectPlan(next);
  }
  function setAccepted(value: boolean) {
    setConsent(value ? quote : null);
  }
  const [orderId, setOrderId] = useState<string | null>(() => savedOrderId(account.id));
  const refresh = useCallback(async () => {
    assertCurrent();
    setConfig(
      await dockApi<DockConfig>('auth/config', undefined, undefined, account.id, assertCurrent),
    );
    if (orderId) {
      let result: BillingOrder;
      try {
        result = await dockApi<BillingOrder>(
          'billing/confirm',
          { orderId },
          undefined,
          account.id,
          assertCurrent,
        );
      } catch (cause) {
        if (!(
          cause instanceof DockApiError &&
          cause.status === 404 &&
          cause.code === 'ORDER_NOT_FOUND'
        ))
          throw cause;
        result = { status: 'expired', checkoutUrl: null };
      }
      setOrder(result);
      if (isOrderSettled(result)) {
        setOrderId(null);
        clearCheckoutDraft();
        const url = new URL(location.href);
        url.searchParams.delete('checkout');
        history.replaceState(null, '', url);
      }
    }
    let status: CloudStatus;
    try {
      status = await dockApi<CloudStatus>(
        'billing/status',
        undefined,
        undefined,
        account.id,
        assertCurrent,
      );
    } catch (cause) {
      assertCurrent();
      if (ownsOpenEvidence) setAccountAccess(null, account.id);
      throw cause;
    }
    assertCurrent();
    setAccess(status);
    if (ownsOpenEvidence) setAccountAccess(status, account.id);
  }, [account.id, assertCurrent, orderId, ownsOpenEvidence]);
  useEffect(() => {
    void run(refresh);
    const returned = () => {
      if (!document.hidden) void run(refresh);
    };
    window.addEventListener('focus', returned);
    window.addEventListener('online', returned);
    return () => {
      window.removeEventListener('focus', returned);
      window.removeEventListener('online', returned);
    };
  }, [refresh, run]);

  function handleReload() {
    void run(async () => {
      await refresh();
    });
  }

  function handleCheckout() {
    void run(async () => {
      assertCurrent();
      await preserveEditorBeforeLock();
      assertCurrent();
      if (!config || !accepted || !amount) return;
      const offer = { plan, amount, currency: 'CZK' };
      const result = await dockApi<typeof offer & { checkoutUrl: string; orderId: string }>(
        'billing/checkout',
        { acceptedVersion: config.legalVersion, ...offer },
        undefined,
        account.id,
        assertCurrent,
      ).catch(async (cause) => {
        if (
          cause instanceof DockApiError &&
          ['PRICE_CHANGED', 'TERMS_REQUIRED'].includes(cause.code ?? '')
        ) {
          setConsent(null);
          await refresh();
        }
        throw cause;
      });
      assertCurrent();
      if (result.amount !== amount || result.currency !== offer.currency || result.plan !== plan) {
        setConsent(null);
        await refresh();
        throw new Error('PRICE_CHANGED');
      }
      // Persist the non-secret continuation before leaving for the payment provider.
      saveCheckoutDraft({ accountId: account.id, plan, orderId: result.orderId });
      location.assign(result.checkoutUrl);
    });
  }

  function handleCancelRenewal() {
    if (
      confirm('Zrušit automatické obnovení? Cloud můžete dál používat do konce zaplaceného období.')
    )
      void run(async () => {
        assertCurrent();
        await dockApi('billing/cancel', {}, undefined, account.id, assertCurrent);
        assertCurrent();
        await refresh();
        assertCurrent();
        setMessage('Automatické obnovení je zrušené.');
      });
  }

  return {
    access,
    config,
    order,
    orderId,
    accepted,
    plan,
    setAccepted,
    setPlan,
    refresh,
    handleReload,
    handleCheckout,
    handleCancelRenewal,
  };
}

import type { useCloudBilling } from '../hooks/useCloudBilling';
import { isPaymentPending } from '../model/billing';
import { PendingPayment } from './PendingPayment';
import { PlanOrder } from './PlanOrder';

interface SubscriptionOrderProps {
  billing: ReturnType<typeof useCloudBilling>;
  busy: boolean;
  intro?: string;
}

/** Choosing and paying a plan, or finishing a payment that has already started. */
export function SubscriptionOrder({ billing, busy, intro }: SubscriptionOrderProps) {
  const { order, orderId } = billing;
  const pendingPayment = isPaymentPending(orderId, order);
  return (
    <div className="cloud-renewal">
      <h2 tabIndex={-1}>{pendingPayment ? 'Platba čeká na potvrzení' : 'Vyberte si předplatné'}</h2>
      {intro && <p className="access-lead">{intro}</p>}
      {pendingPayment ? (
        <PendingPayment
          checkoutUrl={order?.checkoutUrl ?? null}
          busy={busy}
          onVerify={billing.handleReload}
        />
      ) : (
        <PlanOrder
          config={billing.config}
          order={order}
          plan={billing.plan}
          accepted={billing.accepted}
          busy={busy}
          onPlanChange={billing.setPlan}
          onAcceptedChange={billing.setAccepted}
          onCheckout={billing.handleCheckout}
        />
      )}
    </div>
  );
}

import { canCancelRenewal, subscriptionStatusText, type Subscription } from '../model/billing';

interface SubscriptionDetailsProps {
  subscription: Subscription;
  paid: boolean;
  busy: boolean;
  onCancelRenewal: () => void;
  onReload: () => void;
}

export function SubscriptionDetails({
  subscription,
  paid,
  busy,
  onCancelRenewal,
  onReload,
}: SubscriptionDetailsProps) {
  return (
    <section className="cloud-subscription">
      <h3>{subscription.plan === 'annual' ? 'Roční předplatné' : 'Měsíční předplatné'}</h3>
      <p>{subscriptionStatusText(subscription, paid)}</p>
      {canCancelRenewal(subscription) && (
        <button className="button secondary" disabled={busy} onClick={onCancelRenewal}>
          Zrušit automatické obnovení
        </button>
      )}
      {subscription.verified === false && (
        <button className="button secondary" disabled={busy} onClick={onReload}>
          Načíst stav předplatného
        </button>
      )}
    </section>
  );
}

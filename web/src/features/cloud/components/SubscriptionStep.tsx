import { useEffect } from 'react';
import type { AccountIdentity } from '../../../shared/account/session';
import { useTask } from '../../../shared/lib/useTask';
import { Feedback } from '../../../shared/ui/FormFields';
import { useCloudBilling } from '../hooks/useCloudBilling';
import { SubscriptionOrder } from './SubscriptionOrder';

interface SubscriptionStepProps {
  account: AccountIdentity;
  assertCurrent: () => void;
  transfersBrowserEvidence: boolean;
  onSubscribed: () => void;
}

/**
 * The step between a new account and its first evidence. Nothing moves into the account before
 * it can store changes, so an unpaid account never holds a copy that has stopped saving.
 */
export function SubscriptionStep({
  account,
  assertCurrent,
  transfersBrowserEvidence,
  onSubscribed,
}: SubscriptionStepProps) {
  const task = useTask();
  const billing = useCloudBilling(account, assertCurrent, task, false);
  const { busy, error, message } = task;
  const { access, orderId } = billing;
  const subscribed = access?.storageEnabled === true;
  useEffect(() => {
    if (subscribed) onSubscribed();
  }, [subscribed, onSubscribed]);
  return (
    <section className="cloud-settings" aria-label="Předplatné">
      <Feedback error={error} message={message} />
      {!access && error && (
        <button className="button secondary" disabled={busy} onClick={billing.handleReload}>
          {orderId ? 'Ověřit platbu' : 'Načíst stav předplatného'}
        </button>
      )}
      {access && !subscribed && (
        <SubscriptionOrder
          billing={billing}
          busy={busy}
          intro={
            transfersBrowserEvidence
              ? 'Účet je vytvořený. Po zaplacení se evidence z tohoto prohlížeče převede do účtu. Do té doby zůstává jen tady a můžete s ní dál pracovat zdarma.'
              : 'Účet je vytvořený. Po zaplacení v něm začnete s prázdnou evidencí.'
          }
        />
      )}
    </section>
  );
}

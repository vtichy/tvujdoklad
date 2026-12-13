import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getAccountContext, subscribeAccount } from '../../../shared/account/context';
import type { AccountIdentity } from '../../../shared/account/session';
import { useTask } from '../../../shared/lib/useTask';
import { Feedback } from '../../../shared/ui/FormFields';
import { vaultSession } from '../../../shared/vault/session';
import { useAccountPasswordChange } from '../hooks/useAccountPasswordChange';
import { useCloudBilling } from '../hooks/useCloudBilling';
import { accountStatusText, isPaidUntil } from '../model/billing';
import { AccountPasswordChange } from './AccountPasswordChange';
import { RecoveryKeyNotice } from './RecoveryKeyNotice';
import { SubscriptionDetails } from './SubscriptionDetails';
import { SubscriptionOrder } from './SubscriptionOrder';

export function CloudPanel({
  account,
  assertCurrent,
}: {
  account: AccountIdentity;
  assertCurrent: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const task = useTask();
  const billing = useCloudBilling(account, assertCurrent, task);
  const password = useAccountPasswordChange(account, assertCurrent, task);
  const { busy, error, message } = task;
  const { access, orderId } = billing;
  const permissions = useSyncExternalStore(subscribeAccount, getAccountContext);
  const managesEvidence = vaultSession.unlocked && permissions.accountId === account.id;
  const { subscription, paidUntil = null } = access ?? {};
  const paid = isPaidUntil(paidUntil, Date.now());
  const status = access ? accountStatusText(access, Date.now()) : '';
  return (
    <section className="cloud-settings" aria-label="Cloudový účet">
      <h2 ref={heading} tabIndex={-1}>
        Účet a předplatné
      </h2>
      <p className="cloud-account-email">{account.email}</p>
      <Feedback error={error} message={message} />
      {!access && error && !orderId && (
        <button className="button secondary" disabled={busy} onClick={billing.handleReload}>
          Načíst stav předplatného
        </button>
      )}
      {status && <p className={`cloud-status${paid ? '' : ' cloud-status-inactive'}`}>{status}</p>}
      {subscription && (
        <SubscriptionDetails
          subscription={subscription}
          paid={paid}
          busy={busy}
          onCancelRenewal={billing.handleCancelRenewal}
          onReload={billing.handleReload}
        />
      )}
      {password.vaultRecovery && <RecoveryKeyNotice recoveryKey={password.vaultRecovery} />}

      {managesEvidence && permissions.storageEnabled && (
        <AccountPasswordChange
          accountPassword={password.accountPassword}
          newAccountPassword={password.newAccountPassword}
          confirmAccountPassword={password.confirmAccountPassword}
          busy={busy}
          onAccountPasswordChange={password.setAccountPassword}
          onNewAccountPasswordChange={password.setNewAccountPassword}
          onConfirmAccountPasswordChange={password.setConfirmAccountPassword}
          onSubmit={password.handleSubmit}
        />
      )}
      {access && !access.storageEnabled && <SubscriptionOrder billing={billing} busy={busy} />}
      <a className="cloud-help" href="/docs#cloud">
        Nápověda k účtu
      </a>
    </section>
  );
}

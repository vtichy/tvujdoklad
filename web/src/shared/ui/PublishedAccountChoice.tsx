import { useId } from 'react';
import type { PublishedAccount } from '../api/vatRegistry';

interface PublishedAccountChoiceProps {
  accounts: PublishedAccount[];
  /** The account the form holds now; a published account equal to it is shown as chosen. */
  current: PublishedAccount;
  onSelect: (account: PublishedAccount) => void;
}

/** The accounts a VAT payer has published; the owner picks the one printed on invoices. */
export function PublishedAccountChoice({
  accounts,
  current,
  onSelect,
}: PublishedAccountChoiceProps) {
  const titleId = useId();

  return (
    <div className="published-accounts" role="group" aria-labelledby={titleId}>
      <p id={titleId}>Vyberte účet z registru plátců DPH, který se má tisknout na faktury.</p>
      <div className="published-accounts-list">
        {accounts.map(({ accountNumber, bankCode }) => (
          <button
            key={`${accountNumber}/${bankCode}`}
            type="button"
            className="btn"
            aria-pressed={accountNumber === current.accountNumber && bankCode === current.bankCode}
            onClick={() => onSelect({ accountNumber, bankCode })}
          >
            {accountNumber}/{bankCode}
          </button>
        ))}
      </div>
    </div>
  );
}

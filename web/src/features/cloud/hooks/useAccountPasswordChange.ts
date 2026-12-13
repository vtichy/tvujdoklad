import { useState, type FormEvent } from 'react';
import type { AccountIdentity } from '../../../shared/account/session';
import { changeAccountPassword } from '../../../shared/account/vault-transport';
import type { useTask } from '../../../shared/lib/useTask';

/** The account password change form and the new recovery key it produces. */
export function useAccountPasswordChange(
  account: AccountIdentity,
  assertCurrent: () => void,
  task: Pick<ReturnType<typeof useTask>, 'run' | 'setMessage'>,
) {
  const { run, setMessage } = task;
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [confirmAccountPassword, setConfirmAccountPassword] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [vaultRecovery, setVaultRecovery] = useState('');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      if (newAccountPassword !== confirmAccountPassword) throw new Error('PASSWORD_MISMATCH');
      setVaultRecovery(
        await changeAccountPassword(account, accountPassword, newAccountPassword, assertCurrent),
      );
      setAccountPassword('');
      setNewAccountPassword('');
      setConfirmAccountPassword('');
      setMessage(
        'Heslo k účtu je změněné. Uložte si nový obnovovací klíč a potom se přihlaste novým heslem.',
      );
    });
  }

  return {
    accountPassword,
    newAccountPassword,
    confirmAccountPassword,
    vaultRecovery,
    setAccountPassword,
    setNewAccountPassword,
    setConfirmAccountPassword,
    handleSubmit,
  };
}

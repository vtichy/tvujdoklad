import type { CloudAccess } from '../api/client';

interface AccountContext extends CloudAccess {
  accountId: string | null;
}
let context: AccountContext = {
  accountId: null,
  storageEnabled: false,
  aiAvailable: false,
  aiProvider: '',
  paidUntil: null,
};
const listeners = new Set<() => void>();
export const getAccountContext = () => context;
export const subscribeAccount = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export function setAccountAccess(access: CloudAccess | null, accountId: string | null) {
  context = {
    accountId,
    storageEnabled: Boolean(accountId && access?.storageEnabled),
    aiAvailable: Boolean(accountId && access?.aiAvailable),
    aiProvider: access?.aiProvider ?? '',
    paidUntil: access?.paidUntil ?? null,
  };
  for (const listener of listeners) listener();
}

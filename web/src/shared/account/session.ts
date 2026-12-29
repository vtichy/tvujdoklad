import { discardOtherClosedEditor } from '../vault/editor-recovery';
import { dockApi } from '../api/client';

export interface AccountIdentity {
  id: string;
  email: string;
  sessionRef?: string;
  /** The owner chose at this login to stay signed in on this device. */
  remembered?: boolean;
}

const logoutKey = 'tvujdoklad.account-logout';
const loginKey = 'tvujdoklad.account-login';
interface Logout {
  id: string;
  accountId: string | null;
  sessionRef: string | null;
  pendingLoginRef?: string;
}
let current: AccountIdentity | null = null;
let fallback: Logout | null = null;
let epoch = 0;
let loginRef: string | null = null;
let revoking: string | null = null;

export function accountLogout(): Logout | null {
  try {
    return fallback ?? JSON.parse(localStorage.getItem(logoutKey) ?? 'null');
  } catch {
    return fallback;
  }
}
export function accountSessionReference() {
  return document.cookie.match(/(?:^|;\s*)dock_session_ref=([^;]+)/)?.[1] ?? null;
}
export function rememberAccountSession(account: AccountIdentity) {
  current = account;
}
export function acceptAccountLogin(account: AccountIdentity) {
  discardOtherClosedEditor(account.id);
  current = account;
  fallback = null;
  try {
    localStorage.removeItem(logoutKey);
  } catch {
    /* Current-document protection still works without persistent storage. */
  }
}
async function revoke(sessionRef: string, accountId?: string) {
  await dockApi('auth/logout', { sessionRef }, undefined, accountId);
}

// The request owns its completion even when its form has unmounted. Its public
// reference is chosen before dispatch, never inferred from a later auth/me.
export async function loginAccount(
  email: string,
  password: string,
  remember: boolean,
  active: () => boolean,
) {
  if (!active()) throw new DOMException('Login canceled', 'AbortError');
  const expected = ++epoch;
  const barrier = accountLogout()?.id;
  const sessionRef = crypto.randomUUID();
  loginRef = sessionRef;
  let persisted = false;
  try {
    localStorage.setItem(loginKey, sessionRef);
    persisted = true;
  } catch {
    /* Current-tab fence remains. */
  }
  const ownsAttempt = () => {
    try {
      return !persisted ? expected === epoch : localStorage.getItem(loginKey) === sessionRef;
    } catch {
      return expected === epoch;
    }
  };
  const departed = () => {
    if (expected === epoch && ownsAttempt() && accountLogout()?.id === barrier)
      beginAccountLogout();
  };
  window.addEventListener('pagehide', departed);
  try {
    const identity = await dockApi<AccountIdentity & { verificationRequired?: boolean }>(
      'auth/login',
      { email, password, sessionRef },
    );
    if (identity.verificationRequired) return identity;
    const account = remember ? { ...identity, remembered: true } : identity;
    if (expected !== epoch || !active() || !ownsAttempt() || accountLogout()?.id !== barrier) {
      // A newer cookie cannot be revoked by this reference. Do not publish a
      // barrier here: another tab may already have accepted a newer login.
      if (expected === epoch && ownsAttempt() && accountLogout()?.id === barrier)
        beginAccountLogout(account.id);
      throw new DOMException('Login canceled', 'AbortError');
    }
    acceptAccountLogin(account);
    return account;
  } catch (cause) {
    if (
      expected === epoch &&
      ownsAttempt() &&
      accountLogout()?.id === barrier &&
      accountSessionReference() === sessionRef
    )
      beginAccountLogout();
    await revoke(sessionRef).catch(() => undefined);
    throw cause;
  } finally {
    window.removeEventListener('pagehide', departed);
    if (loginRef === sessionRef) loginRef = null;
  }
}
export function beginAccountLogout(accountId?: string) {
  epoch++;
  const value: Logout = {
    id: crypto.randomUUID(),
    accountId: accountId ?? current?.id ?? null,
    sessionRef: current?.sessionRef ?? accountSessionReference() ?? loginRef,
    ...(loginRef ? { pendingLoginRef: loginRef } : {}),
  };
  try {
    localStorage.setItem(logoutKey, JSON.stringify(value));
    fallback = null;
  } catch {
    fallback = value;
  }
  current = null;
}

// Keep the barrier until an explicit accepted login. Acknowledgments never write
// global state, and retries always target the original reference, including a
// login whose headers arrive after logout. No late identity capture is needed.
export async function revokeLoggedOutSession() {
  const pending = accountLogout();
  if (!pending || revoking === pending.id) return;
  revoking = pending.id;
  try {
    if (pending.sessionRef)
      await revoke(pending.sessionRef, pending.accountId ?? undefined).catch(() => undefined);
    if (pending.pendingLoginRef && pending.pendingLoginRef !== pending.sessionRef)
      await revoke(pending.pendingLoginRef);
  } catch {
    /* Retry the same reference on startup, focus or reconnect. UI is already closed. */
  } finally {
    if (revoking === pending.id) revoking = null;
  }
}
export function isLoggedOutSession(sessionRef = current?.sessionRef) {
  const pending = accountLogout();
  return Boolean(
    pending &&
    (!sessionRef ||
      !pending.sessionRef ||
      sessionRef === pending.sessionRef ||
      sessionRef === pending.pendingLoginRef),
  );
}

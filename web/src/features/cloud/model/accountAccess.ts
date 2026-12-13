import type { DockConfig } from '../../../shared/api/client';
import { localMessage } from '../../../shared/api/messages';

export type AccessMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

const accessModes: AccessMode[] = ['verify', 'reset', 'login', 'register', 'forgot'];

export const accessTitles: Record<AccessMode, string> = {
  login: 'Přihlásit se k účtu',
  register: 'Vytvořit účet',
  verify: 'Ověřit e-mail',
  forgot: 'Zapomenuté heslo k účtu',
  reset: 'Nastavit nové heslo k účtu',
};

export const accessActions: Record<AccessMode, string> = {
  login: 'Přihlásit se',
  register: 'Vytvořit účet',
  verify: 'Ověřit e-mail',
  forgot: 'Poslat kód pro obnovu hesla',
  reset: 'Uložit nové heslo',
};

/** The saved mode of an interrupted form, or the requested one. */
export const restoredAccessMode = (saved: unknown, initialMode: AccessMode): AccessMode =>
  accessModes.find((mode) => mode === saved) ?? initialMode;

export const needsEmailCode = (mode: AccessMode) => mode === 'verify' || mode === 'reset';

export const needsAccountPassword = (mode: AccessMode) =>
  mode === 'login' || mode === 'register' || mode === 'reset';

export const accountPasswordLabel = (mode: AccessMode) => {
  if (mode === 'reset') return 'Nové heslo k účtu (alespoň 14 znaků)';
  if (mode === 'register') return 'Heslo k účtu (alespoň 14 znaků)';
  return 'Heslo k účtu';
};

/** The link that leaves the current mode: to password recovery from login, back otherwise. */
export const switchModeLabel = (mode: AccessMode) => {
  if (mode === 'login') return 'Zapomenuté heslo k účtu';
  if (mode === 'register') return 'Už mám účet';
  return 'Zpět k přihlášení';
};

/** Password recovery needs an email code, which an installation without mail cannot send. */
export const canSwitchMode = (mode: AccessMode, config: DockConfig | null) =>
  mode !== 'login' || config?.emailEnabled !== false;

export const isCompleteEmailCode = (code: string) => /^\d{8}$/.test(code);

/** Network failures and readable server texts reach the owner; known codes are translated. */
export const accessFailureMessage = (cause: unknown) => {
  if (cause instanceof TypeError)
    return 'Se serverem se nepodařilo spojit. Zkontrolujte připojení k internetu a zkuste to znovu.';
  if (cause instanceof Error && !/^[A-Z_]+$/.test(cause.message)) return cause.message;
  return localMessage(cause);
};

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { accountCredential } from '@tvujdoklad/core/account';
import {
  clearAccessDraft,
  loadAccessDraft,
  saveAccessDraft,
} from '../../../shared/account/access-draft';
import { loginAccount, type AccountIdentity } from '../../../shared/account/session';
import type { AccountSetup } from '../../../shared/account/vault-transport';
import { dockApi, type DockConfig } from '../../../shared/api/client';
import { useTask } from '../../../shared/lib/useTask';
import {
  accessFailureMessage,
  isCompleteEmailCode,
  restoredAccessMode,
  type AccessMode,
} from '../model/accountAccess';

export interface AccountAccessOptions {
  onLogin: (account: AccountIdentity, password: string) => Promise<void>;
  initialMode: 'login' | 'register';
  config: DockConfig | null;
  initialEmail?: string;
  registrationSource?: () => Promise<AccountSetup>;
}

/** Login, registration, email verification and password reset of the cloud account. */
export function useAccountAccess({
  onLogin,
  initialMode,
  config,
  initialEmail,
  registrationSource,
}: AccountAccessOptions) {
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [mode, setMode] = useState<AccessMode>(() =>
    restoredAccessMode(loadAccessDraft().mode, initialMode),
  );
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const surface = heading.current?.closest('.cloud-setup') ?? heading.current;
    if (surface && surface.getBoundingClientRect().top < 0)
      surface.scrollIntoView?.({ block: 'start' });
  }, [mode]);
  const [email, setEmail] = useState(() => initialEmail ?? loadAccessDraft().email ?? '');
  useEffect(() => {
    if (initialEmail) setEmail((value) => value || initialEmail);
  }, [initialEmail]);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [resendAt, setResendAt] = useState(() => loadAccessDraft().resendAt ?? 0);
  const [now, setNow] = useState(Date.now);
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  useEffect(() => {
    saveAccessDraft({ email, mode, resendAt });
  }, [email, mode, resendAt]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => {
    // The code is the only field of this step, so a complete one needs no extra click.
    if (mode === 'verify' && isCompleteEmailCode(code)) form.current?.requestSubmit();
  }, [code, mode]);
  const { busy, error, message, setError, setMessage, run } = useTask(accessFailureMessage);

  function changeMode(next: AccessMode) {
    setMode(next);
    setShowPassword(false);
    setPassword('');
    setConfirmation('');
    setCode('');
    setError('');
    setMessage('');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // A completed code submits by itself; a simultaneous click must not spend it twice.
    if (submitting.current) return;
    submitting.current = true;
    try {
      await run(submit);
    } finally {
      submitting.current = false;
    }
  }

  async function submit() {
    if (mode === 'reset' && password !== confirmation) throw new Error('PASSWORD_MISMATCH');
    if (mode === 'forgot') {
      await dockApi('auth/forgot-password', { email });
      changeMode('reset');
      setResendAt(Date.now() + 60_000);
      return;
    }
    if (mode === 'verify') {
      await dockApi('auth/verify-email', { email, code });
      setMode('login');
      setCode('');
      setMessage('E-mail je ověřený.');
      if (!password) {
        setMessage('E-mail je ověřený. Pokračujte zadáním hesla k účtu.');
        return;
      }
      const account = await loginAccount(
        email,
        await accountCredential(email, password),
        remember,
        () => active.current,
      );
      if (!active.current) return;
      await onLogin(account, password);
      return;
    }
    if (mode === 'reset') {
      await dockApi('auth/reset-password', {
        email,
        code,
        password: await accountCredential(email, password),
      });
      setMode('login');
      setCode('');
      setConfirmation('');
      setMessage('Heslo k účtu je změněné.');
      const owner = await loginAccount(
        email,
        await accountCredential(email, password),
        remember,
        () => active.current,
      );
      if (!active.current) return;
      await onLogin(owner, password);
      setPassword('');
      return;
    }
    const credential = await accountCredential(email, password);
    // An installation without mail has nothing to verify: the new account signs in at once.
    const result =
      mode === 'register' && (await register(credential)).verificationRequired
        ? { verificationRequired: true as const }
        : await loginAccount(email, credential, remember, () => active.current);
    if (result.verificationRequired) {
      setMode('verify');
      setResendAt(Date.now() + 60_000);
      setCode('');
      setConfirmation('');
      return;
    }
    clearAccessDraft();
    if (!active.current) return;
    await onLogin(result, password);
    setPassword('');
    setConfirmation('');
  }

  async function register(credential: string) {
    return dockApi<{ verificationRequired: boolean }>('auth/register', {
      email,
      password: credential,
      acceptedVersion: config?.legalVersion,
      setup: await registrationSource?.(),
    });
  }

  function handleResendCode() {
    void run(async () => {
      await dockApi(mode === 'verify' ? 'auth/request-verification' : 'auth/forgot-password', {
        email,
      });
      setResendAt(Date.now() + 60_000);
      setMessage(
        'Použijte kód z nejnovějšího e-mailu. Pokud nepřijde, za minutu si můžete nechat poslat další.',
      );
    });
  }

  return {
    heading,
    form,
    mode,
    email,
    password,
    confirmation,
    code,
    showPassword,
    remember,
    resendSeconds,
    busy,
    error,
    message,
    setEmail,
    setPassword,
    setConfirmation,
    setCode,
    setShowPassword,
    setRemember,
    changeMode,
    handleSubmit,
    handleResendCode,
  };
}

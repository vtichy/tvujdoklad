import type { ReactNode } from 'react';
import type { AccountIdentity } from '../../../shared/account/session';
import type { AccountSetup } from '../../../shared/account/vault-transport';
import type { DockConfig } from '../../../shared/api/client';
import { CheckField, Feedback, PasswordField, TextField } from '../../../shared/ui/FormFields';
import { useAccountAccess } from '../hooks/useAccountAccess';
import {
  accessActions,
  accessTitles,
  accountPasswordLabel,
  canSwitchMode,
  needsAccountPassword,
  needsEmailCode,
  switchModeLabel,
} from '../model/accountAccess';
import { AccessIntro } from './AccessIntro';

export function AccountAccess({
  onLogin,
  initialMode = 'login',
  config,
  initialEmail,
  registrationSource,
  loginNotice,
}: {
  onLogin: (account: AccountIdentity, password: string) => Promise<void>;
  initialMode?: 'login' | 'register';
  config: DockConfig | null;
  initialEmail?: string;
  registrationSource?: () => Promise<AccountSetup>;
  loginNotice?: ReactNode;
}) {
  const access = useAccountAccess({
    onLogin,
    initialMode,
    config,
    initialEmail,
    registrationSource,
  });
  const { mode, busy } = access;
  const hasCode = needsEmailCode(mode);
  const hasPassword = needsAccountPassword(mode);
  return (
    <div className="account-access">
      <h2 ref={access.heading} tabIndex={-1}>
        {accessTitles[mode]}
      </h2>
      <AccessIntro mode={mode} config={config} email={access.email} loginNotice={loginNotice} />
      <Feedback error={access.error} message={access.message} />
      <form
        ref={access.form}
        className="access-form"
        onSubmit={(event) => void access.handleSubmit(event)}
      >
        {!hasCode && (
          <TextField
            label="E-mail k účtu"
            type="email"
            required
            maxLength={254}
            autoComplete="username"
            value={access.email}
            onChange={access.setEmail}
          />
        )}
        {hasCode && (
          <TextField
            label="Kód z e-mailu"
            type="text"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{8}"
            minLength={8}
            maxLength={8}
            value={access.code}
            onChange={(value) => access.setCode(value.trim())}
          />
        )}
        {hasPassword && (
          <TextField
            type={access.showPassword ? 'text' : 'password'}
            required
            maxLength={256}
            label={accountPasswordLabel(mode)}
            minLength={14}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={access.password}
            onChange={access.setPassword}
          />
        )}
        {hasPassword && (
          <>
            <CheckField checked={access.showPassword} onChange={access.setShowPassword}>
              Zobrazit heslo
            </CheckField>
            <CheckField checked={access.remember} onChange={access.setRemember}>
              Zůstat přihlášeni na tomto zařízení
            </CheckField>
            <p className="access-note">
              Doklady se pak otevřou bez hesla každému, kdo má přístup k odemčenému zařízení.
            </p>
          </>
        )}
        {mode === 'reset' && (
          <PasswordField
            label="Znovu nové heslo"
            newPassword
            value={access.confirmation}
            onChange={access.setConfirmation}
          />
        )}
        {mode === 'register' && (
          <p className="small">
            Heslem se přihlašujete a zároveň se jím šifrují vaše doklady. Vytvořením účtu přijímáte{' '}
            <a href="/terms" target="_blank" rel="noreferrer">
              podmínky služby
            </a>{' '}
            a berete na vědomí{' '}
            <a href="/privacy" target="_blank" rel="noreferrer">
              informace o zpracování údajů
            </a>
            .
          </p>
        )}
        <button
          type="submit"
          className="button primary large"
          disabled={busy || (mode === 'register' && !config?.registrationOpen)}
        >
          {busy ? 'Odesílám…' : accessActions[mode]}
        </button>
        <div className="account-links">
          {hasCode && (
            <button
              type="button"
              className="text-button"
              disabled={busy || access.resendSeconds > 0}
              onClick={access.handleResendCode}
            >
              {access.resendSeconds > 0
                ? `Poslat kód znovu za ${access.resendSeconds} s`
                : 'Poslat kód znovu'}
            </button>
          )}
          {canSwitchMode(mode, config) && (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => access.changeMode(mode === 'login' ? 'forgot' : 'login')}
            >
              {switchModeLabel(mode)}
            </button>
          )}
          {hasCode && (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => access.changeMode(mode === 'verify' ? 'register' : 'forgot')}
            >
              Použít jinou adresu
            </button>
          )}
          {config?.registrationOpen && mode === 'login' && (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => access.changeMode('register')}
            >
              Vytvořit účet
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

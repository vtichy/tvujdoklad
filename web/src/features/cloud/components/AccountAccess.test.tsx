// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { accountCredential } from '@tvujdoklad/core/account';
import { AccountAccess } from './AccountAccess';

const email = 'owner@example.test';
const password = 'Synthetic account password 2026!';
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it('verifies the email once its code is complete and opens the account without asking for the password again', async () => {
  const onLogin = vi.fn().mockResolvedValue(undefined);
  const requests: { path: string; body: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, options) => {
    const path = String(input);
    if (path === '/api/auth/config')
      return Response.json({ registrationOpen: true, legalVersion: '2026-11-08' });
    const body = JSON.parse(options!.body as string);
    requests.push({ path, body });
    if (path === '/api/auth/register') return Response.json({ verificationRequired: true });
    if (path === '/api/auth/verify-email') return Response.json({ ok: true });
    if (path === '/api/auth/login') return Response.json({ id: 'account', email });
    throw new Error('Unexpected request');
  });
  render(
    <AccountAccess
      config={
        {
          registrationOpen: true,
          legalVersion: '2026-11-08',
        } as import('../../../shared/api/client').DockConfig
      }
      onLogin={onLogin}
    />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Vytvořit účet' }));
  fireEvent.change(screen.getByLabelText('E-mail k účtu'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Heslo k účtu (alespoň 14 znaků)'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Vytvořit účet' }));
  await screen.findByRole('heading', { name: 'Ověřit e-mail' });
  expect(onLogin).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Kód z e-mailu'), { target: { value: '12345678' } });
  await vi.waitFor(() => expect(onLogin).toHaveBeenCalledWith({ id: 'account', email }, password));
  const credential = await accountCredential(email, password);
  expect(requests).toEqual([
    {
      path: '/api/auth/register',
      body: { email, password: credential, acceptedVersion: '2026-11-08' },
    },
    { path: '/api/auth/verify-email', body: { email, code: '12345678' } },
    {
      path: '/api/auth/login',
      body: { email, password: credential, sessionRef: expect.any(String), remember: false },
    },
  ]);
}, 15000);

it('explains an expired code and lets the user request another while keeping the recovery form', async () => {
  const requests: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input);
    if (path === '/api/auth/config') return Response.json({ registrationOpen: false });
    requests.push(path);
    if (path === '/api/auth/reset-password')
      return Response.json({ code: 'INVALID_EMAIL_CODE' }, { status: 400 });
    return Response.json({ ok: true });
  });
  render(
    <AccountAccess
      config={
        {
          registrationOpen: true,
          legalVersion: '2026-11-08',
        } as import('../../../shared/api/client').DockConfig
      }
      onLogin={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Zapomenuté heslo k účtu' }));
  fireEvent.change(screen.getByLabelText('E-mail k účtu'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: 'Poslat kód pro obnovu hesla' }));
  await screen.findByRole('heading', { name: 'Nastavit nové heslo k účtu' });
  fireEvent.change(screen.getByLabelText('Kód z e-mailu'), { target: { value: '12345678' } });
  fireEvent.change(screen.getByLabelText('Nové heslo k účtu (alespoň 14 znaků)'), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText('Znovu nové heslo'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit nové heslo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Kód nesouhlasí, nebo už neplatí.');
  expect(screen.getByRole('button', { name: /Poslat kód znovu za/ })).toBeDisabled();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
  const resend = await screen.findByRole('button', { name: 'Poslat kód znovu' }, { timeout: 2000 });
  fireEvent.click(resend);
  await screen.findByText(/Použijte kód z nejnovějšího e-mailu/);
  expect(requests).toEqual([
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/forgot-password',
  ]);
}, 15000);

it('resumes verification after reload without persisting the password and requests the same password after verification', async () => {
  sessionStorage.setItem(
    'tvujdoklad.account-access',
    JSON.stringify({ email, mode: 'verify', resendAt: Date.now() + 60000 }),
  );
  const onLogin = vi.fn();
  const paths: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    paths.push(String(input));
    if (String(input).endsWith('/config')) return Response.json({ registrationOpen: true });
    if (String(input).endsWith('/verify-email')) return Response.json({ ok: true });
    return Response.json({ id: 'account', email });
  });
  render(
    <AccountAccess
      config={
        {
          registrationOpen: true,
          legalVersion: '2026-11-08',
        } as import('../../../shared/api/client').DockConfig
      }
      onLogin={onLogin}
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent(email);
  fireEvent.change(screen.getByLabelText('Kód z e-mailu'), { target: { value: '12345678' } });
  await screen.findByText('E-mail je ověřený. Pokračujte zadáním hesla k účtu.');
  expect(paths).not.toContain('/api/auth/login');
  fireEvent.change(screen.getByLabelText('Heslo k účtu'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Přihlásit se' }));
  await vi.waitFor(() => expect(onLogin).toHaveBeenCalledWith({ id: 'account', email }, password));
}, 15000);

it('signs a new account in at once where the installation sends no e-mail', async () => {
  const onLogin = vi.fn();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input);
    if (path === '/api/auth/register') return Response.json({ verificationRequired: false });
    return Response.json({ id: 'account', email });
  });
  render(
    <AccountAccess
      config={
        {
          registrationOpen: true,
          emailEnabled: false,
          selfHosted: true,
        } as import('../../../shared/api/client').DockConfig
      }
      initialMode="register"
      onLogin={onLogin}
    />,
  );
  fireEvent.change(screen.getByLabelText('E-mail k účtu'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Heslo k účtu (alespoň 14 znaků)'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Vytvořit účet' }));
  await vi.waitFor(() => expect(onLogin).toHaveBeenCalledWith({ id: 'account', email }, password));
});

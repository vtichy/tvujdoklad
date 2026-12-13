import { expect } from '@playwright/test';
import {
  test,
  archive,
  password,
  account,
  button,
  lockedEvidence,
  mockCloud,
  keyboardFocus,
} from './fixtures';
import { openIssuedList, openMenu } from '../navigation';

// Freeze the clock without stopping timers or crypto. Fonts are bundled with the app.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-15T12:00:00Z'));
});

test('local unlock, wrong password, recovery and import return preserve saved evidence', async ({
  page,
}) => {
  const source = await archive();
  await mockCloud(page, source);
  await lockedEvidence(page, source.bytes);
  await expect(
    page.getByRole('heading', { name: 'Odemknout evidenci', exact: true }),
  ).toBeVisible();
  await keyboardFocus(page, page.getByLabel('Heslo k evidenci', { exact: true }));
  await expect(button(page, 'Odemknout')).toBeFocused();
  await page.getByLabel('Heslo k evidenci', { exact: true }).fill('Wrong synthetic password');
  await button(page, 'Odemknout').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Odemknout evidenci', exact: true }),
  ).toBeVisible();
  await button(page, 'Zapomenuté heslo k evidenci').click();
  await expect(page.getByLabel('Obnovovací klíč', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Odemknout evidenci', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Obnovovací klíč', { exact: true }).fill(source.recovery);
  await button(page, 'Odemknout').click();
  await openIssuedList(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Odemknout evidenci' })).toBeVisible();
  await page.getByLabel('Heslo k evidenci', { exact: true }).fill(password);
  await button(page, 'Odemknout').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  await button(page, 'Zálohovat').click();
  await button(page, 'Načíst zálohu').click();
  await expect(page.getByRole('heading', { name: 'Načíst zálohu', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Načíst zálohu', exact: true })).toBeVisible();
  await button(page, 'Zpět do evidence').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  await page.reload();
  await page.getByLabel('Heslo k evidenci', { exact: true }).fill(password);
  await button(page, 'Odemknout').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  await button(page, 'Zálohovat').click();
  await button(page, 'Načíst zálohu').click();
  await page.getByLabel('Šifrovaná záloha .vault').setInputFiles({
    name: 'synthetic.vault',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(source.bytes),
  });
  await button(page, 'Zapomenuté heslo k archivu').click();
  await expect(page.getByLabel('Obnovovací klíč', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Načíst zálohu', exact: true })).toBeVisible();
  await page.getByLabel('Obnovovací klíč', { exact: true }).fill(source.recovery);
  await button(page, 'Načíst zálohu').click();
  await openIssuedList(page);
  await page.reload();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
});

test('account registration and verification, reset and evidence recovery are reachable', async ({
  page,
}) => {
  const source = await archive();
  const state = await mockCloud(page, source);
  await page.goto('/app?cloud');
  await expect(
    page.getByRole('heading', { name: 'Přihlásit se k účtu', exact: true }),
  ).toBeVisible();
  await keyboardFocus(page, page.getByLabel('E-mail k účtu', { exact: true }));
  await expect(page.getByLabel('Heslo k účtu', { exact: true })).toBeFocused();
  await button(page, 'Vytvořit účet').click();
  await expect(page.getByRole('heading', { name: 'Vytvořit účet', exact: true })).toBeVisible();
  await page.getByLabel('E-mail k účtu', { exact: true }).fill(account.email);
  await page.getByLabel('Heslo k účtu (alespoň 14 znaků)', { exact: true }).fill(password);
  await button(page, 'Vytvořit účet').click();
  await expect(page.getByRole('heading', { name: 'Ověřit e-mail', exact: true })).toBeVisible();
  expect(state.registrations).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ověřit e-mail', exact: true })).toBeVisible();
  // A complete code verifies by itself.
  await page.getByLabel('Kód z e-mailu', { exact: true }).fill('12345678');
  await expect(page.getByLabel('Heslo k účtu', { exact: true })).toBeVisible();
  expect(state.verifications).toBe(1);
  await button(page, 'Zapomenuté heslo k účtu').click();
  await expect(
    page.getByRole('heading', { name: 'Zapomenuté heslo k účtu', exact: true }),
  ).toBeVisible();
  await button(page, 'Poslat kód pro obnovu hesla').click();
  await expect(
    page.getByRole('heading', { name: 'Nastavit nové heslo k účtu', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Kód z e-mailu', { exact: true }).fill('12345678');
  await page
    .getByLabel('Nové heslo k účtu (alespoň 14 znaků)', { exact: true })
    .fill('New synthetic password 2026!');
  await page.getByLabel('Znovu nové heslo', { exact: true }).fill('New synthetic password 2026!');
  await button(page, 'Uložit nové heslo').click();
  await expect(page.getByRole('heading', { name: 'Obnovit přístup k dokladům' })).toBeVisible();
  expect(state.resets).toBe(1);
  await expect(
    page.getByRole('heading', { name: 'Obnovit přístup k dokladům', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Obnovovací klíč', { exact: true }).fill(source.recovery);
  await button(page, 'Otevřít doklady').click();
  await expect(page.getByRole('heading', { name: 'Uložte si obnovovací klíč' })).toBeVisible();
  expect(state.writes).toBe(0);
  await page.getByRole('checkbox', { name: 'Klíč mám bezpečně uložený.' }).check();
  await button(page, 'Uložit evidenci a pokračovat').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  expect(state.writes).toBe(1);
  await page.reload();
  await page.getByLabel('Heslo k účtu', { exact: true }).fill('New synthetic password 2026!');
  await button(page, 'Přihlásit se').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
});

test('login opens the account and logout preserves independent dirty local work across reload', async ({
  page,
}) => {
  const remote = await archive();
  const state = await mockCloud(page, remote);
  await page.goto('/app');
  await openIssuedList(page);
  await button(page, 'Vystavit fakturu').click();
  await page.getByLabel('Číslo', { exact: true }).fill('LOCAL-UNFINISHED');
  await button(page, 'Zálohovat').click();
  const backup = page.getByRole('dialog', { name: 'Zálohovat evidenci', exact: true });
  await expect(backup).toBeVisible();
  await button(page, 'Používat cloud').click();
  await page.getByLabel('E-mail k účtu', { exact: true }).fill(account.email);
  await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
  await button(page, 'Přihlásit se').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  await page.reload();
  await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
  await button(page, 'Přihlásit se').click();
  await expect(page.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  expect(state.writes).toBe(0);
  state.subscription = {
    status: 'active',
    verified: true,
    nextPaymentDate: '2026-12-15',
    priceCzk: 71.39,
    plan: 'monthly',
  };
  await openMenu(page);
  await button(page, 'Účet').click();
  await expect(page.getByRole('heading', { name: 'Účet a předplatné', exact: true })).toBeVisible();
  state.subscription.verified = false;
  state.subscription.nextPaymentDate = null;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(
    page.getByText('Automatické obnovení se nepodařilo ověřit. Načtěte stav předplatného znovu.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Účet a předplatné', exact: true })).toBeVisible();
  state.subscription.status = 'canceled';
  state.subscription.verified = true;
  state.paidUntil = '2026-11-01';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText(/Předplatné skončilo/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Účet a předplatné', exact: true })).toBeVisible();
  await button(page, 'Odhlásit se').click();
  await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
  await button(page, 'Pokračovat bez účtu').click();
  await expect(page.getByLabel('Číslo', { exact: true })).toHaveValue('LOCAL-UNFINISHED');
  await page.reload();
  await expect(page.getByLabel('Číslo', { exact: true })).toHaveValue('LOCAL-UNFINISHED');
  expect(state.writes).toBe(0);
});

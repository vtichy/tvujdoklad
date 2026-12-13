import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect } from '@playwright/test';
import {
  test,
  button,
  archive,
  lockedEvidence,
  password as sourcePassword,
  keyboardFocus,
} from './fixtures';
import { paymentRuntime } from '../cloud-payment-runtime';
import { unlockVault } from '../../core/src/crypto';
import { openIssuedList } from '../navigation';

const password = 'Synthetic payment return password 2026!';
test.use({ ignoreHTTPSErrors: true });

for (const failure of ['network', 'delayed'] as const) {
  test(`evidence stays in the browser until the subscription is paid and survives ${failure} activation`, async ({
    page,
  }, info) => {
    const email = `payment-${failure}-${info.project.name}@example.test`;
    const runtime = await paymentRuntime();
    runtime.activationFailure = failure === 'delayed' ? null : failure;
    const storedVaults = () =>
      runtime.app.store.db.prepare('SELECT count(*) AS count FROM vault').get()!.count;
    try {
      await page.goto(runtime.origin + '/app');
      await openIssuedList(page);
      await button(page, 'Vystavit fakturu').click();
      await page.getByLabel('Číslo', { exact: true }).fill('PAYMENT-DIRTY-RETURN');
      await button(page, 'Zálohovat').click();
      await button(page, 'Používat cloud').click();
      await button(page, 'Vytvořit účet').click();
      await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
      await page.getByLabel('Heslo k účtu (alespoň 14 znaků)', { exact: true }).fill(password);
      await button(page, 'Vytvořit účet').click();
      await expect(page.getByLabel('Kód z e-mailu')).toBeVisible();
      await page.getByLabel('Kód z e-mailu').fill(await runtime.app.emailCode(email));

      // The plan comes before the recovery key: nothing leaves the browser unpaid.
      await expect(page.getByRole('heading', { name: 'Vyberte si předplatné' })).toBeVisible();
      const accountId = String(runtime.app.store.db.prepare('SELECT id FROM account').get()!.id);
      expect(storedVaults()).toBe(0);
      expect(runtime.orders).toBe(0);
      if (failure === 'delayed') {
        const consent = page.getByRole('checkbox', { name: /objednávám/ });
        await consent.check();
        await page.getByRole('radio', { name: /Ročně/ }).check();
        await expect(consent).not.toBeChecked();
        await expect(page.locator('.cloud-price strong')).toContainText('603,79 Kč');
        await page.getByRole('radio', { name: /Měsíčně/ }).check();
      }
      await page.getByRole('checkbox', { name: /objednávám/ }).check();
      await button(page, 'Objednat a zaplatit').click();
      await expect(page.getByRole('link', { name: 'Vrátit se do aplikace' })).toBeVisible();
      if (failure !== 'delayed') runtime.paid();
      await page.getByRole('link', { name: 'Vrátit se do aplikace' }).click();
      await expect(page.getByRole('heading', { name: 'Přihlásit se k účtu' })).toBeVisible();
      await expect(page.getByText('Vracíte se z platby.', { exact: false })).toBeVisible();
      await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
      await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
      await button(page, 'Přihlásit se').click();
      if (failure === 'delayed') {
        await expect(button(page, 'Ověřit platbu')).toBeVisible();
        await page.context().setOffline(true);
        await button(page, 'Ověřit platbu').click();
        await expect(page.getByRole('alert')).toBeVisible();
        await page.context().setOffline(false);
        runtime.paid();
        // Returning to the page rechecks the payment without another click.
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      }

      // The payment counts even while the provider refuses to set up its renewal.
      await expect(page.getByRole('heading', { name: 'Uložte si obnovovací klíč' })).toBeVisible();
      expect(storedVaults()).toBe(0);
      await page.getByRole('checkbox', { name: 'Klíč mám bezpečně uložený.' }).check();
      await button(page, 'Uložit evidenci a pokračovat').click();
      await expect(page.locator('#workspace-content')).toBeVisible();
      await expect(page.getByLabel('Číslo', { exact: true })).toHaveValue('PAYMENT-DIRTY-RETURN');
      const revision = runtime.app.store.storedVault(accountId)!.revision;
      expect(revision).not.toBeNull();

      runtime.activationFailure = null;
      expect((await runtime.webhook()).status).toBe(200);
      await page.reload();
      await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
      await button(page, 'Přihlásit se').click();
      // A paid return opens the same evidence. No source or key ceremony returns.
      await expect(page.locator('#workspace-content')).toBeVisible();
      await expect(page.getByLabel('Číslo', { exact: true })).toHaveValue('PAYMENT-DIRTY-RETURN');
      expect(runtime.orders).toBe(1);
      expect(runtime.app.store.storedVault(accountId)!.revision).toBe(revision);
      expect(runtime.app.store.db.prepare('SELECT status FROM subscription').get()!.status).toBe(
        'active',
      );
    } finally {
      await runtime.close();
    }
  });
}

test('paid registration resumes a locked full source inline and logout remains available on errors and recovery', async ({
  page,
  playwright,
  browserName,
}, testInfo) => {
  const runtime = await paymentRuntime();
  const source = await archive(true);
  const email = `locked-source-${testInfo.project.name}@example.test`;
  try {
    await lockedEvidence(page, source.bytes, runtime.origin + '/app');
    await button(page, 'Používat cloud').click();
    await button(page, 'Vytvořit účet').click();
    await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
    await page.getByLabel('Heslo k účtu (alespoň 14 znaků)', { exact: true }).fill(password);
    await button(page, 'Vytvořit účet').click();
    await expect(page.getByLabel('Kód z e-mailu')).toBeVisible();
    await page.getByLabel('Kód z e-mailu').fill(await runtime.app.emailCode(email));
    await expect(page.getByRole('heading', { name: 'Vyberte si předplatné' })).toBeVisible();
    await expect(button(page, 'Odhlásit se')).toBeEnabled();
    const account = runtime.app.store.db.prepare('SELECT id FROM account').get()!;
    runtime.app.store.db
      .prepare('INSERT INTO storage_grant VALUES(?,?,?,?)')
      .run('synthetic', String(account.id), Date.now() + 86_400_000, 'Synthetic operator grant');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const input = page.getByLabel('Heslo k evidenci', { exact: true });
    await expect(input).toBeVisible();
    await keyboardFocus(page, input);
    await expect(button(page, 'Odemknout a pokračovat')).toBeFocused();
    await input.fill('Incorrect synthetic source password');
    await button(page, 'Odemknout a pokračovat').click();
    await expect(page.getByRole('alert')).toBeVisible();
    const setup = runtime.app.store.db.prepare('SELECT * FROM account_setup').get()!;
    expect(setup.source_id).toBe(source.envelope.id);
    expect(runtime.app.store.db.prepare('SELECT count(*) AS count FROM vault').get()!.count).toBe(
      0,
    );
    await expect(button(page, 'Odhlásit se')).toBeEnabled();
    await input.fill(sourcePassword);
    await button(page, 'Odemknout a pokračovat').click();
    await expect(page.getByRole('heading', { name: 'Uložte si obnovovací klíč' })).toBeVisible();
    await expect(button(page, 'Odhlásit se')).toBeEnabled();
    await page.screenshot({ path: testInfo.outputPath('source-recovery.png'), fullPage: true });
    await page.getByRole('checkbox', { name: 'Klíč mám bezpečně uložený.' }).check();
    await button(page, 'Uložit evidenci a pokračovat').click();
    await openIssuedList(page);
    const envelope = runtime.app.store.evidence(String(account.id)).read()!;
    const data = (await unlockVault(envelope, password)).data;
    expect(data.invoices).toHaveLength(177);
    expect(data.contacts).toHaveLength(76);
    expect(runtime.orders).toBe(0);
    expect(runtime.app.store.paidUntil(String(account.id))).toBeNull();
    const profile = await mkdtemp(join(tmpdir(), 'tvujdoklad-fresh-initial-'));
    const fresh = await playwright[browserName].launchPersistentContext(profile, {
      viewport: testInfo.project.use.viewport,
      ignoreHTTPSErrors: true,
      serviceWorkers: 'block',
    });
    try {
      const device = await fresh.newPage();
      await device.goto(runtime.origin + '/app?cloud');
      await device.getByLabel('E-mail k účtu', { exact: true }).fill(email);
      await device.getByLabel('Heslo k účtu', { exact: true }).fill(password);
      await button(device, 'Přihlásit se').click();
      await openIssuedList(device);
      await expect(device.getByRole('button', { name: /Uhrazeno částečně/ }).first()).toBeVisible();
      await device.screenshot({
        path: testInfo.outputPath('fresh-device.png'),
        fullPage: true,
      });
    } finally {
      await fresh.close();
      await rm(profile, { recursive: true, force: true });
    }

    await page.reload();
    await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
    await button(page, 'Přihlásit se').click();
    await openIssuedList(page);
    runtime.app.store.db.prepare('UPDATE session SET expires=0').run();
    await page.evaluate(() => window.dispatchEvent(new Event('dock:cloud')));
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
    await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
    await button(page, 'Přihlásit se').click();
    await openIssuedList(page);
    await page.evaluate(() => window.dispatchEvent(new Event('dock:cloud')));
    await expect(page.getByRole('heading', { name: 'Účet a předplatné' })).toBeVisible();
    const sessions = runtime.app.store.db.prepare('SELECT count(*) AS count FROM session').get()!
      .count as number;
    await button(page, 'Odhlásit se').click();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('source-signed-out.png'), fullPage: true });
    await expect
      .poll(
        () => runtime.app.store.db.prepare('SELECT count(*) AS count FROM session').get()!.count,
      )
      .toBe(sessions - 1);
    expect((await page.request.get(runtime.origin + '/api/auth/me')).status()).toBe(401);
  } finally {
    await runtime.close();
  }
});

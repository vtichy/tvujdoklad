import { test, archive, button, password } from './fixtures';
import { running, apiClient, accountRemote } from '../../server/test/runtime';
import { accountCredential } from '../../core/src/account';
import { expect, type Page } from '@playwright/test';
import { openIssuedList, openMenu } from '../navigation';

async function cloudAccount() {
  const runtime = await running();
  const client = apiClient(runtime.origin);
  const email = `synthetic-session-${crypto.randomUUID()}@example.test`;
  const credential = await accountCredential(email, password);
  await client.api('auth/register', {
    email,
    password: credential,
    acceptedVersion: runtime.config.legalVersion,
  });
  await client.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
  await client.api('auth/login', { email, password: credential });
  const source = await archive(true);
  const remote = await accountRemote(client);
  for (const [id, blob] of Object.entries(source.envelope.blobs ?? {}))
    await remote.writeBlob(id, blob);
  await remote.write(source.envelope, null, Object.keys(source.envelope.blobs ?? {}));
  return { runtime, email };
}
async function login(page: Page, email: string) {
  await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
  await page.getByLabel('Heslo k účtu', { exact: true }).fill(password);
  await button(page, 'Přihlásit se').click();
  await expect(page.locator('#workspace-content')).toBeVisible();
}
async function signout(page: Page) {
  await openMenu(page);
  await button(page, 'Odhlásit se').click();
  await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
}

test('billing outage permits existing read; owner discards an unsaved offline draft before logout and revokes on reconnect', async ({
  page,
  context,
}, info) => {
  const { runtime, email } = await cloudAccount();
  try {
    await context.route('**/api/billing/status', (route) =>
      route.fulfill({ status: 503, json: { code: 'SERVICE_UNAVAILABLE' } }),
    );
    await page.goto(runtime.origin + '/app?cloud');
    await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
    await page.getByLabel('Heslo k účtu', { exact: true }).fill('Wrong synthetic password');
    await button(page, 'Přihlásit se').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await login(page, email);
    await openIssuedList(page);
    await button(page, 'Vystavit fakturu').click();
    await page.getByLabel('Číslo', { exact: true }).fill('PRESERVED-AUTH-DRAFT');
    await page.screenshot({ path: info.outputPath('populated-dirty-editor.png'), fullPage: true });
    await context.route('**/api/auth/logout', (route) => route.abort('internetdisconnected'));
    await context.setOffline(true);
    await openMenu(page);
    await button(page, 'Odhlásit se').click();
    await expect(
      page.getByText('Rozepsané změny se nepodařilo uložit. Když se teď odhlásíte, ztratíte je.'),
    ).toBeVisible();
    await button(page, 'Odhlásit bez uložení').click();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath('signed-out.png'), fullPage: true });
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await page.goto(runtime.origin + '/help');
    await page.goBack();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    const other = await context.newPage();
    await other.goto(runtime.origin + '/app?cloud');
    await expect(other.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await context.unroute('**/api/auth/logout');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect
      .poll(() => page.evaluate(async () => (await fetch('/api/auth/me')).status))
      .toBe(401);
    await login(page, email);
    expect(
      await page
        .locator('input')
        .evaluateAll((inputs) => inputs.some((input) => input.value === 'PRESERVED-AUTH-DRAFT')),
    ).toBe(false);
    await other.close();
  } finally {
    await runtime.close();
  }
});

test('real browser cookie survives a delayed A1 logout response and another tab closing A1 after A2 login', async ({
  page,
  context,
}, info) => {
  const { runtime, email } = await cloudAccount();
  let release = () => {};
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email);
    const a1 = await page.evaluate(
      async () => (await (await fetch('/api/auth/me')).json()).sessionRef,
    );
    const oldTab = await context.newPage();
    await oldTab.goto(runtime.origin + '/app?cloud');
    await expect(oldTab.getByLabel('Heslo k účtu', { exact: true })).toBeVisible();
    let received!: () => void;
    const arrived = new Promise<void>((resolve) => {
      received = resolve;
    });
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/auth/logout', async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      expect(response.headers()['set-cookie']).toBeUndefined();
      received();
      await pending;
      await route.fulfill({ response });
    });
    await signout(page);
    await arrived;
    await login(page, email);
    const a2 = await page.evaluate(
      async () => (await (await fetch('/api/auth/me')).json()).sessionRef,
    );
    expect(a2).not.toBe(a1);
    release();
    await expect
      .poll(() =>
        page.evaluate(async () => (await (await fetch('/api/auth/me')).json()).sessionRef),
      )
      .toBe(a2);
    // The old tab retains the A1 metadata it obtained while locked. It must not
    // revoke the new cookie, or close the A2 UI through its storage notification.
    await oldTab.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(oldTab.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(async () => (await (await fetch('/api/auth/me')).json()).sessionRef),
      )
      .toBe(a2);
    await openIssuedList(page);
    expect(await page.evaluate(() => localStorage.getItem('tvujdoklad.account-logout'))).toBeNull();
    await page.reload();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toHaveValue(email);
    expect(
      await page.evaluate(async () => (await (await fetch('/api/auth/me')).json()).sessionRef),
    ).toBe(a2);
    await page.screenshot({ path: info.outputPath('a2-after-late-logout.png'), fullPage: true });
    await oldTab.close();
  } finally {
    release();
    await runtime.close();
  }
});

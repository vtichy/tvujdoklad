import { expect, type BrowserContext, type Page } from '@playwright/test';
import { test, archive, button, password } from './fixtures';
import { running, apiClient, accountRemote } from '../../server/test/runtime';
import demo from '../../web/public/demo-ledger.json' with { type: 'json' };
import { accountCredential } from '../../core/src/account';
import { openIssuedList, openMenu } from '../navigation';

test.use({ serviceWorkers: 'allow' });

async function cloud() {
  const runtime = await running();
  const client = apiClient(runtime.origin);
  const email = `server-only-${crypto.randomUUID()}@example.test`;
  const credential = await accountCredential(email, password);
  await client.api('auth/register', {
    email,
    password: credential,
    acceptedVersion: runtime.config.legalVersion,
  });
  await client.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
  const identity = await (await client.api('auth/login', { email, password: credential })).json();
  const source = await archive(true);
  const remote = await accountRemote(client);
  await remote.write(source.envelope, null, []);
  return { runtime, email, identity, remote };
}
const staySignedIn = 'Zůstat přihlášeni na tomto zařízení';
async function login(page: Page, email: string, { remember = false, secret = password } = {}) {
  await page.getByLabel('E-mail k účtu', { exact: true }).fill(email);
  await page.getByLabel('Heslo k účtu', { exact: true }).fill(secret);
  await page.getByLabel(staySignedIn, { exact: true }).setChecked(remember);
  await button(page, 'Přihlásit se').click();
  await expect(page.locator('#workspace-content')).toBeVisible();
}
async function storageAudit(page: Page) {
  return page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const digest = async (bytes: ArrayBuffer) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
    const summarize = async (value: unknown): Promise<unknown> => {
      if (value instanceof Blob) return { blob: await digest(await value.arrayBuffer()) };
      if (value instanceof ArrayBuffer) return { bytes: await digest(value) };
      if (value instanceof CryptoKey)
        return {
          type: 'CryptoKey',
          extractable: value.extractable,
          fingerprint: await digest(
            await crypto.subtle.encrypt(
              { name: 'AES-GCM', iv: new Uint8Array(12) },
              value,
              new TextEncoder().encode('Synthetic local storage audit'),
            ),
          ),
        };
      if (Array.isArray(value)) return Promise.all(value.map(summarize));
      if (value && typeof value === 'object')
        return Object.fromEntries(
          await Promise.all(
            Object.entries(value).map(async ([key, item]) => [key, await summarize(item)]),
          ),
        );
      return value;
    };
    const databases: Record<string, unknown> = {};
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const stores: Record<string, unknown> = {};
      for (const storeName of db.objectStoreNames) {
        const entries = await new Promise<[IDBValidKey[], unknown[]]>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const keys = store.getAllKeys();
          const values = store.getAll();
          tx.oncomplete = () => resolve([keys.result, values.result]);
          tx.onerror = () => reject(tx.error);
        });
        stores[storeName] = await Promise.all(
          entries[1].map(async (value, index) => [entries[0][index], await summarize(value)]),
        );
      }
      databases[name] = stores;
      db.close();
    }
    const cached: string[] = [];
    for (const name of await caches.keys())
      for (const request of await (await caches.open(name)).keys()) cached.push(request.url);
    return { databases, local: { ...localStorage }, session: { ...sessionStorage }, cached };
  });
}
function zeroAccountBytes(audit: Awaited<ReturnType<typeof storageAudit>>) {
  expect(audit.cached.length).toBeGreaterThan(0);
  expect(audit.cached.some((url) => new URL(url).pathname.startsWith('/api/'))).toBe(false);
  expect(JSON.stringify([audit.local, audit.session])).not.toContain('SERVER-ONLY-UNSAVED-DRAFT');
  expect(JSON.stringify([audit.local, audit.session])).not.toContain(password);
}

test('cloud saves and drafts remain server-only across fresh profile, logout, reload, back and explicit local entry', async ({
  page,
  browser,
}, info) => {
  const { runtime, email, identity } = await cloud();
  let fresh;
  try {
    await page.goto(runtime.origin + '/app');
    await openIssuedList(page);
    const independent = await storageAudit(page);
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email);
    expect(runtime.store.evidence(identity.id).read()).not.toBeNull();
    const invoice = demo.invoices.find((item) => item.kind === 'issued')!;
    await page.getByRole('button', { name: new RegExp('^' + invoice.number + ' ') }).click();
    await page.getByLabel('Popis', { exact: true }).fill('Confirmed server invoice edit');
    await button(page, 'Uložit').click();
    await expect(button(page, 'Uložit')).toBeDisabled();
    zeroAccountBytes(await storageAudit(page));
    expect((await storageAudit(page)).databases).toEqual(independent.databases);
    await button(page, 'Vydané faktury').click();
    await openIssuedList(page);
    await button(page, 'Vystavit fakturu').click();
    await page.getByLabel('Číslo', { exact: true }).fill('SERVER-ONLY-UNSAVED-DRAFT');
    await expect
      .poll(() => runtime.store.evidence(identity.id).blob('editor-state:cloud'))
      .not.toBeNull();
    zeroAccountBytes(await storageAudit(page));
    expect((await storageAudit(page)).databases).toEqual(independent.databases);
    fresh = await browser.newContext({ viewport: info.project.use.viewport });
    const phone = await fresh.newPage();
    await phone.goto(runtime.origin + '/app?cloud');
    await login(phone, email);
    await expect(phone.getByLabel('Číslo', { exact: true })).toHaveValue(
      'SERVER-ONLY-UNSAVED-DRAFT',
    );
    zeroAccountBytes(await storageAudit(phone));
    await phone.goto(runtime.origin + '/help');
    await phone.goBack();
    await expect(phone.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await login(phone, email);
    await phone.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(phone.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await expect(phone.locator('#workspace-content')).toHaveCount(0);
    // The cloud backup surface has exactly one data action, using confirmed server data.
    await button(page, 'Zálohovat').click();
    const dialog = page.getByRole('dialog', { name: 'Zálohovat evidenci', exact: true });
    await expect(dialog.getByRole('heading', { name: 'Stáhnout zálohu' })).toBeVisible();
    await expect(
      dialog.getByText('Evidence se ukládá do vašeho účtu.', { exact: false }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Zavřít', exact: true }).click();
    await openMenu(page);
    await button(page, 'Odhlásit se').click();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await page.goto(runtime.origin + '/help');
    await page.goBack();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    zeroAccountBytes(await storageAudit(page));
    expect((await storageAudit(page)).databases).toEqual(independent.databases);
    await button(page, 'Pokračovat bez účtu').click();
    await openIssuedList(page);
    expect(
      await page
        .locator('input')
        .evaluateAll((inputs) =>
          inputs.some((input) => input.value === 'SERVER-ONLY-UNSAVED-DRAFT'),
        ),
    ).toBe(false);
    expect((await storageAudit(page)).databases).toEqual(independent.databases);
    await page.reload();
    await openIssuedList(page);
    const final = await storageAudit(page);
    await info.attach('storage-audit', {
      body: JSON.stringify({ before: independent, final }, null, 2),
      contentType: 'application/json',
    });
  } finally {
    await fresh?.close();
    await runtime.close();
  }
});

test('forced expiry hides the unsaved form and restores its RAM values only after explicit same-account access', async ({
  page,
}, info) => {
  const { runtime, email, identity } = await cloud();
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email);
    await openIssuedList(page);
    await button(page, 'Vystavit fakturu').click();
    runtime.store.db.prepare('DELETE FROM session WHERE account_id=?').run(identity.id);
    await page.getByLabel('Číslo', { exact: true }).fill('RAM-ONLY-EXPIRED');
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await expect(page.locator('#workspace-content')).toHaveCount(0);
    expect(JSON.stringify(await storageAudit(page))).not.toContain('RAM-ONLY-EXPIRED');
    expect(runtime.store.evidence(identity.id).blob('editor-state:cloud')).toBeNull();
    await page.screenshot({ path: info.outputPath('expired-auth-gate.png'), fullPage: true });
    await login(page, email);
    await expect(page.getByLabel('Číslo', { exact: true })).toHaveValue('RAM-ONLY-EXPIRED');
  } finally {
    await runtime.close();
  }
});

test('expired account exports confirmed server evidence without a paid editor write', async ({
  page,
}) => {
  const { runtime, email } = await cloud();
  runtime.config.selfHosted = false;
  let writes = 0;
  await page.route('**/api/storage/vault', async (route) => {
    if (route.request().method() === 'PUT') writes++;
    await route.continue();
  });
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email);
    await openIssuedList(page);
    await button(page, 'Vystavit fakturu').click();
    await page.getByLabel('Číslo', { exact: true }).fill('EXCLUDED-EXPIRED-DRAFT');
    await expect(page.getByText('Uložení selhalo', { exact: true })).toBeVisible();
    await button(page, 'Zálohovat').click();
    await button(page, 'Stáhnout zálohu').click();
    await expect(page.getByRole('heading', { name: 'Zahrnout rozepsané změny?' })).toBeVisible();
    const download = page.waitForEvent('download');
    await button(page, 'Stáhnout bez rozepsaných změn').click();
    const file = await download;
    const { readFile } = await import('node:fs/promises');
    const { ArchiveStorage } = await import('../../core/src/archive');
    const { VaultSession } = await import('../../core/src/vault');
    const storage = new ArchiveStorage(new Uint8Array(await readFile((await file.path())!)));
    const reader = new VaultSession(storage);
    try {
      await reader.unlock(password);
      const data = await reader.read();
      expect(data.invoices).toHaveLength(177);
      expect(data.invoices.some((item) => item.number === 'EXCLUDED-EXPIRED-DRAFT')).toBe(false);
    } finally {
      reader.lock();
      storage.dispose();
    }
    expect(writes).toBe(0);
  } finally {
    await runtime.close();
  }
});

test('logout in another tab hides the open cloud editor and retains no durable draft fallback', async ({
  page,
  context,
}) => {
  const { runtime, email } = await cloud();
  const other = await context.newPage();
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email);
    await openIssuedList(page);
    await button(page, 'Vystavit fakturu').click();
    await page.getByLabel('Číslo', { exact: true }).fill('CROSS-TAB-HIDDEN-DRAFT');
    await other.goto(runtime.origin + '/app?cloud');
    await expect(button(other, 'Odhlásit se')).toBeVisible();
    await button(other, 'Odhlásit se').click();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await expect(page.locator('#workspace-content')).toHaveCount(0);
    expect(JSON.stringify(await storageAudit(page))).not.toContain('CROSS-TAB-HIDDEN-DRAFT');
    await login(page, email);
    await expect(page.getByLabel('Číslo', { exact: true })).toHaveValue('CROSS-TAB-HIDDEN-DRAFT');
  } finally {
    await other.close();
    await runtime.close();
  }
});

async function reopen(context: BrowserContext, page: Page, origin: string) {
  await page.close();
  const next = await context.newPage();
  await next.goto(origin + '/app');
  return next;
}
async function keptKeys(page: Page) {
  const { databases } = await storageAudit(page);
  return JSON.stringify(databases).split('account-credential').length - 1;
}

test('a device that stays signed in reopens the account without a password and stores only the wrapped key', async ({
  page,
  context,
}, info) => {
  const { runtime, email, identity } = await cloud();
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await expect(page.getByLabel(staySignedIn, { exact: true })).not.toBeChecked();
    await page.screenshot({ path: info.outputPath('stay-signed-in.png'), fullPage: true });
    await login(page, email, { remember: true });
    await openIssuedList(page);
    await button(page, 'Vystavit fakturu').click();
    await page.getByLabel('Číslo', { exact: true }).fill('REMEMBERED-DRAFT');
    await expect
      .poll(() => runtime.store.evidence(identity.id).blob('editor-state:cloud'))
      .not.toBeNull();

    const reopened = await reopen(context, page, runtime.origin);
    await expect(reopened.locator('#workspace-content')).toBeVisible();
    await expect(reopened.getByLabel('Číslo', { exact: true })).toHaveValue('REMEMBERED-DRAFT');
    const audit = await storageAudit(reopened);
    zeroAccountBytes(audit);
    expect(await keptKeys(reopened)).toBe(1);
    const stored = JSON.stringify(audit);
    expect(stored).not.toContain(password);
    expect(stored).not.toContain('REMEMBERED-DRAFT');
    expect(stored).not.toContain('"extractable":true');

    await reopened.goto(runtime.origin + '/help');
    await reopened.goBack();
    await expect(reopened.locator('#workspace-content')).toBeVisible();
    const restarted = reopened.waitForEvent('load');
    await reopened.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await restarted;
    await expect(reopened.locator('#workspace-content')).toBeVisible();
    await expect(reopened.getByLabel('Heslo k účtu', { exact: true })).toHaveCount(0);
  } finally {
    await runtime.close();
  }
});

test('signing out removes the kept key and the next ordinary login keeps none', async ({
  page,
  context,
}) => {
  const { runtime, email } = await cloud();
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email, { remember: true });
    expect(await keptKeys(page)).toBe(1);
    await openMenu(page);
    await button(page, 'Odhlásit se').click();
    await expect(page.getByLabel('E-mail k účtu', { exact: true })).toBeVisible();
    await expect.poll(() => keptKeys(page)).toBe(0);
    await page.reload();
    await login(page, email);
    const reopened = await reopen(context, page, runtime.origin);
    await expect(reopened.getByLabel('Heslo k účtu', { exact: true })).toBeVisible();
    expect(await keptKeys(reopened)).toBe(0);
  } finally {
    await runtime.close();
  }
});

test('an expired session asks for the password and removes the kept key', async ({
  page,
  context,
}) => {
  const { runtime, email, identity } = await cloud();
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email, { remember: true });
    runtime.store.db.prepare('UPDATE session SET expires=0 WHERE account_id=?').run(identity.id);
    const rejected = await reopen(context, page, runtime.origin);
    await expect(rejected.getByLabel('Heslo k účtu', { exact: true })).toBeVisible();
    await expect.poll(() => keptKeys(rejected)).toBe(0);

    await login(rejected, email, { remember: true });
    expect(await keptKeys(rejected)).toBe(1);
    await context.clearCookies();
    const cookieless = await reopen(context, rejected, runtime.origin);
    await openIssuedList(cookieless);
    expect(await keptKeys(cookieless)).toBe(0);
  } finally {
    await runtime.close();
  }
});

test('a password changed on another device ends the kept access', async ({
  page,
  context,
  browser,
}) => {
  const { runtime, email } = await cloud();
  const changed = 'Synthetic replacement password 2026!';
  const elsewhere = await browser.newContext();
  try {
    await page.goto(runtime.origin + '/app?cloud');
    await login(page, email, { remember: true });
    const other = await elsewhere.newPage();
    await other.goto(runtime.origin + '/app?cloud');
    await login(other, email);
    await openMenu(other);
    await button(other, 'Účet').click();
    await other.getByText('Změnit heslo k účtu', { exact: true }).first().click();
    await other.getByLabel('Současné heslo k účtu', { exact: true }).fill(password);
    await other.getByLabel('Nové heslo k účtu', { exact: true }).fill(changed);
    await other.getByLabel('Znovu nové heslo', { exact: true }).fill(changed);
    await button(other, 'Změnit heslo k účtu').click();
    await expect(other.getByText('Heslo k účtu je změněné.', { exact: false })).toBeVisible();

    const reopened = await reopen(context, page, runtime.origin);
    await expect(reopened.getByLabel('Heslo k účtu', { exact: true })).toBeVisible();
    await expect.poll(() => keptKeys(reopened)).toBe(0);
    await login(reopened, email, { remember: true, secret: changed });
    const again = await reopen(context, reopened, runtime.origin);
    await expect(again.locator('#workspace-content')).toBeVisible();
  } finally {
    await elsewhere.close();
    await runtime.close();
  }
});

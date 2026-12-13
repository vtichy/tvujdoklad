import { test as base, expect, type Page, type Locator } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArchiveStorage } from '../../core/src/archive';
import { VaultSession } from '../../core/src/vault';
import { emptyLedger } from '../../core/src/model';
import type { CloudStatus } from '../../web/src/shared/api/client';
import type { LedgerInvoice } from '../../core/src/types';
import fixture from '../../web/src/test-fixtures/pdf-invoice.json' with { type: 'json' };
import demoLedger from '../../web/public/demo-ledger.json' with { type: 'json' };
import { openIssuedList } from '../navigation';

// WebKit's private contexts cannot persist IndexedDB Blobs on Linux. A unique,
// disposable normal profile exercises real archive/device-key storage instead.
export const test = base.extend({
  context: async (
    { context, browserName, playwright, ignoreHTTPSErrors, serviceWorkers },
    use,
    testInfo,
  ) => {
    if (browserName !== 'webkit') return use(context);
    const profile = await mkdtemp(join(tmpdir(), 'tvujdoklad-access-'));
    const {
      viewport,
      deviceScaleFactor,
      isMobile,
      hasTouch,
      userAgent,
      baseURL,
      locale,
      timezoneId,
      colorScheme,
      reducedMotion,
    } = testInfo.project.use;
    try {
      const persistent = await playwright.webkit.launchPersistentContext(profile, {
        viewport,
        deviceScaleFactor,
        isMobile,
        hasTouch,
        userAgent,
        baseURL,
        locale,
        timezoneId,
        colorScheme,
        reducedMotion,
        serviceWorkers,
        ignoreHTTPSErrors,
      });
      try {
        await use(persistent);
      } finally {
        await persistent.close();
      }
    } finally {
      await rm(profile, { recursive: true, force: true });
    }
  },
});

export const password = 'Synthetic archive password 2026!';
export const account = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'owner@example.test',
  sessionRef: 'synthetic-session-reference',
};
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export async function archive(populated = false) {
  const storage = new ArchiveStorage();
  const session = new VaultSession(storage);
  const ledger = emptyLedger();
  if (populated) Object.assign(ledger, demoLedger);
  else {
    ledger.invoices = [fixture.invoice as LedgerInvoice];
    ledger.contacts = [fixture.contact];
  }
  const recovery = await session.create(password, ledger);
  const bytes = await session.export();
  const envelope = await session.archive();
  session.lock();
  storage.dispose();
  return { bytes, envelope, recovery };
}

// Seed only this isolated test context with a real core-created encrypted archive.
// No Vite /src imports: these tests exercise the production bundle.
export async function lockedEvidence(page: Page, bytes: Uint8Array, url = '/app') {
  await page.goto(url);
  await openIssuedList(page);
  await page.evaluate(async (data) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('tvujdoklad-sqlite', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      store.clear();
      const bytes = new Uint8Array(data);
      const size = 256 * 1024;
      for (let start = 0; start < bytes.length; start += size)
        store.put(new Blob([bytes.slice(start, start + size)]), start / size);
      store.put(bytes.length, 'active');
      store.put('synthetic-access-fixture', 'version');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, Array.from(bytes));
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Odemknout evidenci', exact: true }),
  ).toBeVisible();
}

export async function mockCloud(page: Page, remote: Awaited<ReturnType<typeof archive>>) {
  const state = {
    signedIn: false,
    editor: null as unknown,
    writes: 0,
    resets: 0,
    registrations: 0,
    verifications: 0,
    paidUntil: '2099-01-01',
    subscription: null as CloudStatus['subscription'],
  };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown, status = 200) => route.fulfill({ json: value, status });
    if (path === '/api/auth/config')
      return json({
        registrationOpen: true,
        billingEnabled: true,
        legalVersion: 'synthetic',
        syncPriceCzk: 59,
        monthlyTotalCzk: 71.39,
        annualPriceCzk: 499,
        annualTotalCzk: 603.79,
      });
    if (path === '/api/auth/me')
      return state.signedIn ? json(account) : json({ code: 'AUTHENTICATION_REQUIRED' }, 401);
    if (path === '/api/auth/login') {
      state.signedIn = true;
      return route.fulfill({
        json: account,
        headers: {
          'Set-Cookie': `dock_session_ref=${account.sessionRef}; Path=/; SameSite=Lax`,
        },
      });
    }
    if (path === '/api/auth/logout') {
      state.signedIn = false;
      return json({ ok: true });
    }
    if (path === '/api/auth/register') {
      state.registrations++;
      return json({ verificationRequired: true });
    }
    if (path === '/api/auth/verify-email') {
      state.verifications++;
      return json({ ok: true });
    }
    if (path === '/api/auth/forgot-password') return json({ ok: true });
    if (path === '/api/auth/reset-password') {
      state.resets++;
      return json({ ok: true });
    }
    if (path === '/api/auth/setup') return json({ setup: null });
    if (path === '/api/billing/status')
      return json({
        storageEnabled: Date.parse(state.paidUntil) > Date.now(),
        paidUntil: state.paidUntil,
        subscription: state.subscription,
      });
    if (path === '/api/storage/vault') {
      if (route.request().method() === 'PUT') {
        state.writes++;
        const body = route.request().postDataJSON();
        expect(body.expected).toBe(remote.envelope.revision);
        state.editor = body.editor ?? state.editor;
        remote.envelope = {
          ...body.envelope,
          records: Object.fromEntries(
            body.recordIds.map((id: string) => [
              id,
              body.envelope.records[id] ?? remote.envelope.records[id],
            ]),
          ),
        };
        return json({ revision: remote.envelope.revision });
      }
      return json({
        envelope: remote.envelope,
        revision: remote.envelope.revision,
        editor: state.editor,
      });
    }
    return json({ code: 'UNEXPECTED_TEST_REQUEST' }, 500);
  });
  return state;
}

export async function keyboardFocus(page: Page, control: Locator) {
  await control.focus();
  await expect(control).toBeFocused();
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toBeVisible();
  expect(await focused.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe(
    'none',
  );
}

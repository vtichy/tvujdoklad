import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import fixture from '../web/src/test-fixtures/pdf-invoice.json' with { type: 'json' };
import demoLedger from '../web/public/demo-ledger.json' with { type: 'json' };
import { openIssuedList, openSection } from './navigation';

test('opens immediately, persists work and protects the first backup', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/app');
  await openIssuedList(page);
  const notice = page.getByRole('region', { name: 'Ukládání evidence' });
  await expect(notice).toContainText('Uloženo jen v tomto prohlížeči');
  await page.screenshot({ path: testInfo.outputPath('new-start.png') });
  await page.evaluate(async ({ invoice, contact }) => {
    // @ts-expect-error Vite resolves browser imports.
    const { vaultSession } = await import('/src/shared/vault/session.ts');
    await vaultSession.mutate((data: { invoices: unknown[]; contacts: unknown[] }) => {
      data.invoices = [invoice];
      data.contacts = [contact];
    });
  }, fixture);
  await page.reload();
  await page.getByRole('button', { name: /E2E-2026-001/ }).click();
  await page.getByRole('button', { name: 'Stáhnout PDF', exact: true }).click();
  const warning = page.getByRole('dialog', { name: 'Faktura obsahuje testovací údaje' });
  await expect(warning.getByRole('button', { name: 'Upravit moje údaje' })).toBeVisible();
  const pdfDownloading = page.waitForEvent('download', { timeout: 10000 });
  await warning.getByRole('button', { name: 'Stáhnout testovací fakturu' }).click();
  await expect(
    page.getByText('PDF je připravené. Pokud se nestáhlo, použijte odkaz pod souhrnem.', {
      exact: true,
    }),
  ).toBeVisible();
  const pdf = await pdfDownloading;
  const pdfPath = testInfo.outputPath('test-invoice.pdf');
  await pdf.saveAs(pdfPath);
  expect(execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' })).toContain(
    'TESTOVACÍ DOKLAD',
  );
  await page.getByRole('button', { name: 'Zálohovat', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Zálohovat evidenci' })
    .screenshot({ path: testInfo.outputPath('backup-choice.png') });
  await page.getByRole('button', { name: 'Stáhnout zálohu', exact: true }).click();
  await page
    .getByLabel('Heslo k archivu (alespoň 14 znaků)', { exact: true })
    .fill('Synthetic archive password 2026!');
  await page
    .getByLabel('Heslo k archivu znovu', { exact: true })
    .fill('Synthetic archive password 2026!');
  await page.getByRole('button', { name: 'Nastavit heslo a pokračovat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stáhnout zálohu' })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('first-backup.png'), fullPage: true });
  await page.getByRole('checkbox', { name: 'Klíč mám bezpečně uložený.' }).check();
  const archiveDownloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Stáhnout zálohu' }).click();
  const archivePath = testInfo.outputPath('synthetic.vault');
  await (await archiveDownloading).saveAs(archivePath);
  const originalArchive = await readFile(archivePath);
  const freshContext = await browser.newContext({
    baseURL: 'http://127.0.0.1:5189',
  });
  const fresh = await freshContext.newPage();
  await fresh.goto('/app');
  await openIssuedList(fresh);
  await openSection(fresh, 'Vaše data');
  await fresh.screenshot({ path: testInfo.outputPath('data-backup-view.png') });
  await fresh.getByRole('button', { name: 'Načíst zálohu' }).click();
  await fresh.getByLabel('Šifrovaná záloha .vault').setInputFiles(archivePath);
  await fresh.getByLabel('Heslo k archivu', { exact: true }).fill('Wrong synthetic password');
  await fresh.getByRole('button', { name: 'Načíst zálohu' }).click();
  await expect(fresh.getByRole('alert')).toBeVisible();
  await fresh
    .getByLabel('Heslo k archivu', { exact: true })
    .fill('Synthetic archive password 2026!');
  await fresh.getByRole('button', { name: 'Načíst zálohu' }).click();
  await expect(fresh.getByRole('dialog', { name: 'Nahradit evidenci v prohlížeči?' })).toHaveCount(
    0,
  );
  await expect(fresh.getByRole('heading', { name: 'Vaše data', exact: true })).toBeVisible();
  await openSection(fresh, 'Vydané faktury');
  await expect(fresh.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  await fresh.reload();
  await expect(fresh.getByRole('button', { name: /E2E-2026-001/ })).toBeVisible();
  await fresh.screenshot({ path: testInfo.outputPath('imported-fresh-browser.png') });
  expect(await readFile(archivePath)).toEqual(originalArchive);
  await freshContext.close();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Ukládání evidence' })).toBeHidden();
  // Populated visual review uses the established synthetic ledger, including long names and partial payments.
  await page.evaluate(async (ledger) => {
    // @ts-expect-error Vite resolves browser imports.
    const { vaultSession } = await import('/src/shared/vault/session.ts');
    await vaultSession.mutate((data: object) => Object.assign(data, ledger));
  }, demoLedger);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Vydané faktury', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('populated-notice.png'), fullPage: true });
  await page.evaluate(() => window.scrollTo(0, 1200));
  await expect(notice).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('scrolled-notice.png') });
});

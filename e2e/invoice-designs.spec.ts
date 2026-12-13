import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fixture from '../web/src/test-fixtures/pdf-invoice.json' with { type: 'json' };
import { invoiceDesigns } from '../web/src/shared/lib/invoiceDesigns';
import { openIssuedList, openSection } from './navigation';

test('selects, saves and exports all invoice designs', async ({ page }, testInfo) => {
  await page.goto('/app');
  await openIssuedList(page);
  // Seed an encrypted ledger; all changes and exports below use the real UI.
  await page.evaluate(
    async (data) => {
      // @ts-expect-error Vite resolves browser module imports.
      const { vaultSession } = await import('/src/shared/vault/session.ts');
      // @ts-expect-error Vite resolves browser module imports.
      const { emptyLedger } = await import('/@fs' + data.root + '/core/src/model.ts');
      const ledger = emptyLedger();
      ledger.profile = data.fixture.profile;
      ledger.contacts = [data.fixture.contact];
      ledger.invoices = [data.fixture.invoice];
      await vaultSession.mutate((data: object) => Object.assign(data, ledger));
    },
    { fixture, root: process.cwd() },
  );
  const reopen = async () => {
    await page.evaluate(() => sessionStorage.removeItem('tvujdoklad.open-session'));
    await page.reload();
  };
  await reopen();
  const navigate = async (label: string) => {
    await openSection(page, label);
  };
  for (const design of invoiceDesigns) {
    await navigate('Profil');
    const picker = page.getByRole('group', { name: 'Vzhled faktur' });
    await picker.getByRole('radio', { name: new RegExp(design.name) }).check();
    await page.getByRole('button', { name: 'Uložit profil', exact: true }).click();
    await expect(page.getByText('Profil byl uložen.', { exact: true })).toBeVisible();
    await reopen();
    await navigate('Profil');
    await expect(page.getByRole('radio', { name: new RegExp(design.name) })).toBeChecked();
    await page.screenshot({ path: testInfo.outputPath(`${design.id}.png`), fullPage: true });
    await navigate('Vydané faktury');
    await page.getByRole('button', { name: /E2E-2026-001/ }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Stáhnout PDF', exact: true }).click();
    const download = await downloading;
    await expect(page.getByRole('button', { name: 'Stáhnout PDF', exact: true })).toBeEnabled();
    const pdfPath = testInfo.outputPath(`${design.id}.pdf`);
    await download.saveAs(pdfPath);
    const text = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
    for (const value of [
      'E2E-2026-001',
      'Konzultace',
      'Administrace',
      'Horizont Servis',
      '20260047',
      '49 988',
    ]) {
      expect(text.replaceAll('\u00a0', ' ')).toContain(value);
    }
    expect(execFileSync('pdfinfo', [pdfPath], { encoding: 'utf8' })).toContain(
      `Vzhled: ${design.name}`,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import demoLedger from '../web/public/demo-ledger.json' with { type: 'json' };
import { openIssuedList, openSection } from './navigation';

async function openDemoLedger(page: Page) {
  await page.goto('/app');
  await openIssuedList(page);
  await page.evaluate(async (ledger) => {
    // @ts-expect-error Vite resolves browser imports.
    const { vaultSession } = await import('/src/shared/vault/session.ts');
    await vaultSession.mutate((data: object) => Object.assign(data, ledger));
  }, demoLedger);
  await page.reload();
  await openIssuedList(page);
}

async function issueEuServiceInvoice(page: Page) {
  await page.getByRole('button', { name: 'Vystavit fakturu', exact: true }).click();
  await page.getByRole('combobox', { name: 'Odběratel' }).fill('Berlin');
  await page
    .getByRole('option', { name: /Berlin Design GmbH/ })
    .first()
    .click();
  await page.getByRole('textbox', { name: 'Popis', exact: true }).fill('UX design, listopad');
  await page.getByRole('combobox', { name: 'Režim DPH' }).selectOption('euService');
  await expect(page.getByRole('combobox', { name: 'Měna' })).toHaveValue('EUR');
  await page.getByRole('combobox', { name: 'Jazyk PDF' }).selectOption('en');
  await page.getByLabel('Popis položky 1').fill('UX design, November 2026');
  await page.getByLabel('Množství položky 1').fill('40');
  await page.getByLabel('Cena položky 1').fill('60');
  await page.getByLabel('Cena položky 1').blur();
  await page
    .getByRole('toolbar', { name: 'Úpravy dokladu' })
    .getByRole('button', { name: 'Uložit', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Stáhnout PDF', exact: true })).toBeVisible();
}

async function storedEuInvoices(page: Page) {
  return page.evaluate(async () => {
    // @ts-expect-error Vite resolves browser imports.
    const { vaultSession } = await import('/src/shared/vault/session.ts');
    const data = await vaultSession.read();
    return data.invoices
      .filter((invoice: { description: string }) => invoice.description === 'UX design, listopad')
      .map((invoice: { language: string; currency: string }) => ({
        language: invoice.language,
        currency: invoice.currency,
      }));
  });
}

test('keeps the English PDF language after saving', async ({ page }, testInfo) => {
  await openDemoLedger(page);

  await issueEuServiceInvoice(page);
  await page.reload();
  await openIssuedList(page);

  expect(await storedEuInvoices(page)).toEqual([{ language: 'en', currency: 'EUR' }]);
  await page
    .getByRole('button', { name: /Berlin Design GmbH/ })
    .first()
    .click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Stáhnout PDF', exact: true }).click();
  const testData = page.getByRole('button', { name: 'Stáhnout testovací fakturu' });
  if (await testData.isVisible({ timeout: 2000 }).catch(() => false)) await testData.click();
  const pdfPath = testInfo.outputPath('eu-invoice.pdf');
  await (await downloading).saveAs(pdfPath);
  expect(execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' })).toContain('Tax Document');
});

test('shows a newly issued invoice at the top of a long list after reload', async ({ page }) => {
  await openDemoLedger(page);

  await issueEuServiceInvoice(page);
  await page.reload();
  await openSection(page, 'Vydané faktury');

  await expect(page.getByRole('button', { name: /Berlin Design GmbH/ })).toBeVisible();
});

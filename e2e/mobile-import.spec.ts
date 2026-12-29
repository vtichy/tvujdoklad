import { test, expect } from '@playwright/test';
import { isdocXml } from '../core/src/isdoc.ts';
import type { AppIssuerProfile, Contact, LedgerInvoice } from '../core/src/types.ts';
import fixture from '../web/src/test-fixtures/pdf-invoice.json' with { type: 'json' };
import demoLedger from '../web/public/demo-ledger.json' with { type: 'json' };
import { openSection } from './navigation';

test('an imported receipt can be edited on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await page.locator('#workspace-content').waitFor();
  await page.evaluate(async (profile) => {
    // @ts-expect-error Vite resolves browser module imports.
    const { vaultSession } = await import('/src/shared/vault/session.ts');
    await vaultSession.mutate((data: object) => Object.assign(data, { profile }));
  }, demoLedger.profile);
  await page.reload();
  await openSection(page, 'Účtenky');
  const isdoc = isdocXml(
    fixture.invoice as LedgerInvoice,
    fixture.contact as Contact,
    fixture.profile.issuer as AppIssuerProfile,
  );
  await page.getByLabel('Doklady k importu').setInputFiles({
    name: 'receipt.isdoc',
    mimeType: 'text/xml',
    buffer: Buffer.from(isdoc),
  });

  const dialog = page.getByRole('dialog', { name: 'Import dokladů' });
  await dialog.getByRole('button', { name: 'Importovat', exact: true }).click();
  await expect(dialog.getByText(/Uloženo: E2E-2026-001/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Zavřít', exact: true }).click();
  await expect(page.locator('#workspace-content')).toBeFocused();

  await page.getByLabel('Poměrný odpočet DPH', { exact: true }).fill('50');
  await page.getByRole('button', { name: 'Uložit', exact: true }).click();
  await expect(page.getByText('Uloženo.', { exact: true })).toBeVisible();
});

import { test, expect } from '@playwright/test';
import demoLedger from '../web/public/demo-ledger.json' with { type: 'json' };
import { openSection } from './navigation';

test('moves between working sections and settings on compact screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await page.locator('#workspace-content').waitFor();
  await page.evaluate(async (ledger) => {
    // @ts-expect-error Vite resolves browser module imports.
    const { vaultSession } = await import('/src/shared/vault/session.ts');
    await vaultSession.mutate((data: object) => Object.assign(data, ledger));
  }, demoLedger);
  await page.reload();

  const menuButton = page.getByRole('button', { name: 'Otevřít menu', exact: true });
  const drawer = page.getByRole('dialog', { name: 'Menu', exact: true });
  const navigation = page.getByRole('navigation', { name: 'Hlavní menu' });
  await openSection(page, 'Vydané faktury');
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Vydané faktury', exact: true })).toBeVisible();
  await openSection(page, 'Profil');
  await expect(page.getByRole('button', { name: 'Uložit profil', exact: true })).toBeVisible();
  await menuButton.click();
  await expect(navigation.getByRole('button', { name: 'Profil', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await navigation.getByRole('button', { name: 'Vaše data', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Vaše data', exact: true })).toBeVisible();
  await menuButton.click();
  await expect(drawer.getByRole('button', { name: 'Nápověda', exact: true })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Nastavení soukromí' })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Zavřít evidenci' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();
  await menuButton.click();
  await drawer.getByRole('button', { name: 'Zavřít menu', exact: true }).click();
  await expect(drawer).toBeHidden();
  await openSection(page, 'Historie změn');
  await expect(page.getByRole('heading', { name: 'Historie změn', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(menuButton).toBeHidden();
  await navigation.getByRole('button', { name: 'Profil', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Uložit profil', exact: true })).toBeVisible();
});

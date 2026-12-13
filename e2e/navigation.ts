import type { Page } from '@playwright/test';

/** Opens the navigation drawer on compact screens; the desktop rail is always visible. */
export async function openMenu(page: Page) {
  await page.locator('#workspace-content').waitFor();
  const menu = page.getByRole('button', { name: 'Otevřít menu', exact: true });
  if (await menu.isVisible()) await menu.click();
}

/** Goes to a workspace section by its navigation label at any viewport width. */
export async function openSection(page: Page, label: string) {
  await openMenu(page);
  await page
    .getByRole('navigation', { name: 'Hlavní menu' })
    .getByRole('button', { name: label, exact: true })
    .click();
}

/** Waits for the workspace and shows the issued invoices list, whichever screen opened first. */
export async function openIssuedList(page: Page) {
  await page.locator('#workspace-content').waitFor();
  const create = page.getByRole('button', { name: 'Vystavit fakturu', exact: true });
  if (!(await create.isVisible())) await openSection(page, 'Vydané faktury');
  await create.waitFor();
}

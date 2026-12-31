import { test, expect, type Page } from '@playwright/test';
import { openIssuedList } from './navigation';

/** Drags one synthetic PDF over the page content, away from the import button. */
async function dragDocument(page: Page, name: string) {
  const dataTransfer = await page.evaluateHandle((name) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['%PDF-synthetic'], name, { type: 'application/pdf' }));
    return transfer;
  }, name);
  const content = page.locator('#workspace-content');
  await content.dispatchEvent('dragover', { dataTransfer });
  return { drop: () => content.dispatchEvent('drop', { dataTransfer }) };
}

test('offers to import a document dropped anywhere on the document page', async ({ page }) => {
  await page.goto('/app');
  await openIssuedList(page);
  const document = await dragDocument(page, 'doklad.pdf');
  await expect(page.getByText('Pusťte soubory k importu')).toBeVisible();

  await document.drop();
  await expect(page.getByText('Pusťte soubory k importu')).toBeHidden();
  const dialog = page.getByRole('dialog', { name: 'Import dokladů' });
  await expect(dialog.getByText('doklad.pdf')).toBeVisible();
});

test('keeps the selected documents when more files are dropped on the open import', async ({
  page,
}) => {
  await page.goto('/app');
  await openIssuedList(page);
  await (await dragDocument(page, 'prvni.pdf')).drop();
  const files = page.getByRole('list', { name: 'Vybrané soubory' });
  await expect(files).toContainText('prvni.pdf');

  const another = await dragDocument(page, 'druhy.pdf');
  await expect(page.getByText('Pusťte soubory k importu')).toBeHidden();
  await another.drop();
  await expect(files).toContainText('prvni.pdf');
  await expect(files).not.toContainText('druhy.pdf');
});

import { test, expect } from '@playwright/test';

test('a reader can download a payment QR code and replace it after editing the amount', async ({
  page,
}) => {
  await page.goto('/navody');
  await page.getByRole('link', { name: 'Faktury a dobropisy' }).click();
  await page.getByRole('link', { name: /QR platba na faktuře/ }).click();
  await page.getByLabel('Číslo účtu včetně kódu banky').fill('19-2000145399/0800');
  const amount = page.getByLabel('Částka v Kč');
  await amount.fill('1 234,56');
  await page.getByLabel('Variabilní symbol').fill('00123');
  const generate = page.getByRole('button', { name: 'Vytvořit QR kód' });
  await generate.click();
  const link = page.getByRole('link', { name: 'Stáhnout QR kód (PNG)' });
  const download = page.waitForEvent('download');
  await link.click();
  expect((await download).suggestedFilename()).toBe('qr-platba.png');
  const first = await link.getAttribute('href');
  await amount.fill('0');
  await expect(link).toBeHidden();
  await generate.click();
  await expect(page.getByRole('alert')).toContainText('Zadejte částku');
  await amount.fill('42');
  await generate.click();
  await expect(link).toBeVisible();
  expect(await link.getAttribute('href')).not.toBe(first);
});

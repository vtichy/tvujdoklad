// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import '@testing-library/jest-dom/vitest';
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { emptyLedger } from '@tvujdoklad/core/model';
import { putContact, putInvoice, postPayment } from '@tvujdoklad/core/ledger';
import type { AppProfile, LedgerInvoiceWritePayload } from '@tvujdoklad/core/types';
import golden from '../../test-fixtures/local-vat-golden.json';
import { emptyIncomeTaxDraft, saveIncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import { ArchiveStorage } from '@tvujdoklad/core/archive';
import { formatMoney } from '../../shared/lib/money';
import { IncomeTaxPanel } from './components/IncomeTaxPanel';
import { vaultSession, activeStorage, VaultSession } from '../../shared/vault/session';
import * as transport from '../../shared/vault/downloads';

const password = 'Synthetic insurance overview password!';
beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => undefined });
  await vaultSession.create(password, emptyLedger());
});
afterEach(() => {
  cleanup();
  vaultSession.lock();
  activeStorage.useBrowser();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function save(year: number, income: number | null) {
  await vaultSession.mutate((data) =>
    saveIncomeTaxDraft(data, {
      ...emptyIncomeTaxDraft(year),
      businessIncome: income,
      expensePercent: 60,
      employment: 600_000,
    }),
  );
}
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function review() {
  fireEvent.click(screen.getByRole('button', { name: 'Pokračovat: odpočty' }));
  const next = await screen.findByRole('button', { name: 'Pokračovat: kontrola a stažení' });
  await waitFor(() => expect(next).toBeEnabled());
  fireEvent.click(next);
  await screen.findByRole('heading', { name: 'Podklady pro OSSZ a zdravotní pojišťovnu' });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Uložit rozpracované' })).toBeEnabled(),
  );
}
it('uses the current wizard figures, including edits, for insurance and retains inputs in an encrypted archive', async () => {
  await save(2026, 1_000_000);
  const download = vi.spyOn(transport, 'downloadText').mockImplementation(() => {});
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard);
  render(<IncomeTaxPanel />);
  await screen.findByLabelText('Rok přiznání');
  fill('Celkové příjmy z podnikání (nepovinné)', '2500000');
  await review();
  expect(screen.getByRole('button', { name: 'Stáhnout podklady' })).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/));
  fireEvent.click(screen.getByRole('button', { name: 'Kopírovat daňový základ' }));
  await screen.findByText('Daňový základ je zkopírovaný do schránky.');
  expect(writeText).toHaveBeenCalledWith('1300000');
  fireEvent.click(screen.getByRole('button', { name: 'Stáhnout podklady' }));
  expect(download).toHaveBeenCalledWith(
    expect.stringContaining('§ 7): 1300000 Kč'),
    'podklady-prehledy-osvc-2026.txt',
    'text/plain;charset=utf-8',
  );
  fill('Vyberte pojišťovnu', '213');
  expect(screen.getByRole('link', { name: 'Otevřít přehled OSVČ u RBP' })).toHaveAttribute(
    'href',
    'https://www.my213.cz/samoplatce/rozcestnik',
  );
  const recovered = new VaultSession(new ArchiveStorage(await vaultSession.export()));
  await recovered.unlock(password);
  expect((await recovered.read()).incomeTaxDrafts[2026].businessIncome).toBe(2_500_000);
  recovered.lock();
});

it.each(['dock:refresh', 'dock:changed'])(
  'refreshes cash receipts in the open wizard and requires confirmation before handoff: %s',
  async (eventName) => {
    const invoiceId = await vaultSession.mutate((data) => {
      data.profile = structuredClone(golden.profile) as AppProfile;
      const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' });
      const invoice = putInvoice(data, {
        ...golden.ledger.invoices.find((item) => item.kind === 'issued')!,
        id: '',
        partnerId: contact.id,
        number: 'CASH-REVIEW',
        currency: 'CZK',
        lines: [
          {
            id: '',
            sortOrder: 0,
            description: 'Service',
            quantity: 1,
            unit: 'ks',
            unitPriceWithoutVat: 10_000,
            vatRatePercent: 21,
            lineTotalWithoutVat: 10_000,
            lineVatAmount: 2100,
            lineTotalWithVat: 12_100,
          },
        ],
      } as LedgerInvoiceWritePayload);
      postPayment(data, { invoiceId: invoice.id, paymentDate: '2026-01-10', amount: 6050 });
      return invoice.id;
    });
    await save(2026, null);
    const download = vi.spyOn(transport, 'downloadText').mockImplementation(() => {});
    render(<IncomeTaxPanel />);
    await screen.findByLabelText('Rok přiznání');
    await review();
    fireEvent.click(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/));
    fireEvent.click(screen.getByRole('button', { name: 'Stáhnout podklady' }));
    expect(download.mock.calls[0][0]).toContain('§ 7): 2000 Kč');
    fireEvent.click(screen.getByRole('button', { name: 'Uložit rozpracované' }));
    await screen.findByText('Rozpracované přiznání je uložené v evidenci.');
    fireEvent.click(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/));
    await act(async () => {
      await vaultSession.mutate((data) =>
        postPayment(data, { invoiceId, paymentDate: '2026-02-10', amount: 6050 }),
      );
      window.dispatchEvent(new Event(eventName));
    });
    expect(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/)).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Stáhnout podklady' })).toBeDisabled();
    await waitFor(() =>
      expect(
        screen.getByRole('region', { name: 'Podklady pro OSSZ a zdravotní pojišťovnu' }),
      ).toHaveTextContent(formatMoney(4000).replace(/\s/g, ' ')),
    );
    await waitFor(() =>
      expect(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/)).toBeEnabled(),
    );
    fireEvent.click(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/));
    fireEvent.click(screen.getByRole('button', { name: 'Stáhnout podklady' }));
    expect(download.mock.calls[1][0]).toContain('§ 7): 4000 Kč');
  },
);

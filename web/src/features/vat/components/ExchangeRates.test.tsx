// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { emptyLedger } from '@tvujdoklad/core/model';
import { LedgerError } from '@tvujdoklad/core/errors';
import { ledgerView, putContact, putInvoice } from '@tvujdoklad/core/ledger';
import type { AppProfile, LedgerInvoiceWritePayload } from '@tvujdoklad/core/types';
import golden from '../../../test-fixtures/local-vat-golden.json';
import { ExchangeRates } from './ExchangeRates';
import { VatPanel } from './VatPanel';
import { VatPeriodControls } from './VatPeriodControls';
import { localMessage } from '../../../shared/api/messages';
import { activeStorage, vaultSession } from '../../../shared/vault/session';

afterEach(() => {
  cleanup();
  vaultSession.lock();
  activeStorage.useBrowser();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('normalizes a manual exchange rate through core and preserves the evidence after invalid input', async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  putInvoice(data, {
    ...golden.ledger.invoices.find((item) => item.kind === 'received')!,
    id: '',
    partnerId: contact.id,
    currency: 'EUR',
    vatRegime: 'euService',
    issueDate: '2026-01-10',
    taxableDate: '2026-01-10',
    receivedDate: '2026-01-10',
  } as LedgerInvoiceWritePayload);
  await vaultSession.create('Synthetic exchange rate password!', data);
  const changed = vi.fn();
  render(<ExchangeRates period={{ year: 2026, type: 'month', month: 1 }} onChange={changed} />);
  fireEvent.click(await screen.findByText('Použité kurzy a ruční úprava'));
  const input = screen.getByRole('spinbutton');
  fireEvent.change(input, { target: { value: '25.1700' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByText('Kurz je uložený.');
  expect((await vaultSession.read()).exchangeRates['EUR:2026-01-10']).toBe('25.17');
  const saved = await vaultSession.read();
  fireEvent.change(input, { target: { value: '-1' } });
  fireEvent.submit(input.closest('form')!);
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Zadejte kladný kurz'));
  expect(await vaultSession.read()).toEqual(saved);
  expect(changed).toHaveBeenCalledOnce();
});

it('keeps the exchange-rate disclosure open and confirmation visible after VAT recalculates', async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('offline'))),
  );
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  data.profile.vatPeriod = 'month';
  const contact = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    dic: 'DE123456789',
    country: 'DE',
  });
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const date = `${year}-${month}-10`;
  putInvoice(data, {
    ...golden.ledger.invoices.find((item) => item.kind === 'received')!,
    id: '',
    partnerId: contact.id,
    currency: 'EUR',
    vatRegime: 'euService',
    reverseChargeVatRatePercent: 21,
    issueDate: date,
    taxableDate: date,
    receivedDate: date,
    lines: [
      {
        id: '',
        sortOrder: 1,
        description: 'Cloud',
        quantity: 1,
        unit: 'ks',
        unitPriceWithoutVat: 100,
        vatRatePercent: 0,
        lineTotalWithoutVat: 100,
        lineVatAmount: 0,
        lineTotalWithVat: 100,
      },
    ],
  } as LedgerInvoiceWritePayload);
  await vaultSession.create('Synthetic panel rate password!', data);
  const snapshot = await vaultSession.read();

  render(
    <VatPanel
      data={ledgerView(snapshot)}
      profile={snapshot.profile}
      profileUnsaved={false}
      profileSaving={false}
      refreshLedger={async () => {}}
      onOpenProfile={() => {}}
      onOpenInvoice={() => {}}
      onMessage={() => {}}
    />,
  );

  await screen.findByText(/K dokladu chybí kurz ČNB/);
  const summary = await screen.findByText('Použité kurzy a ruční úprava');
  const details = summary.closest('details')!;
  fireEvent.click(summary);
  details.open = true;

  const rateInput = screen.getByRole('spinbutton', { name: /EUR/ });
  fireEvent.change(rateInput, { target: { value: '24.4' } });
  fireEvent.submit(rateInput.closest('form')!);

  await screen.findByText('Kurz je uložený.');
  await screen.findByText('Soubory pro finanční úřad');
  expect(details.open).toBe(true);
  expect(screen.getByText('Kurz je uložený.')).toBeInTheDocument();
});

it('lets the user clear and retype the VAT year without prefixing a leading zero', () => {
  const onYearChange = vi.fn();
  render(
    <VatPeriodControls
      vatPeriod="month"
      year={2026}
      period={11}
      loading={false}
      calculationBlocked={false}
      onYearChange={onYearChange}
      onPeriodChange={() => {}}
      onCalculate={() => {}}
    />,
  );
  const yearInput = screen.getByLabelText('Rok přiznání') as HTMLInputElement;
  fireEvent.change(yearInput, { target: { value: '' } });
  expect(yearInput.value).toBe('');
  expect(onYearChange).not.toHaveBeenCalled();

  fireEvent.change(yearInput, { target: { value: '2027' } });
  expect(yearInput.value).toBe('2027');
  expect(onYearChange).toHaveBeenCalledWith(2027);
});

it('includes the advance payment date in the formatted VAT_ADVANCE_PAYMENT message', () => {
  const text = localMessage(new LedgerError('VAT_ADVANCE_PAYMENT', '20260010', '2026-11-01'));
  expect(text).toContain('20260010:');
  expect(text).toContain('01.11.2026');
});

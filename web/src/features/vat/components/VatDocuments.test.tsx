// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  fireEvent,
  getDefaultNormalizer,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { VatIncludedInvoice } from '@tvujdoklad/core/types';
import { formatMoney } from '../../../shared/lib/money';
import { VatDocuments } from './VatDocuments';

// Match Testing Library's whitespace normalization, including Czech grouping spaces.
const moneyText = (...args: Parameters<typeof formatMoney>) =>
  getDefaultNormalizer()(formatMoney(...args));

const purchase: VatIncludedInvoice = {
  invoiceId: 'purchase-37',
  kind: 'received',
  vatMode: 'standard',
  number: 'P-2026-37',
  partnerName: 'Dodavatel s dlouhým obchodním názvem pro kontrolu podkladů',
  partnerDic: 'CZ12345678',
  issueDate: '2026-10-01',
  taxableDate: '2026-10-01',
  receivedDate: '2026-10-02',
  periodDate: '2026-10-02',
  sourceCurrency: 'CZK',
  calculationCurrency: 'CZK',
  vatDeductionRatio: 0.37,
  totalWithoutVat: 10000,
  vatAmount: 2100,
  totalWithVat: 12100,
  euServiceBase: 0,
  nonEuServiceBase: 0,
  outputBase21: 0,
  outputVat21: 0,
  outputBase12: 0,
  outputVat12: 0,
  inputBase21: 3700,
  inputVat21: 777,
  inputBase12: 0,
  inputVat12: 0,
};
afterEach(cleanup);

it('lets the owner compare the full document amount with the deduction and inspect its source dates', () => {
  const onOpen = vi.fn();
  render(<VatDocuments entries={[purchase]} rates={{}} onOpen={onOpen} />);
  const document = screen.getByRole('listitem');
  expect(
    within(document).getByText(moneyText(12100), { selector: '.vat-document-summary dd' }),
  ).toBeVisible();
  expect(
    within(document).getByText(moneyText(777), { selector: '.vat-document-summary dd' }),
  ).toBeVisible();
  fireEvent.click(within(document).getByText('Rozpis DPH a data dokladu'));
  expect(within(document).getByText('Poměrný odpočet: 37 %')).toBeVisible();
  expect(within(document).getByText(`DPH: ${moneyText(777)}`)).toBeVisible();
  expect(within(document).getByText('DIČ partnera: CZ12345678')).toBeVisible();
  expect(within(document).getByText('Přijato')).toBeVisible();
  fireEvent.click(within(document).getByRole('button', { name: purchase.number }));
  expect(onOpen).toHaveBeenCalledWith('purchase-37');
});

it('keeps the foreign original amount and the rate of the original invoice available for an EU correction', () => {
  render(
    <VatDocuments
      entries={[
        {
          ...purchase,
          vatMode: 'euService',
          number: 'DOBROPIS-EU-2026',
          sourceCurrency: 'EUR',
          totalWithoutVat: -100,
          vatAmount: 0,
          totalWithVat: -100,
          outputBase21: -2500,
          outputVat21: -525,
          inputBase21: -925,
          inputVat21: -194.25,
        },
      ]}
      rates={{ 'purchase-37': { rate: '25', date: '2026-09-15', originalNumber: 'EU-2026-001' } }}
      onOpen={vi.fn()}
    />,
  );
  expect(
    screen.getByText(moneyText(-100, 'EUR'), { selector: '.vat-document-summary dd' }),
  ).toBeVisible();
  fireEvent.click(screen.getByText('Rozpis DPH a data dokladu'));
  expect(
    screen.getByText(/1 EUR = 25 Kč · kurz z 15.09.2026 · původní faktura EU-2026-001/),
  ).toBeVisible();
  expect(screen.getByText(`DPH: ${moneyText(-525)}`)).toBeVisible();
});

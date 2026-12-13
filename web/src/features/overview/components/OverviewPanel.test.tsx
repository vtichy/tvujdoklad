// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { emptyLedger } from '@tvujdoklad/core/model';
import { ledgerView, postPayment, putContact, putInvoice } from '@tvujdoklad/core/ledger';
import type { LedgerInvoiceWritePayload } from '@tvujdoklad/core/types';
import golden from '../../../test-fixtures/local-vat-golden.json';
import { OverviewPanel } from './OverviewPanel';
import { formatMoney } from '../../../shared/lib/money';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('updates unpaid totals when refreshed evidence includes a payment', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-11T12:00:00Z'));
  const data = emptyLedger();
  const partner = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  const invoice = putInvoice(data, {
    ...golden.ledger.invoices.find((invoice) => invoice.kind === 'issued'),
    id: '',
    partnerId: partner.id,
    issueDate: '2026-10-10',
    taxableDate: '2026-10-10',
    dueDate: '2026-10-24',
  } as LedgerInvoiceWritePayload);
  const { rerender } = render(<OverviewPanel data={ledgerView(data)} vatPayer />);
  const unpaid = () => within(screen.getByText('Neuhrazeno').parentElement!);
  expect(unpaid().getByText('1 doklad')).toBeVisible();
  expect(unpaid().getByText(formatMoney(invoice.totalWithVat))).toBeVisible();
  postPayment(data, {
    invoiceId: invoice.id,
    amount: invoice.totalWithVat,
    paymentDate: '2026-11-11',
    note: '',
  });
  rerender(<OverviewPanel data={ledgerView(data)} vatPayer />);
  expect(unpaid().getByText('0 dokladů')).toBeVisible();
  expect(unpaid().getByText(formatMoney(0))).toBeVisible();
});

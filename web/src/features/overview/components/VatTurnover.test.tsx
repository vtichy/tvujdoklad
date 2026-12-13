// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { vatTurnover } from '@tvujdoklad/core/vat-turnover';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { emptyInvoice } from '../../../shared/ledger/drafts';
import { VatTurnover } from './VatTurnover';

const today = new Date(2026, 10, 10);
const invoice = (amount: number, overrides: Partial<LedgerInvoice> = {}): LedgerInvoice => ({
  ...emptyInvoice('issued'),
  vatPayer: false,
  issueDate: '2026-03-01',
  taxableDate: '2026-03-01',
  totalWithoutVat: amount,
  totalWithVat: amount,
  ...overrides,
});
afterEach(cleanup);

it('warns before registration and distinguishes reaching a limit from exceeding it by a cent', () => {
  const { rerender } = render(<VatTurnover invoices={[invoice(1_800_000)]} today={today} />);
  expect(screen.getByText('Blížíte se prvnímu limitu')).toBeVisible();
  rerender(<VatTurnover invoices={[invoice(2_000_000)]} today={today} />);
  expect(screen.getByText('Dosaženo přesně · rozhoduje až překročení')).toBeVisible();
  expect(screen.queryByText('Překročen první limit')).not.toBeInTheDocument();
  rerender(<VatTurnover invoices={[invoice(2_000_000.01)]} today={today} />);
  expect(screen.getByText('Překročen první limit')).toBeVisible();
  expect(screen.getByText(/Nečekejte na leden/)).toBeVisible();
  rerender(<VatTurnover invoices={[invoice(2_536_500)]} today={today} />);
  expect(screen.queryByText('Překročen vyšší limit')).not.toBeInTheDocument();
  rerender(<VatTurnover invoices={[invoice(2_536_500.01)]} today={today} />);
  expect(screen.getByText('Překročen vyšší limit')).toBeVisible();
  expect(screen.getByText(/podejte přihlášku znovu/)).toBeVisible();
});

it('counts unpaid issued documents, excludes drafts, purchases and future dates, and flags unconverted amounts', () => {
  const documents = [
    invoice(400_000, { status: 'overdue' }),
    invoice(200_000, { status: 'paid', paymentDate: '2027-01-01' }),
    invoice(900_000, { status: 'draft' }),
    invoice(900_000, { kind: 'received' }),
    invoice(900_000, { issueDate: '2026-12-01' }),
    invoice(900_000, { issueDate: '2025-12-31' }),
    invoice(10_000, { currency: 'EUR' }),
    invoice(10_000, { vatRegime: 'euService' }),
  ];
  expect(vatTurnover(documents, 2026, '2026-11-10')).toEqual({
    amount: 600_000,
    registrationExceededOn: null,
    immediateExceededOn: null,
    excludedCount: 2,
  });
  render(<VatTurnover invoices={documents} today={today} />);
  expect(screen.getByText(/Nezahrnuté doklady: 2/)).toBeVisible();
  // The rules stay in the page behind a closed disclosure.
  expect(screen.getByText(/nájem nemovitostí podle § 9/)).toBeInTheDocument();
});

it('keeps an earlier crossing visible after a credit note reduces the current balance', () => {
  const result = vatTurnover(
    [
      invoice(-400_000, { documentType: 'creditNote', correctionDate: '2026-05-01' }),
      invoice(2_100_000),
    ],
    2026,
    '2026-11-10',
  );
  expect(result.amount).toBe(1_700_000);
  expect(result.registrationExceededOn).toBe('2026-03-01');
});

it('retains the previous year warning after January resets the tracked turnover', () => {
  render(
    <VatTurnover
      invoices={[invoice(2_100_000, { issueDate: '2025-12-31' })]}
      today={new Date(2026, 0, 1)}
    />,
  );
  expect(screen.getByText('Pozor na obrat za rok 2025')).toBeVisible();
  expect(screen.getByText(/Nový rok tuto povinnost neruší/)).toBeVisible();
  expect(screen.getAllByRole('progressbar')[0]).toHaveAttribute('value', '0');
});

it('does not apply the calendar-year rules to the transitional year 2024', () => {
  render(
    <VatTurnover
      invoices={[invoice(3_000_000, { issueDate: '2024-12-31' })]}
      today={new Date(2025, 0, 1)}
    />,
  );
  expect(screen.queryByText('Pozor na obrat za rok 2024')).not.toBeInTheDocument();
});

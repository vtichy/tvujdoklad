import { describe, expect, it } from 'vitest';
import type { AppIssuerProfile, LedgerInvoice } from '@tvujdoklad/core/types';
import fixture from '../../../test-fixtures/pdf-invoice.json';
import { buildCzechPaymentSpayd } from './spayd';

const invoice = fixture.invoice as LedgerInvoice;
const issuer: AppIssuerProfile = fixture.profile.issuer;

describe('Czech QR payment', () => {
  it('carries the account, amount, symbols, payee and message', () => {
    expect(buildCzechPaymentSpayd(invoice, issuer, 49988)).toBe(
      'SPD*1.0*ACC:CZ6508000000192000145399*AM:49988.00*CC:CZK*X-VS:20260047*X-KS:0308' +
        '*RN:TESTOVACI DODAVATEL*MSG:FAKTURA E2E-2026-001',
    );
  });

  it('falls back to the invoice number digits when the variable symbol is empty', () => {
    const payment = buildCzechPaymentSpayd({ ...invoice, variableSymbol: '' }, issuer, 10);
    expect(payment).toContain('*X-VS:22026001*');
  });

  it('is omitted for an invoice in another currency', () => {
    expect(buildCzechPaymentSpayd({ ...invoice, currency: 'EUR' }, issuer, 10)).toBeNull();
  });

  it('pays the printed account when no IBAN was typed', () => {
    const domestic = { ...issuer, accountNumber: '19-2000145399', bankCode: '0800', iban: '' };

    expect(buildCzechPaymentSpayd(invoice, domestic, 10)).toContain(
      '*ACC:CZ6508000000192000145399*',
    );
  });

  it('pays the printed account even when a different IBAN was typed', () => {
    const changed = { ...issuer, accountNumber: '2000145399', bankCode: '0800' };

    expect(buildCzechPaymentSpayd(invoice, changed, 10)).toContain(
      '*ACC:CZ7908000000002000145399*',
    );
  });

  it('is omitted when the issuer has neither a domestic account nor a usable IBAN', () => {
    const none = { ...issuer, accountNumber: '', bankCode: '', iban: 'CZ65' };

    expect(buildCzechPaymentSpayd(invoice, none, 10)).toBeNull();
  });

  it('is omitted when the amount does not fit the QR field', () => {
    expect(buildCzechPaymentSpayd(invoice, issuer, 1_000_000_000)).toBeNull();
  });
});

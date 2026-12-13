import type { AppIssuerProfile, LedgerInvoice } from '@tvujdoklad/core/types';
import { paymentSpayd } from '../../../shared/lib/spayd';
import { issuerDisplayName } from './issuer';

export function buildCzechPaymentSpayd(
  invoice: LedgerInvoice,
  issuer: AppIssuerProfile,
  amountCzk: number,
): string | null {
  if ((invoice.currency ?? 'CZK').trim().toUpperCase() !== 'CZK') return null;
  return paymentSpayd({
    accountNumber: issuer.accountNumber,
    bankCode: issuer.bankCode,
    iban: issuer.iban,
    payee: issuerDisplayName(issuer),
    amountCzk,
    variableSymbol: invoice.variableSymbol,
    invoiceNumber: invoice.number,
    constantSymbol: invoice.constantSymbol,
    specificSymbol: invoice.specificSymbol,
  });
}

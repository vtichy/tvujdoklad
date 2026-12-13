import type { AppIssuerProfile } from '@tvujdoklad/core/types';

export const issuerDisplayName = (issuer: AppIssuerProfile) =>
  [issuer.firstName, issuer.lastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ')
    .trim();

export const bankAccountLine = (issuer: AppIssuerProfile) => {
  const { accountNumber, bankCode } = issuer;
  if (accountNumber && bankCode) return `${accountNumber}/${bankCode}`;
  return '';
};

export const formatIbanSpaced = (iban: string) => {
  const cleaned = iban.replace(/\s/g, '').toUpperCase();
  if (!cleaned) return '';
  return cleaned.replace(/(.{4})/g, '$1 ').trim();
};

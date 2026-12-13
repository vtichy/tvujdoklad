import { dockApi } from './client';

export interface PublishedAccount {
  /** With its prefix, as Czech account numbers are written: 19-2000145399. */
  accountNumber: string;
  bankCode: string;
}

export type IssuerVatStatus =
  /** A VAT payer with the domestic accounts published for the business, possibly none. */
  | { kind: 'payer'; accounts: PublishedAccount[] }
  | { kind: 'nonpayer' }
  /** The VAT registry could not be asked; the owner chooses by hand. */
  | { kind: 'unverified' };

interface VatRegistration {
  vatPayer: boolean;
  accounts: PublishedAccount[];
}

/**
 * Whether the subject ARES found is a VAT payer, from the Financial Administration's VAT
 * registry. ARES lists a DIČ only for a subject registered for VAT, so without one there is
 * nothing to ask. An identified person counts as a nonpayer.
 */
export async function apiLookupIssuerVat(dic: string): Promise<IssuerVatStatus> {
  if (!dic) return { kind: 'nonpayer' };
  try {
    const { vatPayer, accounts } = await dockApi<VatRegistration>(
      `vat-registry?dic=${encodeURIComponent(dic)}`,
    );
    return vatPayer ? { kind: 'payer', accounts } : { kind: 'nonpayer' };
  } catch {
    return { kind: 'unverified' };
  }
}

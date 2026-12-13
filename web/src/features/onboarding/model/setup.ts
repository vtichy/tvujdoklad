import type { AppProfile, LedgerInvoice } from '@tvujdoklad/core/types';
import type { IssuerVatStatus } from '../../../shared/api/vatRegistry';
import { formatCzechZip } from '../../../shared/lib/address';

export type SetupStep = 'details' | 'invoice' | 'done';

/** What the owner still has to do before the first invoice exists. */
export function setupStep(
  profile: Pick<AppProfile, 'identityStatus'>,
  invoices: Array<Pick<LedgerInvoice, 'kind'>>,
): SetupStep {
  if (profile.identityStatus === 'test') return 'details';
  return invoices.some((invoice) => invoice.kind === 'issued') ? 'done' : 'invoice';
}

export interface SetupItem {
  label: string;
  done: boolean;
}

/** The three checklist items; the evidence itself already exists when the block is shown. */
export function setupChecklist(step: SetupStep): SetupItem[] {
  return [
    { label: 'Evidence založena v tomto prohlížeči', done: true },
    { label: 'Fakturační údaje', done: step !== 'details' },
    { label: 'První faktura', done: step === 'done' },
  ];
}

export interface IssuerDraft {
  ico: string;
  firstName: string;
  lastName: string;
  street: string;
  houseNumber: string;
  orientationNumber: string;
  zip: string;
  city: string;
  vatPeriod: AppProfile['vatPeriod'];
  dic: string;
  registerEntry: string;
  accountNumber: string;
  bankCode: string;
}

/** A blank form: the synthetic test identity is never offered as a starting value. */
export const emptyIssuerDraft = (): IssuerDraft => ({
  ico: '',
  firstName: '',
  lastName: '',
  street: '',
  houseNumber: '',
  orientationNumber: '',
  zip: '',
  city: '',
  vatPeriod: null,
  dic: '',
  registerEntry: '',
  accountNumber: '',
  bankCode: '',
});

/** The statement printed for a person the trade register lists. */
export const tradeRegisterEntry = 'Fyzická osoba zapsaná v živnostenském rejstříku.';

export type IssuerProblems = Partial<Record<keyof IssuerDraft, string>>;

const digits = (value: string) => value.replace(/\D/g, '');

/** One specific message per field that prevents saving; an empty object means it can be saved. */
export function issuerProblems(draft: IssuerDraft): IssuerProblems {
  const problems: IssuerProblems = {};
  if (digits(draft.ico).length !== 8) problems.ico = 'IČO musí mít 8 číslic.';
  if (!draft.firstName.trim()) problems.firstName = 'Doplňte jméno.';
  if (!draft.lastName.trim()) problems.lastName = 'Doplňte příjmení.';
  if (!draft.street.trim()) problems.street = 'Doplňte ulici nebo obec.';
  if (!draft.houseNumber.trim() && !draft.orientationNumber.trim())
    problems.houseNumber = 'Doplňte číslo popisné.';
  if (digits(draft.zip).length !== 5) problems.zip = 'PSČ musí mít 5 číslic.';
  if (!draft.city.trim()) problems.city = 'Doplňte město.';
  if (draft.vatPeriod !== null && !draft.dic.trim())
    problems.dic = 'Jako plátce doplňte DIČ, tiskne se na faktury.';
  const account = draft.accountNumber.trim();
  const bank = draft.bankCode.trim();
  if (account && !/^(\d{1,6}-)?\d{2,10}$/.test(account))
    problems.accountNumber = 'Číslo účtu zadejte bez kódu banky, například 19-2000145399.';
  if (!account && bank) problems.accountNumber = 'Ke kódu banky doplňte číslo účtu.';
  if (account && !/^\d{4}$/.test(bank)) problems.bankCode = 'Kód banky má 4 číslice.';
  return problems;
}

/**
 * The draft after the VAT registry answered about the subject filled from ARES. The registry
 * does not publish how often a payer files, so a payer keeps a period already chosen and
 * otherwise starts with the month, the statutory period; the form asks them to check it.
 * The account is filled when exactly one is published.
 */
export function draftWithRegistryVat(draft: IssuerDraft, vat: IssuerVatStatus): IssuerDraft {
  if (vat.kind === 'unverified') return draft;
  if (vat.kind === 'nonpayer') return { ...draft, vatPeriod: null };

  const payer: IssuerDraft = { ...draft, vatPeriod: draft.vatPeriod ?? 'month' };
  return vat.accounts.length === 1 ? { ...payer, ...vat.accounts[0] } : payer;
}

/**
 * The profile with the owner's own details in place of the test identity. Contact details
 * that belonged to the test identity are cleared with it.
 */
export function profileWithIssuer(
  profile: AppProfile,
  draft: IssuerDraft,
  swift: string,
): AppProfile {
  const wasTest = profile.identityStatus === 'test';
  return {
    ...profile,
    identityStatus: 'personal',
    vatPeriod: draft.vatPeriod,
    issuer: {
      ...profile.issuer,
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      street: draft.street.trim(),
      houseNumber: draft.houseNumber.trim(),
      orientationNumber: draft.orientationNumber.trim(),
      zip: formatCzechZip(draft.zip),
      city: draft.city.trim(),
      ico: digits(draft.ico),
      dic: draft.vatPeriod === null ? '' : draft.dic.trim(),
      registerEntry: draft.registerEntry.trim(),
      email: wasTest ? '' : profile.issuer.email,
      accountNumber: draft.accountNumber.trim(),
      bankCode: draft.bankCode.trim(),
      swift,
    },
  };
}

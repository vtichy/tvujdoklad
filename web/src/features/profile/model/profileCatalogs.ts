import catalogs from './profile-catalogs.json';

export type TaxOffice = (typeof catalogs.taxOffices)[number];
export type TaxBranch = (typeof catalogs.taxBranches)[number];
export type Bank = (typeof catalogs.banks)[number];

export const taxOffices: TaxOffice[] = catalogs.taxOffices;
export const banks: Bank[] = catalogs.banks;

/** Territorial branches of one tax office. */
export const taxBranchesOf = (officeCode: string): TaxBranch[] =>
  catalogs.taxBranches.filter((branch) => branch.office === officeCode);

/** A saved code the catalog no longer lists; the select keeps it as an option. */
export const isUnlistedCode = (code: string, listed: { code: string }[]) =>
  Boolean(code) && !listed.some((item) => item.code === code);

/** The SWIFT of a Czech bank code, empty for an unknown code. */
export const swiftForBankCode = (bankCode: string) =>
  catalogs.banks.find((bank) => bank.code === bankCode)?.swift ?? '';

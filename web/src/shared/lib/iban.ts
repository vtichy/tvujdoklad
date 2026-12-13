/**
 * The IBAN of a Czech account written as `prefix-number` with a four-digit bank code, or null
 * when the two do not form a domestic account.
 */
export function czechIban(accountNumber: string, bankCode: string): string | null {
  const account = /^(?:(\d{1,6})-)?(\d{2,10})$/.exec(accountNumber.trim());
  const bank = bankCode.trim();
  if (!account || !/^\d{4}$/.test(bank)) return null;

  const basic = bank + (account[1] ?? '').padStart(6, '0') + account[2].padStart(10, '0');
  // ISO 13616: the country code as digits (C=12, Z=35) and a zero check follow the account.
  const check = 98n - (BigInt(basic + '123500') % 97n);
  return `CZ${String(check).padStart(2, '0')}${basic}`;
}

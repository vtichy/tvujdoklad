import { czechIban } from './iban';

const spaydEscapeValue = (value: string) => value.replace(/%/g, '%25').replace(/\*/g, '%2A');

const spaydAsciiUpper = (value: string, maxLen: number) => {
  const deaccent = value.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  const allowed = deaccent
    .replace(/[^0-9A-Z $%+./-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return allowed.slice(0, maxLen).trim() || 'PLATBA';
};

const digitsMax = (raw: string | undefined, maxLen: number) => {
  const d = (raw ?? '').replace(/\D/g, '');
  return d.slice(0, maxLen);
};

interface PaymentDetails {
  accountNumber: string;
  bankCode: string;
  iban?: string;
  payee?: string;
  amountCzk: number;
  variableSymbol?: string;
  invoiceNumber?: string;
  specificSymbol?: string;
  constantSymbol?: string;
}

/** One payment payload for invoice PDFs and the standalone PNG generator. */
export function paymentSpayd({
  accountNumber,
  bankCode,
  iban: fallback = '',
  payee = '',
  amountCzk,
  variableSymbol,
  invoiceNumber,
  specificSymbol,
  constantSymbol,
}: PaymentDetails): string | null {
  // The code pays the account printed beside it; a typed IBAN serves only when none is printed.
  const iban = czechIban(accountNumber, bankCode) ?? fallback.replace(/\s/g, '').toUpperCase();
  if (iban.length < 15) return null;

  const vs = digitsMax(variableSymbol?.trim() || invoiceNumber?.trim(), 10);

  const am = amountCzk.toFixed(2);
  if (am.length > 10) return null;

  const accField = `ACC:${iban}`;

  const msgRaw = `FAKTURA ${invoiceNumber?.trim() || vs}`.trim();
  const msg = spaydEscapeValue(spaydAsciiUpper(msgRaw, 60));

  const ss = digitsMax(specificSymbol?.trim(), 10);
  const ks = digitsMax(constantSymbol?.trim(), 10);

  const parts: string[] = ['SPD', '1.0', accField, `AM:${am}`, `CC:CZK`];
  if (vs) parts.push(`X-VS:${vs}`);
  if (ss) parts.push(`X-SS:${ss}`);
  if (ks) parts.push(`X-KS:${ks}`);
  const rn = spaydAsciiUpper(payee, 35);
  if (rn && rn !== 'PLATBA') parts.push(`RN:${rn}`);
  parts.push(`MSG:${msg}`);

  return parts.join('*');
}

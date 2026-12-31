import { invoiceDesignIds } from './types.ts';
import { MAX_ATTACHMENT_BYTES } from './limits.ts';
import type { AppProfile } from './types.ts';
import type { VaultFiles } from './vault.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';
import { validEmail } from './ledger.ts';
import { storedCountry } from './country.ts';

export function saveProfile(data: LocalLedger, profile: AppProfile): AppProfile {
  if (
    profile.identityStatus !== undefined &&
    !['test', 'personal'].includes(profile.identityStatus)
  )
    fail('BAD_REQUEST');
  if (
    (profile.defaults.invoiceDesign !== undefined &&
      !invoiceDesignIds.includes(profile.defaults.invoiceDesign)) ||
    !Number.isInteger(profile.defaults.dueDays) ||
    profile.defaults.dueDays < 0 ||
    profile.defaults.dueDays > 365
  )
    fail('BAD_REQUEST');
  if (
    !Number.isFinite(profile.defaults.vehicleVatDeductionRatio) ||
    profile.defaults.vehicleVatDeductionRatio < 0 ||
    profile.defaults.vehicleVatDeductionRatio > 1
  )
    fail('INVALID_VAT_DEDUCTION');
  // A payer's tax documents and filings carry the DIČ; the synthetic test identity has none.
  if (
    profile.identityStatus === 'personal' &&
    profile.vatPeriod !== null &&
    !profile.issuer.dic.trim()
  )
    fail('VAT_PAYER_DIC_REQUIRED');
  if (!validIssuerDetails(profile.issuer)) fail('INVALID_PARTY_DETAILS');
  if (profile.localRevision !== data.profile.localRevision) fail('STALE_RECORD');
  const { issuer, defaults } = data.profile;
  data.profile = {
    ...profile,
    issuer: { ...profile.issuer, country: storedCountry(profile.issuer.country, issuer.country) },
    defaults: {
      ...profile.defaults,
      contactCountry: storedCountry(profile.defaults.contactCountry, defaults.contactCountry),
    },
    localRevision: crypto.randomUUID(),
  };
  return data.profile;
}

// Invalid details would print on invoices and leave out the payment QR code.
function validIssuerDetails({ ico, email, accountNumber, bankCode, iban }: AppProfile['issuer']) {
  const hasAccount = accountNumber.trim() || bankCode.trim();
  const ibanDigits = iban.replace(/\s/g, '').toUpperCase();
  const ibanCheck = (ibanDigits.slice(4) + ibanDigits.slice(0, 4)).replace(/[A-Z]/g, (letter) =>
    String(letter.charCodeAt(0) - 55),
  );
  return (
    (!ico.trim() || /^\d{8}$/.test(ico.trim())) &&
    validEmail(email) &&
    (!hasAccount ||
      (/^(?:\d{1,6}-)?\d{2,10}$/.test(accountNumber.trim()) && /^\d{4}$/.test(bankCode.trim()))) &&
    (!ibanDigits ||
      (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(ibanDigits) && BigInt(ibanCheck) % 97n === 1n))
  );
}

export async function storeAttachment(
  data: LocalLedger,
  files: VaultFiles,
  input: { name: string; type: string; bytes: Uint8Array },
  invoiceId: string | null,
) {
  const invoice = data.invoices.find((item) => item.id === invoiceId);
  if (invoiceId !== null && !invoice) fail('INVOICE_NOT_FOUND');
  if (!input.bytes.length || input.bytes.length > MAX_ATTACHMENT_BYTES) fail('INVALID_DOCUMENT');
  const id = crypto.randomUUID();
  const attachment = {
    id,
    invoiceId: invoice?.id ?? null,
    fileName: input.name,
    mimeType: input.type || 'application/octet-stream',
    createdAt: new Date().toISOString(),
    ...(await files.put(id, input.bytes)),
  };
  data.attachments.push(attachment);
  if (invoice) {
    const { id, fileName, mimeType, createdAt, sizeBytes } = attachment;
    invoice.attachments.push({ id, fileName, mimeType, createdAt, sizeBytes });
  }
  return attachment;
}

export function removeAttachment(data: LocalLedger, id: string, invoiceId: string | null) {
  const attachment = data.attachments.find(
    (item) => item.id === id && item.invoiceId === invoiceId,
  );
  if (!attachment) fail('ATTACHMENT_NOT_FOUND');
  data.attachments = data.attachments.filter((item) => item.id !== id);
  const invoice = data.invoices.find((item) => item.id === invoiceId);
  if (invoice) invoice.attachments = invoice.attachments.filter((item) => item.id !== id);
}

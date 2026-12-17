import { MAX_ATTACHMENT_BYTES } from '@tvujdoklad/core/limits';
import { ensureRates } from '@tvujdoklad/core/exchange-rates';
import {
  deleteEntity,
  ledgerView,
  postPayment,
  putContact,
  putInvoice,
} from '@tvujdoklad/core/ledger';
import { fail } from '@tvujdoklad/core/errors';
import { removeAttachment, saveProfile, storeAttachment } from '@tvujdoklad/core/operations';
import { calculateVat } from '@tvujdoklad/core/vat';
import { saveIncomeTaxDraft, type IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import { sha256 } from '@tvujdoklad/core/crypto';
import type { LocalLedger } from '@tvujdoklad/core/model';
import type { VaultFiles } from '@tvujdoklad/core/vault';
import { getSessionLifecycle, vaultSession } from '../vault/session';
import { localMessage } from '../api/messages';
import type {
  AppProfile,
  Contact,
  LedgerInvoice,
  LedgerInvoiceWritePayload,
  TaxPeriod,
} from '@tvujdoklad/core/types';

async function local<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (cause) {
    throw new Error(localMessage(cause));
  }
}

// A failed submit keeps its operation identity until the same form is confirmed.
// Ciphertext candidates and results live in VaultSession, never browser storage.
const submissions = new Map<string, { id: string; fingerprint: string; lifecycle: number }>();
async function submit<T>(
  kind: string,
  input: unknown,
  action: (data: LocalLedger, files: VaultFiles) => T | Promise<T>,
) {
  const lifecycle = getSessionLifecycle();
  for (const [key, value] of submissions)
    if (value.lifecycle !== lifecycle) submissions.delete(key);
  const fingerprint = await sha256(new TextEncoder().encode(JSON.stringify([kind, input])));
  let operation = submissions.get(fingerprint);
  if (!operation) {
    operation = { id: crypto.randomUUID(), fingerprint, lifecycle };
    submissions.set(fingerprint, operation);
  }
  const result = await vaultSession.mutate(action, { operation });
  submissions.delete(fingerprint);
  return result;
}
window.addEventListener('dock:locked', () => submissions.clear());

export const apiGetSnapshot = () =>
  local(async () => {
    const data = await vaultSession.read();
    return { ledger: ledgerView(data), profile: data.profile };
  });

export const apiGetProfile = () => local(async () => (await vaultSession.read()).profile);
export const apiPutProfile = (profile: AppProfile) =>
  local(() => submit('profile', profile, (data) => saveProfile(data, profile)));
export const apiGetLedger = () => local(async () => ledgerView(await vaultSession.read()));

export const apiPutContact = (contact: Contact) =>
  local(() => submit('contact', contact, (data) => putContact(data, contact)));

function invoiceWritePayload(invoice: LedgerInvoice): LedgerInvoiceWritePayload {
  return {
    id: invoice.id,
    localRevision: invoice.localRevision,
    kind: invoice.kind,
    documentType: invoice.documentType,
    originalInvoiceId: invoice.originalInvoiceId,
    correctionDate: invoice.correctionDate,
    correctionReason: invoice.correctionReason,
    number: invoice.number,
    orderNumber: invoice.orderNumber,
    description: invoice.description,
    partnerId: invoice.partnerId,
    // null asks core to take the current contact and Profile details again.
    partner: invoice.partner,
    issuer: invoice.issuer,
    constantSymbol: invoice.constantSymbol,
    specificSymbol: invoice.specificSymbol,
    vatRegime: invoice.vatRegime,
    reverseChargeVatRatePercent: invoice.reverseChargeVatRatePercent,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    taxableDate: invoice.taxableDate,
    receivedDate: invoice.receivedDate,
    currency: invoice.currency,
    language: invoice.language,
    variableSymbol: invoice.variableSymbol,
    vatDeductionRatio: invoice.vatDeductionRatio,
    ...(invoice.id.trim() || invoice.documentType === 'creditNote'
      ? { roundingDifference: invoice.roundingDifference }
      : {}),
    note: invoice.note,
    textBeforeLines: invoice.textBeforeLines,
    lines: invoice.lines,
  };
}

export const apiPutInvoice = (invoice: LedgerInvoice) =>
  local(() =>
    submit('invoice', invoiceWritePayload(invoice), (data) =>
      putInvoice(data, invoiceWritePayload(invoice)),
    ),
  );

export const apiPostInvoiceAttachment = (invoiceId: string, file: File) =>
  local(async () =>
    submit(
      'original',
      [invoiceId, file.name, await sha256(new Uint8Array(await file.arrayBuffer()))],
      async (data, files) => {
        const invoice = data.invoices.find((item) => item.id === invoiceId);
        if (!invoice) fail('INVOICE_NOT_FOUND');
        if (!file.size || file.size > MAX_ATTACHMENT_BYTES) fail('INVALID_DOCUMENT');
        await storeAttachment(
          data,
          files,
          {
            name: file.name,
            type: file.type,
            bytes: new Uint8Array(await file.arrayBuffer()),
          },
          invoice.id,
        );
        return invoice;
      },
    ),
  );

export const apiDeleteInvoiceAttachment = (invoiceId: string, attachmentId: string) =>
  local(() =>
    submit('remove-original', [invoiceId, attachmentId], (data) =>
      removeAttachment(data, attachmentId, invoiceId),
    ),
  );
export const apiDeleteInvoice = (id: string) =>
  local(() => submit('delete-invoices', id, (data) => deleteEntity(data, 'invoices', id)));
export const apiDeletePayment = (id: string) =>
  local(() => submit('delete-payments', id, (data) => deleteEntity(data, 'payments', id)));
export const apiDeleteContact = (id: string) =>
  local(() => submit('delete-contacts', id, (data) => deleteEntity(data, 'contacts', id)));
export const apiPostPayment = (input: Parameters<typeof postPayment>[1]) =>
  local(() => submit('payment', input, (data) => postPayment(data, input)));
export const apiCalculateVat = (period: TaxPeriod) =>
  local(async () => {
    await ensureRates(vaultSession, period);
    return calculateVat(await vaultSession.read(), period);
  });

export const apiSaveIncomeTaxDraft = (draft: IncomeTaxDraft) =>
  local(() => submit('income-tax', draft, (data) => saveIncomeTaxDraft(data, draft)));

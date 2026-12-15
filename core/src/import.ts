import { Decimal } from 'decimal.js';
import { MAX_ATTACHMENT_BYTES } from './limits.ts';
import { storeAttachment } from './operations.ts';
import { parseExtraction, documentMimeType, type ExtractedDocument } from './extraction.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';
import { putContact, putInvoice, validDate } from './ledger.ts';
import {
  decimal,
  money,
  sum,
  computeLineMoneyFromGrossTotal,
  computeLineMoneyFromInputs,
} from './money.ts';
import type {
  Contact,
  DocumentType,
  InvoiceKind,
  InvoiceLine,
  LedgerInvoice,
  LedgerInvoiceWritePayload,
} from './types.ts';
import type { VaultSession } from './vault.ts';
export interface ImportedDocumentResult {
  invoice: LedgerInvoice;
  duplicate: boolean;
  warnings: string[];
}
export interface FailedDocumentImport {
  index: number;
  number: string | null;
  partnerName: string | null;
  code: string;
}
export interface ImportResult {
  documents: ImportedDocumentResult[];
  failed: FailedDocumentImport[];
}
/**
 * Documents saved from the file with this hash, when the ledger still holds all of them.
 * An original stored before files could hold several documents stands for one.
 */
export function importedDocuments(data: LocalLedger, hash: string): LedgerInvoice[] {
  const originals = data.attachments.filter(
    (item) => item.sha256 === hash && item.invoiceId !== null,
  );
  if (!originals.length || originals.length < (originals[0].documentsInFile ?? 1)) return [];
  return data.invoices.filter((invoice) => originals.some((item) => item.invoiceId === invoice.id));
}
export interface ImportOptions {
  kind: InvoiceKind;
  documentType: 'invoice' | 'receipt';
  receivedDate: string | null;
}
function invoiceLines(document: ExtractedDocument): InvoiceLine[] {
  if (!document.lines.length) fail('AI_DOCUMENT_INCOMPLETE');
  return document.lines.map((line, index) => {
    if (!line.description?.trim()) fail('AI_DOCUMENT_INCOMPLETE');
    // A line printed without tax and without a rate (reverse charge, exempt supply) carries 0 %.
    const vatRatePercent =
      line.vatRatePercent ??
      (line.vatAmount === 0 &&
      line.totalWithoutVat !== null &&
      line.totalWithoutVat === line.totalWithVat
        ? 0
        : fail('AI_DOCUMENT_INCOMPLETE'));
    const quantity = line.quantity ?? 1;
    if (!Number.isFinite(quantity) || quantity === 0) fail('AI_DOCUMENT_INCOMPLETE');
    const gross = line.totalWithVat;
    const totals =
      line.totalWithoutVat !== null && line.vatAmount !== null && gross !== null
        ? {
            lineTotalWithoutVat: money(line.totalWithoutVat),
            lineVatAmount: money(line.vatAmount),
            lineTotalWithVat: money(gross),
          }
        : gross !== null
          ? computeLineMoneyFromGrossTotal(gross, vatRatePercent)
          : line.totalWithoutVat !== null
            ? // Service bills often print only the base per line and the tax in the summary.
              computeLineMoneyFromInputs({
                quantity: 1,
                unitPriceWithoutVat: line.totalWithoutVat,
                vatRatePercent,
              })
            : null;
    if (!totals) fail('AI_DOCUMENT_INCOMPLETE');
    // Printed tax may differ from the rate by rounding, never by more than a crown or a percent.
    const expectedVat = decimal(totals.lineTotalWithoutVat).times(vatRatePercent).div(100);
    const vatTolerance = Decimal.max(1, expectedVat.abs().times('0.01'));
    if (expectedVat.minus(totals.lineVatAmount).abs().greaterThan(vatTolerance))
      fail('INCONSISTENT_DOCUMENT_TOTALS');
    return {
      id: crypto.randomUUID(),
      sortOrder: index + 1,
      description: line.description,
      quantity,
      unit: line.unit ?? 'ks',
      unitPriceWithoutVat:
        line.unitPriceWithoutVat ??
        decimal(totals.lineTotalWithoutVat).div(quantity).toDecimalPlaces(6).toNumber(),
      vatRatePercent,
      ...totals,
    };
  });
}
/** Normalize a company name for fallback matching: lowercase, no diacritics, punctuation or Czech legal suffixes. */
export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,]/g, '')
    .replace(/\b(spol\s+s\s+r\s*o|s\s*r\s*o|a\s*s|v\s*o\s*s|k\s*s|z\s*s|z\s*u|o\s*p\s*s)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function partner(data: LocalLedger, document: ExtractedDocument): Contact {
  const source = document.partner;
  const ico = source.ico?.trim() ?? '',
    dic = source.dic?.trim().toUpperCase() ?? '';
  const matches = data.contacts.filter(
    (item) => (ico && item.ico === ico) || (dic && item.dic === dic),
  );
  if (matches.length > 1) fail('CONTACT_IDENTITY_CONFLICT');
  if (matches[0]) {
    const existing = matches[0];
    if (
      (ico && existing.ico && ico !== existing.ico) ||
      (dic && existing.dic && dic !== existing.dic)
    )
      fail('CONTACT_IDENTITY_CONFLICT');
    return existing;
  }
  if (!source.name?.trim()) fail('AI_DOCUMENT_INCOMPLETE');
  const normalized = normalizeCompanyName(source.name);
  if (normalized) {
    const byName = data.contacts.filter(
      (item) =>
        normalizeCompanyName(item.companyName) === normalized &&
        (!ico || !item.ico) &&
        (!dic || !item.dic),
    );
    if (byName.length === 1) return byName[0];
  }
  return putContact(data, {
    id: '',
    localRevision: null,
    companyName: source.name,
    ico,
    dic,
    street: source.street ?? '',
    city: source.city ?? '',
    zip: source.zip ?? '',
    country: source.country === 'CZ' ? 'Česká republika' : (source.country ?? ''),
    email: '',
    phone: '',
    website: '',
    accountNumber: '',
    bankCode: '',
    iban: '',
    swift: '',
    dueDays: data.profile.defaults.dueDays,
  });
}
function documentWarnings(
  data: LocalLedger,
  document: ExtractedDocument,
  invoice: LedgerInvoice,
  contactId: string,
  kind: InvoiceKind,
): string[] {
  const warnings = [...document.warnings];
  // The tax of a deducted advance can be claimed only from its own advance tax document.
  for (const advance of new Set(document.advanceTaxDocumentNumbers.map((item) => item.trim())))
    if (
      advance &&
      !data.invoices.some(
        (item) =>
          item.kind === kind &&
          item.partnerId === contactId &&
          item.number.toUpperCase() === advance.toUpperCase(),
      )
    )
      warnings.push(
        kind === 'received'
          ? `Doklad odečítá zálohu, ze které dodavatel odvedl DPH už na daňovém dokladu k přijaté platbě č. ${advance}. Odpočet z této zálohy uplatníte jen podle něj, proto ho nahrajte také. Pokud ho nemáte, vyžádejte si ho od dodavatele.`
          : `Doklad odečítá zálohu zdaněnou na daňovém dokladu k přijaté platbě č. ${advance}. Tento doklad v evidenci chybí, nahrajte ho také.`,
      );
  const daysApart =
    Math.abs(Date.parse(invoice.issueDate) - Date.parse(invoice.taxableDate)) / 86_400_000;
  if (daysApart > 366)
    warnings.push('Datum vystavení a datum plnění dělí více než rok. Ověřte obě data.');
  if (document.taxableDate === null)
    warnings.push('Datum plnění nebylo rozpoznáno; ověřte použité datum vystavení.');
  if (!document.number) warnings.push('Na dokladu nebylo rozpoznáno číslo; použit název souboru.');
  if (document.lines.some((line) => line.quantity === null))
    warnings.push('Položka bez vytištěného množství je vedena jako jeden celek.');
  if (document.vatRegime === null) warnings.push('Ověřte zvolený režim DPH.');
  return warnings;
}

export async function importDocuments(
  session: VaultSession,
  value: unknown,
  file: File,
  options: ImportOptions,
  expectedVaultId: string,
): Promise<ImportResult> {
  const extracted = parseExtraction(value);
  if (!file.size || file.size > MAX_ATTACHMENT_BYTES) fail('INVALID_DOCUMENT');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_ATTACHMENT_BYTES) fail('INVALID_DOCUMENT');
  if (options.receivedDate !== null && !validDate(options.receivedDate))
    fail('INVALID_RECEIVED_DATE');
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const mimeType = documentMimeType(file) ?? '';
  return session.mutate(
    async (data, files) => {
      // Import non-credit-notes first so a credit note in the same file finds its original invoice.
      const indexed = extracted.map((document, index) => ({ document, index }));
      const ordered = [
        ...indexed.filter(({ document }) => document.documentType !== 'creditNote'),
        ...indexed.filter(({ document }) => document.documentType === 'creditNote'),
      ];
      const created: {
        index: number;
        document: ExtractedDocument;
        invoice: LedgerInvoice;
        contactId: string;
      }[] = [];
      const duplicates: { index: number; invoice: LedgerInvoice }[] = [];
      const failed: {
        index: number;
        number: string | null;
        partnerName: string | null;
        error: unknown;
      }[] = [];
      for (const { document, index } of ordered) {
        const contactsBefore = [...data.contacts];
        const invoicesBefore = [...data.invoices];
        try {
          if (
            !document.currency ||
            !document.issueDate ||
            !validDate(document.issueDate) ||
            (document.taxableDate !== null && !validDate(document.taxableDate))
          )
            fail('AI_DOCUMENT_INCOMPLETE');
          const receivedDate = options.receivedDate ?? document.issueDate;
          if (!validDate(receivedDate)) fail('INVALID_RECEIVED_DATE');
          const lines = invoiceLines(document);
          // The printed total and the lines decide the rounding. A rounding the model reports on its
          // own is used only when the document states no total: models add or omit it unreliably.
          const rounding =
            document.totalWithVat === null
              ? (document.roundingDifference ?? 0)
              : money(
                  decimal(document.totalWithVat).minus(
                    sum(lines.map((line) => line.lineTotalWithVat)),
                  ),
                );
          if (Math.abs(rounding) > 0.5) fail('INCONSISTENT_DOCUMENT_TOTALS');
          for (const [expected, actual] of [
            [document.totalWithoutVat, sum(lines.map((line) => line.lineTotalWithoutVat))],
            [document.vatAmount, sum(lines.map((line) => line.lineVatAmount))],
          ] as const)
            if (expected !== null && decimal(expected).minus(actual).abs().greaterThan(0.01))
              fail('INCONSISTENT_DOCUMENT_TOTALS');
          const contact = partner(data, document);
          const type: DocumentType =
            document.documentType === 'creditNote' ? 'creditNote' : options.documentType;
          const original =
            type === 'creditNote'
              ? data.invoices.find(
                  (item) =>
                    item.kind === options.kind &&
                    item.partnerId === contact.id &&
                    item.number === document.originalInvoiceNumber,
                )
              : null;
          if (type === 'creditNote' && !original) fail('CORRECTION_ORIGINAL_NOT_FOUND');
          const number =
            document.number?.trim() ||
            (extracted.length > 1 ? `${baseName}-${index + 1}` : baseName);
          const duplicate = data.invoices.find(
            (item) =>
              item.kind === options.kind &&
              item.partnerId === contact.id &&
              item.number.toUpperCase() === number.toUpperCase(),
          );
          if (duplicate) {
            duplicates.push({ index, invoice: duplicate });
            continue;
          }
          const payload: LedgerInvoiceWritePayload = {
            id: '',
            localRevision: null,
            kind: options.kind,
            documentType: type,
            originalInvoiceId: original?.id ?? null,
            correctionDate:
              type === 'creditNote' ? (document.taxableDate ?? document.issueDate) : null,
            correctionReason: type === 'creditNote' ? 'Oprava podle původního dokladu' : '',
            number,
            orderNumber: '',
            description: document.lines[0]?.description ?? file.name,
            partnerId: contact.id,
            constantSymbol: '',
            specificSymbol: '',
            vatRegime: document.vatRegime ?? 'standard',
            reverseChargeVatRatePercent: document.reverseChargeVatRatePercent ?? 21,
            issueDate: document.issueDate,
            dueDate: document.dueDate ?? document.issueDate,
            taxableDate: document.taxableDate ?? document.issueDate,
            receivedDate,
            currency: document.currency,
            variableSymbol: number.replace(/\D/g, ''),
            vatDeductionRatio: 1,
            roundingDifference: rounding,
            note: '',
            textBeforeLines:
              options.kind === 'issued' ? data.profile.defaults.invoiceTextBeforeLines : '',
            lines,
          };
          const invoice = putInvoice(data, payload);
          const attachment = await storeAttachment(
            data,
            files,
            { name: file.name, type: mimeType, bytes },
            invoice.id,
          );
          attachment.documentsInFile = extracted.length;
          created.push({ index, document, invoice, contactId: contact.id });
        } catch (error) {
          data.contacts = contactsBefore;
          data.invoices = invoicesBefore;
          failed.push({
            index,
            number: document.number?.trim() || null,
            partnerName: document.partner.name?.trim() || null,
            error,
          });
        }
      }
      if (!created.length && !duplicates.length) throw failed[0].error;
      const documents = [
        ...created.map(({ index, document, invoice, contactId }) => ({
          index,
          result: {
            invoice,
            duplicate: false,
            warnings: documentWarnings(data, document, invoice, contactId, options.kind),
          },
        })),
        ...duplicates.map(({ index, invoice }) => ({
          index,
          result: { invoice, duplicate: true, warnings: [] },
        })),
      ]
        .sort((a, b) => a.index - b.index)
        .map((entry) => entry.result);
      return {
        documents,
        failed: failed
          .sort((a, b) => a.index - b.index)
          .map(({ index, number, partnerName, error }) => ({
            index,
            number,
            partnerName,
            code: error instanceof Error ? error.message : 'BAD_REQUEST',
          })),
      };
    },
    { expectedVaultId },
  );
}

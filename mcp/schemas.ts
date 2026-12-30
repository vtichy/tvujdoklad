import { invoiceDesignIds } from '@tvujdoklad/core/types';
import { z } from 'zod';
import { MAX_ATTACHMENT_BYTES } from '../core/src/limits.ts';

const text = z.string().max(10000);
const id = z.string().max(200);
const country = text.describe(
  'ISO 3166-1 alpha-2 code. A Czech or English country name is also accepted and stored as its code.',
);
const date = z.iso.date();
const amount = z.number().finite().min(-1e12).max(1e12);
const currency = z.enum(['CZK', 'EUR', 'PLN', 'USD']);
const kind = z.enum(['issued', 'received']);
const regime = z.enum(['standard', 'euService', 'euGoods', 'nonEuService']);
const documentType = z.enum(['invoice', 'receipt', 'creditNote']);
export const pagination = {
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(100).default(25),
};
export const page = <T>(items: T[], offset: number, limit: number) => ({
  items: items.slice(offset, offset + limit),
  total: items.length,
  nextOffset: offset + limit < items.length ? offset + limit : null,
});
export const period = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('month'),
      year: z.number().int().min(2024).max(2099),
      month: z.number().int().min(1).max(12),
    })
    .strict(),
  z
    .object({
      type: z.literal('quarter'),
      year: z.number().int().min(2024).max(2099),
      quarter: z.number().int().min(1).max(4),
    })
    .strict(),
]);
export const profile = z
  .object({
    localRevision: id.nullable().default(null),
    vatPeriod: z.enum(['month', 'quarter']).nullable(),
    issuer: z
      .object({
        firstName: text,
        lastName: text,
        street: text,
        houseNumber: text,
        orientationNumber: text,
        zip: text,
        city: text,
        country,
        ico: text,
        dic: text,
        registerEntry: text,
        email: text,
        phone: text,
        accountNumber: text,
        bankCode: text,
        iban: text,
        swift: text,
      })
      .strict(),
    defaults: z
      .object({
        contactCountry: country,
        dueDays: z.number().int().min(0).max(365),
        defaultVatRatePercent: amount,
        vehicleVatDeductionRatio: z.number().min(0).max(1),
        lineUnit: text,
        lineDescription: text,
        invoiceTextBeforeLines: text,
        invoiceDesign: z.enum(invoiceDesignIds).optional(),
        uiLocale: text,
      })
      .strict(),
    dphXml: z.object({ taxOfficeCode: text, taxOfficeOfficeCode: text }).strict(),
  })
  .strict();
export const contact = z
  .object({
    id,
    localRevision: id.nullable().default(null),
    companyName: text,
    ico: text,
    dic: text,
    street: text,
    zip: text,
    city: text,
    country,
    email: text,
    phone: text,
    website: text,
    accountNumber: text,
    bankCode: text,
    iban: text,
    swift: text,
    dueDays: z.number().int().min(0).max(365),
  })
  .strict();
export const invoice = z
  .object({
    id,
    localRevision: id.nullable().default(null),
    kind,
    documentType,
    originalInvoiceId: id.nullable(),
    correctionDate: date.nullable(),
    correctionReason: text,
    number: text.min(1),
    orderNumber: text.optional(),
    description: text,
    partnerId: id,
    // null prints the current contact or Profile again; omitted keeps the saved details.
    partner: z.null().optional(),
    issuer: z.null().optional(),
    constantSymbol: text,
    specificSymbol: text,
    vatRegime: regime,
    reverseChargeVatRatePercent: amount,
    issueDate: date,
    dueDate: date,
    taxableDate: date,
    receivedDate: date,
    currency,
    language: z.enum(['cs', 'en']).optional(),
    variableSymbol: text,
    vatDeductionRatio: z.number().min(0).max(1),
    roundingDifference: amount.optional(),
    note: text,
    textBeforeLines: text,
    lines: z
      .array(
        z
          .object({
            id,
            sortOrder: z.number().int(),
            description: text,
            quantity: amount,
            unit: text,
            unitPriceWithoutVat: amount.nullable(),
            vatRatePercent: amount.nullable(),
            lineTotalWithoutVat: amount.nullable(),
            lineVatAmount: amount.nullable(),
            lineTotalWithVat: amount.nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();
export const MAX_MESSAGE_BYTES = Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 + 1024 * 1024;
export const xml = z
  .string()
  .min(1)
  .max(10 * 1024 * 1024);
export const document = {
  invoiceId: id,
  name: z.string().min(1).max(255),
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/xml']),
  base64: z
    .string()
    .min(4)
    .max(Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/)
    .refine((value) => value.length % 4 === 0),
};
export { z, text, id, date, amount, currency, kind };

import type { InvoiceCurrency, VatRegime } from './types.ts';
export interface ExtractedDocument {
  partner: {
    name: string | null;
    ico: string | null;
    dic: string | null;
    street: string | null;
    city: string | null;
    zip: string | null;
    country: string | null;
  };
  documentType: 'invoice' | 'receipt' | 'creditNote' | null;
  originalInvoiceNumber: string | null;
  advanceTaxDocumentNumbers: string[];
  vatRegime: VatRegime | null;
  reverseChargeVatRatePercent: number | null;
  totalWithoutVat: number | null;
  vatAmount: number | null;
  totalWithVat: number | null;
  number: string | null;
  issueDate: string | null;
  taxableDate: string | null;
  dueDate: string | null;
  currency: InvoiceCurrency | null;
  lines: {
    description: string | null;
    quantity: number | null;
    unit: string | null;
    unitPriceWithoutVat: number | null;
    vatRatePercent: number | null;
    totalWithoutVat: number | null;
    vatAmount: number | null;
    totalWithVat: number | null;
  }[];
  roundingDifference: number | null;
  warnings: string[];
}
const text = { type: ['string', 'null'] };
const number = { type: ['number', 'null'] };
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
const documentSchema = object({
  partner: object({
    name: text,
    ico: text,
    dic: text,
    street: text,
    city: text,
    zip: text,
    country: text,
  }),
  documentType: { type: ['string', 'null'], enum: ['invoice', 'receipt', 'creditNote', null] },
  originalInvoiceNumber: text,
  advanceTaxDocumentNumbers: {
    type: 'array',
    items: { type: 'string' },
    description:
      'Numbers of earlier advance tax documents whose taxed advance this document deducts with a base and VAT. Empty when it deducts none.',
  },
  vatRegime: {
    type: ['string', 'null'],
    enum: ['standard', 'euService', 'euGoods', 'nonEuService', null],
  },
  reverseChargeVatRatePercent: number,
  totalWithoutVat: number,
  vatAmount: number,
  totalWithVat: {
    ...number,
    description:
      'Total of this document INCLUDING VAT and the signed roundingDifference (Celkem / Celkem k úhradě). Not the VAT summary total before rounding. Not reduced by payments or untaxed advances and not increased by earlier balances. When the document deducts an advance taxed on an earlier advance tax document, the remaining total after that deduction. Preserve credit-note sign.',
  },
  number: text,
  issueDate: text,
  taxableDate: text,
  dueDate: text,
  currency: { type: ['string', 'null'], enum: ['CZK', 'EUR', 'PLN', 'USD', null] },
  lines: {
    type: 'array',
    items: object({
      description: text,
      quantity: number,
      unit: text,
      unitPriceWithoutVat: number,
      vatRatePercent: number,
      totalWithoutVat: number,
      vatAmount: number,
      totalWithVat: number,
    }),
  },
  roundingDifference: {
    ...number,
    description:
      'Signed rounding of this document: totalWithVat minus the sum of line totals with VAT. Already included in the document-level totalWithVat, not included in line totals. Null if the document prints no rounding.',
  },
  warnings: { type: 'array', items: { type: 'string' } },
});
export const extractionSchema = object({
  documents: {
    type: 'array',
    items: documentSchema,
    description:
      'One or more distinct invoices, receipts or credit notes found in the file, in order of appearance. Do not split a single multi-page document into multiple items.',
  },
});
/** The structured-output contract is checked independently of provider/model promises. */
export function parseExtraction(value: unknown): ExtractedDocument[] {
  function check(schema: Record<string, unknown>, data: unknown): boolean {
    if (Array.isArray(schema.enum)) return schema.enum.includes(data);
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (data === null) return types.includes('null');
    if (types.includes('string') && typeof data === 'string') return data.length <= 10000;
    if (types.includes('number') && typeof data === 'number')
      return Number.isFinite(data) && Math.abs(data) <= 1e12;
    if (types.includes('array') && Array.isArray(data))
      return (
        data.length <= 200 &&
        data.every((item) => check(schema.items as Record<string, unknown>, item))
      );
    if (types.includes('object') && typeof data === 'object' && !Array.isArray(data)) {
      const fields = Object.fromEntries(Object.entries(data));
      const properties = schema.properties as Record<string, Record<string, unknown>>;
      return (
        Object.keys(fields).length === Object.keys(properties).length &&
        Object.entries(properties).every(
          ([key, child]) => Object.hasOwn(fields, key) && check(child, fields[key]),
        )
      );
    }
    return false;
  }
  if (!check(extractionSchema, value)) throw new Error('INVALID_EXTRACTION');
  const { documents } = value as { documents: ExtractedDocument[] };
  if (!documents.length) throw new Error('INVALID_EXTRACTION');
  return documents;
}

export function documentMimeType(file: Pick<File, 'name' | 'type'>): string | null {
  const supported = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  const mime = file.type.toLowerCase();
  if (supported.includes(mime)) return mime;
  if (mime && mime !== 'application/octet-stream') return null;
  const types = new Map([
    ['pdf', 'application/pdf'],
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
  ]);
  return types.get(file.name.split('.').at(-1)?.toLowerCase() ?? '') ?? null;
}

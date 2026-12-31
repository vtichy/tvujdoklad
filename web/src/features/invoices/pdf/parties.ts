import { isIssuedNonEuService, isIssuedServiceAbroad } from '@tvujdoklad/core/ledger';
import type {
  AppIssuerProfile,
  Contact,
  InvoiceLanguage,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import {
  formatContactZip,
  formatCzechZip,
  formatStreetWithCzechHouseNumber,
} from '../../../shared/lib/address';
import { issuerDisplayName } from './issuer';
import { formatPdfDate, pdfCopy, pdfCountry, pdfRegisterEntry } from './pdfCopy';
import { bodyText, escPdf, labelMuted, sectionTitle, type Content } from './pdfText';

const partnerBlock = (
  invoice: LedgerInvoice,
  language: InvoiceLanguage,
  contact?: Contact | null,
  defaultCountry?: string,
) => {
  const copy = pdfCopy(language);
  const name = escPdf(contact?.companyName || invoice.partnerName || '-');
  const street = escPdf(contact?.street || '');
  const zipCity = escPdf(
    [formatContactZip(contact?.zip, contact?.country), contact?.city].filter(Boolean).join(' '),
  );
  // A customer abroad never takes the supplier's country.
  const country = escPdf(
    contact?.country ||
      (isIssuedServiceAbroad(invoice) ? '' : defaultCountry?.trim() || copy.defaultCountry),
  );
  const ico = escPdf(contact?.ico || invoice.partnerIco || '-');
  const dic = escPdf(contact?.dic || invoice.partnerDic || '-');
  return { name, street, zipCity, country, ico, dic };
};

const supplierStack = (
  issuer: AppIssuerProfile,
  vatPayer: boolean,
  language: InvoiceLanguage,
): Content[] => {
  const copy = pdfCopy(language);
  const issuerStreet = escPdf(
    formatStreetWithCzechHouseNumber(issuer.street, issuer.houseNumber, issuer.orientationNumber),
  );
  const issuerLineZipCity = escPdf(
    [formatCzechZip(issuer.zip), issuer.city].filter(Boolean).join(' '),
  );

  return [
    sectionTitle(copy.supplier),
    bodyText(issuerDisplayName(issuer) || '-'),
    ...(issuerStreet ? [bodyText(issuerStreet)] : []),
    ...(issuerLineZipCity ? [bodyText(issuerLineZipCity)] : []),
    bodyText(escPdf(pdfCountry(issuer.country, language)) || '-'),
    bodyText(`${copy.companyId}: ${escPdf(issuer.ico) || '-'}`),
    ...(vatPayer
      ? [bodyText(`${copy.vatId}: ${escPdf(issuer.dic) || '-'}`)]
      : [bodyText(copy.nonVatPayerNote)]),
    ...(issuer.registerEntry?.trim()
      ? [bodyText(escPdf(pdfRegisterEntry(issuer.registerEntry, language)))]
      : []),
    { text: '', margin: [0, 6, 0, 0] },
    sectionTitle(copy.contactDetails),
    labelMuted(copy.email),
    bodyText(escPdf(issuer.email) || '-'),
    labelMuted(copy.phone),
    bodyText(escPdf(issuer.phone) || '-'),
  ];
};

const customerStack = (
  invoice: LedgerInvoice,
  contact: Contact | null | undefined,
  issuer: AppIssuerProfile,
  correctedDocumentNumber: string | undefined,
  language: InvoiceLanguage,
): Content[] => {
  const copy = pdfCopy(language);
  const vatPayer = invoice.vatPayer;
  const partner = partnerBlock(invoice, language, contact, issuer.country);
  // Outside the EU the number is the customer's own country's tax number, and many have none.
  const nonEuCustomer = isIssuedNonEuService(invoice);

  return [
    sectionTitle(copy.customer),
    bodyText(partner.name),
    ...(partner.street ? [bodyText(partner.street)] : []),
    ...(partner.zipCity ? [bodyText(partner.zipCity)] : []),
    ...(partner.country ? [bodyText(partner.country)] : []),
    ...(partner.ico !== '-' || language === 'cs'
      ? [bodyText(`${copy.companyId}: ${partner.ico}`)]
      : []),
    ...(vatPayer && !(nonEuCustomer && partner.dic === '-')
      ? [bodyText(`${nonEuCustomer ? copy.taxId : copy.vatId}: ${partner.dic}`)]
      : []),
    { text: '', margin: [0, 8, 0, 0] },
    labelMuted(copy.issueDate),
    bodyText(formatPdfDate(invoice.issueDate, language) || '-'),
    ...(vatPayer
      ? [
          labelMuted(copy.taxPointDate),
          bodyText(formatPdfDate(invoice.taxableDate, language) || '-'),
        ]
      : []),
    ...(invoice.documentType === 'creditNote'
      ? [
          ...(correctedDocumentNumber?.trim()
            ? [labelMuted(copy.correctedInvoice), bodyText(escPdf(correctedDocumentNumber.trim()))]
            : []),
          labelMuted(copy.correctionReason),
          bodyText(invoice.correctionReason || '-'),
        ]
      : []),
    labelMuted(copy.dueDate),
    bodyText(formatPdfDate(invoice.dueDate, language) || '-'),
    ...(invoice.orderNumber?.trim()
      ? [labelMuted(copy.orderNumber), bodyText(escPdf(invoice.orderNumber.trim()))]
      : []),
  ];
};

/** Supplier and customer side by side. */
export const partiesSection = (
  invoice: LedgerInvoice,
  contact: Contact | null | undefined,
  issuer: AppIssuerProfile,
  correctedDocumentNumber: string | undefined,
): Content => {
  const language = invoice.language;
  return {
    columns: [
      { width: '*', stack: supplierStack(issuer, invoice.vatPayer, language) },
      {
        width: '*',
        stack: customerStack(invoice, contact, issuer, correctedDocumentNumber, language),
      },
    ],
    columnGap: 28,
    margin: [0, 0, 0, 12],
  };
};

/// <reference types="node" />
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { parseIsdoc } from '@tvujdoklad/core/isdoc';
import { createIssuedInvoicePdfBuffer } from './invoicePdf';
import fixture from '../../../test-fixtures/pdf-invoice.json';
import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';

describe('issued invoice PDF', () => {
  it('creates a complete PDF from a saved Czech invoice', async () => {
    const bytes = await createIssuedInvoicePdfBuffer(
      { ...fixture.invoice, paymentDate: fixture.invoice.paymentDate ?? '' } as LedgerInvoice,
      fixture.contact as Contact,
      fixture.profile.issuer,
      'cs-CZ',
      fixture.profile.defaults,
    );
    const content = Buffer.from(bytes).toString('latin1');
    expect(content.startsWith('%PDF-')).toBe(true);
    expect(content.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(content).toMatch(/\/Type \/Page\b/);
    await mkdir('../output/pdf', { recursive: true });
    await writeFile('../output/pdf/invoice-qa.pdf', bytes);
  });
});

async function isdocAttachments(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loading = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  const pdf = await loading.promise;
  const attachments = [...((await pdf.getAttachments()) ?? [])];
  const contents = await Promise.all(
    attachments.map(async ([name]) =>
      new TextDecoder().decode((await pdf.getAttachmentContent(name)) ?? undefined),
    ),
  );
  await loading.destroy();
  return { names: attachments.map(([, file]) => file.filename), contents };
}

it('carries the invoice as an ISDOC attachment that accounting software can import', async () => {
  const bytes = await createIssuedInvoicePdfBuffer(
    fixture.invoice as LedgerInvoice,
    fixture.contact as Contact,
    fixture.profile.issuer,
    'cs-CZ',
    fixture.profile.defaults,
  );

  const { names, contents } = await isdocAttachments(bytes);

  expect(names).toEqual(['invoice.isdoc']);
  const read = parseIsdoc(contents[0], 'issued');
  expect(read.number).toBe(fixture.invoice.number);
  expect(read.totalWithVat).toBe(fixture.invoice.totalWithVat);
  expect(Buffer.from(bytes).toString('latin1')).toContain('/AFRelationship /Alternative');
});

it('prints an invoice in another currency without an ISDOC attachment', async () => {
  const bytes = await createIssuedInvoicePdfBuffer(
    { ...fixture.invoice, currency: 'EUR' } as LedgerInvoice,
    fixture.contact as Contact,
    fixture.profile.issuer,
    'cs-CZ',
    fixture.profile.defaults,
  );

  expect((await isdocAttachments(bytes)).names).toEqual([]);
});

it.each(['classic', 'minimal', 'modern', 'elegant', 'compact', 'bold'] as const)(
  'exports long nonpayer invoice content within the page in %s',
  async (design) => {
    const invoice = {
      ...fixture.invoice,
      vatPayer: false,
      number: 'FAKTURA-'.repeat(7) + '2026',
      vatAmount: 0,
      lines: fixture.invoice.lines.map((line) => ({
        ...line,
        description: 'DlouhýPopisBezMezer'.repeat(70),
        vatRatePercent: 0,
        lineVatAmount: 0,
        lineTotalWithoutVat: line.lineTotalWithVat,
      })),
    } as LedgerInvoice;
    const bytes = await createIssuedInvoicePdfBuffer(
      invoice,
      fixture.contact as Contact,
      fixture.profile.issuer,
      'cs-CZ',
      { invoiceDesign: design },
    );
    await mkdir('../output/pdf', { recursive: true });
    const path = `../output/pdf/nonpayer-${design}.pdf`;
    await writeFile(path, bytes);
    const text = execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });
    expect(text).toContain('Dodavatel není plátcem DPH.');
    expect(text).toContain('FAKTURA-');
    expect(text).toContain('DlouhýPopisBezMezer');
    expect(text).toContain('Celkem');
    const positioned = execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' });
    const words = [
      ...positioned.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)"/g),
    ];
    expect(words.length).toBeGreaterThan(50);
    expect(words.every((word) => Number(word[1]) >= 35 && Number(word[3]) <= 561)).toBe(true);
  },
);

it.each(['classic', 'minimal', 'modern', 'elegant', 'compact', 'bold'] as const)(
  'keeps a multipage nonpayer credit note readable in the %s design',
  async (design) => {
    const invoice = {
      ...fixture.invoice,
      documentType: 'creditNote',
      correctionReason: 'Vrácení služby',
      vatPayer: false,
      roundingDifference: 0,
      lines: Array.from({ length: 60 }, (_, index) => ({
        ...fixture.invoice.lines[0],
        description: `Vrácená služba ${index + 1}`,
        quantity: -1,
        unitPriceWithoutVat: 100,
        vatRatePercent: 0,
        lineTotalWithoutVat: -100,
        lineVatAmount: 0,
        lineTotalWithVat: -100,
      })),
    } as LedgerInvoice;
    const bytes = await createIssuedInvoicePdfBuffer(
      invoice,
      fixture.contact as Contact,
      fixture.profile.issuer,
      'cs-CZ',
      { invoiceDesign: design },
    );
    const path = `../output/pdf/credit-note-${design}.pdf`;
    await mkdir('../output/pdf', { recursive: true });
    await writeFile(path, bytes);
    const text = execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });
    expect(text).toContain('Dobropis');
    expect(text).toContain('Vrácení služby');
    expect(text).toContain('Vrácená služba 60');
    expect(text).toContain('Dodavatel není plátcem DPH.');
    expect(text).toMatch(/-6[ ,\u00a0]000[.,]00/);
    const positioned = execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' });
    const words = [
      ...positioned.matchAll(
        /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g,
      ),
    ];
    expect(
      words.every(
        (word) => Number(word[1]) >= 35 && Number(word[3]) <= 561 && Number(word[4]) < 800,
      ),
    ).toBe(true);
  },
);

it('marks a synthetic issuer invoice visibly as test output', async () => {
  const bytes = await createIssuedInvoicePdfBuffer(
    fixture.invoice as LedgerInvoice,
    fixture.contact as Contact,
    {
      ...fixture.profile.issuer,
      firstName: 'Testovací',
      lastName: 'Podnikatel',
      city: 'Testovací město',
      zip: '00000',
      accountNumber: '0000000000',
      bankCode: '0000',
      iban: '',
      swift: '',
    },
    'cs-CZ',
    { invoiceDesign: 'classic' },
    true,
  );
  await mkdir('../output/pdf', { recursive: true });
  const path = '../output/pdf/test-issuer.pdf';
  await writeFile(path, bytes);
  expect(execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' })).toContain(
    'TESTOVACÍ DOKLAD',
  );
});

it.each(['classic', 'minimal', 'modern', 'elegant', 'compact', 'bold'] as const)(
  'exports an English EU reverse-charge EUR invoice within the page in %s',
  async (design) => {
    const invoice = {
      ...fixture.invoice,
      vatPayer: true,
      vatRegime: 'euService',
      currency: 'EUR',
      language: 'en',
      roundingDifference: 0,
      textBeforeLines: 'We are invoicing you for the services provided:',
      lines: [
        {
          ...fixture.invoice.lines[0],
          description: 'Software architecture and consulting',
          quantity: 10,
          unit: 'hrs',
          unitPriceWithoutVat: 120,
          vatRatePercent: 0,
          lineTotalWithoutVat: 1200,
          lineVatAmount: 0,
          lineTotalWithVat: 1200,
        },
      ],
      totalWithoutVat: 1200,
      vatAmount: 0,
      totalWithVat: 1200,
    } as LedgerInvoice;
    const contact = {
      ...(fixture.contact as Contact),
      companyName: 'Berlin Client GmbH',
      country: '',
      ico: '',
      dic: 'DE123456789',
    };
    const bytes = await createIssuedInvoicePdfBuffer(
      invoice,
      contact,
      {
        ...fixture.profile.issuer,
        accountNumber: '123456789',
        bankCode: '2010',
        iban: '',
        swift: 'FIOBCZPPXXX',
      },
      'cs-CZ',
      { invoiceDesign: design },
    );
    await mkdir('../output/pdf', { recursive: true });
    const path = `../output/pdf/eu-english-${design}.pdf`;
    await writeFile(path, bytes);
    const text = execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });
    expect(text).toContain('Invoice — Tax Document');
    expect(text).toContain('Reverse charge');
    expect(text).toContain('DE123456789');
    expect(text).toContain('IBAN: CZ');
    expect(text).toContain('FIOBCZPPXXX');
    expect(text).toContain('Total due:');
    expect(text).toContain('Czechia');
    expect(text).not.toContain('Česká republika');
    expect(text).not.toContain('Odběratel');
    expect(text).not.toContain('Celkem k úhradě');
    const positioned = execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' });
    const words = [
      ...positioned.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)"/g),
    ];
    expect(words.length).toBeGreaterThan(40);
    expect(words.every((word) => Number(word[1]) >= 35 && Number(word[3]) <= 561)).toBe(true);
  },
);

it('prints a USD invoice for a US company with its postcode as written, no VAT columns and no reverse charge', async () => {
  const invoice = {
    ...fixture.invoice,
    vatPayer: true,
    vatRegime: 'nonEuService',
    currency: 'USD',
    language: 'en',
    roundingDifference: 0,
    lines: [
      {
        ...fixture.invoice.lines[0],
        description: 'Software development',
        quantity: 1,
        unitPriceWithoutVat: 5000,
        vatRatePercent: 0,
        lineTotalWithoutVat: 5000,
        lineVatAmount: 0,
        lineTotalWithVat: 5000,
      },
    ],
  } as LedgerInvoice;
  const customer = {
    ...(fixture.contact as Contact),
    companyName: 'Acme Inc.',
    zip: '94105',
    city: 'San Francisco, CA',
    country: 'USA',
    ico: '',
    dic: '',
  };
  await mkdir('../output/pdf', { recursive: true });
  const print = async (name: string, dic: string) => {
    const path = `../output/pdf/${name}.pdf`;
    await writeFile(
      path,
      await createIssuedInvoicePdfBuffer(
        { ...invoice, partnerDic: dic },
        { ...customer, dic },
        fixture.profile.issuer,
        'cs-CZ',
        { invoiceDesign: 'classic' },
      ),
    );
    return execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' });
  };

  const text = await print('non-eu-english', '');
  expect(text).toContain('94105 San Francisco, CA');
  expect(text).toMatch(/Not subject to Czech VAT\. Place of supply is outside the Czech Republic/);
  expect(text).toContain('5,000.00 $');
  expect(text).not.toContain('Reverse charge');
  expect(text).not.toContain('VAT %');
  expect(text).not.toContain('Tax ID');

  expect(await print('non-eu-english-tax-id', '12-3456789')).toContain('Tax ID: 12-3456789');
});

it('prints the customer order number on Czech and English PDFs only when filled', async () => {
  await mkdir('../output/pdf', { recursive: true });
  const czechWithOrder = await createIssuedInvoicePdfBuffer(
    { ...fixture.invoice, orderNumber: 'OBJ-2026-105' } as LedgerInvoice,
    fixture.contact as Contact,
    fixture.profile.issuer,
    'cs-CZ',
    { invoiceDesign: 'classic' },
  );
  const csPath = '../output/pdf/order-number-cs.pdf';
  await writeFile(csPath, czechWithOrder);
  const csText = execFileSync('pdftotext', [csPath, '-'], { encoding: 'utf8' });
  expect(csText).toContain('Číslo objednávky:');
  expect(csText).toContain('OBJ-2026-105');

  const czechWithoutOrder = await createIssuedInvoicePdfBuffer(
    { ...fixture.invoice, orderNumber: '' } as LedgerInvoice,
    fixture.contact as Contact,
    fixture.profile.issuer,
    'cs-CZ',
    { invoiceDesign: 'classic' },
  );
  const csEmptyPath = '../output/pdf/order-number-empty.pdf';
  await writeFile(csEmptyPath, czechWithoutOrder);
  const csEmptyText = execFileSync('pdftotext', [csEmptyPath, '-'], { encoding: 'utf8' });
  expect(csEmptyText).not.toContain('Číslo objednávky');

  const englishWithOrder = await createIssuedInvoicePdfBuffer(
    { ...fixture.invoice, language: 'en', orderNumber: 'PO-99881' } as LedgerInvoice,
    fixture.contact as Contact,
    fixture.profile.issuer,
    'cs-CZ',
    { invoiceDesign: 'classic' },
  );
  const enPath = '../output/pdf/order-number-en.pdf';
  await writeFile(enPath, englishWithOrder);
  const enText = execFileSync('pdftotext', [enPath, '-'], { encoding: 'utf8' });
  expect(enText).toContain('Order number:');
  expect(enText).toContain('PO-99881');
});

async function englishPdfText(registerEntry: string, name: string) {
  const bytes = await createIssuedInvoicePdfBuffer(
    { ...fixture.invoice, language: 'en' } as LedgerInvoice,
    fixture.contact as Contact,
    { ...fixture.profile.issuer, registerEntry },
    'cs-CZ',
    { invoiceDesign: 'classic' },
  );
  await mkdir('../output/pdf', { recursive: true });
  const path = `../output/pdf/${name}.pdf`;
  await writeFile(path, bytes);
  // Joins the lines a narrow column wraps.
  return execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
}

it('prints the register entry in English on an English invoice', async () => {
  const text = await englishPdfText(
    'Fyzická osoba zapsaná v živnostenském rejstříku.',
    'register-entry-default-en',
  );

  expect(text).toContain('Sole trader registered in the Czech Trade Licensing Register.');
  expect(text).not.toContain('živnostenském');
});

it('prints a register entry the user wrote unchanged on an English invoice', async () => {
  const text = await englishPdfText(
    'Zapsáno v obchodním rejstříku u Městského soudu v Praze, oddíl C, vložka 12345.',
    'register-entry-custom-en',
  );

  expect(text).toContain('Městského soudu v Praze, oddíl C, vložka 12345.');
});

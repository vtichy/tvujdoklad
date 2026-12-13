/// <reference types="node" />
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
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

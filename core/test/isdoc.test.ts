import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateXML } from 'xmllint-wasm';
import { ArchiveStorage } from '../src/archive.ts';
import { importDocuments } from '../src/import.ts';
import { isdocXml, parseIsdoc } from '../src/isdoc.ts';
import { VaultSession } from '../src/vault.ts';
import type { Contact, LedgerInvoice } from '../src/types.ts';
import fixture from '../../web/src/test-fixtures/pdf-invoice.json' with { type: 'json' };

const schema = await readFile(
  new URL('../../test-fixtures/isdoc-schema/isdoc-invoice-6.0.2.xsd', import.meta.url),
  'utf8',
);
const invoice = fixture.invoice as unknown as LedgerInvoice;
const customer = fixture.contact as unknown as Contact;
const issuer = fixture.profile.issuer;

async function assertValidIsdoc(xml: string) {
  const result = await validateXML({
    xml: [{ fileName: 'invoice.isdoc', contents: xml }],
    schema: [schema],
  });
  assert.equal(result.valid, true, result.errors.map((error) => error.message).join('\n'));
}

/** Saves the ISDOC as a document received from its supplier. */
async function importedIsdoc(xml: string) {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic ISDOC import password!');
  const result = await importDocuments(
    session,
    { documents: [parseIsdoc(xml, 'received')] },
    new File([xml], 'invoice.isdoc', { type: 'text/xml' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  return result.documents[0];
}

/** The supplier's final invoice for 100 000 CZK + 21 % after an advance of 60 500 CZK taxed earlier. */
function finalInvoiceAfterTaxedAdvance() {
  const final: LedgerInvoice = {
    ...invoice,
    roundingDifference: 0,
    lines: [
      {
        ...invoice.lines[0],
        quantity: 1,
        unitPriceWithoutVat: 100000,
        lineTotalWithoutVat: 100000,
        lineVatAmount: 21000,
        lineTotalWithVat: 121000,
      },
    ],
  };
  return isdocXml(final, customer, issuer)
    .replace(
      '<TaxTotal>',
      '<TaxedDeposits><TaxedDeposit><ID>ZAL-2026-001</ID><VariableSymbol>2026001</VariableSymbol>' +
        '<TaxableDepositAmount>50000.00</TaxableDepositAmount>' +
        '<TaxInclusiveDepositAmount>60500.00</TaxInclusiveDepositAmount>' +
        '<ClassifiedTaxCategory><Percent>21</Percent><VATCalculationMethod>0</VATCalculationMethod></ClassifiedTaxCategory>' +
        '</TaxedDeposit></TaxedDeposits><TaxTotal>',
    )
    .replace(
      '<AlreadyClaimedTaxExclusiveAmount>0.00</AlreadyClaimedTaxExclusiveAmount><AlreadyClaimedTaxInclusiveAmount>0.00</AlreadyClaimedTaxInclusiveAmount>' +
        '<DifferenceTaxExclusiveAmount>100000.00</DifferenceTaxExclusiveAmount><DifferenceTaxInclusiveAmount>121000.00</DifferenceTaxInclusiveAmount>',
      '<AlreadyClaimedTaxExclusiveAmount>50000.00</AlreadyClaimedTaxExclusiveAmount><AlreadyClaimedTaxInclusiveAmount>60500.00</AlreadyClaimedTaxInclusiveAmount>' +
        '<DifferenceTaxExclusiveAmount>50000.00</DifferenceTaxExclusiveAmount><DifferenceTaxInclusiveAmount>60500.00</DifferenceTaxInclusiveAmount>',
    )
    .replace('<PayableAmount>121000.00</PayableAmount>', '<PayableAmount>60500.00</PayableAmount>');
}

test('an invoice of a VAT payer is written as valid ISDOC with its tax and rounding', async () => {
  const xml = isdocXml(invoice, customer, issuer);

  await assertValidIsdoc(xml);
  assert.match(xml, /<TaxAmount>8675\.63<\/TaxAmount><\/TaxTotal>/);
  assert.match(xml, /<PayableRoundingAmount>-0\.13<\/PayableRoundingAmount>/);
  assert.match(xml, /<PayableAmount>49988\.00<\/PayableAmount>/);
});

test('an invoice of a non-payer is written as valid ISDOC outside VAT', async () => {
  const nonPayer: LedgerInvoice = {
    ...invoice,
    vatPayer: false,
    lines: invoice.lines.map((line) => ({
      ...line,
      vatRatePercent: 0,
      lineVatAmount: 0,
      lineTotalWithVat: line.lineTotalWithoutVat,
    })),
  };

  const xml = isdocXml(nonPayer, customer, { ...issuer, dic: '' });

  await assertValidIsdoc(xml);
  assert.match(xml, /<VATApplicable>false<\/VATApplicable>/);
  assert.doesNotMatch(xml, /TaxPointDate/);
});

test('a credit note is written in positive amounts and names the invoice it corrects', async () => {
  const creditNote: LedgerInvoice = {
    ...invoice,
    documentType: 'creditNote',
    correctionReason: 'Vrácení zboží <vadné> & poškozené',
    roundingDifference: 0,
    lines: [
      {
        ...invoice.lines[0],
        quantity: -6,
        lineTotalWithoutVat: -39660,
        lineVatAmount: -8328.6,
        lineTotalWithVat: -47988.6,
      },
    ],
  };

  const xml = isdocXml(creditNote, customer, issuer, 'E2E-2026-001');

  await assertValidIsdoc(xml);
  assert.match(xml, /<DocumentType>2<\/DocumentType>/);
  assert.match(xml, /<OriginalDocumentReference><ID>E2E-2026-001<\/ID>/);
  assert.match(xml, /<PayableAmount>47988\.60<\/PayableAmount>/);
  const read = parseIsdoc(xml, 'issued');
  assert.equal(read.totalWithVat, -47988.6);
  assert.equal(read.lines[0].quantity, -6);
});

test('a received ISDOC invoice is saved with its supplier, lines and totals', async () => {
  const { invoice: saved, warnings } = await importedIsdoc(isdocXml(invoice, customer, issuer));

  assert.equal(saved.number, 'E2E-2026-001');
  assert.equal(saved.partnerIco, issuer.ico);
  assert.equal(saved.dueDate, invoice.dueDate);
  assert.equal(saved.totalWithoutVat, 41312.5);
  assert.equal(saved.vatAmount, 8675.63);
  assert.equal(saved.totalWithVat, 49988);
  assert.deepEqual(
    saved.lines.map((line) => [line.description, line.quantity, line.unit, line.lineTotalWithVat]),
    [
      ['Konzultace', 6, 'hod', 47988.6],
      ['Administrace', 1, 'ks', 1999.53],
    ],
  );
  assert.deepEqual(warnings, []);
});

test('a final invoice keeps only the base and tax left after its taxed advance', async () => {
  const xml = finalInvoiceAfterTaxedAdvance();
  await assertValidIsdoc(xml);

  const { invoice: saved, warnings } = await importedIsdoc(xml);

  assert.equal(saved.totalWithoutVat, 50000);
  assert.equal(saved.vatAmount, 10500);
  assert.equal(saved.totalWithVat, 60500);
  assert(warnings.some((warning) => warning.includes('ZAL-2026-001')));
});

test('an advance paid without tax leaves the total of the document unchanged', async () => {
  const xml = isdocXml(invoice, customer, issuer)
    .replace('<PaidDepositsAmount>0.00<', '<PaidDepositsAmount>10000.00<')
    .replace('<PayableAmount>49988.00<', '<PayableAmount>39988.00<');

  const { invoice: saved, warnings } = await importedIsdoc(xml);

  assert.equal(saved.totalWithVat, 49988);
  assert(warnings.some((warning) => warning.includes('nezdaněnou zálohu')));
});

for (const [name, change] of [
  ['an advance invoice', ['<DocumentType>1<', '<DocumentType>4<']],
  [
    'a document in a foreign currency',
    ['<CurrRate>', '<ForeignCurrencyCode>EUR</ForeignCurrencyCode><CurrRate>'],
  ],
  ['a document from a foreign supplier', ['<IdentificationCode>CZ<', '<IdentificationCode>DE<']],
  [
    'a document under domestic reverse charge',
    ['<TaxCategory>', '<TaxCategory><LocalReverseChargeFlag>true</LocalReverseChargeFlag>'],
  ],
] as const)
  test(`${name} is refused`, () => {
    const xml = isdocXml(invoice, customer, issuer).replace(change[0], change[1]);

    assert.throws(() => parseIsdoc(xml, 'received'), /ISDOC_UNSUPPORTED/);
  });

test('a file that is not ISDOC is refused', () => {
  assert.throws(
    () => parseIsdoc('<html><body>Faktura</body></html>', 'received'),
    /ISDOC_UNSUPPORTED/,
  );
});

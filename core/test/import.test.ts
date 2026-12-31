import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArchiveStorage } from '../src/archive.ts';
import { importDocument } from '../src/import.ts';
import { calculateVat } from '../src/vat.ts';
import { VaultSession } from '../src/vault.ts';
import type { ExtractedDocument } from '../src/extraction.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const extracted: ExtractedDocument = JSON.parse(
  await readFile(new URL('../../test-fixtures/extracted-document.json', import.meta.url), 'utf8'),
);
const line = extracted.lines[0];

async function imported(document: ExtractedDocument) {
  return (await importedInto(document)).invoice;
}
async function importedInto(document: ExtractedDocument) {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const result = await importDocument(
    session,
    document,
    new File(['%PDF-synthetic'], 'synthetic.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  return { invoice: result.invoice, session, warnings: result.warnings };
}

test('a rounding the reader invents does not block a document whose lines give the printed total', async () => {
  const invoice = await imported({ ...extracted, roundingDifference: 0.01 });
  assert.equal(invoice.totalWithVat, 1210);
  assert.equal(invoice.roundingDifference, 0);
});

test('the printed total decides the rounding when the reader reports another one', async () => {
  // A telecom bill: the period costs 483.17, the amount payable is rounded to 483.00.
  const invoice = await imported({
    ...extracted,
    totalWithoutVat: 399.31,
    vatAmount: 83.86,
    totalWithVat: 483,
    roundingDifference: -0.6,
    lines: [
      {
        ...line,
        unitPriceWithoutVat: 399.31,
        totalWithoutVat: 399.31,
        vatAmount: 83.86,
        totalWithVat: 483.17,
      },
    ],
  });
  assert.equal(invoice.roundingDifference, -0.17);
  assert.equal(invoice.totalWithVat, 483);
  assert.equal(invoice.lines[0].lineVatAmount, 83.86);
});

test('a printed total further from the lines than any rounding is refused', async () => {
  await assert.rejects(
    imported({ ...extracted, totalWithVat: 1209, roundingDifference: -1 }),
    /INCONSISTENT_DOCUMENT_TOTALS/,
  );
});

test('a reverse-charge line printed without a rate and without tax is recorded at 0 %', async () => {
  const invoice = await imported({
    ...extracted,
    partner: { ...extracted.partner, ico: null, dic: 'PL5252674798', country: 'PL' },
    vatRegime: 'euService',
    reverseChargeVatRatePercent: 21,
    totalWithoutVat: 97,
    vatAmount: 0,
    totalWithVat: 97,
    lines: [
      {
        ...line,
        unitPriceWithoutVat: 97,
        vatRatePercent: null,
        totalWithoutVat: 97,
        vatAmount: 0,
        totalWithVat: 97,
      },
    ],
  });
  assert.equal(invoice.lines[0].vatRatePercent, 0);
  assert.equal(invoice.vatRegime, 'euService');
  await assert.rejects(
    imported({ ...extracted, lines: [{ ...line, vatRatePercent: null }] }),
    /AI_DOCUMENT_INCOMPLETE/,
  );
});

test('a service bill with bases per line and tax only in the summary is imported with computed line tax', async () => {
  const base = (description: string, totalWithoutVat: number) => ({
    ...line,
    description,
    unitPriceWithoutVat: totalWithoutVat,
    totalWithoutVat,
    vatAmount: null,
    totalWithVat: null,
  });
  const invoice = await imported({
    ...extracted,
    totalWithoutVat: 809.61,
    vatAmount: 170.02,
    totalWithVat: 979.63,
    roundingDifference: null,
    lines: [
      base('Internet', 250.61),
      base('Data', 325.03),
      base('Televize', 156.24),
      base('Hodinky', 77.73),
    ],
  });
  assert.equal(invoice.totalWithVat, 979.63);
  assert.equal(invoice.vatAmount, 170.02);
});

test('a country the reader misspells stays empty with a warning', async () => {
  const country = async (name: string) => {
    const partner = { ...extracted.partner, ico: null, dic: null, country: name };
    const { session, warnings } = await importedInto({ ...extracted, partner });
    return { saved: (await session.read()).contacts[0].country, warnings: warnings.join(' ') };
  };
  assert.equal((await country('Germany')).saved, 'DE');
  const unknown = await country('Germny');
  assert.equal(unknown.saved, '');
  assert.match(unknown.warnings, /Germny/);
});

test('dates more than a year apart are flagged for checking against the original', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const result = await importDocument(
    session,
    { ...extracted, issueDate: '2018-10-26', taxableDate: '2026-10-18' },
    new File(['%PDF-synthetic'], 'receipt.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'receipt', receivedDate: null },
    (await session.manifest()).id,
  );
  assert(result.warnings.some((warning) => warning.includes('více než rok')));
});

test('a final invoice that deducts a taxed advance in full is saved with zero base and tax', async () => {
  const { invoice, session, warnings } = await importedInto({
    ...extracted,
    advanceTaxDocumentNumbers: ['ZAL-2026-001'],
    totalWithoutVat: 0,
    vatAmount: 0,
    totalWithVat: 0,
    lines: [
      line,
      {
        ...line,
        description: 'Odpočet uhrazené zálohy',
        quantity: null,
        unit: null,
        unitPriceWithoutVat: null,
        totalWithoutVat: -1000,
        vatAmount: -210,
        totalWithVat: -1210,
      },
    ],
  });
  assert.equal(invoice.totalWithoutVat, 0);
  assert.equal(invoice.vatAmount, 0);
  assert.equal(invoice.totalWithVat, 0);
  assert.equal(invoice.documentType, 'invoice');
  assert(
    warnings.some((warning) => warning.includes('ZAL-2026-001') && warning.includes('nahrajte')),
  );
  // The tax belongs to the advance tax document, so this one adds nothing to the period.
  const data = await session.read();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  const period = calculateVat(data, { type: 'quarter', year: 2026, quarter: 4 });
  assert.equal(period.returnInputVat, 0);
});

test('a unit price printed with VAT is replaced by the price that gives the line base', async () => {
  // A fuel receipt: 55.16 l at 39.90 CZK including VAT.
  const invoice = await imported({
    ...extracted,
    documentType: 'receipt',
    totalWithoutVat: 1818.93,
    vatAmount: 381.97,
    totalWithVat: 2200.9,
    lines: [
      {
        ...line,
        quantity: 55.16,
        unit: 'l',
        unitPriceWithoutVat: 39.9,
        totalWithoutVat: 1818.93,
        vatAmount: 381.97,
        totalWithVat: 2200.9,
      },
    ],
  });
  assert.equal(invoice.lines[0].unitPriceWithoutVat, 32.975526);
  assert.equal(invoice.lines[0].lineTotalWithoutVat, 1818.93);
  assert.equal(invoice.totalWithVat, 2200.9);
});

test('a line whose tax does not follow from its base and rate is refused', async () => {
  const mismatched = {
    ...extracted,
    totalWithoutVat: 100,
    vatAmount: 50,
    totalWithVat: 150,
    lines: [
      { ...line, unitPriceWithoutVat: 100, totalWithoutVat: 100, vatAmount: 50, totalWithVat: 150 },
    ],
  };

  await assert.rejects(imported(mismatched), /INCONSISTENT_DOCUMENT_TOTALS/);
});

test('importing a receipt without IČO or DIČ reuses an existing contact with a matching normalized name', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const first = await importDocument(
    session,
    {
      ...extracted,
      number: 'ALZA-1',
      partner: { ...extracted.partner, name: 'Alza.cz a.s.', ico: '27082440', dic: 'CZ27082440' },
    },
    new File(['%PDF-first'], 'alza-1.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  const second = await importDocument(
    session,
    {
      ...extracted,
      number: 'ALZA-2',
      partner: { ...extracted.partner, name: 'ALZA.CZ, a. s.', ico: null, dic: null },
    },
    new File(['%PDF-second'], 'alza-2.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'receipt', receivedDate: null },
    (await session.manifest()).id,
  );

  assert.equal(second.invoice.partnerId, first.invoice.partnerId);
  assert.equal((await session.read()).contacts.length, 1);
});

test('a matching company name never merges two suppliers with different IČO', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const first = await importDocument(
    session,
    {
      ...extracted,
      number: 'ACME-1',
      partner: { ...extracted.partner, name: 'Acme s.r.o.', ico: '11111111', dic: '' },
    },
    new File(['%PDF-first'], 'acme-1.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  const second = await importDocument(
    session,
    {
      ...extracted,
      number: 'ACME-2',
      partner: { ...extracted.partner, name: 'ACME, s.r.o.', ico: '22222222', dic: '' },
    },
    new File(['%PDF-second'], 'acme-2.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );

  assert.notEqual(second.invoice.partnerId, first.invoice.partnerId);
  assert.equal((await session.read()).contacts.length, 2);
});

/** Evidence whose profile deducts 80 % of VAT on vehicle documents, ready to import received ones. */
async function evidenceWithVehicleDeduction() {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  await session.mutate((data) => {
    data.profile.defaults.vehicleVatDeductionRatio = 0.8;
  });
  const vaultId = (await session.manifest()).id;
  return (document: ExtractedDocument) =>
    importDocument(
      session,
      document,
      new File([`%PDF-${document.number}`], 'synthetic.pdf', { type: 'application/pdf' }),
      { kind: 'received', documentType: 'invoice', receivedDate: null },
      vaultId,
    );
}

test('an imported vehicle document takes the deduction set in the profile', async () => {
  const importReceived = await evidenceWithVehicleDeduction();

  const fuel = await importReceived({ ...extracted, number: 'FUEL-1', vehicleRelated: true });
  const other = await importReceived({ ...extracted, number: 'OTHER-1', vehicleRelated: false });

  assert.equal(fuel.invoice.vatDeductionRatio, 0.8);
  assert.match(fuel.warnings.join(' '), /poměrný odpočet DPH 80\u00a0%/);
  assert.equal(other.invoice.vatDeductionRatio, 1);
  assert.deepEqual(other.warnings, []);
});

test('an imported credit note keeps the deduction of its original', async () => {
  const importReceived = await evidenceWithVehicleDeduction();
  await importReceived({ ...extracted, number: 'FUEL-1', vehicleRelated: true });

  const { invoice } = await importReceived({
    ...extracted,
    number: 'FUEL-1-CN',
    documentType: 'creditNote',
    originalInvoiceNumber: 'FUEL-1',
    vehicleRelated: false,
    totalWithoutVat: -1000,
    vatAmount: -210,
    totalWithVat: -1210,
    lines: [
      { ...line, quantity: -2, totalWithoutVat: -1000, vatAmount: -210, totalWithVat: -1210 },
    ],
  });

  assert.equal(invoice.vatDeductionRatio, 0.8);
});

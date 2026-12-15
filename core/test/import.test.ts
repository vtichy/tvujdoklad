import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArchiveStorage } from '../src/archive.ts';
import { importDocuments } from '../src/import.ts';
import { deleteEntity } from '../src/ledger.ts';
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
  const result = await importDocuments(
    session,
    { documents: [document] },
    new File(['%PDF-synthetic'], 'synthetic.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  return { invoice: result.documents[0].invoice, session, warnings: result.documents[0].warnings };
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

test('dates more than a year apart are flagged for checking against the original', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const result = await importDocuments(
    session,
    { documents: [{ ...extracted, issueDate: '2018-10-26', taxableDate: '2026-10-18' }] },
    new File(['%PDF-synthetic'], 'receipt.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'receipt', receivedDate: null },
    (await session.manifest()).id,
  );
  assert(result.documents[0].warnings.some((warning) => warning.includes('více než rok')));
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
  const first = await importDocuments(
    session,
    {
      documents: [
        {
          ...extracted,
          number: 'ALZA-1',
          partner: {
            ...extracted.partner,
            name: 'Alza.cz a.s.',
            ico: '27082440',
            dic: 'CZ27082440',
          },
        },
      ],
    },
    new File(['%PDF-first'], 'alza-1.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  const second = await importDocuments(
    session,
    {
      documents: [
        {
          ...extracted,
          number: 'ALZA-2',
          partner: { ...extracted.partner, name: 'ALZA.CZ, a. s.', ico: null, dic: null },
        },
      ],
    },
    new File(['%PDF-second'], 'alza-2.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'receipt', receivedDate: null },
    (await session.manifest()).id,
  );

  assert.equal(second.documents[0].invoice.partnerId, first.documents[0].invoice.partnerId);
  assert.equal((await session.read()).contacts.length, 1);
});

test('a matching company name never merges two suppliers with different IČO', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const first = await importDocuments(
    session,
    {
      documents: [
        {
          ...extracted,
          number: 'ACME-1',
          partner: { ...extracted.partner, name: 'Acme s.r.o.', ico: '11111111', dic: '' },
        },
      ],
    },
    new File(['%PDF-first'], 'acme-1.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  const second = await importDocuments(
    session,
    {
      documents: [
        {
          ...extracted,
          number: 'ACME-2',
          partner: { ...extracted.partner, name: 'ACME, s.r.o.', ico: '22222222', dic: '' },
        },
      ],
    },
    new File(['%PDF-second'], 'acme-2.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );

  assert.notEqual(second.documents[0].invoice.partnerId, first.documents[0].invoice.partnerId);
  assert.equal((await session.read()).contacts.length, 2);
});

const receipts = {
  documents: [
    { ...extracted, documentType: 'receipt' as const, number: null },
    {
      ...extracted,
      documentType: 'receipt' as const,
      number: null,
      totalWithoutVat: 500,
      vatAmount: 105,
      totalWithVat: 605,
      lines: [
        {
          ...line,
          description: 'Kancelářské potřeby',
          quantity: 1,
          unitPriceWithoutVat: 500,
          totalWithoutVat: 500,
          vatAmount: 105,
          totalWithVat: 605,
        },
      ],
    },
  ],
};

async function importedReceipts() {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const importScan = async () =>
    importDocuments(
      session,
      receipts,
      new File(['%PDF-multi-receipts'], 'uctenky.pdf', { type: 'application/pdf' }),
      { kind: 'received', documentType: 'receipt', receivedDate: null },
      (await session.manifest()).id,
    );
  return { session, importScan, first: await importScan() };
}

test('unnumbered receipts scanned into one file are saved as separate documents', async () => {
  const { session, first } = await importedReceipts();

  assert.equal(first.failed.length, 0);
  assert.deepEqual(
    first.documents.map((item) => item.invoice.number),
    ['uctenky-1', 'uctenky-2'],
  );
  assert.equal((await session.read()).history.length, 1);
});

test('uploading the same file again adds no document', async () => {
  const { session, importScan } = await importedReceipts();

  const replay = await importScan();

  assert.equal(replay.documents.length, 2);
  assert(replay.documents.every((item) => item.duplicate));
  assert.equal((await session.read()).invoices.length, 2);
});

test('uploading the same file again restores only the document deleted in the meantime', async () => {
  const { session, importScan, first } = await importedReceipts();
  await session.mutate((data) => deleteEntity(data, 'invoices', first.documents[0].invoice.id));

  const replay = await importScan();

  assert.deepEqual(
    replay.documents.map((item) => [item.invoice.number, item.duplicate]),
    [
      ['uctenky-1', false],
      ['uctenky-2', true],
    ],
  );
  const data = await session.read();
  assert.equal(data.invoices.length, 2);
  for (const invoice of data.invoices)
    assert.equal(
      new TextDecoder().decode(await session.attachment(invoice.attachments[0].id)),
      '%PDF-multi-receipts',
    );
});

test('a credit note listed before its original invoice in the same file is linked and saved', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const creditNote: ExtractedDocument = {
    ...extracted,
    documentType: 'creditNote',
    originalInvoiceNumber: 'SYN-2026-001',
    number: 'SYN-2026-CN1',
    totalWithoutVat: -1000,
    vatAmount: -210,
    totalWithVat: -1210,
    lines: [
      {
        ...line,
        quantity: -2,
        totalWithoutVat: -1000,
        vatAmount: -210,
        totalWithVat: -1210,
      },
    ],
  };
  const result = await importDocuments(
    session,
    { documents: [creditNote, extracted] },
    new File(['%PDF-cn-and-orig'], 'bundle.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  assert.equal(result.documents.length, 2);
  assert.equal(result.failed.length, 0);
  const [savedCreditNote, savedOriginal] = result.documents.map((item) => item.invoice);
  assert.equal(savedCreditNote.documentType, 'creditNote');
  assert.equal(savedCreditNote.originalInvoiceId, savedOriginal.id);
});

test('an unreadable document in a file leaves the readable ones saved', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  const bad: ExtractedDocument = {
    ...extracted,
    number: 'BAD-2026-001',
    partner: { ...extracted.partner, name: 'Orphan s.r.o.', ico: '99999999', dic: 'CZ99999999' },
    totalWithVat: 999,
  };
  const result = await importDocuments(
    session,
    { documents: [extracted, bad] },
    new File(['%PDF-partial'], 'partial.pdf', { type: 'application/pdf' }),
    { kind: 'received', documentType: 'invoice', receivedDate: null },
    (await session.manifest()).id,
  );
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].invoice.number, 'SYN-2026-001');
  assert.deepEqual(result.failed, [
    {
      index: 1,
      number: 'BAD-2026-001',
      partnerName: 'Orphan s.r.o.',
      code: 'INCONSISTENT_DOCUMENT_TOTALS',
    },
  ]);
  const data = await session.read();
  assert.equal(data.invoices.length, 1);
  assert.equal(data.contacts.length, 1);
});

test('an extraction with zero documents is refused', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic import rules password!');
  await assert.rejects(
    importDocuments(
      session,
      { documents: [] },
      new File(['%PDF-empty'], 'empty.pdf', { type: 'application/pdf' }),
      { kind: 'received', documentType: 'invoice', receivedDate: null },
      (await session.manifest()).id,
    ),
    /INVALID_EXTRACTION/,
  );
});

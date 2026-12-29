import test from 'node:test';
import assert from 'node:assert/strict';
import { putContact, putInvoice } from '../src/ledger.ts';
import { ledgerVersion, migrateLedger } from '../src/migrations.ts';
import { assertLedger, emptyLedger } from '../src/model.ts';
import type { AppProfile, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

/** Evidence as format version 2 stored it: documents without partner and supplier copies. */
function savedInVersion2() {
  const data = { ...emptyLedger(), profile: structuredClone(golden.profile) as AppProfile };
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  const payload = {
    ...(golden.ledger.invoices[0] as LedgerInvoiceWritePayload),
    partnerId: contact.id,
  };
  putInvoice(data, { ...payload, id: crypto.randomUUID(), kind: 'issued' });
  putInvoice(data, { ...payload, id: crypto.randomUUID(), kind: 'received', number: 'FP-1' });

  const old = structuredClone(data) as unknown as {
    version: number;
    profile: { defaults: Record<string, unknown> };
    invoices: Record<string, unknown>[];
  };
  old.version = 2;
  old.profile.defaults.currency = 'CZK';
  delete old.profile.defaults.vehicleVatDeductionRatio;
  for (const invoice of old.invoices) {
    delete invoice.partner;
    delete invoice.issuer;
    delete invoice.language;
    delete invoice.orderNumber;
  }
  return { old, contact, issuer: data.profile.issuer };
}

test('evidence saved in format version 2 opens with every document holding its partner, supplier and language', () => {
  const { old, contact, issuer } = savedInVersion2();

  migrateLedger(old);

  assertLedger(old);
  assert.equal(old.version, ledgerVersion);
  const [issued, received] = old.invoices;
  assert.deepEqual(issued.partner, contact);
  assert.deepEqual(issued.issuer, issuer);
  assert.equal(issued.language, 'cs');
  assert.equal(issued.orderNumber, '');
  assert.deepEqual(received.partner, contact);
  assert.equal(received.issuer, null);
  assert.equal(received.language, 'cs');
  assert.equal(received.orderNumber, '');
  assert.equal('currency' in old.profile.defaults, false);
});

test('evidence saved in format version 3 defaults missing invoice language to Czech while keeping explicit English', () => {
  const { old } = savedInVersion2();
  migrateLedger(old);
  const v3 = structuredClone(old) as unknown as {
    version: number;
    invoices: Record<string, unknown>[];
  };
  v3.version = 3;
  delete v3.invoices[0].language;
  v3.invoices[1].language = 'cs';

  migrateLedger(v3);

  assertLedger(v3);
  assert.equal(v3.invoices[0].language, 'cs');
  assert.equal(v3.invoices[1].language, 'cs');
});

test('evidence saved in format version 4 defaults missing orderNumber to empty while keeping existing values', () => {
  const { old } = savedInVersion2();
  migrateLedger(old);
  const v4 = structuredClone(old) as unknown as {
    version: number;
    invoices: Record<string, unknown>[];
  };
  v4.version = 4;
  v4.invoices[0].orderNumber = 'OBJ-2026-42';
  delete v4.invoices[1].orderNumber;

  migrateLedger(v4);

  assertLedger(v4);
  assert.equal(v4.invoices[0].orderNumber, 'OBJ-2026-42');
  assert.equal(v4.invoices[1].orderNumber, '');
});

test('evidence saved in format version 5 keeps the full deduction for vehicle documents', () => {
  const { old } = savedInVersion2();
  migrateLedger(old);
  old.version = 5;
  delete old.profile.defaults.vehicleVatDeductionRatio;

  migrateLedger(old);

  assertLedger(old);
  assert.equal(old.profile.defaults.vehicleVatDeductionRatio, 1);
});

test('evidence saved in format version 6 gets unit prices of received documents that give the line base', () => {
  const { old } = savedInVersion2();
  migrateLedger(old);
  old.version = 6;
  const [issued, received] = old.invoices as { lines: Record<string, unknown>[] }[];
  const issuedBefore = structuredClone(issued);
  const fuel = {
    ...received.lines[0],
    quantity: 55.16,
    vatRatePercent: 21,
    lineTotalWithoutVat: 1818.93,
    lineVatAmount: 381.97,
    lineTotalWithVat: 2200.9,
  };
  received.lines = [
    { ...fuel, unitPriceWithoutVat: 39.9 },
    { ...fuel, unitPriceWithoutVat: 32.9755 },
  ];

  migrateLedger(old);

  assertLedger(old);
  assert.deepEqual(received.lines, [
    { ...fuel, unitPriceWithoutVat: 32.975526 },
    { ...fuel, unitPriceWithoutVat: 32.9755 },
  ]);
  assert.deepEqual(issued, issuedBefore);
});

test('a document restored from history into current evidence is upgraded as well', () => {
  const { old } = savedInVersion2();
  old.version = ledgerVersion;

  migrateLedger(old, 2);

  assertLedger(old);
});

test('evidence saved by a newer program is refused unchanged', () => {
  const { old } = savedInVersion2();
  old.version = ledgerVersion + 1;
  const untouched = structuredClone(old);

  migrateLedger(old);

  assert.deepEqual(old, untouched);
  assert.throws(() => assertLedger(old), /UNSUPPORTED_VAULT_VERSION/);
});

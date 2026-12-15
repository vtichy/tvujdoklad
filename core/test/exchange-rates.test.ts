import test from 'node:test';
import assert from 'node:assert/strict';
import { VaultSession } from '../src/vault.ts';
import { ArchiveStorage } from '../src/archive.ts';
import { emptyLedger } from '../src/model.ts';
import { requiredRates, ensureRates, parseRates, setRate } from '../src/exchange-rates.ts';
import { readFile } from 'node:fs/promises';
const golden = JSON.parse(
  await readFile(
    new URL('../../web/src/test-fixtures/local-vat-golden.json', import.meta.url),
    'utf8',
  ),
);
function foreignLedger() {
  const data = emptyLedger();
  data.profile = golden.profile;
  data.contacts = golden.ledger.contacts;
  const invoice = golden.ledger.invoices.find(
    (item: { vatRegime: string; currency: string }) => item.vatRegime === 'euService',
  );
  assert(invoice);
  data.invoices = [
    {
      ...invoice,
      currency: 'EUR',
      language: 'cs',
      orderNumber: '',
      issueDate: '2026-10-02',
      taxableDate: '2026-10-02',
      receivedDate: '2026-10-02',
    },
  ];
  return data;
}

test('missing period rates load once from the bank, normalize currency units and remain usable offline', async () => {
  const data = foreignLedger();
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic exchange rates password!', data);
  assert.deepEqual(requiredRates(await session.read(), { year: 2026, type: 'month', month: 10 }), [
    'EUR:2026-10-02',
  ]);
  let calls = 0;
  const request: typeof fetch = async (input) => {
    calls++;
    assert.equal(input, '/api/exchange-rates?date=2026-10-02');
    return Response.json({
      rates: [
        { validFor: '2026-10-02', currencyCode: 'EUR', amount: 1, rate: 25.17 },
        { validFor: '2026-10-02', currencyCode: 'PLN', amount: 100, rate: 589.5 },
      ],
    });
  };
  await ensureRates(session, { year: 2026, type: 'month', month: 10 }, request);
  assert.equal((await session.read()).exchangeRates['EUR:2026-10-02'], '25.17');
  assert.equal(
    parseRates(
      { rates: [{ validFor: '2026-10-02', currencyCode: 'PLN', amount: 100, rate: 589.5 }] },
      '2026-10-02',
    )['PLN:2026-10-02'],
    '5.895',
  );
  await ensureRates(session, { year: 2026, type: 'month', month: 10 }, async () => {
    throw new Error('Offline');
  });
  assert.equal(calls, 1);
  assert.deepEqual(
    requiredRates(await session.read(), { year: 2026, type: 'month', month: 9 }),
    [],
  );
});

test('a later credit note uses its original invoice rate while belonging to its own tax period', () => {
  const data = emptyLedger();
  const sample = golden.ledger.invoices.find(
    (item: { vatRegime: string }) => item.vatRegime === 'euService',
  );
  const original = {
    ...sample,
    id: crypto.randomUUID(),
    number: 'PLN-ORIGINAL',
    currency: 'PLN',
    documentType: 'invoice',
    issueDate: '2026-09-28',
    taxableDate: '2026-09-28',
    receivedDate: '2026-09-28',
  };
  const correction = {
    ...original,
    id: crypto.randomUUID(),
    number: 'PLN-CORRECTION',
    documentType: 'creditNote',
    originalInvoiceId: original.id,
    correctionDate: '2026-10-09',
    issueDate: '2026-10-09',
    taxableDate: '2026-10-09',
    receivedDate: '2026-10-09',
  };
  data.invoices = [original, correction];
  assert.deepEqual(requiredRates(data, { type: 'quarter', year: 2026, quarter: 3 }), [
    'PLN:2026-09-28',
  ]);
  assert.deepEqual(requiredRates(data, { type: 'quarter', year: 2026, quarter: 4 }), [
    'PLN:2026-09-28',
  ]);
});

for (const field of ['rate', 'amount'])
  test(`an overflowing bank ${field} leaves evidence unchanged and permits a manual fallback`, async () => {
    const session = new VaultSession(new ArchiveStorage());
    const password = 'Synthetic invalid bank response password!';
    await session.create(password, foreignLedger());
    const before = await session.manifest();
    await assert.rejects(
      ensureRates(
        session,
        { year: 2026, type: 'month', month: 10 },
        async () =>
          new Response(
            `{"rates":[{"validFor":"2026-10-02","currencyCode":"EUR","rate":${field === 'rate' ? '1e400' : '25'},"amount":${field === 'amount' ? '1e400' : '1'}}]}`,
            { headers: { 'Content-Type': 'application/json' } },
          ),
      ),
      { message: 'EXCHANGE_RATE_NOT_FOUND' },
    );
    assert.equal((await session.manifest()).revision, before.revision);
    assert.deepEqual((await session.read()).exchangeRates, {});
    await session.mutate((data) => setRate(data, 'EUR', '2026-10-02', '25.1700'));
    const reopened = new VaultSession(new ArchiveStorage(await session.export()));
    await reopened.unlock(password);
    assert.equal((await reopened.read()).exchangeRates['EUR:2026-10-02'], '25.17');
    await ensureRates(reopened, { year: 2026, type: 'month', month: 10 }, async () => {
      throw new Error('Offline');
    });
  });

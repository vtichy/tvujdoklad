import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, readdir, chmod, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { VaultSession } from '../../core/src/vault.ts';
import { ArchiveStorage } from '../../core/src/archive.ts';
import { emptyLedger } from '../../core/src/model.ts';
import { invoice, contact, document } from '../schemas.ts';
import { MAX_ATTACHMENT_BYTES } from '../../core/src/limits.ts';
import { FileStorage } from '../storage.ts';
import { createMcpServer } from '../server.ts';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type {
  AppProfile,
  Contact,
  LedgerInvoice,
  VatCalculateResponse,
  TaxExport,
} from '../../core/src/types.ts';
import type { LocalAttachment } from '../../core/src/model.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const password = 'Synthetic MCP vault password 2026!';
const launch: string[] = process.env.MCP_TEST_LAUNCH
  ? JSON.parse(process.env.MCP_TEST_LAUNCH)
  : [fileURLToPath(new URL('../main.ts', import.meta.url))];
const period = { type: 'month', year: 2026, month: 10 } as const;
const contactInput = contact.parse({
  ...golden.ledger.contacts.find((item) => item.dic.startsWith('CZ'))!,
  id: '',
});
function invoiceInput(partnerId: string) {
  const source = {
    ...golden.ledger.invoices.find((item) => item.kind === 'issued')!,
    id: '',
    partnerId,
    partner: null,
    issuer: null,
    number: 'MCP-001',
    issueDate: '2026-10-02',
    taxableDate: '2026-10-02',
    receivedDate: '2026-10-02',
    dueDate: '2026-10-16',
    lines: [
      {
        id: '',
        sortOrder: 1,
        description: 'Synthetic service',
        quantity: 1,
        unit: 'ks',
        unitPriceWithoutVat: 10000,
        vatRatePercent: 21,
        lineTotalWithoutVat: 10000,
        lineVatAmount: 2100,
        lineTotalWithVat: 12100,
      },
    ],
  };
  return invoice.parse(
    Object.fromEntries(
      Object.keys(invoice.shape).map((key) => [key, (source as Record<string, unknown>)[key]]),
    ),
  );
}
async function fixture(t: test.TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'tvujdoklad-mcp-'));
  const vault = join(directory, 'working.vault');
  const secret = join(directory, 'password');
  const session = new VaultSession(new ArchiveStorage());
  await session.create(password, { ...emptyLedger(), profile: golden.profile as AppProfile });
  const initial = await session.export();
  await writeFile(vault, initial, { mode: 0o600 });
  await writeFile(secret, password, { mode: 0o600 });
  const clients = new Set<Client>();
  t.after(async () => {
    for (const client of clients) await client.close();
    await rm(directory, { recursive: true, force: true });
  });
  const args = (write = false) => [
    ...launch,
    '--vault',
    vault,
    '--password-file',
    secret,
    ...(write ? ['--write'] : []),
  ];
  async function connect(write = true) {
    const client = new Client({ name: 'synthetic-archive-agent', version: '1.0' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: args(write),
      stderr: 'pipe',
    });
    let diagnostics = '';
    transport.stderr?.on('data', (bytes) => {
      diagnostics += bytes.toString();
    });
    await client.connect(transport);
    clients.add(client);
    return {
      client,
      close: async () => {
        await client.close();
        clients.delete(client);
      },
      diagnostics: () => diagnostics,
    };
  }
  async function read() {
    const fresh = new VaultSession(new ArchiveStorage(await readFile(vault)));
    await fresh.unlock(password);
    return fresh;
  }
  return { directory, vault, secret, initial, args, connect, read };
}
async function call<T>(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { text: string }[])[0].text;
  assert(!result.isError, text);
  return JSON.parse(text) as T;
}
async function error(client: Client, name: string, args: Record<string, unknown>, code: string) {
  const result = await client.callTool({ name, arguments: args });
  assert(result.isError);
  assert.equal(JSON.parse((result.content as { text: string }[])[0].text).code, code);
}

test('stdio mutations persist through the same core, retain encrypted originals and safely retry every creation after restart', async (t) => {
  const f = await fixture(t);
  let connection = await f.connect();
  const createContact = { operationId: crypto.randomUUID(), contact: contactInput };
  const partner = await call<Contact>(connection.client, 'save_contact', createContact);
  const createInvoice = { operationId: crypto.randomUUID(), invoice: invoiceInput(partner.id) };
  const saved = await call<LedgerInvoice>(connection.client, 'save_invoice', createInvoice);
  const attach = {
    operationId: crypto.randomUUID(),
    invoiceId: saved.id,
    name: 'synthetic.pdf',
    mimeType: 'application/pdf',
    base64: Buffer.from('%PDF-1.4 SENSITIVE_SYNTHETIC_MCP_MARKER').toString('base64'),
  };
  const original = await call<LocalAttachment>(connection.client, 'attach_document', attach);
  const payment = {
    operationId: crypto.randomUUID(),
    id: crypto.randomUUID(),
    invoiceId: saved.id,
    paymentDate: '2026-10-08',
    amount: 12100,
    note: 'Synthetic evidenced bank payment',
  };
  await call(connection.client, 'record_payment', payment);
  await connection.close();
  // Treat all previous responses as lost: retry the original operation IDs after a new process opens the archive.
  connection = await f.connect();
  assert.equal(
    (await call<Contact>(connection.client, 'save_contact', createContact)).id,
    partner.id,
  );
  await call(connection.client, 'save_contact', {
    ...createContact,
    contact: Object.fromEntries(Object.entries(contactInput).reverse()),
  });
  assert.equal(
    (await call<LedgerInvoice>(connection.client, 'save_invoice', createInvoice)).id,
    saved.id,
  );
  assert.equal(
    (await call<LocalAttachment>(connection.client, 'attach_document', attach)).id,
    original.id,
  );
  await call(connection.client, 'attach_document', { ...attach, operationId: crypto.randomUUID() });
  await call(connection.client, 'record_payment', payment);
  await call(connection.client, 'record_payment', { ...payment, operationId: crypto.randomUUID() });
  await error(
    connection.client,
    'record_payment',
    { ...payment, operationId: crypto.randomUUID(), amount: 12000 },
    'IDEMPOTENCY_CONFLICT',
  );
  await error(
    connection.client,
    'save_contact',
    { ...createContact, contact: { ...contactInput, companyName: 'Changed request' } },
    'IDEMPOTENCY_CONFLICT',
  );
  assert.equal(
    (await call<{ total: number }>(connection.client, 'list_invoices', { query: original.sha256 }))
      .total,
    1,
  );
  const document = await call<{ base64: string }>(connection.client, 'read_document', {
    id: original.id,
  });
  assert.equal(document.base64, attach.base64);
  const detail = await call<{ originals: unknown[]; payments: unknown[] }>(
    connection.client,
    'get_invoice',
    { id: saved.id },
  );
  assert.equal(detail.originals.length, 1);
  assert.equal(detail.payments.length, 1);
  const data = await (await f.read()).read();
  assert.equal(data.contacts.length, 1);
  assert.equal(data.invoices.length, 1);
  assert.equal(data.attachments.length, 1);
  assert.equal(data.payments.length, 1);
  assert(!connection.diagnostics().includes('SENSITIVE_SYNTHETIC_MCP_MARKER'));
  await connection.close();
  const backups = (await readdir(f.directory)).filter((name) => name.endsWith('.backup.vault'));
  assert.equal(backups.length, 2);
  const backupContents = await Promise.all(
    backups.map((name) => readFile(join(f.directory, name))),
  );
  assert(backupContents.some((bytes) => bytes.equals(f.initial)));
  assert(backupContents.every((text) => !text.includes('SENSITIVE_SYNTHETIC_MCP_MARKER')));
  const ciphertext = await readFile(f.vault, 'utf8');
  assert(!ciphertext.includes('MCP-001'));
  assert(!ciphertext.includes('SENSITIVE_SYNTHETIC_MCP_MARKER'));
});

test('a corrected invoice prints the current contact only when asked to', async (t) => {
  const f = await fixture(t);
  const connection = await f.connect();
  const save = <T>(name: string, input: Record<string, unknown>) =>
    call<T>(connection.client, name, { operationId: crypto.randomUUID(), ...input });
  const partner = await save<Contact>('save_contact', { contact: contactInput });
  const first = await save<LedgerInvoice>('save_invoice', { invoice: invoiceInput(partner.id) });
  await save('save_contact', { contact: { ...partner, companyName: 'Renamed Customer s.r.o.' } });
  const correction = { ...invoiceInput(partner.id), id: first.id, partner: undefined };

  const kept = await save<LedgerInvoice>('save_invoice', {
    invoice: { ...correction, localRevision: first.localRevision },
  });
  const refreshed = await save<LedgerInvoice>('save_invoice', {
    invoice: { ...correction, localRevision: kept.localRevision, partner: null },
  });

  assert.equal(kept.partner?.companyName, partner.companyName);
  assert.equal(refreshed.partner?.companyName, 'Renamed Customer s.r.o.');
});

test('a contact may name its country, which is stored as a code, but not an unknown one', async (t) => {
  const { client } = await (await fixture(t)).connect();
  const input = (country: string) => ({
    operationId: crypto.randomUUID(),
    contact: { ...contactInput, country },
  });
  await error(client, 'save_contact', input('Germny'), 'INVALID_COUNTRY');
  assert.equal((await call<Contact>(client, 'save_contact', input('Germany'))).country, 'DE');
});

test('read-only preserves the archive and write access permits creating and deleting records', async (t) => {
  const f = await fixture(t);
  let connection = await f.connect(false);
  const input = { operationId: crypto.randomUUID(), contact: contactInput };
  assert.equal(
    (await call<{ writable: boolean }>(connection.client, 'get_status')).writable,
    false,
  );
  await error(connection.client, 'save_contact', input, 'WRITES_NOT_AUTHORIZED');
  await connection.close();
  assert.deepEqual(new Uint8Array(await readFile(f.vault)), f.initial);
  connection = await f.connect();
  const partner = await call<Contact>(connection.client, 'save_contact', input);
  const { revision } = await call<{ revision: string }>(connection.client, 'get_status');
  const remove = {
    operationId: crypto.randomUUID(),
    entity: 'contacts',
    id: partner.id,
    expectedRevision: revision,
  };
  await call(connection.client, 'delete_record', remove);
  assert.equal((await (await f.read()).read()).contacts.length, 0);
});

test('independent DPH/KH references, stale revisions, exact exports and historical recovery use core without replacing reference values', async (t) => {
  const f = await fixture(t);
  const { client, close } = await f.connect(true);
  const partner = await call<Contact>(client, 'save_contact', {
    operationId: crypto.randomUUID(),
    contact: contactInput,
  });
  const saved = await call<LedgerInvoice>(client, 'save_invoice', {
    operationId: crypto.randomUUID(),
    invoice: invoiceInput(partner.id),
  });
  const preview = await call<VatCalculateResponse>(client, 'preview_vat', { period });
  const references = {
    dph: '<Pisemnost><DPHDP3 verzePis="03.01.04"><VetaD rok="2026" mesic="10" dokument="DP3"/><VetaP dic="12345678"/><Veta1 obrat23="10000" dan23="2100"/><Veta6 dan_zocelk="2100" dano_da="2100"/></DPHDP3></Pisemnost>',
    kh: '<Pisemnost><DPHKH1 verzePis="03.01.15"><VetaD rok="2026" mesic="10" dokument="KH1"/><VetaP dic="12345678"/><VetaA4 c_evid_dd="MCP-001" dic_odb="12345678" dppd="02.10.2026" kod_rezim_pl="0" zdph_44="N" zakl_dane1="10000" dan1="2100"/><VetaC obrat23="10000"/></DPHKH1></Pisemnost>',
  };
  for (const kind of ['dph', 'kh'] as const) {
    const compared = await call<{ matches: boolean; differences: unknown[] }>(
      client,
      'compare_filing',
      { period, kind, xml: references[kind] },
    );
    assert(compared.matches, JSON.stringify(compared.differences));
    await error(
      client,
      'compare_filing',
      { period, kind, xml: references[kind].replace('rok="2026"', 'rok="2025"') },
      'FILING_PERIOD_MISMATCH',
    );
    await error(
      client,
      'compare_filing',
      { period, kind, xml: references[kind].replace('dic="12345678"', 'dic="99999999"') },
      'FILING_TAXPAYER_MISMATCH',
    );
    await error(
      client,
      'compare_filing',
      { period, kind, xml: '<Other/>' },
      'UNSUPPORTED_FILING_XML',
    );
    const xml = kind === 'dph' ? preview.dphXml : preview.khXml;
    assert.equal(
      (
        await call<TaxExport>(client, 'prepare_tax_export', {
          operationId: crypto.randomUUID(),
          period,
          kind,
          expectedXml: xml,
        })
      ).xml,
      xml,
    );
  }
  const original = await call<LocalAttachment>(client, 'attach_document', {
    operationId: crypto.randomUUID(),
    invoiceId: saved.id,
    name: 'original.pdf',
    mimeType: 'application/pdf',
    base64: Buffer.from('%PDF-1.4 Original retained by history').toString('base64'),
  });
  const history = await call<{ items: { id: string }[] }>(client, 'list_history');
  const corrected = await call<LedgerInvoice>(client, 'save_invoice', {
    operationId: crypto.randomUUID(),
    invoice: {
      ...invoiceInput(partner.id),
      id: saved.id,
      localRevision: saved.localRevision,
      note: 'Owner-confirmed correction',
    },
  });
  await error(
    client,
    'save_invoice',
    {
      operationId: crypto.randomUUID(),
      invoice: {
        ...invoiceInput(partner.id),
        id: saved.id,
        localRevision: saved.localRevision,
        note: 'Stale correction',
      },
    },
    'STALE_RECORD',
  );
  const status = await call<{ revision: string }>(client, 'get_status');
  await call(client, 'delete_record', {
    operationId: crypto.randomUUID(),
    entity: 'invoices',
    id: saved.id,
    expectedRevision: status.revision,
  });
  const deleted = await call<{ revision: string }>(client, 'get_status');
  const restore = {
    operationId: crypto.randomUUID(),
    id: history.items[0].id,
    expectedRevision: deleted.revision,
  };
  await call(client, 'restore_history', restore);
  await call(client, 'restore_history', restore);
  const restored = await call<{ invoice: LedgerInvoice }>(client, 'get_invoice', { id: saved.id });
  assert.notEqual(restored.invoice.localRevision, corrected.localRevision);
  assert.equal(restored.invoice.note, '');
  await close();
  const fresh = await f.read();
  assert.equal((await fresh.read()).exports.length, 2);
  assert.equal(
    Buffer.from(await fresh.attachment(original.id)).toString(),
    '%PDF-1.4 Original retained by history',
  );
});

test('archive ownership survives alias attempts and external edits stop the process from overwriting newer data', async (t) => {
  const f = await fixture(t);
  const storage = await FileStorage.acquire(f.vault, true);
  await assert.rejects(FileStorage.acquire(f.vault, true), /ARCHIVE_IN_USE/);
  if (process.platform !== 'win32') {
    const alias = join(f.directory, 'alias.vault');
    await symlink(f.vault, alias);
    await assert.rejects(FileStorage.acquire(alias, true), /ARCHIVE_LINK_NOT_SUPPORTED/);
  }
  await storage.close();
  const { client, close } = await f.connect();
  const changed = new Uint8Array([...f.initial, 10]);
  await writeFile(f.vault, changed);
  await error(
    client,
    'save_contact',
    { operationId: crypto.randomUUID(), contact: contactInput },
    'ARCHIVE_CHANGED_EXTERNALLY',
  );
  assert.deepEqual(new Uint8Array(await readFile(f.vault)), changed);
  await close();
});

test('failed persistence preserves the archive and retries safely; relocking rejects already queued writes even after unlocking', async (t) => {
  const f = await fixture(t);
  const storage = await FileStorage.acquire(f.vault, true);
  const session = new VaultSession(storage);
  await session.unlock(password);
  const server = createMcpServer(session, true);
  const client = new Client({ name: 'storage-failure-test', version: '1.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => {
    session.lock();
    await client.close();
    await server.waitForIdle();
    await storage.close().catch(() => {});
  });
  const input = { operationId: crypto.randomUUID(), contact: contactInput };
  const write = storage.write.bind(storage);
  storage.write = async () => {
    throw new Error('SENSITIVE_SYNTHETIC_MCP_MARKER');
  };
  await error(client, 'save_contact', input, 'OPERATION_FAILED');
  assert.deepEqual(new Uint8Array(await readFile(f.vault)), f.initial);
  storage.write = write;
  await call(client, 'save_contact', input);
  const rates = await call<{ revision: string }>(client, 'get_rates', { period });
  await session.mutate((data) => {
    data.exchangeRates['EUR:2026-10-02'] = '25';
  });
  await error(
    client,
    'set_rate',
    {
      operationId: crypto.randomUUID(),
      expectedRevision: rates.revision,
      currency: 'EUR',
      date: '2026-10-02',
      czkPerUnit: '26',
    },
    'LOCAL_WRITE_CONFLICT',
  );
  let release!: () => void, enqueued!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = new Promise<void>((resolve) => {
    enqueued = resolve;
  });
  const manual = assert.rejects(
    session.mutate(async () => {
      await blocked;
    }),
    /VAULT_LOCKED/,
  );
  const mutate = session.mutate.bind(session);
  session.mutate = (action, options) => {
    const result = mutate(action, options);
    if (options?.operation) enqueued();
    return result;
  };
  const pending = error(
    client,
    'save_contact',
    {
      operationId: crypto.randomUUID(),
      contact: { ...contactInput, ico: '', dic: '', companyName: 'Must never persist' },
    },
    'VAULT_LOCKED',
  );
  await queued;
  session.lock();
  await session.unlock(password);
  release();
  await manual;
  await pending;
  await client.close();
  await server.waitForIdle();
  await storage.close();
  assert.equal((await (await f.read()).read()).contacts.length, 1);
});

test('originals accept base64 up to the decoded size limit and reject malformed encoding', () => {
  const base64 = Buffer.alloc(MAX_ATTACHMENT_BYTES).toString('base64');
  assert.equal(document.base64.parse(base64), base64);
  for (const invalid of ['AAAAA', 'AA=A', 'A===', 'AA-_', `${base64}AAAA`])
    assert.equal(document.base64.safeParse(invalid).success, false);
});

test('stdio EOF releases ownership, stdout contains only MCP messages, and invalid secrets never reach diagnostics', async (t) => {
  const f = await fixture(t);
  const child = spawn(process.execPath, f.args(), { stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '',
    diagnostics = '';
  child.stdout.on('data', (bytes) => {
    output += bytes;
  });
  child.stderr.on('data', (bytes) => {
    diagnostics += bytes;
  });
  child.stdin.write(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'synthetic-eof-client', version: '1.0' },
      },
    }) + '\n',
  );
  t.after(() => {
    if (child.exitCode === null) child.kill();
  });
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw new Error('MCP_EXITED_BEFORE_INITIALIZATION');
    }),
  ]);
  const exited = once(child, 'exit');
  child.stdin.end();
  assert.equal((await exited)[0], 0);
  for (const line of output.trim().split('\n')) assert.equal(JSON.parse(line).jsonrpc, '2.0');
  assert(!diagnostics.includes(password));
  const connection = await f.connect(false);
  await connection.close();
  await writeFile(f.secret, 'SENSITIVE_SYNTHETIC_MCP_MARKER');
  const invalid = spawn(process.execPath, f.args(), { stdio: ['pipe', 'pipe', 'pipe'] });
  let failure = '',
    stdout = '';
  invalid.stderr.on('data', (bytes) => {
    failure += bytes;
  });
  invalid.stdout.on('data', (bytes) => {
    stdout += bytes;
  });
  assert.equal((await once(invalid, 'exit'))[0], 1);
  assert.match(failure, /VAULT_UNLOCK_FAILED/);
  assert(!failure.includes('SENSITIVE_SYNTHETIC_MCP_MARKER'));
  assert.equal(stdout, '');
  const lock = await FileStorage.acquire(f.vault, false);
  await lock.close();
  if (process.platform !== 'win32') {
    await chmod(f.secret, 0o644);
    const exposed = spawn(process.execPath, f.args(), { stdio: ['pipe', 'pipe', 'pipe'] });
    let error = '';
    exposed.stderr.on('data', (bytes) => {
      error += bytes;
    });
    assert.equal((await once(exposed, 'exit'))[0], 1);
    assert.match(error, /SECRET_FILE_NOT_PRIVATE/);
  }
});

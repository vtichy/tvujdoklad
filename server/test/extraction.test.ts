import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { running, apiClient } from './runtime.ts';
import { createDockServer } from '../app.ts';
import { VaultSession } from '../../core/src/vault.ts';
import { ArchiveStorage } from '../../core/src/archive.ts';
import { importDocuments } from '../../core/src/import.ts';
const document = JSON.parse(
  await readFile(new URL('../../test-fixtures/extracted-document.json', import.meta.url), 'utf8'),
);
test('configured import enforces explicit AI access, preserves stateless input and encrypts the original', async () => {
  const pageImage = Buffer.from('synthetic-private-page-image').toString('base64');
  let calls = 0;
  const provider: typeof fetch = async (input, options) => {
    calls++;
    assert.equal(input, 'https://api.scaleway.ai/synthetic-project/v1/chat/completions');
    const headers = new Headers(options?.headers);
    assert.equal(headers.get('Authorization'), 'Bearer synthetic-provider-key');
    const request = JSON.parse(String(options?.body));
    assert.equal(request.model, 'synthetic-model');
    assert.equal(request.stream, false);
    assert.equal(request.max_tokens, 12000);
    assert.equal(request.response_format.type, 'json_schema');
    assert(!request.tools);
    const [instructions, selected] = request.messages;
    assert.equal(instructions.role, 'system');
    assert.deepEqual(
      selected.content.map((page: { image_url: { url: string } }) => page.image_url.url),
      [`data:image/png;base64,${pageImage}`, `data:image/png;base64,${pageImage}`],
    );
    return Response.json({
      choices: [
        { finish_reason: 'stop', message: { content: JSON.stringify({ documents: [document] }) } },
      ],
    });
  };
  const runtime = await running(
    {
      selfHosted: false,
      operatorName: 'Synthetic operator',
      operatorIco: '12345678',
      operatorAddress: 'Synthetic address',
      contactEmail: 'owner@example.test',
      aiEnabled: false,
      aiKey: 'synthetic-provider-key',
      aiBaseUrl: 'https://api.scaleway.ai/synthetic-project/v1',
      aiModel: 'synthetic-model',
      aiMonthlyLimit: 1,
    },
    provider,
  );
  try {
    const { api } = apiClient(runtime.origin);
    const email = 'ai-client@example.test',
      password = 'Synthetic account password 2026!';
    const signup = await api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    assert.equal(signup.status, 200);
    await api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    const account = await (await api('auth/login', { email, password })).json();
    const originalText = '%PDF-synthetic-private-original' + ' '.repeat(12000);
    const original = new File([originalText], 'invoice-private.pdf', {
      type: 'application/pdf',
    });
    const upload = () =>
      api('ai/extract', {
        name: original.name,
        pages: [
          { mimeType: 'image/png', base64: pageImage },
          { mimeType: 'image/png', base64: pageImage },
        ],
        kind: 'received',
        documentType: 'invoice',
      });
    assert.equal((await upload()).status, 503);
    assert.equal(calls, 0);
    runtime.config.aiEnabled = true;
    assert.equal((await upload()).status, 403);
    assert.equal(calls, 0);
    runtime.store.db
      .prepare('INSERT INTO ai_grant VALUES(?,?,?,?)')
      .run('explicit-ai-access', account.id, Date.now() + 86400000, 'Owner-authorized AI access');
    assert.equal(runtime.store.paidUntil(account.id), null);
    const result = await upload();
    assert.equal(result.status, 200);
    assert.equal(calls, 1);
    assert.equal((await upload()).status, 429);
    assert.equal(calls, 1);
    const extracted = await result.json();
    const session = new VaultSession(new ArchiveStorage());
    const recovery = await session.create('Synthetic client vault password 2026!');
    const vaultId = (await session.manifest()).id;
    const imported = await importDocuments(
      session,
      extracted,
      original,
      {
        kind: 'received',
        documentType: 'invoice',
        receivedDate: '2026-10-05',
      },
      vaultId,
    );
    assert.equal(imported.documents.length, 1);
    assert(!imported.documents[0].duplicate);
    assert.equal(imported.documents[0].invoice.totalWithVat, 1210);
    assert.equal(imported.documents[0].invoice.receivedDate, '2026-10-05');
    assert.equal((await session.read()).contacts.length, 1);
    assert.equal((await session.read()).history.length, 1);
    const replay = await importDocuments(
      session,
      extracted,
      original,
      {
        kind: 'received',
        documentType: 'invoice',
        receivedDate: null,
      },
      vaultId,
    );
    assert.equal(replay.documents.length, 1);
    assert(replay.documents[0].duplicate);
    assert.equal((await session.read()).invoices.length, 1);
    const recovered = new VaultSession(new ArchiveStorage());
    await recovered.restore(await session.export(), recovery, true);
    assert.equal(
      new TextDecoder().decode(
        await recovered.attachment(imported.documents[0].invoice.attachments[0].id),
      ),
      originalText,
    );
    const bad = { documents: [{ ...document, number: 'SYN-INVALID', totalWithVat: 999 }] };
    await assert.rejects(
      importDocuments(
        session,
        bad,
        new File(['%PDF-bad'], 'bad.pdf', { type: 'application/pdf' }),
        {
          kind: 'received',
          documentType: 'invoice',
          receivedDate: null,
        },
        vaultId,
      ),
      /INCONSISTENT_DOCUMENT_TOTALS|BAD_REQUEST/,
    );
    assert.equal((await session.read()).invoices.length, 1);
    assert.equal((await session.read()).history.length, 1);
    const alternate = new VaultSession(new ArchiveStorage());
    await alternate.create('Another synthetic vault password 2026!');
    await session.restore(
      await alternate.export(),
      'Another synthetic vault password 2026!',
      false,
      undefined,
      true,
    );
    await assert.rejects(
      importDocuments(
        session,
        extracted,
        original,
        {
          kind: 'received',
          documentType: 'invoice',
          receivedDate: null,
        },
        vaultId,
      ),
      /LOCAL_VAULT_CHANGED/,
    );
    assert.equal((await session.read()).invoices.length, 0);
    const database =
      JSON.stringify(runtime.store.db.prepare('SELECT * FROM account').all()) +
      JSON.stringify(runtime.store.db.prepare('SELECT * FROM manifest').all()) +
      JSON.stringify(runtime.store.db.prepare('SELECT * FROM ciphertext').all());
    for (const value of [
      'Synthetic Supplier',
      'invoice-private.pdf',
      '%PDF-synthetic-private-original',
      'Synthetic consulting',
    ])
      assert(!database.includes(value));
  } finally {
    await runtime.close();
  }
});

test('operator-funded test AI requires authentication, active storage, opt-in and an unexpired grant; provider failures consume quota', async () => {
  let calls = 0;
  let finish: (() => void) | undefined;
  const runtime = await running(
    {
      selfHosted: false,
      mollieKey: 'test_synthetic',
      operatorName: 'Synthetic operator',
      operatorIco: '12345678',
      operatorAddress: 'Synthetic address',
      contactEmail: 'owner@example.test',
      aiEnabled: true,
      aiTestEntitlements: true,
      aiKey: 'synthetic',
      aiBaseUrl: 'https://api.scaleway.ai/synthetic/v1',
      aiModel: 'synthetic',
      aiMonthlyLimit: 2,
    },
    async () => {
      calls++;
      if (calls === 1)
        await new Promise<void>((resolve) => {
          finish = resolve;
        });
      return Response.json({}, { status: calls === 1 ? 503 : 429 });
    },
  );
  try {
    const { api } = apiClient(runtime.origin);
    const input = {
      name: 'synthetic.pdf',
      pages: [{ mimeType: 'image/png', base64: Buffer.from('synthetic-page').toString('base64') }],
      kind: 'received',
      documentType: 'receipt',
    };
    assert.equal((await api('ai/extract', input)).status, 401);
    const email = 'test-ai-owner@example.test',
      password = 'Synthetic password 2026!';
    await api('auth/register', { email, password, acceptedVersion: runtime.config.legalVersion });
    await api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    const account = await (await api('auth/login', { email, password })).json();
    assert.equal((await api('ai/extract', input)).status, 403);
    runtime.store.db
      .prepare('INSERT INTO ai_grant VALUES(?,?,?,?)')
      .run('test:admin:smoke', account.id, Date.now() + 86400000, 'Synthetic operator grant');
    assert.equal((await api('ai/extract', input)).status, 403);
    runtime.store.db
      .prepare('INSERT INTO storage_grant VALUES(?,?,?,?)')
      .run('smoke', account.id, Date.now() + 86400000, 'Synthetic operator grant');
    runtime.config.aiTestEntitlements = false;
    assert.equal((await api('ai/extract', input)).status, 503);
    runtime.config.aiTestEntitlements = true;
    runtime.store.db.prepare('UPDATE ai_grant SET expires=?').run(Date.now() - 1);
    assert.equal((await api('ai/extract', input)).status, 403);
    runtime.store.db.prepare('UPDATE ai_grant SET expires=?').run(Date.now() + 86400000);
    assert.equal(
      (
        await api('ai/extract', {
          ...input,
          pages: [{ mimeType: 'application/pdf', base64: 'cGFnZQ==' }],
        })
      ).status,
      400,
    );
    assert.equal(runtime.store.aiUsage(account.id).used, 0);
    const pending = api('ai/extract', input);
    while (!finish) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal((await api('ai/extract', input)).status, 429);
    assert.equal(calls, 1);
    finish();
    const failed = await pending;
    assert.equal(failed.status, 502);
    assert.equal((await failed.json()).code, 'AI_EXTRACTION_FAILED');
    const limited = await api('ai/extract', input);
    assert.equal(limited.status, 502);
    assert.equal((await limited.json()).code, 'AI_USAGE_LIMIT');
    assert.equal((await api('ai/extract', input)).status, 429);
    assert.equal(calls, 2);
    assert.equal(runtime.store.paidUntil(account.id), null);
    assert.equal(
      runtime.store.db.prepare('SELECT COUNT(*) AS count FROM checkout').get()!.count,
      0,
    );
  } finally {
    finish?.();
    await runtime.close();
  }
});

test('the PDF page renderer worker is served as a script the browser will start', async () => {
  const staticRoot = await mkdtemp(join(tmpdir(), 'tvujdoklad-static-'));
  await mkdir(join(staticRoot, 'assets'));
  await writeFile(join(staticRoot, 'assets', 'pdf.worker.min-synthetic.mjs'), 'export {};');
  const runtime = createDockServer({ database: ':memory:' }, fetch, staticRoot);
  await new Promise<void>((resolve) => runtime.server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = runtime.server.address() as { port: number };
    runtime.config.publicUrl = `http://127.0.0.1:${port}`;
    const worker = await fetch(`http://127.0.0.1:${port}/assets/pdf.worker.min-synthetic.mjs`);
    assert.equal(worker.status, 200);
    assert.equal(worker.headers.get('Content-Type'), 'text/javascript');
  } finally {
    runtime.server.closeAllConnections();
    await new Promise<void>((resolve) => runtime.server.close(() => resolve()));
    runtime.store.close();
    await rm(staticRoot, { recursive: true });
  }
});

test('independent installation imports through its own compatible endpoint without a subscription', async () => {
  const requests: { url: string; authorization: string | null }[] = [];
  const runtime = await running(
    {
      selfHosted: true,
      aiEnabled: true,
      aiKey: '',
      aiBaseUrl: 'http://ollama.example.test:11434/v1',
      aiModel: 'synthetic-local-model',
    },
    async (input, options) => {
      requests.push({
        url: String(input),
        authorization: new Headers(options?.headers).get('Authorization'),
      });
      return Response.json({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                documents: [document, { ...document, number: 'SYN-2026-002' }],
              }),
            },
          },
        ],
      });
    },
  );
  try {
    const { api } = apiClient(runtime.origin);
    const email = 'self-hosted-ai@example.test',
      password = 'Synthetic account password 2026!';
    await api('auth/register', { email, password, acceptedVersion: runtime.config.legalVersion });
    await api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    await api('auth/login', { email, password });

    const access = await (await api('billing/status')).json();
    const imported = await api('ai/extract', {
      name: 'receipt.png',
      pages: [{ mimeType: 'image/png', base64: Buffer.from('synthetic-page').toString('base64') }],
      kind: 'received',
      documentType: 'receipt',
    });

    assert.equal(access.aiAvailable, true);
    assert.equal(access.aiProvider, 'ollama.example.test');
    assert.equal(imported.status, 200);
    assert.deepEqual(
      (await imported.json()).documents.map((item: { number: string }) => item.number),
      [document.number, 'SYN-2026-002'],
    );
    assert.deepEqual(requests, [
      { url: 'http://ollama.example.test:11434/v1/chat/completions', authorization: null },
    ]);
  } finally {
    await runtime.close();
  }
});

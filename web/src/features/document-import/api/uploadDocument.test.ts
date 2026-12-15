// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { File as NodeFile } from 'node:buffer';
import { afterEach, expect, it, vi } from 'vitest';
import document from '../../../../../test-fixtures/extracted-document.json';
import roundedDocument from '../../../../../test-fixtures/extracted-rounded-document.json';
import issued from '../../../test-fixtures/pdf-invoice.json';
import { isdocXml } from '@tvujdoklad/core/isdoc';
import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import { deleteEntity } from '@tvujdoklad/core/ledger';
import { uploadDocument } from './uploadDocument';

const attachedIsdoc = vi.fn<() => Promise<string | null>>(async () => null);
vi.mock('./pdfPages', () => ({
  pdfPageImages: async () => [{ mimeType: 'image/png', base64: 'cGFnZQ==' }],
  embeddedIsdoc: () => attachedIsdoc(),
}));
import { activeStorage, vaultSession } from '../../../shared/vault/session';
import { setAccountAccess } from '../../../shared/account/context';

afterEach(() => {
  vaultSession.lock();
  setAccountAccess(null, null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it.each([
  { document, total: 1210 },
  { document: roundedDocument, total: 49988 },
])(
  'imports a $total CZK document and retains its totals and exact original',
  async ({ document, total }) => {
    vi.stubGlobal('crypto', webcrypto);
    vi.stubGlobal('File', NodeFile);
    vi.stubGlobal('indexedDB', new IDBFactory());
    activeStorage.useBrowser();
    const password = 'Synthetic browser import password!';
    await vaultSession.create(password);
    const id = crypto.randomUUID();
    setAccountAccess(
      {
        paidUntil: new Date(Date.now() + 86400000).toISOString(),
        storageEnabled: true,
        aiAvailable: true,
      },
      id,
    );
    const bytes = '%PDF-1.7\nSynthetic original for browser import';
    const file = new File([bytes], 'invoice.pdf', { type: 'application/pdf' });
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
      expect(url).toBe('/api/ai/extract');
      const headers = new Headers(options?.headers);
      expect(headers.get('X-Tvujdoklad-Account')).toBe(id);
      expect(JSON.parse(options?.body as string).pages).toEqual([
        { mimeType: 'image/png', base64: 'cGFnZQ==' },
      ]);
      return Response.json({ documents: [document] });
    });
    const result = await uploadDocument(
      file,
      { kind: 'received', documentType: 'invoice', receivedDate: '2026-10-05' },
      new AbortController().signal,
    );
    expect(result.documents).toHaveLength(1);
    expect(result.documents[0].invoice.totalWithVat).toBe(total);
    expect(result.documents[0].duplicate).toBe(false);
    const data = await vaultSession.read();
    expect(
      data.invoices.find((invoice) => invoice.id === result.documents[0].invoice.id)?.totalWithVat,
    ).toBe(total);
    expect(data.attachments).toHaveLength(1);
    expect(new TextDecoder().decode(await vaultSession.attachment(data.attachments[0].id))).toBe(
      bytes,
    );
    expect(JSON.stringify(network.mock.calls)).not.toContain(password);
  },
);

it('reports a file whose documents are all saved without reading it again', async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('File', NodeFile);
  vi.stubGlobal('indexedDB', new IDBFactory());
  activeStorage.useBrowser();
  await vaultSession.create('Synthetic browser import password!');
  const id = crypto.randomUUID();
  setAccountAccess(
    {
      paidUntil: new Date(Date.now() + 86400000).toISOString(),
      storageEnabled: true,
      aiAvailable: true,
    },
    id,
  );
  const bytes = '%PDF-1.7\nSynthetic multi-document original';
  const file = new File([bytes], 'receipts.pdf', { type: 'application/pdf' });
  const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({
      documents: [document, { ...roundedDocument, number: 'SYN-2026-002' }],
    }),
  );
  const first = await uploadDocument(
    file,
    { kind: 'received', documentType: 'receipt', receivedDate: '2026-10-05' },
    new AbortController().signal,
  );
  expect(first.documents.map((item) => item.invoice.number)).toEqual([
    'SYN-2026-001',
    'SYN-2026-002',
  ]);
  expect(first.failed).toEqual([]);
  const data = await vaultSession.read();
  expect(data.invoices).toHaveLength(2);
  expect(data.attachments).toHaveLength(2);
  expect(network).toHaveBeenCalledTimes(1);

  const replay = await uploadDocument(
    file,
    { kind: 'received', documentType: 'receipt', receivedDate: '2026-10-05' },
    new AbortController().signal,
  );
  expect(replay.documents).toHaveLength(2);
  expect(replay.documents.every((item) => item.duplicate)).toBe(true);
  expect(network).toHaveBeenCalledTimes(1);

  // A deleted document makes the file incomplete, so it is read again and only that one returns.
  await vaultSession.mutate((ledger) =>
    deleteEntity(ledger, 'invoices', first.documents[0].invoice.id),
  );
  const restored = await uploadDocument(
    file,
    { kind: 'received', documentType: 'receipt', receivedDate: '2026-10-05' },
    new AbortController().signal,
  );
  expect(restored.documents.map((item) => item.duplicate)).toEqual([false, true]);
  expect((await vaultSession.read()).invoices).toHaveLength(2);
  expect(network).toHaveBeenCalledTimes(2);
});

const isdoc = isdocXml(
  issued.invoice as unknown as LedgerInvoice,
  issued.contact as Contact,
  issued.profile.issuer,
);
const received = { kind: 'received', documentType: 'invoice', receivedDate: '2026-10-05' } as const;

async function openEmptyLedger() {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('File', NodeFile);
  vi.stubGlobal('indexedDB', new IDBFactory());
  activeStorage.useBrowser();
  await vaultSession.create('Synthetic browser import password!');
}

it('imports an ISDOC file without an account or a network call', async () => {
  await openEmptyLedger();
  const network = vi.spyOn(globalThis, 'fetch');

  const result = await uploadDocument(
    new File([isdoc], 'faktura.isdoc', { type: 'application/xml' }),
    received,
    new AbortController().signal,
  );

  expect(result.documents[0].invoice.number).toBe(issued.invoice.number);
  expect((await vaultSession.read()).invoices[0].totalWithVat).toBe(issued.invoice.totalWithVat);
  expect(network).not.toHaveBeenCalled();
});

it('reads the ISDOC attached to a PDF instead of sending the PDF to AI', async () => {
  await openEmptyLedger();
  const network = vi.spyOn(globalThis, 'fetch');
  attachedIsdoc.mockResolvedValueOnce(isdoc);

  const result = await uploadDocument(
    new File(['%PDF-1.7\nwith ISDOC'], 'faktura.pdf', { type: 'application/pdf' }),
    received,
    new AbortController().signal,
  );

  expect(result.documents[0].invoice.totalWithVat).toBe(issued.invoice.totalWithVat);
  expect(result.documents[0].warnings).toEqual([]);
  expect(network).not.toHaveBeenCalled();
});

it('lets AI read a PDF whose attached ISDOC is not supported and says so', async () => {
  await openEmptyLedger();
  setAccountAccess(
    {
      paidUntil: new Date(Date.now() + 86400000).toISOString(),
      storageEnabled: true,
      aiAvailable: true,
    },
    crypto.randomUUID(),
  );
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ documents: [document] }));
  attachedIsdoc.mockResolvedValueOnce(isdoc.replace('<DocumentType>1<', '<DocumentType>4<'));

  const result = await uploadDocument(
    new File(['%PDF-1.7\nadvance invoice'], 'zaloha.pdf', { type: 'application/pdf' }),
    received,
    new AbortController().signal,
  );

  expect(result.documents[0].invoice.number).toBe(document.number);
  expect(result.documents[0].warnings[0]).toContain('Vložený ISDOC aplikace načíst neumí');
});

it('explains that a PDF with an unsupported ISDOC needs AI import when no account is signed in', async () => {
  await openEmptyLedger();
  attachedIsdoc.mockResolvedValueOnce(isdoc.replace('<DocumentType>1<', '<DocumentType>4<'));

  await expect(
    uploadDocument(
      new File(['%PDF-1.7\nadvance invoice'], 'zaloha.pdf', { type: 'application/pdf' }),
      received,
      new AbortController().signal,
    ),
  ).rejects.toThrow('Vložený ISDOC aplikace načíst neumí. AI import je dostupný po přihlášení');
  expect((await vaultSession.read()).invoices).toHaveLength(0);
});

it('refuses an ISDOC file of an unsupported kind', async () => {
  await openEmptyLedger();

  await expect(
    uploadDocument(
      new File([isdoc.replace('<DocumentType>1<', '<DocumentType>4<')], 'zaloha.isdoc'),
      received,
      new AbortController().signal,
    ),
  ).rejects.toThrow('Tento ISDOC aplikace načíst neumí');
});

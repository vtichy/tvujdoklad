// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { File as NodeFile } from 'node:buffer';
import { afterEach, expect, it, vi } from 'vitest';
import document from '../../../../../test-fixtures/extracted-document.json';
import roundedDocument from '../../../../../test-fixtures/extracted-rounded-document.json';
import { uploadDocument } from './uploadDocument';

vi.mock('./pdfPages', () => ({
  pdfPageImages: async () => [{ mimeType: 'image/png', base64: 'cGFnZQ==' }],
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
      return Response.json({ document });
    });
    const result = await uploadDocument(
      file,
      { kind: 'received', documentType: 'invoice', receivedDate: '2026-10-05' },
      new AbortController().signal,
    );
    expect(result.invoice.totalWithVat).toBe(total);
    expect(result.duplicate).toBe(false);
    const data = await vaultSession.read();
    expect(data.invoices.find((invoice) => invoice.id === result.invoice.id)?.totalWithVat).toBe(
      total,
    );
    expect(data.attachments).toHaveLength(1);
    expect(new TextDecoder().decode(await vaultSession.attachment(data.attachments[0].id))).toBe(
      bytes,
    );
    expect(JSON.stringify(network.mock.calls)).not.toContain(password);
  },
);

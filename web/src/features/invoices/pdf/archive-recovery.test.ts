import { decodeArchive, encodeArchive } from '@tvujdoklad/core/sqlite';
// @vitest-environment node
import 'fake-indexeddb/auto';
import { mkdir, writeFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { BrowserVaultStorage, VaultSession } from '../../../shared/vault/session';
import { emptyLedger } from '@tvujdoklad/core/model';
import { createIssuedInvoicePdfBuffer } from './invoicePdf';
import { normalizeInvoice } from '@tvujdoklad/core/invoice-draft';

import fixture from '../../../test-fixtures/pdf-invoice.json';
import type { AppProfile, Contact, LedgerInvoice } from '@tvujdoklad/core/types';

it('restores a complete encrypted archive with its original PDF after removing the local copy', async () => {
  const data = emptyLedger();
  data.profile = fixture.profile as AppProfile;
  data.contacts = [fixture.contact as Contact];
  data.invoices = [
    normalizeInvoice({
      ...fixture.invoice,
      paymentDate: '',
      number: 'RESTORE-2026-001',
      description: 'Obnovená testovací faktura',
      attachments: [],
    } as LedgerInvoice),
  ];
  const storage = new BrowserVaultStorage();
  const session = new VaultSession(storage);
  const password = 'Synthetic browser restore passphrase 2026!';
  const recovery = await session.create(password, data);
  const pdf = new Uint8Array(
    await createIssuedInvoicePdfBuffer(
      data.invoices[0],
      data.contacts[0],
      data.profile.issuer,
      'cs-CZ',
      data.profile.defaults,
    ),
  );
  const id = crypto.randomUUID();
  await session.mutate(async (ledger, files) => {
    const metadata = {
      id,
      invoiceId: ledger.invoices[0].id,
      fileName: 'original-restore.pdf',
      mimeType: 'application/pdf',
      createdAt: new Date().toISOString(),
      ...(await files.put(id, pdf)),
    };
    ledger.attachments.push(metadata);
    ledger.invoices[0].attachments.push(metadata);
  });
  const archive = await session.export();
  await expect(session.forget('incorrect confirmation secret')).rejects.toThrow(
    'VAULT_UNLOCK_FAILED',
  );
  expect(await storage.read()).not.toBeNull();
  const vaultId = (await storage.read())!.id;
  await session.forget(password);
  expect(await storage.read()).toBeNull();
  expect(await storage.readBlob(vaultId, id)).toBeNull();
  await session.restore(archive, recovery, true);
  expect(await session.attachment(id)).toEqual(pdf);
  expect((await session.read()).invoices[0].number).toBe('RESTORE-2026-001');
  const corrupt = await decodeArchive(archive);
  corrupt.blobs![id].data = corrupt.blobs![id].data.slice(0, -4) + 'AAAA';
  await session.forget(password);
  await expect(session.restore(await encodeArchive(corrupt), recovery, true)).rejects.toThrow(
    'ATTACHMENT_INTEGRITY_FAILED',
  );
  expect(await storage.read()).toBeNull();
  await mkdir('../output/recovery', { recursive: true });
  await writeFile('../output/recovery/browser-restore.vault', archive, { mode: 0o600 });
  await writeFile(
    '../output/recovery/browser-restore-keys.json',
    JSON.stringify({ password, recovery }),
    { mode: 0o600 },
  );
});

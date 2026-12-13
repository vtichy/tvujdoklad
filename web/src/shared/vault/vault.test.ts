import { decodeArchive } from '@tvujdoklad/core/sqlite';
// @vitest-environment node
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { BrowserVaultStorage, VaultSession } from './session';
import { createVault, unlockVault } from '@tvujdoklad/core/crypto';
import { ArchiveStorage as MemoryStorage } from '@tvujdoklad/core/archive';
import { emptyLedger } from '@tvujdoklad/core/model';
import { ledgerView, postPayment, putContact, putInvoice } from '@tvujdoklad/core/ledger';

import golden from '../../test-fixtures/local-vat-golden.json';
import type { Contact, LedgerInvoiceWritePayload } from '@tvujdoklad/core/types';

const password = 'A sufficiently long vault password 2026!';
describe('local encrypted business workflow', () => {
  it('persists an invoice, partial payment and original attachment, then restores on a new device with recovery only', async () => {
    const storage = new MemoryStorage();
    const session = new VaultSession(storage);
    const recovery = await session.create(password);
    let invoiceId = '';
    await session.mutate(async (data, files) => {
      const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' } as Contact);
      const input = {
        ...golden.ledger.invoices.find(
          (item) => item.kind === 'issued' && item.totalWithVat > 1000,
        )!,
        id: '',
        number: '',
        partnerId: contact.id,
      } as LedgerInvoiceWritePayload;
      const invoice = putInvoice(data, input);
      invoiceId = invoice.id;
      postPayment(data, { invoiceId, amount: 500, paymentDate: input.issueDate });
      const bytes = new TextEncoder().encode('%PDF-original synthetic document');
      const id = crypto.randomUUID();
      data.attachments.push({
        id,
        invoiceId,
        ...(await files.put(id, bytes)),
        fileName: 'private-customer.pdf',
        mimeType: 'application/pdf',
        createdAt: new Date().toISOString(),
      });
      invoice.attachments.push({
        id,
        fileName: 'private-customer.pdf',
        mimeType: 'application/pdf',
        sizeBytes: bytes.length,
        createdAt: new Date().toISOString(),
      });
    });
    expect(await session.matchesSecret(password)).toBe(true);
    expect(await session.matchesSecret(recovery, true)).toBe(true);
    expect(await session.matchesSecret('A different account password!')).toBe(false);
    const archive = await session.export();
    expect(new TextDecoder().decode(archive)).not.toContain('private-customer');
    expect(new TextDecoder().decode(archive)).not.toContain('Golden');
    expect(new TextDecoder().decode(archive)).not.toContain('PDF-original');
    session.lock();
    await expect(session.read()).rejects.toThrow('VAULT_LOCKED');
    await expect(session.unlock('wrong password')).rejects.toThrow('VAULT_UNLOCK_FAILED');
    const restored = new VaultSession(new MemoryStorage());
    await restored.restore(archive, recovery, true);
    const data = await restored.read();
    expect(data.attachments).toHaveLength(1);
    expect(data.payments[0].amount).toBe(500);
    expect(ledgerView(data).invoices.find((item) => item.id === invoiceId)?.status).not.toBe(
      'paid',
    );
    await expect(restored.restore(archive, recovery, true)).rejects.toThrow('VAULT_ALREADY_EXISTS');
    const broken = await decodeArchive(archive);
    broken.revision = crypto.randomUUID();
    await expect(unlockVault(broken, password)).rejects.toThrow('VAULT_INTEGRITY_FAILED');
  });
  it('rejects a concurrent tab write atomically in real IndexedDB', async () => {
    const store = new BrowserVaultStorage();
    const initial = await createVault(emptyLedger(), password);
    await store.write(initial.envelope, null);
    const a = structuredClone(initial.envelope);
    a.revision = crypto.randomUUID();
    const b = structuredClone(initial.envelope);
    b.revision = crypto.randomUUID();
    const results = await Promise.allSettled([
      store.write(a, initial.envelope.revision),
      store.write(b, initial.envelope.revision),
    ]);
    expect(results.filter((item) => item.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((item) => item.status === 'rejected')).toHaveLength(1);
    expect([a.revision, b.revision]).toContain((await store.read())?.revision);
  });

  it('keeps incomplete editor state encrypted locally across locking without issuing or syncing a document', async () => {
    const storage = new MemoryStorage();
    const session = new VaultSession(storage, undefined, 'workflow');
    await session.create(password);
    const archive = await session.export();
    const editor = {
      version: 1,
      screen: 'issued',
      privateNote: 'PRIVATE UNSAVED CUSTOMER DATA',
      incomplete: true,
    };
    await session.saveEditor(editor);
    expect(
      JSON.stringify(
        await storage.readBlob((await session.manifest()).id, 'editor-state:workflow'),
      ),
    ).not.toContain('PRIVATE UNSAVED');
    session.lock();
    await expect(session.loadEditor()).rejects.toThrow('VAULT_LOCKED');
    await session.restore(archive, password, false, undefined, true);
    expect(await session.loadEditor()).toEqual(editor);
    expect((await session.read()).invoices).toHaveLength(0);
    expect(new TextDecoder().decode(await session.export())).not.toContain('editor-state');
    await session.saveEditor(null);
    expect(await session.loadEditor()).toBeNull();
  });
  it('rotates password and recovery key without losing financial data', async () => {
    const session = new VaultSession(new MemoryStorage());
    const oldRecovery = await session.create(password);
    await session.mutate((data) => {
      data.profile.issuer.firstName = 'Preserved';
    });
    const recovery = await session.changePassword(
      oldRecovery,
      'New independent password 2026!',
      true,
    );
    session.lock();
    await expect(session.unlock(password)).rejects.toThrow('VAULT_UNLOCK_FAILED');
    await expect(session.unlock(oldRecovery, true)).rejects.toThrow('VAULT_UNLOCK_FAILED');
    await session.unlock(recovery, true);
    expect((await session.read()).profile.issuer.firstName).toBe('Preserved');
  });
});

it('validates an archive before confirming replacement and retains local data when declined', async () => {
  const storage = new MemoryStorage();
  const session = new VaultSession(storage);
  await session.create(password);
  const archive = await session.export();
  const approve = vi.fn(() => false);
  await session.mutate((data) => {
    data.profile.issuer.city = 'Praha';
  });
  const current = await storage.read();
  session.lock();
  await expect(
    session.restore(archive, 'Wrong password', false, undefined, true, {
      approveReplacement: approve,
    }),
  ).rejects.toThrow('VAULT_UNLOCK_FAILED');
  expect(approve).not.toHaveBeenCalled();
  expect(
    await session.restore(archive, password, false, undefined, true, {
      approveReplacement: approve,
    }),
  ).toBe(false);
  expect(approve).toHaveBeenCalledOnce();
  expect(await storage.read()).toEqual(current);
  expect(session.unlocked).toBe(false);
  expect(
    await session.restore(archive, password, false, undefined, true, {
      approveReplacement: () => true,
    }),
  ).toBe(true);
  expect((await session.read()).profile.issuer.city).not.toBe('Praha');
}, 15000);

it('does not overwrite changes committed while archive replacement is being confirmed', async () => {
  const storage = new MemoryStorage();
  const session = new VaultSession(storage);
  await session.create(password);
  const archive = await session.export();
  await session.mutate((data) => {
    data.profile.issuer.city = 'Praha';
  });
  await expect(
    session.restore(archive, password, false, undefined, true, {
      approveReplacement: async () => {
        await session.mutate((data) => {
          data.profile.issuer.city = 'Brno';
        });
        return true;
      },
    }),
  ).rejects.toThrow('LOCAL_WRITE_CONFLICT');
  expect((await session.read()).profile.issuer.city).toBe('Brno');
}, 15000);

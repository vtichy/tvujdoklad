import { rememberAccountSession } from '../shared/account/session';
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { VaultGate } from './VaultGate';
import { activeStorage, vaultSession } from '../shared/vault/session';
import { setAccountAccess } from '../shared/account/context';
import { ArchiveStorage } from '@tvujdoklad/core/archive';
import { VaultSession } from '../shared/vault/session';
import type { LocalLedger } from '@tvujdoklad/core/model';
import demoLedger from '../../public/demo-ledger.json';

configure({ asyncUtilTimeout: 10000 });

const password = 'Synthetic browser workflow password 2026!';
const accountId = 'synthetic-account';
const unregister: (() => void)[] = [];
beforeEach(() => {
  window.history.replaceState(null, '', '/app');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
  sessionStorage.clear();
  rememberAccountSession({
    id: accountId,
    email: 'synthetic@example.test',
    sessionRef: 'synthetic-session',
  });
  setAccountAccess(null, null);
  activeStorage.useBrowser();
});
afterEach(() => {
  cleanup();
  unregister.splice(0).forEach((remove) => remove());
  vaultSession.lock();
  activeStorage.useBrowser();
  document.cookie = 'dock_session_ref=; Path=/; Max-Age=0';
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  vi.unstubAllGlobals();
});

function renderArchiveGate() {
  return render(
    <VaultGate>
      <p>Pracovní evidence je otevřená.</p>
      <button onClick={() => window.dispatchEvent(new Event('dock:open-archive'))}>
        Načíst zálohu
      </button>
    </VaultGate>,
  );
}
async function chooseBrowserArchive(bytes: Uint8Array) {
  fireEvent.click(await screen.findByRole('button', { name: 'Načíst zálohu' }));
  await screen.findByLabelText('Šifrovaná záloha .vault');
  const file = new File([], 'synthetic-backup.vault');
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.slice().buffer });
  fireEvent.change(screen.getByLabelText('Šifrovaná záloha .vault'), { target: { files: [file] } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Načíst zálohu' })).toBeEnabled());
}
function enterSecret(secret = password) {
  fireEvent.change(screen.getByLabelText('Heslo k archivu'), { target: { value: secret } });
}
function submitRestore() {
  fireEvent.click(screen.getByRole('button', { name: 'Načíst zálohu' }));
}
async function archiveWithAttachment() {
  const source = new VaultSession(new ArchiveStorage());
  const recovery = await source.create(password, structuredClone(demoLedger) as LocalLedger);
  const original = new TextEncoder().encode('%PDF Synthetic archive attachment');
  const id = crypto.randomUUID();
  await source.mutate(async (data, files) => {
    const invoice = data.invoices[0];
    const attachment = {
      id,
      invoiceId: invoice.id,
      fileName: 'synthetic.pdf',
      mimeType: 'application/pdf',
      createdAt: '2026-11-14T12:00:00.000Z',
      ...(await files.put(id, original)),
    };
    data.attachments.push(attachment);
    invoice.attachments.push({ ...attachment, sizeBytes: original.length });
  });
  return { bytes: await source.export(), data: await source.read(), id, original, recovery };
}
it('restores an exported archive through the ordinary file input in a fresh UI with data and originals intact', async () => {
  const archive = await archiveWithAttachment();
  renderArchiveGate();
  await chooseBrowserArchive(archive.bytes);
  enterSecret();
  submitRestore();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await screen.findByText('Pracovní evidence je otevřená.');
  expect(await vaultSession.read()).toEqual(archive.data);
  expect(Array.from(await vaultSession.attachment(archive.id))).toEqual(
    Array.from(archive.original),
  );
  vaultSession.lock();
  await vaultSession.unlock(password);
  expect(await vaultSession.read()).toEqual(archive.data);
  expect(Array.from(await vaultSession.attachment(archive.id))).toEqual(
    Array.from(archive.original),
  );
}, 15000);

it('preserves existing data after a wrong password and a declined replacement, then replaces it after approval', async () => {
  const archive = await archiveWithAttachment();
  await vaultSession.create(password);
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Praha';
  });
  const existing = await vaultSession.archive();
  vaultSession.lock();
  renderArchiveGate();
  await chooseBrowserArchive(archive.bytes);
  enterSecret('Incorrect password');
  submitRestore();
  await screen.findByRole('alert');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await vaultSession.unlock(password);
  expect(await vaultSession.archive()).toEqual(existing);
  vaultSession.lock();
  enterSecret();
  submitRestore();
  await screen.findByRole('dialog', { name: 'Nahradit evidenci v prohlížeči?' });
  fireEvent.click(screen.getByRole('button', { name: 'Ponechat dosavadní evidenci' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(vaultSession.unlocked).toBe(false);
  await vaultSession.unlock(password);
  expect(await vaultSession.archive()).toEqual(existing);
  vaultSession.lock();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Načíst zálohu' })).toBeEnabled());
  submitRestore();
  fireEvent.click(await screen.findByRole('button', { name: 'Nahradit evidenci' }));
  await screen.findByText('Pracovní evidence je otevřená.');
  expect(await vaultSession.read()).toEqual(archive.data);
  expect(Array.from(await vaultSession.attachment(archive.id))).toEqual(
    Array.from(archive.original),
  );
}, 20000);

it('leaves existing evidence intact when the selected archive is invalid', async () => {
  await vaultSession.create(password);
  const original = await vaultSession.archive();
  vaultSession.lock();
  renderArchiveGate();
  await chooseBrowserArchive(new TextEncoder().encode('Invalid archive'));
  enterSecret();
  submitRestore();
  await screen.findByRole('alert');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await vaultSession.unlock(password);
  expect(await vaultSession.archive()).toEqual(original);
});

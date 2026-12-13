// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ArchiveStorage } from '@tvujdoklad/core/archive';
import { prepareTaxExport } from '@tvujdoklad/core/exports';
import { saveProfile } from '@tvujdoklad/core/operations';
import {
  createDeviceEvidence,
  deviceEvidenceState,
  resumeDeviceEvidence,
  hasOwnBrowserData,
} from '../shared/vault/device-evidence';
import { activeStorage, VaultSession, vaultSession } from '../shared/vault/session';
import { browserFiles } from '../shared/vault/browser-files';
import { BackupDialog } from '../features/backup';
import { VaultGate } from './VaultGate';
import { ProfileSettings } from '../features/profile';
import { setAccountAccess } from '../shared/account/context';
import * as transport from '../shared/vault/downloads';

const password = 'Synthetic portable password 2026!';
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
  sessionStorage.clear();
  vaultSession.lock();
  activeStorage.useBrowser();
  setAccountAccess(null, null);
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
});
afterEach(() => {
  cleanup();
  vaultSession.lock();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('opens an empty synthetic workspace without setup and reopens committed work and the editor after reload', async () => {
  const gate = render(
    <VaultGate>
      <p>Pracovní plocha</p>
    </VaultGate>,
  );
  await screen.findByText('Pracovní plocha');
  const first = await vaultSession.read();
  expect(first.profile.identityStatus).toBe('test');
  expect(first.invoices).toEqual([]);
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Rozepsané testovací město';
  });
  const editor = {
    version: 1,
    screen: 'profile',
    invoices: [],
    contacts: [],
    payments: [],
    invoice: null,
    contact: null,
    payment: null,
    profile: {
      ...first.profile,
      issuer: { ...first.profile.issuer, street: 'Neuložená testovací ulice' },
    },
    selectedInvoiceId: '',
    selectedContactId: '',
    selectedPaymentId: '',
    invoiceDirty: false,
    contactDirty: false,
    paymentDirty: false,
  };
  await vaultSession.saveEditor(editor);
  const before = await vaultSession.read();
  gate.unmount();
  vaultSession.lock();
  activeStorage.useBrowser();
  render(
    <VaultGate>
      <p>Obnovená plocha</p>
    </VaultGate>,
  );
  await screen.findByText('Obnovená plocha');
  expect(await vaultSession.read()).toEqual(before);
  expect(await vaultSession.loadEditor()).toEqual(editor);
  const saved = await browserFiles('tvujdoklad-sqlite', 'readonly', (store) => {
    const request = store.get('device-credential');
    return () => request.result;
  });
  expect(saved.deviceKey.extractable).toBe(false);
  await expect(crypto.subtle.exportKey('raw', saved.deviceKey)).rejects.toThrow();
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(
    (await vaultSession.resumeToken()).key,
  );
});

it('retains password-protected existing evidence and asks for its password instead of overwriting it', async () => {
  await vaultSession.create(password);
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Původní evidence';
  });
  const before = await vaultSession.archive();
  vaultSession.lock();
  render(
    <VaultGate>
      <p>Původní plocha</p>
    </VaultGate>,
  );
  await screen.findByLabelText('Heslo k evidenci');
  expect(await activeStorage.read()).toMatchObject({ id: before.id, revision: before.revision });
  fireEvent.change(screen.getByLabelText('Heslo k evidenci'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Odemknout' }));
  await screen.findByText('Původní plocha');
  expect((await vaultSession.read()).profile.issuer.city).toBe('Původní evidence');
});

it('creates portable password and recovery credentials on first backup and reuses them for later exports', async () => {
  await createDeviceEvidence();
  await vaultSession.mutate(async (data, files) => {
    const id = crypto.randomUUID();
    data.attachments.push({
      id,
      invoiceId: null,
      fileName: 'synthetic.txt',
      mimeType: 'text/plain',
      createdAt: new Date().toISOString(),
      ...(await files.put(id, new TextEncoder().encode('Syntetická příloha'))),
    });
    data.profile.issuer.city = 'Testovací záloha';
  });
  const before = await vaultSession.read();
  const downloaded = vi.spyOn(transport, 'downloadArchive').mockImplementation(() => {});
  const close = vi.fn();
  const view = render(<BackupDialog onClose={close} onCloud={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Stáhnout zálohu' }));
  fireEvent.change(await screen.findByLabelText('Heslo k archivu (alespoň 14 znaků)'), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText('Heslo k archivu znovu'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Nastavit heslo a pokračovat' }));
  await screen.findByRole('heading', { name: 'Uložte si obnovovací klíč' });
  const recovery = document.querySelector('.recovery-secret')!.textContent!;
  expect(downloaded).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Stáhnout zálohu' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Klíč mám bezpečně uložený.' }));
  fireEvent.click(screen.getByRole('button', { name: 'Stáhnout zálohu' }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(await deviceEvidenceState()).toEqual({ portable: true });
  const bytes = downloaded.mock.calls[0][0];
  const imported = new VaultSession(new ArchiveStorage(bytes));
  await imported.unlock(password);
  expect(await imported.read()).toEqual(before);
  expect(new TextDecoder().decode(await imported.attachment(before.attachments[0].id))).toBe(
    'Syntetická příloha',
  );
  imported.lock();
  await imported.unlock(recovery, true);
  imported.lock();
  const wrappers = (await vaultSession.manifest()).passwordKey;
  view.unmount();
  vaultSession.lock();
  activeStorage.useBrowser();
  await resumeDeviceEvidence();
  render(<BackupDialog onClose={close} onCloud={() => {}} />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Stáhnout zálohu' })));
  await waitFor(() => expect(downloaded).toHaveBeenCalledTimes(2));
  expect((await vaultSession.manifest()).passwordKey).toEqual(wrappers);
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(recovery);
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(password);
});

it('keeps test identity explicit through edits and permits tax output only after conscious profile confirmation', async () => {
  await createDeviceEvidence();
  const profile = (await vaultSession.read()).profile;
  let confirmed = profile;
  render(
    <ProfileSettings
      value={profile}
      onChange={(next) => {
        confirmed = next;
      }}
      onSave={() => {}}
      saving={false}
    />,
  );
  expect(profile.identityStatus).toBe('test');
  await expect(
    prepareTaxExport(vaultSession, { type: 'month', year: 2026, month: 1 }, 'dph', ''),
  ).rejects.toThrow('TEST_PROFILE');
  fireEvent.click(screen.getByRole('checkbox', { name: /Údaje vystavitele/ }));
  expect(confirmed.identityStatus).toBe('personal');
  await vaultSession.mutate((data) =>
    saveProfile(data, {
      ...confirmed,
      issuer: { ...confirmed.issuer, firstName: 'Vlastní syntetické jméno' },
    }),
  );
  vaultSession.lock();
  await resumeDeviceEvidence();
  expect((await vaultSession.read()).profile.identityStatus).toBe('personal');
});

it('requires replacement approval for profile-only changes and encrypted unfinished work, but not untouched automatic data', async () => {
  await createDeviceEvidence();
  expect(await hasOwnBrowserData()).toBe(false);
  const original = await vaultSession.read();
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Vlastní město';
  });
  expect((await vaultSession.read()).invoices).toHaveLength(0);
  expect(await hasOwnBrowserData()).toBe(true);
  await vaultSession.mutate((data) => Object.assign(data, original));
  // History is meaningful even if a later edit restores the original field value.
  expect(await hasOwnBrowserData()).toBe(true);
});

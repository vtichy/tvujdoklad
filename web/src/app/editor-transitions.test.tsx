// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { emptyLedger, type LocalLedger } from '@tvujdoklad/core/model';
import { putContact, putInvoice } from '@tvujdoklad/core/ledger';
import type { AppProfile, LedgerInvoiceWritePayload } from '@tvujdoklad/core/types';
import { Workspace } from './Workspace';
import { VaultGate } from './VaultGate';
import { vaultSession } from '../shared/vault/session';
import * as ledgerApi from '../shared/ledger/store';
import { setAccountAccess } from '../shared/account/context';
import golden from '../test-fixtures/local-vat-golden.json';

const password = 'Synthetic editor transition password 2026!';
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setAccountAccess(null, null);
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
});
afterEach(() => {
  cleanup();
  vaultSession.lock();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openInvoice(changeAfterSaving: (data: LocalLedger) => void = () => {}) {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  const invoice = putInvoice(data, {
    ...golden.ledger.invoices.find((item) => item.kind === 'issued')!,
    id: '',
    partnerId: contact.id,
    number: 'EDITOR-001',
  } as LedgerInvoiceWritePayload);
  changeAfterSaving(data);
  await vaultSession.create(password, data);
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Vydané faktury' }));
  await screen.findByDisplayValue('EDITOR-001');
  return invoice;
}

it('retains a dirty invoice when navigation is declined and restores the saved value after reverting the edit', async () => {
  const invoice = await openInvoice();
  fireEvent.change(screen.getByLabelText('Popis', { exact: true }), {
    target: { value: 'Unfinished edit' },
  });
  vi.mocked(window.confirm).mockReturnValue(false);
  fireEvent.click(screen.getByRole('button', { name: 'Kontakty' }));
  expect(screen.getByLabelText('Popis', { exact: true })).toHaveValue('Unfinished edit');
  fireEvent.change(screen.getByLabelText('Popis', { exact: true }), {
    target: { value: invoice.description },
  });
  expect(screen.getByRole('button', { name: 'Uložit' })).toBeDisabled();
  expect((await vaultSession.read()).invoices[0].description).toBe(invoice.description);
});

it('prints the current contact on a saved invoice after choosing it', async () => {
  await openInvoice((data) => {
    data.contacts[0].companyName = 'Renamed Customer s.r.o.';
  });
  fireEvent.click(screen.getByRole('button', { name: 'Použít aktuální údaje kontaktu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await screen.findByText('Uloženo.');
  expect((await vaultSession.read()).invoices[0].partner?.companyName).toBe(
    'Renamed Customer s.r.o.',
  );
});

it('prints the current Profile on a saved invoice after choosing it', async () => {
  await openInvoice((data) => {
    data.profile.issuer.street = 'Nová';
  });
  fireEvent.click(screen.getByRole('button', { name: 'Použít aktuální údaje z Profilu' }));
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await screen.findByText('Uloženo.');
  expect((await vaultSession.read()).invoices[0].issuer?.street).toBe('Nová');
});

it('keeps a failed invoice save editable and allows a successful retry', async () => {
  await openInvoice();
  const save = vi
    .spyOn(ledgerApi, 'apiPutInvoice')
    .mockRejectedValueOnce(new Error('Synthetic save failure'));
  fireEvent.change(screen.getByLabelText('Popis', { exact: true }), {
    target: { value: 'Retry this edit' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await screen.findByText('Synthetic save failure');
  expect(screen.getByLabelText('Popis', { exact: true })).toHaveValue('Retry this edit');
  expect(screen.getByRole('button', { name: 'Uložit' })).toBeEnabled();
  save.mockRestore();
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await screen.findByText('Uloženo.');
  expect((await vaultSession.read()).invoices[0].description).toBe('Retry this edit');
});

it.each(['contact', 'payment'] as const)(
  'recovers an incomplete %s through lock and unlock without committing it',
  async (kind) => {
    await vaultSession.create(password);
    render(
      <VaultGate>
        <Workspace />
      </VaultGate>,
    );
    const contact = kind === 'contact';
    fireEvent.click(await screen.findByRole('button', { name: contact ? 'Kontakty' : 'Úhrady' }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: contact ? 'Nový kontakt' : 'Nová úhrada',
      }),
    );
    const label = contact ? 'Firma' : 'Poznámka (nepovinná)';
    fireEvent.change(await screen.findByLabelText(label, { exact: true }), {
      target: { value: 'Incomplete private work' },
    });
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Zavřít evidenci' }).at(-1)!);
    });
    await screen.findByRole('heading', { name: 'Odemknout evidenci' });
    fireEvent.change(screen.getByLabelText('Heslo k evidenci', { exact: true }), {
      target: { value: password },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Odemknout' }));
    });
    await waitFor(() =>
      expect(screen.getByLabelText(label, { exact: true })).toHaveValue('Incomplete private work'),
    );
    expect((await vaultSession.read())[contact ? 'contacts' : 'payments']).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Uložit' })).toBeEnabled();
  },
  15000,
);

it('keeps edits made during a save and uses the committed revision for the next save', async () => {
  await openInvoice();
  const originalSave = ledgerApi.apiPutInvoice;
  let finish!: () => void;
  const completion = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const save = vi.spyOn(ledgerApi, 'apiPutInvoice').mockImplementation(async (invoice) => {
    const saved = await originalSave(invoice);
    await completion;
    return saved;
  });
  fireEvent.change(screen.getByLabelText('Popis', { exact: true }), {
    target: { value: 'First saved version' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await waitFor(async () =>
    expect((await vaultSession.read()).invoices[0].description).toBe('First saved version'),
  );
  fireEvent.change(screen.getByLabelText('Popis', { exact: true }), {
    target: { value: 'Edit during save' },
  });
  await act(async () => {
    finish();
    await completion;
  });
  await screen.findByText('Uloženo.');
  expect(screen.getByLabelText('Popis', { exact: true })).toHaveValue('Edit during save');
  expect(screen.getByRole('button', { name: 'Uložit' })).toBeEnabled();
  save.mockRestore();
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await waitFor(async () =>
    expect((await vaultSession.read()).invoices[0].description).toBe('Edit during save'),
  );
  // "Uložit" is also disabled while a save is running; only a finished save leaves nothing to cancel.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Zrušit úpravy' })).toBeDisabled());
  expect(screen.getByRole('button', { name: 'Uložit' })).toBeDisabled();
});

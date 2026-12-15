import { setAccountAccess } from '../shared/account/context';
import { archiveDownloaded, getSaveState } from '../shared/vault/session';
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import '@testing-library/jest-dom/vitest';
import { webcrypto } from 'node:crypto';
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { VaultGate } from './VaultGate';
import { activeStorage, vaultSession } from '../shared/vault/session';
import { Workspace } from './Workspace';

vi.mock('../features/document-import/api/pdfPages', () => ({
  pdfPageImages: async () => [{ mimeType: 'image/png', base64: 'cGFnZQ==' }],
  embeddedIsdoc: async () => null,
}));
import { emptyLedger } from '@tvujdoklad/core/model';
import { putContact, putInvoice } from '@tvujdoklad/core/ledger';
import golden from '../test-fixtures/local-vat-golden.json';
import type { AppProfile, Contact, LedgerInvoiceWritePayload } from '@tvujdoklad/core/types';

configure({ asyncUtilTimeout: 10000 });

const password = 'Synthetic editor workflow passphrase 2026!';
let operation: AbortController;
beforeEach(() => {
  operation = new AbortController();
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  localStorage.clear();
  sessionStorage.clear();
  setAccountAccess(null, null);
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  activeStorage.useBrowser();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
  operation.abort();
  window.history.replaceState(null, '', '/app');
  cleanup();
  vaultSession.lock();
  activeStorage.useBrowser();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('recovers an incomplete invoice after locking without issuing or networking financial data', async () => {
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
  await vaultSession.create(password);
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Vydané faktury' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Vydané faktury' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vystavit fakturu' }));
  fireEvent.change(await screen.findByLabelText('Číslo', { exact: true }), {
    target: { value: 'INCOMPLETE-LOCK-001' },
  });
  fireEvent.change(screen.getByLabelText('Popis', { exact: true }), {
    target: { value: 'Unfinished private work' },
  });
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Zavřít evidenci' }).at(-1)!);
  });
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Odemknout evidenci' })).toBeVisible(),
  );
  expect(screen.queryByLabelText('Číslo', { exact: true })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Heslo k evidenci', { exact: true }), {
    target: { value: password },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odemknout' }));
  });
  await waitFor(
    () =>
      expect(screen.getByLabelText('Číslo', { exact: true })).toHaveValue('INCOMPLETE-LOCK-001'),
    { timeout: 5000 },
  );
  expect(screen.getByLabelText('Popis', { exact: true })).toHaveValue('Unfinished private work');
  expect((await vaultSession.read()).invoices).toHaveLength(0);
  expect(network).not.toHaveBeenCalled();
}, 15000);

it('restores a complete archive through the recovery form while offline, including its original', async () => {
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' } as Contact);
  putInvoice(data, {
    ...golden.ledger.invoices.find((invoice) => invoice.kind === 'issued')!,
    id: '',
    partnerId: contact.id,
    number: 'RECOVERY-FORM-001',
  } as LedgerInvoiceWritePayload);
  const recovery = await vaultSession.create(password, data);
  const original = new TextEncoder().encode('%PDF-synthetic-original-form-test');
  const id = crypto.randomUUID();
  await vaultSession.mutate(async (ledger, files) => {
    const metadata = {
      id,
      invoiceId: ledger.invoices[0].id,
      fileName: 'original.pdf',
      mimeType: 'application/pdf',
      createdAt: new Date().toISOString(),
      ...(await files.put(id, original)),
    };
    ledger.attachments.push(metadata);
    ledger.invoices[0].attachments.push(metadata);
  });
  const archive = await vaultSession.export();
  await vaultSession.forget(password);
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  await screen.findByRole('button', { name: 'Vaše data' });
  fireEvent.click(screen.getByRole('button', { name: 'Vaše data' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Načíst zálohu' }));
  await screen.findByLabelText('Šifrovaná záloha .vault');
  const file = new File([archive], 'recovery.vault', { type: 'application/json' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => archive.buffer });
  fireEvent.change(screen.getByLabelText('Šifrovaná záloha .vault'), {
    target: { files: [file] },
  });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Zapomenuté heslo k archivu' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Zapomenuté heslo k archivu' }));
  fireEvent.change(screen.getByLabelText('Obnovovací klíč', { exact: true }), {
    target: { value: recovery },
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Načíst zálohu' })).toBeEnabled());
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Načíst zálohu' }));
  });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await screen.findByRole('button', { name: 'Vydané faktury' });
  fireEvent.click(screen.getByRole('button', { name: 'Vydané faktury' }));
  await screen.findByRole('button', { name: /RECOVERY-FORM-001/ });
  expect((await vaultSession.read()).invoices[0].number).toBe('RECOVERY-FORM-001');
  expect(Array.from(await vaultSession.attachment(id))).toEqual(Array.from(original));
  expect(network.mock.calls.every(([url]) => String(url) === '/api/auth/config')).toBe(true);
}, 15000);

it('imports a paid PDF directly into the normal editor with its original', async () => {
  const { File: NativeFile } = await import('node:buffer');
  const { setAccountAccess } = await import('../shared/account/context');
  const extracted = (await import('../../../test-fixtures/extracted-document.json')).default;
  const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
  });
  vi.stubGlobal('File', NativeFile);
  const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, options) => {
    expect(input).toBe('/api/ai/extract');
    const body = JSON.parse(options?.body as string);
    expect(Object.keys(body).sort()).toEqual(['documentType', 'kind', 'name', 'pages']);
    expect(body.kind).toBe('received');
    expect(body.pages).toEqual([{ mimeType: 'image/png', base64: 'cGFnZQ==' }]);
    return Response.json({
      documents: [extracted, { ...extracted, number: 'SYN-2026-002' }],
    });
  });
  try {
    await vaultSession.create(password);
    setAccountAccess(
      { paidUntil: '2090-01-01T00:00:00Z', storageEnabled: true, aiAvailable: true },
      'synthetic-ui-account',
    );
    render(
      <VaultGate>
        <Workspace />
      </VaultGate>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Přijaté faktury' }));
    fireEvent.change(await screen.findByLabelText('Doklady k importu'), {
      target: {
        files: [new File(['%PDF-ui-synthetic'], 'original.pdf', { type: 'application/pdf' })],
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Odeslat a importovat' }));
    await waitFor(
      () => expect(screen.getByLabelText('Číslo', { exact: true })).toHaveValue('SYN-2026-001'),
      { timeout: 5000 },
    );
    const data = await vaultSession.read();
    expect(data.invoices).toHaveLength(2);
    expect(data.contacts).toHaveLength(1);
    expect(data.attachments).toHaveLength(2);
    expect(new TextDecoder().decode(await vaultSession.attachment(data.attachments[0].id))).toBe(
      '%PDF-ui-synthetic',
    );
    await screen.findByText(/original.pdf: Uloženo: SYN-2026-001/);
    await screen.findByText(/original.pdf: Uloženo: SYN-2026-002/);
    expect(network).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => setAccountAccess(null, null));
    if (originalShow) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShow);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  }
}, 15000);

it('uses profile frequency to offer and calculate one unambiguous VAT period', async () => {
  const api = await import('../shared/ledger/store');
  const calculation = vi.spyOn(api, 'apiCalculateVat');
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  await vaultSession.create(password, data);
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'DPH a KH' }));
  fireEvent.change(await screen.findByLabelText('Rok přiznání'), { target: { value: '2026' } });
  // Choosing the period starts the calculation, which takes over a second on a busy CI runner.
  fireEvent.change(screen.getByLabelText('Období přiznání'), { target: { value: '10' } });
  await waitFor(() =>
    expect(calculation).toHaveBeenLastCalledWith({ year: 2026, type: 'month', month: 10 }),
  );
  await screen.findByRole('button', { name: 'Stáhnout přiznání k DPH' }, { timeout: 10000 });

  fireEvent.click(screen.getByRole('button', { name: 'Profil' }));
  fireEvent.change(await screen.findByLabelText('Režim DPH'), { target: { value: 'quarter' } });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit profil' }));
  await waitFor(async () => expect((await vaultSession.read()).profile.vatPeriod).toBe('quarter'), {
    timeout: 10000,
  });

  fireEvent.click(screen.getByRole('button', { name: 'DPH a KH' }));
  fireEvent.change(await screen.findByLabelText('Období přiznání'), { target: { value: '2' } });
  await waitFor(() =>
    expect(calculation).toHaveBeenLastCalledWith({ year: 2026, type: 'quarter', quarter: 2 }),
  );
  await screen.findByRole('button', { name: 'Stáhnout přiznání k DPH' }, { timeout: 10000 });
  expect(network).not.toHaveBeenCalled();
}, 15000);

it('requests a new archive only after committed changes and does not mark a stale download as current', async () => {
  await vaultSession.create(password);
  archiveDownloaded(getSaveState().version);
  expect(getSaveState().downloadNeeded).toBe(false);
  await vaultSession.saveEditor({ description: 'Draft only' });
  expect(getSaveState().downloadNeeded).toBe(false);
  const downloadedVersion = getSaveState().version;
  await vaultSession.mutate((data) => {
    data.profile.issuer.firstName = 'Updated owner';
  });
  archiveDownloaded(downloadedVersion);
  expect(getSaveState().downloadNeeded).toBe(true);
  archiveDownloaded(getSaveState().version);
  expect(getSaveState().downloadNeeded).toBe(false);
});

it('issues and reloads a nonpayer invoice with a long description, a second line and a partial payment', async () => {
  const data = emptyLedger();
  data.profile.vatPeriod = null;
  await vaultSession.create(password, data);
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Vydané faktury' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vystavit fakturu' }));
  await enterNewCustomer('Synthetic Customer s.r.o.');
  const description = 'Konzultace účetních procesů 🧾 '.repeat(60);
  fireEvent.change(await screen.findByLabelText('Popis', { exact: true }), {
    target: { value: description },
  });
  fireEvent.change(screen.getByLabelText('Cena položky 1'), { target: { value: '1234.56' } });
  fireEvent.blur(screen.getByLabelText('Cena položky 1'));
  fireEvent.click(screen.getByRole('button', { name: /Přidat položku/ }));
  fireEvent.change(screen.getByLabelText('Cena položky 2'), { target: { value: '500' } });
  fireEvent.blur(screen.getByLabelText('Cena položky 2'));
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await waitFor(async () => expect((await vaultSession.read()).invoices).toHaveLength(1));
  const invoice = (await vaultSession.read()).invoices[0];
  expect(invoice.description).toBe(description);
  expect(invoice.vatPayer).toBe(false);
  expect(invoice.totalWithVat).toBe(1734.56);
  expect(invoice.vatAmount).toBe(0);
  fireEvent.click(await screen.findByRole('button', { name: 'Zapsat úhradu' }));
  fireEvent.change(await screen.findByLabelText('Částka úhrady', { exact: true }), {
    target: { value: '500' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await waitFor(async () => expect((await vaultSession.read()).payments[0].amount).toBe(500));
});

/** Types a customer that is neither a saved contact nor looked up in ARES. */
async function enterNewCustomer(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Vyplnit ručně' }));
  fireEvent.change(screen.getByLabelText('Název nebo jméno'), { target: { value: name } });
}

async function openNewInvoiceInEmptyLedger() {
  await vaultSession.create(password, emptyLedger());
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Vydané faktury' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vystavit fakturu' }));
}

it('saves a customer typed into the first invoice as a contact of that invoice', async () => {
  await openNewInvoiceInEmptyLedger();
  await enterNewCustomer('Nová Firma s.r.o.');
  fireEvent.change(screen.getByLabelText('Město'), { target: { value: 'Brno' } });

  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));

  await waitFor(async () => expect((await vaultSession.read()).invoices).toHaveLength(1));
  const { contacts, invoices } = await vaultSession.read();
  expect(contacts).toEqual([
    expect.objectContaining({ companyName: 'Nová Firma s.r.o.', city: 'Brno' }),
  ]);
  expect(invoices[0]).toMatchObject({
    partnerId: contacts[0].id,
    partnerName: 'Nová Firma s.r.o.',
  });
  expect(await screen.findByText('Nová Firma s.r.o.', { selector: 'b' })).toBeVisible();
});

it('keeps contacts empty when a new invoice with a typed customer is discarded', async () => {
  await openNewInvoiceInEmptyLedger();
  await enterNewCustomer('Discarded Customer s.r.o.');
  vi.spyOn(window, 'confirm').mockReturnValue(true);

  fireEvent.click(screen.getByRole('button', { name: 'Zrušit úpravy' }));

  await waitFor(() => expect(screen.queryByLabelText('Název nebo jméno')).not.toBeInTheDocument());
  expect((await vaultSession.read()).contacts).toEqual([]);
});

it('asks for a customer before saving a new invoice', async () => {
  await openNewInvoiceInEmptyLedger();

  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));

  expect(await screen.findByText(/Vyberte odběratele\./)).toBeVisible();
  expect((await vaultSession.read()).invoices).toEqual([]);
});

it('shows the saved profile after reload when the recovered profile draft predates that save', async () => {
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  await screen.findByRole('button', { name: 'Profil' });
  const before = (await vaultSession.read()).profile;
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Uložené město';
    data.profile.localRevision = crypto.randomUUID();
  });
  await vaultSession.saveEditor({
    version: 1,
    screen: 'profile',
    invoices: [],
    contacts: [],
    payments: [],
    invoice: null,
    contact: null,
    payment: null,
    profile: { ...before, issuer: { ...before.issuer, city: 'Starý koncept' } },
    selectedInvoiceId: '',
    selectedContactId: '',
    selectedPaymentId: '',
    invoiceDirty: false,
    contactDirty: false,
    paymentDirty: false,
  });
  cleanup();
  vaultSession.lock();
  activeStorage.useBrowser();
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  expect(await screen.findByLabelText('Město', { exact: true })).toHaveValue('Uložené město');
  expect(
    screen.queryByText('Obnoveny rozepsané změny. Nejprve je zkontrolujte a uložte.'),
  ).toBeNull();
}, 15000);

it('keeps a mistyped quantity visible and saves the invoice only after it is corrected', async () => {
  const data = emptyLedger();
  data.profile.vatPeriod = null;
  await vaultSession.create(password, data);
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));
  render(
    <VaultGate>
      <Workspace />
    </VaultGate>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Vydané faktury' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vystavit fakturu' }));
  await enterNewCustomer('Synthetic Customer s.r.o.');
  fireEvent.change(await screen.findByLabelText('Popis', { exact: true }), {
    target: { value: 'Konzultace' },
  });
  fireEvent.change(screen.getByLabelText('Cena položky 1'), { target: { value: '1000' } });
  const quantity = screen.getByLabelText('Množství položky 1');

  fireEvent.change(quantity, { target: { value: '2x' } });
  fireEvent.blur(quantity);
  expect(quantity).toHaveValue('2x');
  expect(quantity).toHaveAttribute('aria-invalid', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  expect(await screen.findByText(/zadejte nenulové množství/)).toBeInTheDocument();
  expect((await vaultSession.read()).invoices).toHaveLength(0);

  fireEvent.change(quantity, { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit' }));
  await waitFor(async () => expect((await vaultSession.read()).invoices).toHaveLength(1));
  expect((await vaultSession.read()).invoices[0].totalWithVat).toBe(2000);
});

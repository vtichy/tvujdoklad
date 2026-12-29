// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { resolve } from 'node:path';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import type { LocalLedger } from '@tvujdoklad/core/model';
import { accountCredential } from '@tvujdoklad/core/account';
import { HostedRemote } from '@tvujdoklad/core/remote';
import { CloudVaultStorage } from '@tvujdoklad/core/cloud-storage';
import { VaultSession } from '@tvujdoklad/core/vault';
import { activeStorage, vaultSession, BrowserVaultStorage } from '../vault/session';
import {
  changeAccountPassword,
  commitAccountEvidence,
  openAccountEvidence,
  prepareAccountEvidence,
  resumeAccountEvidence,
} from './vault-transport';
import { acceptAccountLogin } from './session';
import { setAccountAccess } from './context';
import { browserFiles } from '../vault/browser-files';
import { deviceEvidenceState } from '../vault/device-evidence';
import demo from '../../../public/demo-ledger.json';

const password = 'Synthetic direct account password 2026!';
const nativeFetch = globalThis.fetch;
let runtime: {
  origin: string;
  config: { legalVersion: string };
  emailCode(email: string): Promise<string>;
  close(): Promise<void>;
};
let writes: number;
let afterCommit: (() => Promise<void>) | null;
beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
  sessionStorage.clear();
  vaultSession.lock();
  activeStorage.useBrowser();
  setAccountAccess(null, null);
  const { running } = await import(resolve(process.cwd(), '../server/test/runtime.ts'));
  runtime = await running();
  let cookie = '';
  writes = 0;
  afterCommit = null;
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set('Origin', runtime.origin);
    if (cookie) headers.set('Cookie', cookie);
    const response = await nativeFetch(new URL(String(input), runtime.origin), {
      ...init,
      headers,
    });
    const next = response.headers.get('set-cookie');
    if (next) cookie = next.split(';')[0];
    if (String(input).endsWith('/vault') && init?.method === 'PUT') {
      writes++;
      if (response.ok) await afterCommit?.();
    }
    return response;
  });
});
afterEach(async () => {
  vaultSession.lock();
  activeStorage.useBrowser();
  setAccountAccess(null, null);
  await runtime?.close();
  vi.unstubAllGlobals();
});
async function api(path: string, body?: unknown) {
  return fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function registration(kind: 'new' | 'transfer' = 'transfer') {
  const source = await activeStorage.read();
  const setup = {
    id: crypto.randomUUID(),
    kind,
    sourceId: kind === 'transfer' ? source!.id : null,
  };
  const email = `direct-transfer-${crypto.randomUUID()}@example.test`;
  expect(
    (
      await api('auth/register', {
        email,
        password,
        acceptedVersion: runtime.config.legalVersion,
        setup,
      })
    ).status,
  ).toBe(200);
  await api('auth/verify-email', { email, code: await runtime.emailCode(email) });
  const account = await (await api('auth/login', { email, password })).json();
  acceptAccountLogin(account);
  return { account, setup };
}
it('transfers the complete ledger, history, original and editor; removes only the captured local source after a fresh server verification', async () => {
  await vaultSession.create(password, structuredClone(demo) as LocalLedger);
  const originalId = crypto.randomUUID();
  await vaultSession.mutate(async (data, files) => {
    data.attachments.push({
      id: originalId,
      invoiceId: null,
      fileName: 'synthetic.txt',
      mimeType: 'text/plain',
      createdAt: '2026-01-01T00:00:00Z',
      ...(await files.put(originalId, new Uint8Array([7, 8]))),
    });
  });
  await vaultSession.saveEditor({ number: 'Transferred draft' });
  await browserFiles(activeStorage.databaseName, 'readwrite', (store) => {
    store.put({ synthetic: 'device credential' }, 'device-credential');
    store.put('old download', 'last-archive-download');
    return () => {};
  });
  const other = new BrowserVaultStorage(undefined, 'independent-local');
  const otherSession = new VaultSession(other);
  await otherSession.create(password);
  const independent = await other.read();
  const { account, setup } = await registration();
  const prepared = await prepareAccountEvidence(account, password, setup, () => {});
  await commitAccountEvidence(prepared);
  expect(activeStorage.accountId).toBe(account.id);
  expect(await deviceEvidenceState()).toBeNull();
  expect(
    await browserFiles(prepared.source!.database, 'readonly', (store) => {
      const request = store.getAllKeys();
      return () => request.result;
    }),
  ).toEqual([]);
  expect(await other.read()).toEqual(independent);
  const remote = new HostedRemote(fetch, '/api/storage', account.id);
  const freshStorage = new CloudVaultStorage(remote, await remote.read());
  const fresh = new VaultSession(freshStorage);
  await fresh.unlock(password, false, { verifyAttachments: true });
  const data = await fresh.read();
  expect(data.invoices).toHaveLength(177);
  expect(data.contacts).toHaveLength(76);
  expect(data.history.length).toBeGreaterThan(0);
  expect(await fresh.attachment(originalId)).toEqual(new Uint8Array([7, 8]));
  expect(await fresh.loadEditor()).toEqual({ number: 'Transferred draft' });
  expect(
    (await indexedDB.databases()).some(({ name }) => name?.startsWith('tvujdoklad-account-')),
  ).toBe(false);
  fresh.lock();
  freshStorage.dispose();
  otherSession.lock();
  other.dispose();
});
it('detects an editor-only source change before upload and retains all newer local data', async () => {
  await vaultSession.create(password);
  const { account, setup } = await registration();
  const prepared = await prepareAccountEvidence(account, password, setup, () => {});
  await vaultSession.saveEditor({ number: 'Newer source draft' });
  await expect(commitAccountEvidence(prepared)).rejects.toThrow('LOCAL_WRITE_CONFLICT');
  expect(writes).toBe(0);
  expect(await vaultSession.loadEditor()).toEqual({ number: 'Newer source draft' });
});
it('never uploads twice when an editor-only source race prevents cleanup after the server acknowledged its copy', async () => {
  await vaultSession.create(password);
  const { account, setup } = await registration();
  const prepared = await prepareAccountEvidence(account, password, setup, () => {});
  afterCommit = async () => {
    await vaultSession.saveEditor({ number: 'Later local draft' });
  };
  await expect(commitAccountEvidence(prepared)).rejects.toThrow('LOCAL_WRITE_CONFLICT');
  expect(prepared.confirmed).toBeDefined();
  expect(writes).toBe(1);
  await expect(commitAccountEvidence(prepared)).rejects.toThrow('LOCAL_WRITE_CONFLICT');
  expect(writes).toBe(1);
  expect(await vaultSession.loadEditor()).toEqual({ number: 'Later local draft' });
  expect(await new HostedRemote(fetch).read()).not.toBeNull();
});

it('reopens a remembered account with the kept key until the account password changes', async () => {
  const { account, setup } = await registration('new');
  const remembered = { ...account, remembered: true };
  await commitAccountEvidence(await prepareAccountEvidence(remembered, password, setup, () => {}));
  activeStorage.disposeCloud();
  expect(await resumeAccountEvidence(remembered, () => {})).toBe(true);
  expect(activeStorage.accountId).toBe(account.id);
  expect((await vaultSession.read()).invoices).toEqual([]);

  const credential = await accountCredential(account.email, password);
  await api('auth/forgot-password', { email: account.email });
  await api('auth/reset-password', {
    email: account.email,
    code: await runtime.emailCode(account.email),
    password: credential,
  });
  await api('auth/login', { email: account.email, password: credential });
  const next = 'Synthetic changed account password 2026!';
  await changeAccountPassword(remembered, password, next, () => {});
  await api('auth/login', {
    email: account.email,
    password: await accountCredential(account.email, next),
  });
  await expect(resumeAccountEvidence(remembered, () => {})).rejects.toThrow(
    'VAULT_SESSION_EXPIRED',
  );
  expect(vaultSession.unlocked).toBe(false);
  expect((await openAccountEvidence(remembered, next, () => {})).status).toBe('opened');
});

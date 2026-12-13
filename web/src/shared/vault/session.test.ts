// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { activeStorage, BrowserVaultStorage, VaultSession, vaultSession } from './session';
import { emptyLedger } from '@tvujdoklad/core/model';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  sessionStorage.clear();
  localStorage.clear();
  activeStorage.useBrowser();
});
afterEach(() => {
  vaultSession.lock();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('requires the evidence password after reload and restores encrypted unfinished work without persisting a key', async () => {
  const password = 'Synthetic reload password 2026!';
  const source = new VaultSession(new BrowserVaultStorage(), undefined, 'synthetic-editor');
  await source.create(password, emptyLedger());
  const draft = { private: 'Unfinished work' };
  await source.saveEditor(draft);
  const token = await source.resumeToken();
  expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(password);
  expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(token.key);
  source.lock();
  const reloaded = new VaultSession(new BrowserVaultStorage(), undefined, 'synthetic-editor');
  await expect(reloaded.loadEditor()).rejects.toThrow('VAULT_LOCKED');
  await reloaded.unlock(password);
  expect(await reloaded.loadEditor()).toEqual(draft);
  reloaded.lock();
});

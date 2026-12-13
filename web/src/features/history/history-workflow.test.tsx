// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { vaultSession } from '../../shared/vault/session';
import { HistoryPanel } from './components/HistoryPanel';
afterEach(() => {
  cleanup();
  vaultSession.lock();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('shows actual old and new values and restores an earlier state while retaining all later history', async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  await vaultSession.create('Synthetic history workflow password!');
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Praha';
  });
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Brno';
  });
  render(<HistoryPanel />);
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
  const earlier = screen.getAllByRole('article')[1];
  fireEvent.click(within(earlier).getByText('Zobrazit změny'));
  expect(await within(earlier).findByText('Praha')).toBeInTheDocument();
  fireEvent.click(within(earlier).getByRole('button', { name: 'Obnovit tento stav' }));
  await screen.findByRole('heading', { name: 'Obnovena starší verze evidence' });
  expect((await vaultSession.read()).profile.issuer.city).toBe('Praha');
  expect((await vaultSession.read()).history).toHaveLength(3);
});

it('distinguishes failed history loading from an empty history and retries without reloading the app', async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  await vaultSession.create('Synthetic history retry password!');
  await vaultSession.mutate((data) => {
    data.profile.issuer.city = 'Brno';
  });
  vi.spyOn(vaultSession, 'snapshot').mockRejectedValueOnce(new Error('LOCAL_STORAGE_FAILED'));
  render(<HistoryPanel />);
  await screen.findByRole('alert');
  expect(screen.queryByText('Zatím jste neuložili žádné změny.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zkusit načíst znovu' }));
  await screen.findByRole('article');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

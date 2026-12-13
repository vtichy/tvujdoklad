// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Entry from './Entry';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('recovers subscription availability after a configuration outage while preserving the Cloud and AI offer', async () => {
  window.history.replaceState(null, '', '/');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new Error('Network unavailable'))
    .mockResolvedValueOnce(
      Response.json({
        name: 'Tvůj Doklad',
        registrationOpen: true,
        selfHosted: false,
        operatorName: 'Synthetic operator',
        operatorIco: '12345678',
        operatorAddress: 'Test',
        contactEmail: 'test@example.test',
        legalVersion: '2026-11-09',
        syncPriceCzk: 59,
        monthlyTotalCzk: 71.39,
        annualPriceCzk: 499,
        annualTotalCzk: 603.79,
        sourceUrl: '/source.tar.gz',
        billingEnabled: true,
        aiAvailable: true,
        aiMonthlyLimit: 50,
      }),
    );
  render(<Entry path="/" knownConfig={null} />);
  expect(
    await screen.findByText('Nepodařilo se zjistit, zda lze předplatné objednat.'),
  ).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Cloud' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Zkusit znovu' }));
  expect(await screen.findByRole('link', { name: 'Používat cloud' })).toHaveAttribute(
    'href',
    '/app?cloud&signup',
  );

  expect(screen.getByText('Evidenci máte u sebe a zálohujete si ji sami.').textContent).toContain(
    'u\u00a0sebe',
  );
  expect(screen.getByText(/59\sKč/, { selector: 'strong' })).toBeVisible();
  expect(screen.getByText(/499\sKč/, { selector: 'strong' })).toBeVisible();
  expect(screen.getByText(/71[,.]39\sKč včetně DPH/)).toBeVisible();
  expect(screen.getByText(/603[,.]79\sKč včetně DPH/)).toBeVisible();
  expect(screen.getByText(/59\sKč/, { selector: 'strong' })).toHaveTextContent('bez DPH / měsíc');
  expect(screen.getByText(/499\sKč/, { selector: 'strong' })).toHaveTextContent('bez DPH / rok');
  expect(request).toHaveBeenCalledTimes(2);
});

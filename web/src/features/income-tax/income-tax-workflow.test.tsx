// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import '@testing-library/jest-dom/vitest';
import { webcrypto } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { XMLParser } from 'fast-xml-parser';
import { incomeTaxXml } from '@tvujdoklad/core/income-tax-xml';
import { emptyLedger } from '@tvujdoklad/core/model';
import type { AppProfile } from '@tvujdoklad/core/types';
import { ArchiveStorage } from '@tvujdoklad/core/archive';
import { IncomeTaxPanel } from './components/IncomeTaxPanel';
import { vaultSession, activeStorage, VaultSession } from '../../shared/vault/session';
import * as transport from '../../shared/vault/downloads';
import golden from '../../test-fixtures/local-vat-golden.json';

const password = 'Synthetic DPFO wizard password!';
beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('indexedDB', new IDBFactory());
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  data.profile.issuer.dic = 'CZ9001010007';
  data.profile.dphXml.taxOfficeOfficeCode = '2001';
  data.profile.vatPeriod = null;
  await vaultSession.create(password, data);
});
afterEach(() => {
  cleanup();
  vaultSession.lock();
  activeStorage.useBrowser();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Uložit rozpracované' })).toBeEnabled(),
  );
};

it('takes a nonpayer through all steps and recovers the 2026 calculation and candidate XML from an encrypted archive', async () => {
  const download = vi.spyOn(transport, 'downloadText').mockImplementation(() => {});
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
  const first = render(<IncomeTaxPanel />);
  await screen.findByLabelText('Rok přiznání');
  fill('Celkové příjmy z podnikání (nepovinné)', '1000000');
  fill('Výdajový paušál', '60');
  fill('Zdanitelné příjmy ze zaměstnání', '600000');
  fill('Zálohy sražené zaměstnavateli', '60000');
  fill('Zdanitelný základ z kapitálového majetku', '20000');
  fill('Příjmy z nájmu celkem', '300000');
  fill('Z toho nájem nemovitostí', '300000');
  fireEvent.click(screen.getByText('Ostatní příjmy · § 10'));
  await click('Přidat druh příjmu');
  fill('Druh', 'D');
  fill('Popis druhu příjmu', 'Prodej cenných papírů');
  fill('Příjmy', '100000');
  fill('Prokazatelné výdaje', '80000');
  await click('Pokračovat: odpočty');
  fill('Hodnota uznatelných darů', '10000');
  fill('Penzijní produkty (odpočet)', '24000');
  fill('Zálohy na daň z příjmů zaplacené finančnímu úřadu', '20000');
  await click('Pokračovat: kontrola a stažení');
  expect(screen.getByRole('button', { name: 'Stáhnout přiznání k dani z příjmů' })).toBeDisabled();
  fill('Rodné číslo', '900101/0007');
  fill('Hlavní činnost (CZ-NACE)', 'programovani');
  fireEvent.click(screen.getByRole('option', { name: /621090/ }));
  fireEvent.click(screen.getByLabelText(/Údaje jsem zkontroloval\(a\)/));
  expect(screen.getByRole('button', { name: 'Stáhnout přiznání k dani z příjmů' })).toBeDisabled();
  await click('Uložit rozpracované');
  const data = await vaultSession.read();
  const xml = incomeTaxXml(data, data.incomeTaxDrafts[2026]);
  expect(download).not.toHaveBeenCalled();
  const filing = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' }).parse(xml)
    .Pisemnost.DPFDP7;
  expect(filing.VetaD.kc_zbyvpred).toBe('71560');
  expect(filing.VetaS.kc_zdzaokr).toBe('1216000');
  expect(filing.VetaV.kc_zd10p).toBe('20000');
  expect(filing.VetaP.rod_c).toBe('9001010007');
  mkdirSync('../output/income-tax', { recursive: true });
  writeFileSync('../output/income-tax/wizard.xml', xml);
  const archive = await vaultSession.export();
  const recovered = new VaultSession(new ArchiveStorage(archive));
  await recovered.unlock(password);
  const restored = await recovered.read();
  expect(incomeTaxXml(restored, restored.incomeTaxDrafts[2026])).toBe(xml);
  expect((await recovered.read()).incomeTaxDrafts[2026].rent).toBe(300000);
  first.unmount();
  render(<IncomeTaxPanel />);
  expect(await screen.findByLabelText('Celkové příjmy z podnikání (nepovinné)')).toHaveValue(
    '1000000',
  );
  expect(network).not.toHaveBeenCalled();
});

it('keeps entered deductions when the annual limit fails and saves corrected values before the next step', async () => {
  render(<IncomeTaxPanel />);
  await screen.findByLabelText('Rok přiznání');
  await click('Pokračovat: odpočty');
  fill('Penzijní produkty (odpočet)', '40000');
  fill('Dlouhodobý investiční produkt (DIP) (odpočet)', '10000');
  await click('Pokračovat: kontrola a stažení');
  expect(screen.getByRole('alert')).toHaveTextContent('48 000 Kč');
  expect(screen.getByLabelText('Penzijní produkty (odpočet)')).toHaveValue('40000');
  fill('Dlouhodobý investiční produkt (DIP) (odpočet)', '8000');
  await click('Pokračovat: kontrola a stažení');
  expect(screen.getByRole('heading', { name: 'Kontrola a stažení' })).toBeVisible();
  expect((await vaultSession.read()).incomeTaxDrafts[2026].investment).toBe(8000);
});

it('keeps unsaved values on refresh and refuses to overwrite a newer saved return', async () => {
  const { emptyIncomeTaxDraft, saveIncomeTaxDraft } = await import('@tvujdoklad/core/income-tax');
  await vaultSession.mutate((data) =>
    saveIncomeTaxDraft(data, {
      ...emptyIncomeTaxDraft(),
      employment: 100000,
    }),
  );
  const panel = render(<IncomeTaxPanel />);
  await screen.findByLabelText('Rok přiznání');
  fill('Zdanitelné příjmy ze zaměstnání', '200000');
  await act(async () => {
    await vaultSession.mutate((data) =>
      saveIncomeTaxDraft(data, {
        ...data.incomeTaxDrafts[2026],
        employment: 300000,
      }),
    );
    window.dispatchEvent(new Event('dock:refresh'));
  });
  await waitFor(() =>
    expect(screen.getByLabelText('Zdanitelné příjmy ze zaměstnání')).toBeEnabled(),
  );
  expect(screen.getByLabelText('Zdanitelné příjmy ze zaměstnání')).toHaveValue('200000');
  await click('Uložit rozpracované');
  expect(screen.getByRole('alert')).toHaveTextContent(/jiném zařízení|novější|změnil/);
  expect((await vaultSession.read()).incomeTaxDrafts[2026].employment).toBe(300000);
  panel.unmount();
  render(<IncomeTaxPanel />);
  expect(await screen.findByLabelText('Zdanitelné příjmy ze zaměstnání')).toHaveValue('300000');
  await act(async () => {
    await vaultSession.mutate((data) =>
      saveIncomeTaxDraft(data, {
        ...data.incomeTaxDrafts[2026],
        employment: 400000,
      }),
    );
    window.dispatchEvent(new Event('dock:refresh'));
  });
  await waitFor(() =>
    expect(screen.getByLabelText('Zdanitelné příjmy ze zaměstnání')).toHaveValue('400000'),
  );
});

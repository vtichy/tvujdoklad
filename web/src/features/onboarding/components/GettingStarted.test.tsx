// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultAppProfile, type AppProfile } from '@tvujdoklad/core/types';
import * as ares from '../../../shared/api/ares';
import * as vatRegistry from '../../../shared/api/vatRegistry';
import { GettingStarted } from './GettingStarted';

beforeEach(() => {
  vi.spyOn(vatRegistry, 'apiLookupIssuerVat').mockResolvedValue({ kind: 'nonpayer' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const testProfile: AppProfile = { ...defaultAppProfile(), identityStatus: 'test', vatPeriod: null };

function renderDetails(
  onSaveProfile = vi.fn<(profile: AppProfile) => Promise<boolean>>(async () => true),
) {
  const onCreateInvoice = vi.fn();
  render(
    <GettingStarted
      step="details"
      profile={testProfile}
      saving={false}
      swiftForBankCode={(code) => (code === '2010' ? 'FIOBCZPP' : '')}
      onSaveProfile={onSaveProfile}
      onCreateInvoice={onCreateInvoice}
    />,
  );
  return { onSaveProfile, onCreateInvoice };
}

const registryRecord: ares.AresCompany = {
  ico: '12345678',
  companyName: 'Ing. Jana Nováková',
  dic: 'CZ8001011234',
  street: 'Dlouhá 12/3',
  streetName: 'Dlouhá',
  houseNumber: '12',
  orientationNumber: '3',
  zip: '602 00',
  city: 'Brno',
  country: 'Česká republika',
};

function searchAres(text: string) {
  fireEvent.change(screen.getByRole('combobox', { name: 'Najděte se v rejstříku ARES' }), {
    target: { value: text },
  });
}

/** Picks the registry record from the ARES search and waits until the form is filled. */
async function chooseFromAres() {
  vi.spyOn(ares, 'apiSearchAres').mockResolvedValue({
    kind: 'found',
    companies: [registryRecord],
    total: 1,
  });
  vi.spyOn(ares, 'apiLookupAresPersonName').mockResolvedValue(null);
  searchAres('12345678');
  fireEvent.click(await screen.findByRole('option', { name: /Jana Nováková/ }));
  await screen.findByText(/Údaje jsou doplněné z ARES/);
}

it('finds the owner in ARES by name and saves the details as their own after confirmation', async () => {
  vi.spyOn(ares, 'apiSearchAres').mockResolvedValue({
    kind: 'found',
    companies: [registryRecord],
    total: 1,
  });
  vi.spyOn(ares, 'apiLookupAresPersonName').mockResolvedValue(null);
  const { onSaveProfile } = renderDetails();
  searchAres('Jana Nováková, Brno');
  fireEvent.click(await screen.findByRole('option', { name: /Jana Nováková/ }));
  await waitFor(() => expect(screen.getByLabelText('Příjmení')).toHaveValue('Nováková'));
  expect(screen.getByLabelText('Jméno')).toHaveValue('Jana');
  expect(screen.getByLabelText('IČO')).toHaveValue('12345678');

  fireEvent.click(screen.getByRole('button', { name: 'Uložit údaje' }));
  expect(screen.getByText('Před uložením potvrďte, že jsou údaje vaše a správné.')).toBeVisible();
  expect(onSaveProfile).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('checkbox', { name: /Údaje vystavitele/ }));
  fireEvent.change(screen.getByLabelText('Číslo účtu'), { target: { value: '2000145399' } });
  fireEvent.change(screen.getByLabelText('Kód banky'), { target: { value: '2010' } });
  fireEvent.click(screen.getByRole('button', { name: 'Uložit údaje' }));
  expect(onSaveProfile).toHaveBeenCalledOnce();
  expect(onSaveProfile.mock.calls[0]![0]).toMatchObject({
    identityStatus: 'personal',
    vatPeriod: null,
    issuer: { firstName: 'Jana', lastName: 'Nováková', ico: '12345678', swift: 'FIOBCZPP' },
  });
});

it('takes the first name and surname the trade register keeps apart', async () => {
  vi.spyOn(ares, 'apiSearchAres').mockResolvedValue({
    kind: 'found',
    companies: [{ ...registryRecord, companyName: 'Jana Nováková Dvořáková' }],
    total: 1,
  });
  vi.spyOn(ares, 'apiLookupAresPersonName').mockResolvedValue({
    firstName: 'Jana',
    lastName: 'Nováková Dvořáková',
  });
  renderDetails();
  searchAres('12345678');
  fireEvent.click(await screen.findByRole('option', { name: /Jana Nováková Dvořáková/ }));
  await waitFor(() => expect(screen.getByLabelText('Příjmení')).toHaveValue('Nováková Dvořáková'));
  expect(screen.getByLabelText('Jméno')).toHaveValue('Jana');
});

it('fills the DIČ and the only published account of a VAT payer and asks to check how often they file', async () => {
  vi.spyOn(vatRegistry, 'apiLookupIssuerVat').mockResolvedValue({
    kind: 'payer',
    accounts: [{ accountNumber: '19-2000145399', bankCode: '2010' }],
  });
  renderDetails();

  await chooseFromAres();

  expect(screen.getByLabelText('DIČ')).toHaveValue('CZ8001011234');
  expect(screen.getByLabelText('Číslo účtu')).toHaveValue('19-2000145399');
  expect(screen.getByLabelText('Kód banky')).toHaveValue('2010');
  expect(screen.getByRole('button', { name: 'Plátce měsíčně' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByText(/Zkontrolujte, zda podáváte přiznání měsíčně/)).toBeVisible();
});

it('lets a VAT payer pick one of several published accounts', async () => {
  vi.spyOn(vatRegistry, 'apiLookupIssuerVat').mockResolvedValue({
    kind: 'payer',
    accounts: [
      { accountNumber: '19-2000145399', bankCode: '0800' },
      { accountNumber: '2900123456', bankCode: '2010' },
    ],
  });
  renderDetails();
  await chooseFromAres();
  expect(screen.getByLabelText('Číslo účtu')).toHaveValue('');

  fireEvent.click(screen.getByRole('button', { name: '2900123456/2010' }));

  expect(screen.getByLabelText('Číslo účtu')).toHaveValue('2900123456');
  expect(screen.getByLabelText('Kód banky')).toHaveValue('2010');
});

it('switches to nonpayer when the registry does not list the owner as a VAT payer', async () => {
  renderDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Vyplnit ručně' }));
  fireEvent.click(screen.getByRole('button', { name: 'Plátce měsíčně' }));

  await chooseFromAres();

  expect(screen.getByRole('button', { name: 'Neplátce' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByLabelText('DIČ')).not.toBeInTheDocument();
});

it('leaves the VAT mode to the owner when the registry does not answer', async () => {
  vi.spyOn(vatRegistry, 'apiLookupIssuerVat').mockResolvedValue({ kind: 'unverified' });
  renderDetails();

  await chooseFromAres();

  expect(screen.getByText(/Registr plátců DPH teď neodpovídá/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Neplátce' })).toHaveAttribute('aria-pressed', 'true');
});

it('asks to narrow a search that matches too many people', async () => {
  vi.spyOn(ares, 'apiSearchAres').mockResolvedValue({ kind: 'tooMany' });
  renderDetails();
  searchAres('Jan Novák');
  expect(await screen.findByText(/Připište obec, ulici nebo IČO/)).toBeVisible();
});

it('keeps the form usable for typing by hand when ARES does not answer', async () => {
  vi.spyOn(ares, 'apiSearchAres').mockRejectedValue(
    new Error('Hledání v ARES se nezdařilo. Zkuste to znovu, nebo údaje vyplňte ručně.'),
  );
  renderDetails();
  searchAres('Jana Nováková');
  expect(await screen.findByText(/Hledání v ARES se nezdařilo/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Vyplnit ručně' }));
  expect(screen.getByLabelText('Příjmení')).toHaveValue('');
});

it('names the missing fields instead of saving an incomplete form', () => {
  const { onSaveProfile } = renderDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Vyplnit ručně' }));
  fireEvent.click(screen.getByRole('button', { name: 'Plátce čtvrtletně' }));
  fireEvent.click(screen.getByRole('button', { name: 'Uložit údaje' }));
  expect(screen.getByText('IČO musí mít 8 číslic.')).toBeVisible();
  expect(screen.getByText('Jako plátce doplňte DIČ, tiskne se na faktury.')).toBeVisible();
  expect(onSaveProfile).not.toHaveBeenCalled();
});

it('lets the owner try an invoice with the test details first', () => {
  const { onCreateInvoice } = renderDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Vyzkoušet fakturu s testovacími údaji' }));
  expect(onCreateInvoice).toHaveBeenCalledOnce();
});

it('offers the first invoice once the details are saved', () => {
  const onCreateInvoice = vi.fn();
  render(
    <GettingStarted
      step="invoice"
      profile={{ ...testProfile, identityStatus: 'personal' }}
      saving={false}
      swiftForBankCode={() => ''}
      onSaveProfile={async () => true}
      onCreateInvoice={onCreateInvoice}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Vystavit první fakturu' }));
  expect(onCreateInvoice).toHaveBeenCalledOnce();
});

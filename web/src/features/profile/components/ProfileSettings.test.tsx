// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { defaultAppProfile, type AppProfile } from '@tvujdoklad/core/types';
import * as ares from '../../../shared/api/ares';
import * as vatRegistry from '../../../shared/api/vatRegistry';
import { ProfileSettings } from './ProfileSettings';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderEditable(initial: AppProfile) {
  let profile = initial;
  const onChange = vi.fn((next: AppProfile) => {
    profile = next;
    view.rerender(
      <ProfileSettings value={profile} onChange={onChange} onSave={vi.fn()} saving={false} />,
    );
  });
  const view = render(
    <ProfileSettings value={profile} onChange={onChange} onSave={vi.fn()} saving={false} />,
  );
  return { current: () => profile };
}

it('lets the owner identify and edit profile fields by their visible labels and save the profile', () => {
  const profile = defaultAppProfile();
  const onChange = vi.fn();
  const onSave = vi.fn();
  render(<ProfileSettings value={profile} onChange={onChange} onSave={onSave} saving={false} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Město' }), { target: { value: 'Brno' } });
  expect(onChange).toHaveBeenCalledWith({
    ...profile,
    issuer: { ...profile.issuer, city: 'Brno' },
  });
  expect(screen.getByRole('spinbutton', { name: 'Splatnost (dny)' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Uložit profil' }));
  expect(onSave).toHaveBeenCalledOnce();
});

it('selects the tax office and its branch, and fills a bank SWIFT from the offline catalogs', () => {
  let profile = defaultAppProfile();
  const onSave = vi.fn();
  const onChange = vi.fn((next: typeof profile) => {
    profile = next;
    view.rerender(
      <ProfileSettings value={profile} onChange={onChange} onSave={onSave} saving={false} />,
    );
  });
  const view = render(
    <ProfileSettings value={profile} onChange={onChange} onSave={onSave} saving={false} />,
  );
  fireEvent.change(screen.getByLabelText('Finanční úřad'), { target: { value: '452' } });
  expect(profile.dphXml.taxOfficeOfficeCode).toBe('');
  fireEvent.change(screen.getByLabelText('Územní pracoviště'), { target: { value: '2103' } });
  expect(profile.dphXml).toEqual({ taxOfficeCode: '452', taxOfficeOfficeCode: '2103' });
  fireEvent.change(screen.getByLabelText('Kód banky'), { target: { value: '2010' } });
  expect(profile.issuer.swift).toBe('FIOBCZPP');
  fireEvent.change(screen.getByLabelText('Režim DPH'), { target: { value: 'nonpayer' } });
  expect(profile.vatPeriod).toBeNull();
  expect(profile.dphXml.taxOfficeOfficeCode).toBe('2103');
  fireEvent.click(screen.getByRole('button', { name: 'Uložit profil' }));
  expect(onSave).toHaveBeenCalledOnce();
});

it('offers the accounts a VAT payer has published in the registry', async () => {
  vi.spyOn(ares, 'apiLookupAresByIco').mockResolvedValue({
    ico: '12345678',
    companyName: 'Jana Nováková',
    dic: 'CZ8001011234',
    street: 'Dlouhá 12',
    streetName: 'Dlouhá',
    houseNumber: '12',
    orientationNumber: '',
    zip: '602 00',
    city: 'Brno',
    country: 'Česká republika',
  });
  vi.spyOn(ares, 'apiLookupAresPersonName').mockResolvedValue(null);
  vi.spyOn(vatRegistry, 'apiLookupIssuerVat').mockResolvedValue({
    kind: 'payer',
    accounts: [
      { accountNumber: '19-2000145399', bankCode: '0800' },
      { accountNumber: '2900123456', bankCode: '2010' },
    ],
  });
  const initial = defaultAppProfile();
  const { current } = renderEditable({
    ...initial,
    vatPeriod: null,
    issuer: { ...initial.issuer, ico: '12345678' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Doplnit z ARES' }));
  fireEvent.click(await screen.findByRole('button', { name: '2900123456/2010' }));

  expect(current().vatPeriod).toBeNull();
  expect(current().issuer).toMatchObject({
    accountNumber: '2900123456',
    bankCode: '2010',
    swift: 'FIOBCZPP',
  });
});

import { describe, expect, it } from 'vitest';
import type { AresCompany } from '../api/ares';
import { aresIssuerFields, splitPersonName } from './aresIssuer';

const company: AresCompany = {
  ico: '12345678',
  companyName: 'Ing. Jana Nováková, Ph.D.',
  dic: 'CZ8001011234',
  street: 'Dlouhá 12/3a',
  streetName: 'Dlouhá',
  houseNumber: '12',
  orientationNumber: '3a',
  zip: '602 00',
  city: 'Brno',
  country: 'Česká republika',
};

describe('name from the registry', () => {
  it('splits a plain name into first name and surname', () => {
    expect(splitPersonName('Jan Novák')).toEqual({ firstName: 'Jan', lastName: 'Novák' });
  });

  it('drops academic degrees before and after the name', () => {
    expect(splitPersonName('Ing. Jana Nováková, Ph.D.')).toEqual({
      firstName: 'Jana',
      lastName: 'Nováková',
    });
    expect(splitPersonName('Mgr. Petr Svoboda MBA')).toEqual({
      firstName: 'Petr',
      lastName: 'Svoboda',
    });
  });

  it('keeps several first names together', () => {
    expect(splitPersonName('Anna Marie Dvořáková')).toEqual({
      firstName: 'Anna Marie',
      lastName: 'Dvořáková',
    });
  });

  it('drops a business name appended after a dash', () => {
    expect(splitPersonName('Jan Novák - NOVASTAV')).toEqual({
      firstName: 'Jan',
      lastName: 'Novák',
    });
  });

  it('returns empty parts for an empty name', () => {
    expect(splitPersonName('  ')).toEqual({ firstName: '', lastName: '' });
  });
});

describe('issuer from the registry', () => {
  it('fills the name, address parts and tax number of a self-employed person', () => {
    expect(aresIssuerFields(company)).toEqual({
      ico: '12345678',
      firstName: 'Jana',
      lastName: 'Nováková',
      street: 'Dlouhá',
      houseNumber: '12',
      orientationNumber: '3a',
      zip: '602 00',
      city: 'Brno',
      dic: 'CZ8001011234',
    });
  });

  it('prefers the name the trade register keeps in separate parts', () => {
    const registered = { firstName: 'Jana', lastName: 'Nováková Dvořáková' };
    expect(aresIssuerFields(company, registered)).toMatchObject(registered);
  });

  it('uses the municipality as the street of an address without a street name', () => {
    expect(aresIssuerFields({ ...company, streetName: '', city: 'Lhota' }).street).toBe('Lhota');
  });
});

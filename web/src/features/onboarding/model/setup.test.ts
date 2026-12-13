import { describe, expect, it } from 'vitest';
import { defaultAppProfile } from '@tvujdoklad/core/types';
import {
  emptyIssuerDraft,
  issuerProblems,
  profileWithIssuer,
  setupChecklist,
  setupStep,
  type IssuerDraft,
} from './setup';

const complete: IssuerDraft = {
  ...emptyIssuerDraft(),
  ico: '12345678',
  firstName: 'Jana',
  lastName: 'Nováková',
  street: 'Dlouhá',
  houseNumber: '12',
  zip: '60200',
  city: 'Brno',
};

describe('setup progress', () => {
  it('asks for the owner details while the profile holds the test identity', () => {
    expect(setupStep({ identityStatus: 'test' }, [{ kind: 'issued' }])).toBe('details');
  });

  it('asks for the first invoice once the details are the owner’s own', () => {
    expect(setupStep({ identityStatus: 'personal' }, [])).toBe('invoice');
    expect(setupStep({ identityStatus: 'personal' }, [{ kind: 'received' }])).toBe('invoice');
  });

  it('is finished when an issued invoice exists', () => {
    expect(setupStep({ identityStatus: 'personal' }, [{ kind: 'issued' }])).toBe('done');
    expect(setupStep({}, [{ kind: 'issued' }])).toBe('done');
  });

  it('always shows the evidence as created and ticks the rest as the owner proceeds', () => {
    expect(setupChecklist('details').map((item) => item.done)).toEqual([true, false, false]);
    expect(setupChecklist('invoice').map((item) => item.done)).toEqual([true, true, false]);
    expect(setupChecklist('done').map((item) => item.done)).toEqual([true, true, true]);
  });
});

describe('issuer validation', () => {
  it('accepts complete details of a non-payer without a bank account', () => {
    expect(issuerProblems(complete)).toEqual({});
  });

  it('names every missing field of an empty form', () => {
    expect(Object.keys(issuerProblems(emptyIssuerDraft())).sort()).toEqual(
      ['city', 'firstName', 'houseNumber', 'ico', 'lastName', 'street', 'zip'].sort(),
    );
  });

  it('requires the tax number from a VAT payer only', () => {
    expect(issuerProblems({ ...complete, vatPeriod: 'quarter' }).dic).toBeDefined();
    expect(issuerProblems({ ...complete, vatPeriod: 'quarter', dic: 'CZ12345678' })).toEqual({});
  });

  it('requires the account number and the bank code together', () => {
    expect(issuerProblems({ ...complete, accountNumber: '2000145399' }).bankCode).toBeDefined();
    expect(issuerProblems({ ...complete, bankCode: '0800' }).accountNumber).toBeDefined();
    expect(
      issuerProblems({ ...complete, accountNumber: '19-2000145399', bankCode: '0800' }),
    ).toEqual({});
  });

  it('rejects an account number typed together with its bank code', () => {
    expect(
      issuerProblems({ ...complete, accountNumber: '2000145399/0800', bankCode: '0800' })
        .accountNumber,
    ).toBeDefined();
  });
});

describe('profile with the owner details', () => {
  const test = {
    ...defaultAppProfile(),
    identityStatus: 'test' as const,
    issuer: { ...defaultAppProfile().issuer, email: 'podnikatel@example.invalid', phone: '1' },
  };

  it('replaces the test identity and marks the profile as personal', () => {
    const saved = profileWithIssuer(
      test,
      { ...complete, accountNumber: '2000145399', bankCode: '2010' },
      'FIOBCZPP',
    );
    expect(saved.identityStatus).toBe('personal');
    expect(saved.vatPeriod).toBeNull();
    expect(saved.issuer).toMatchObject({
      firstName: 'Jana',
      lastName: 'Nováková',
      zip: '602 00',
      ico: '12345678',
      email: '',
      accountNumber: '2000145399',
      bankCode: '2010',
      swift: 'FIOBCZPP',
    });
  });

  it('keeps the tax number only for a VAT payer', () => {
    const draft = { ...complete, dic: 'CZ12345678' };
    expect(profileWithIssuer(test, draft, '').issuer.dic).toBe('');
    expect(profileWithIssuer(test, { ...draft, vatPeriod: 'month' }, '').issuer.dic).toBe(
      'CZ12345678',
    );
  });

  it('keeps the contact e-mail of a profile that was already personal', () => {
    const personal = { ...test, identityStatus: 'personal' as const };
    expect(profileWithIssuer(personal, complete, '').issuer.email).toBe(
      'podnikatel@example.invalid',
    );
  });
});

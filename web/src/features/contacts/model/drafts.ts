import type { AppLedgerDefaults, Contact } from '@tvujdoklad/core/types';

export const emptyContact = (defaults?: AppLedgerDefaults): Contact => ({
  id: '',
  localRevision: null,
  companyName: '',
  ico: '',
  dic: '',
  street: '',
  zip: '',
  city: '',
  country: defaults?.contactCountry ?? 'Česká republika',
  email: '',
  phone: '',
  website: '',
  accountNumber: '',
  bankCode: '',
  iban: '',
  swift: '',
  dueDays: defaults?.dueDays ?? 14,
});

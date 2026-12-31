import test from 'node:test';
import assert from 'node:assert/strict';
import { countryCode } from '../src/country.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import { emptyLedger } from '../src/model.ts';
import { saveProfile } from '../src/operations.ts';
import type { Contact, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const contact: Contact = { ...golden.ledger.contacts[0], id: '', localRevision: null };

test('a country is recognised by its code, Czech, English and common names regardless of accents', () => {
  for (const [entered, code] of [
    ['de', 'DE'],
    ['Německo', 'DE'],
    ['nemecko', 'DE'],
    ['Germany', 'DE'],
    ['The Netherlands', 'NL'],
    ['U.S.A.', 'US'],
    ['Velká Británie', 'GB'],
    ['EL', 'GR'],
    ['Česko', 'CZ'],
    ['Česká republika', 'CZ'],
    // Without its accent the Czech abbreviation is the code of Costa Rica.
    ['ČR', 'CZ'],
    ['CR', 'CR'],
    ['Germny', null],
    ['', null],
  ] as const)
    assert.equal(countryCode(entered), code, entered);
});

test('contacts and the profile store the code of a named country and refuse an unknown one', () => {
  const data = emptyLedger();
  assert.equal(putContact(data, { ...contact, country: 'Germany' }).country, 'DE');
  assert.throws(
    () => putContact(data, { ...contact, ico: '', dic: '', country: 'Germny' }),
    /INVALID_COUNTRY/,
  );

  const { profile } = data;
  const saved = saveProfile(data, {
    ...profile,
    issuer: { ...profile.issuer, country: 'Czech Republic' },
    defaults: { ...profile.defaults, contactCountry: 'Slovensko' },
  });
  assert.equal(saved.issuer.country, 'CZ');
  assert.equal(saved.defaults.contactCountry, 'SK');
  assert.throws(
    () => saveProfile(data, { ...saved, issuer: { ...saved.issuer, country: 'Germny' } }),
    /INVALID_COUNTRY/,
  );
});

test('an unknown country from before codes does not block changes of other contact details', () => {
  const data = emptyLedger();
  const old = { ...contact, id: 'old', localRevision: 'r1', country: 'Germny' };
  data.contacts = [old];

  const saved = putContact(data, { ...old, city: 'Berlin' });

  assert.equal(saved.city, 'Berlin');
  assert.equal(saved.country, 'Germny');
  assert.throws(() => putContact(data, { ...saved, country: 'Grmany' }), /INVALID_COUNTRY/);
});

function issuedIn(language: 'cs' | 'en') {
  const data = emptyLedger();
  const partner = putContact(data, { ...contact, country: 'DE' });
  const payload: LedgerInvoiceWritePayload = {
    ...(golden.ledger.invoices.find(
      (item) => item.kind === 'issued',
    ) as unknown as LedgerInvoiceWritePayload),
    id: crypto.randomUUID(),
    localRevision: null,
    partnerId: partner.id,
    language,
  };
  return { data, payload, invoice: putInvoice(data, payload) };
}

test('an invoice holds country names in its language and follows a change of that language', () => {
  const { data, payload, invoice } = issuedIn('cs');
  assert.equal(invoice.partner?.country, 'Německo');
  assert.equal(invoice.issuer?.country, 'Česká republika');

  const english = putInvoice(data, {
    ...payload,
    localRevision: invoice.localRevision,
    language: 'en',
  });

  assert.equal(english.partner?.country, 'Germany');
  assert.equal(english.issuer?.country, 'Czechia');
});

test('a country typed on an earlier invoice survives saving the invoice again', () => {
  const { data, payload, invoice } = issuedIn('en');
  for (const typed of ['DE', 'Německo', 'Germny']) {
    invoice.partner!.country = typed;
    data.invoices = [invoice];
    const saved = putInvoice(data, { ...payload, localRevision: invoice.localRevision });
    assert.equal(saved.partner?.country, typed);
  }
});

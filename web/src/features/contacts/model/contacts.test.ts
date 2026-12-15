import { describe, expect, it } from 'vitest';
import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import { aresContactPatch, emptyContact } from '../../../shared/ledger/drafts';
import {
  invoiceCountsByContact,
  isContactDeleteBlocked,
  linkedDokladCountLabel,
  resolveContactId,
  visibleContacts,
} from './contacts';

const contact = (id: string, companyName: string, extra: Partial<Contact> = {}): Contact => ({
  ...emptyContact(),
  id,
  companyName,
  ...extra,
});
const invoiceFor = (partnerId: string) => ({ partnerId }) as LedgerInvoice;

const alfa = contact('c1', 'Alfa s.r.o.', { city: 'Brno', ico: '12345678' });
const zeta = contact('c2', 'Žluva a.s.', { city: 'Praha', email: 'info@zluva.example' });
const chmel = contact('c3', 'Chmel', { city: 'Žatec' });
const draft = contact('local:1', 'Nový kontakt');

describe('contact list', () => {
  it('lists unsaved drafts first and stored contacts in Czech alphabetical order', () => {
    const rows = visibleContacts({
      contacts: [zeta, chmel, alfa],
      localDrafts: [draft],
      draft: null,
      search: '',
    });
    expect(rows.map((row) => row.companyName)).toEqual([
      'Nový kontakt',
      'Alfa s.r.o.',
      'Chmel',
      'Žluva a.s.',
    ]);
  });

  it('finds contacts by city, IČO or e-mail regardless of case', () => {
    const search = (term: string) =>
      visibleContacts({ contacts: [alfa, zeta], localDrafts: [], draft: null, search: term }).map(
        (row) => row.id,
      );
    expect(search('  BRNO ')).toEqual(['c1']);
    expect(search('1234')).toEqual(['c1']);
    expect(search('zluva.example')).toEqual(['c2']);
    expect(search('nic')).toEqual([]);
  });

  it('shows the edited values of the contact being edited', () => {
    const edited = { ...alfa, companyName: 'Alfa Group' };
    const rows = visibleContacts({ contacts: [alfa], localDrafts: [], draft: edited, search: '' });
    expect(rows).toEqual([edited]);
  });

  it('keeps a selected contact while it is listed', () => {
    expect(resolveContactId('c2', [alfa, zeta], false)).toBe('c2');
  });

  it('opens the first contact on a wide layout when the selection is not listed', () => {
    expect(resolveContactId('missing', [alfa, zeta], false)).toBe('c1');
    expect(resolveContactId('', [], false)).toBe('');
  });

  it('opens no contact on a narrow layout until one is chosen', () => {
    expect(resolveContactId('', [alfa, zeta], true)).toBe('');
  });

  it('counts documents per contact', () => {
    const counts = invoiceCountsByContact([invoiceFor('c1'), invoiceFor('c2'), invoiceFor('c1')]);
    expect(counts.get('c1')).toBe(2);
    expect(counts.get('c2')).toBe(1);
    expect(counts.get('c3')).toBeUndefined();
  });

  it('labels the number of linked documents in Czech', () => {
    expect(linkedDokladCountLabel(0)).toBe('0 dokladů');
    expect(linkedDokladCountLabel(1)).toBe('1 doklad');
    expect(linkedDokladCountLabel(4)).toBe('4 doklady');
    expect(linkedDokladCountLabel(5)).toBe('5 dokladů');
  });
});

describe('contact deletion', () => {
  it('blocks deleting a stored contact that documents refer to', () => {
    expect(isContactDeleteBlocked(alfa, [invoiceFor('c1')])).toBe(true);
  });

  it('allows deleting a contact without documents or an unsaved draft', () => {
    expect(isContactDeleteBlocked(alfa, [invoiceFor('c2')])).toBe(false);
    expect(isContactDeleteBlocked(draft, [invoiceFor('local:1')])).toBe(false);
    expect(isContactDeleteBlocked(null, [])).toBe(false);
  });
});

describe('ARES lookup', () => {
  it('fills the company from ARES and keeps the values ARES does not know', () => {
    const current = contact('c1', 'Stará firma', {
      dic: 'CZ12345678',
      street: 'Původní 1',
      zip: '60200',
      city: 'Brno',
    });
    const patch = aresContactPatch(current, {
      ico: '87654321',
      companyName: 'Nová firma s.r.o.',
      dic: '',
      street: '',
      streetName: '',
      houseNumber: '',
      orientationNumber: '',
      zip: '',
      city: 'Olomouc',
      country: 'Česká republika',
    });
    expect(patch).toEqual({
      ico: '87654321',
      companyName: 'Nová firma s.r.o.',
      dic: 'CZ12345678',
      street: 'Původní 1',
      zip: '602 00',
      city: 'Olomouc',
      country: 'Česká republika',
    });
  });
});

import { describe, expect, it } from 'vitest';
import { parseAresQuery } from './aresQuery';

const searchesFor = (text: string) => {
  const query = parseAresQuery(text);
  return query.kind === 'text' ? query.searches : [];
};

describe('registry search by number', () => {
  it('reads eight digits as an IČO', () => {
    expect(parseAresQuery('123 45 678')).toEqual({ kind: 'ico', ico: '12345678' });
  });

  it('reads the IČO out of a DIČ that carries one', () => {
    expect(parseAresQuery('cz12345678')).toEqual({ kind: 'ico', ico: '12345678' });
  });

  it('looks up an IČO typed among other words', () => {
    expect(parseAresQuery('Jana Nováková 12345678')).toEqual({ kind: 'ico', ico: '12345678' });
  });

  it('waits while an IČO is still being typed', () => {
    expect(parseAresQuery('12345')).toEqual({ kind: 'incomplete' });
  });

  it('cannot search a DIČ derived from a birth number', () => {
    expect(parseAresQuery('CZ8001011234')).toEqual({ kind: 'unsearchable' });
  });
});

describe('registry search by free text', () => {
  it('waits for at least three characters', () => {
    expect(parseAresQuery('Ja')).toEqual({ kind: 'incomplete' });
  });

  it('searches a single word as a name only', () => {
    expect(searchesFor('Horizont')).toEqual([{ name: 'Horizont', address: '' }]);
  });

  it('tries the whole text as a name first, then its last words as the address', () => {
    expect(searchesFor('Jana Nováková Lhota')).toEqual([
      { name: 'Jana Nováková Lhota', address: '' },
      { name: 'Jana Nováková', address: 'Lhota' },
      { name: 'Jana', address: 'Nováková Lhota' },
      { name: '', address: 'Jana Nováková Lhota' },
    ]);
  });

  it('keeps numbers and everything after them in the address', () => {
    expect(searchesFor('Novák Dlouhá 12 Lhota')).toEqual([
      { name: 'Novák Dlouhá', address: '12 Lhota' },
      { name: 'Novák', address: 'Dlouhá 12 Lhota' },
      { name: '', address: 'Novák Dlouhá 12 Lhota' },
    ]);
  });

  it('joins a postcode typed with a space', () => {
    expect(searchesFor('Jana Nováková 602 00')[0]).toEqual({
      name: 'Jana Nováková',
      address: '60200',
    });
  });

  it('leaves degrees and legal forms out of the searched name', () => {
    expect(searchesFor('Ing. Jana Nováková Ph.D.')[0]).toEqual({
      name: 'Jana Nováková',
      address: '',
    });
    expect(searchesFor('Horizont Servis s.r.o.')[0]).toEqual({
      name: 'Horizont Servis',
      address: '',
    });
  });

  it('reads through commas and extra spaces', () => {
    expect(searchesFor(' Jana  Nováková , Lhota ')[1]).toEqual({
      name: 'Jana Nováková',
      address: 'Lhota',
    });
  });
});

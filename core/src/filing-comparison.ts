import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { decimal } from './money.ts';
import { previewVat } from './vat.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';
import type { TaxPeriod } from './types.ts';

type Row = Record<string, string>;
interface Filing {
  version: string;
  rows: Record<string, Row[]>;
}

function parse(xml: string, kind: 'dph' | 'kh' | 'shv'): Filing {
  if (
    xml.length > 10 * 1024 * 1024 ||
    /<!DOCTYPE|<!ENTITY/i.test(xml) ||
    XMLValidator.validate(xml) !== true
  )
    fail('INVALID_FILING_XML');
  const tree = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@',
    parseAttributeValue: false,
    parseTagValue: false,
    trimValues: true,
  }).parse(xml);
  if (Object.keys(tree).some((key) => key !== 'Pisemnost' && key !== '?xml'))
    fail('UNSUPPORTED_FILING_XML');
  const root = tree.Pisemnost;
  const name = kind === 'dph' ? 'DPHDP3' : kind === 'kh' ? 'DPHKH1' : 'DPHSHV';
  if (!root || Object.keys(root).some((key) => !key.startsWith('@') && key !== name))
    fail('UNSUPPORTED_FILING_XML');
  const body = root[name];
  if (!body || Array.isArray(body) || typeof body !== 'object') fail('INVALID_FILING_XML');
  const rows: Filing['rows'] = {};
  for (const [section, value] of Object.entries(body)) {
    if (section === '@verzePis') continue;
    if (!/^Veta[A-Z0-9]+$/.test(section)) fail('UNSUPPORTED_FILING_XML');
    rows[section] = (Array.isArray(value) ? value : [value]).map((item) => {
      if (item === '') return {};
      if (
        !item ||
        typeof item !== 'object' ||
        Object.entries(item).some(
          ([key, value]) => !key.startsWith('@') || typeof value !== 'string',
        )
      )
        fail('UNSUPPORTED_FILING_XML');
      return Object.fromEntries(
        Object.entries(item).map(([key, value]) => [key.slice(1), String(value)]),
      );
    });
  }
  if (rows.VetaD?.length !== 1 || rows.VetaP?.length !== 1) fail('INVALID_FILING_XML');
  return { version: body['@verzePis'], rows };
}

const identityFields = new Set([
  'c_evid_dd',
  'dic_dod',
  'dic_odb',
  'vatid_dod',
  'c_vat',
  'k_stat',
  'k_pln_eu',
  'dppd',
  'kod_rezim_pl',
  'zdph_44',
  'pomer',
]);
const numeric = (value: string) => /^-?\d+(?:\.\d+)?$/.test(value);
const normalizedDate = (value: string | null) => value?.replace(/\b0+(\d)/g, '$1');
const rowKey = (section: string, row: Row) =>
  section === 'VetaR'
    ? JSON.stringify([row.k_stat, row.c_vat, row.k_pln_eu])
    : ['VetaA2', 'VetaA4', 'VetaB2'].includes(section)
      ? JSON.stringify([row.c_evid_dd, row.dic_dod ?? row.dic_odb ?? row.vatid_dod, row.k_stat])
      : section;

/** Compare reported fields, never derive ledger entries or tax rules from a reference filing. */
export function compareFiling(
  data: LocalLedger,
  period: TaxPeriod,
  kind: 'dph' | 'kh' | 'shv',
  referenceXml: string,
) {
  const calculation = previewVat(data, period);
  const actual = parse(
    kind === 'dph' ? calculation.dphXml : kind === 'kh' ? calculation.khXml : calculation.shvXml,
    kind,
  );
  const reference = parse(referenceXml, kind);
  const header = reference.rows.VetaD[0];
  const expected = actual.rows.VetaD[0];
  for (const field of ['rok', 'mesic', 'ctvrt', 'dokument'])
    if (
      (header[field] || null) !== (expected[field] || null) &&
      !(
        field !== 'dokument' &&
        header[field] &&
        expected[field] &&
        numeric(header[field]) &&
        decimal(header[field]).equals(expected[field])
      )
    )
      fail('FILING_PERIOD_MISMATCH');
  if (reference.rows.VetaP[0].dic !== actual.rows.VetaP[0].dic) fail('FILING_TAXPAYER_MISMATCH');
  if (reference.version !== actual.version) fail('UNSUPPORTED_FILING_VERSION');
  const differences: {
    section: string;
    key: string;
    field: string | null;
    actual: string | Row | null;
    reference: string | Row | null;
  }[] = [];
  for (const section of new Set([...Object.keys(actual.rows), ...Object.keys(reference.rows)])) {
    if (section === 'VetaD' || section === 'VetaP') continue;
    const group = (rows: Row[]) => {
      const result = new Map<string, Row[]>();
      for (const row of rows) {
        const key = rowKey(section, row);
        result.set(key, [...(result.get(key) ?? []), row]);
      }
      return result;
    };
    const left = group(actual.rows[section] ?? []),
      right = group(reference.rows[section] ?? []);
    for (const key of new Set([...left.keys(), ...right.keys()])) {
      const a = left.get(key) ?? [],
        b = right.get(key) ?? [];
      if (a.length > 1 || b.length > 1) fail('AMBIGUOUS_FILING_ROWS');
      if (!a.length || !b.length) {
        // Optional summary sections containing only zero amounts have no financial difference.
        const present = a[0] ?? b[0];
        if (
          actual.rows[section] &&
          Object.entries(present).every(
            ([field, value]) =>
              !identityFields.has(field) && numeric(value) && decimal(value).isZero(),
          )
        )
          continue;
        differences.push({
          section,
          key,
          field: null,
          actual: a[0] ?? null,
          reference: b[0] ?? null,
        });
        continue;
      }
      for (const field of new Set([...Object.keys(a[0]), ...Object.keys(b[0])])) {
        if (field === 'c_radku' || field === 'c_rad') continue;
        const av = a[0][field] ?? null,
          bv = b[0][field] ?? null;
        const amount = !identityFields.has(field) && av !== null && numeric(av);
        if (
          av === bv ||
          (field === 'dppd' && normalizedDate(av) === normalizedDate(bv)) ||
          (amount && (bv === null || numeric(bv)) && decimal(av).equals(bv ?? '0'))
        )
          continue;
        differences.push({ section, key, field, actual: av, reference: bv });
      }
    }
  }
  return {
    kind,
    period,
    matches: differences.length === 0,
    differences,
    referenceHeader: header,
    generatedHeader: expected,
    ignored: [
      'Pisemnost software metadata',
      'VetaD filing metadata (except period and document)',
      'VetaP contact metadata (except taxpayer)',
      'c_radku row order',
    ],
    includedInvoices: calculation.includedInvoices,
    notice:
      'Field comparison only. The reference is supplied by the user; submission and tax correctness are not verified.',
  };
}

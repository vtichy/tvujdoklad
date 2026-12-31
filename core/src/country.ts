import countries from './countries.json' with { type: 'json' };
import { fail } from './errors.ts';
import type { InvoiceLanguage } from './types.ts';

/**
 * Contacts and the profile store ISO 3166-1 alpha-2 codes; the names are fixed here because those
 * built into browsers change between versions. A document instead keeps the name it was issued with.
 */
interface Country {
  code: string;
  cs: string;
  en: string;
  /** Other names and abbreviations people write, recognised but never shown. */
  other?: string[];
}

const searchable = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}|[.'’]/gu, '')
    .toLowerCase()
    .replaceAll('&', 'and')
    .replace(/[\s–-]+/g, ' ')
    .trim()
    .replace(/^the /, '');

const countriesByCode = new Map<string, Country>(
  countries.map((country) => [country.code, country]),
);
const codesByName = new Map(
  countries.flatMap(({ code, cs, en, other = [] }) =>
    [cs, en, ...other].map((name) => [searchable(name), code] as const),
  ),
);

/** The code of a country given by its code or a Czech, English or other common name; else null. */
export function countryCode(value: string): string | null {
  const code = value.trim().toUpperCase();
  // Codes go first and with diacritics intact: "CR" is Costa Rica, "ČR" the Czech Republic.
  return countriesByCode.has(code) ? code : (codesByName.get(searchable(value)) ?? null);
}

/** The name of a stored country; text that is not a code stays as written. */
export const countryName = (country: string, language: InvoiceLanguage): string =>
  countriesByCode.get(country)?.[language] ?? country;

/**
 * A printed country name after the document changes language. Only the name the app printed is
 * translated; text the owner typed stays.
 */
export function countryNameIn(name: string, from: InvoiceLanguage, to: InvoiceLanguage): string {
  const code = countryCode(name);
  return code && name === countryName(code, from) ? countryName(code, to) : name;
}

/** Whether two countries are the same, no matter if either is a code or a name. */
export const sameCountry = (a: string, b: string) =>
  (countryCode(a) ?? a.trim()) === (countryCode(b) ?? b.trim());

/**
 * The country to store for an entered one. Text nobody recognises is refused, unless it is the
 * `previous` value from before codes, which must not block changes of other details.
 */
export function storedCountry(value: string, previous?: string): string {
  const text = value.trim();
  const code = countryCode(text);
  if (!code && text && text !== previous?.trim()) fail('INVALID_COUNTRY');
  return code ?? text;
}

const byCzechName = [...countriesByCode.values()].sort((a, b) => a.cs.localeCompare(b.cs, 'cs'));

/** Countries matching typed text by any of their names, those it names or begins first. */
export function findCountries(query: string): Country[] {
  const text = searchable(query);
  const exact = countryCode(query);
  const rank = ({ code, cs, en, other = [] }: Country) => {
    if (code === exact) return 0;
    const names = [cs, en, ...other].map(searchable);
    if (names[0].startsWith(text)) return 1;
    return names.some((name) => ` ${name}`.includes(` ${text}`)) ? 2 : 3;
  };
  return byCzechName
    .map((country) => ({ country, rank: rank(country) }))
    .filter((item) => item.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.country);
}

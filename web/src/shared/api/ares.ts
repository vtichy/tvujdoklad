import { formatCzechZip } from '../lib/address';
import { parseAresQuery, type AresTextSearch } from '../lib/aresQuery';

export type AresCompany = {
  ico: string;
  companyName: string;
  dic: string;
  street: string;
  /** The street without its numbers; empty where the address has only a house number. */
  streetName: string;
  houseNumber: string;
  orientationNumber: string;
  zip: string;
  city: string;
  country: string;
};

export type AresSearchOutcome =
  /** Nothing to search for yet. */
  | { kind: 'incomplete' }
  /** A number the registry cannot look up. */
  | { kind: 'unsearchable' }
  /** More matches than the registry lists; the search needs narrowing. */
  | { kind: 'tooMany' }
  /** The listed matches, none when nothing fits, and how many exist in total. */
  | { kind: 'found'; companies: AresCompany[]; total: number };

export interface AresPersonName {
  firstName: string;
  lastName: string;
}

type AresAddress = {
  nazevStatu?: string;
  nazevObce?: string;
  nazevSpravnihoObvodu?: string;
  nazevMestskehoObvodu?: string;
  nazevMestskeCastiObvodu?: string;
  nazevUlice?: string;
  cisloDomovni?: number;
  cisloOrientacni?: number;
  cisloOrientacniPismeno?: string;
  psc?: number;
};

type AresCompanyResponse = {
  ico?: string;
  obchodniJmeno?: string;
  dic?: string;
  sidlo?: AresAddress;
};

type AresSearchResponse = {
  pocetCelkem?: number;
  ekonomickeSubjekty?: AresCompanyResponse[];
};

type AresTradeRegisterResponse = {
  zaznamy?: Array<{ osobaPodnikatel?: { jmeno?: string; prijmeni?: string } }>;
};

const aresBase = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest';
const listedMatches = 6;
const unreachable = 'Údaje se z ARES nepodařilo načíst. Zkuste to znovu, nebo je vyplňte ručně.';

function joinDefined(parts: Array<string | undefined>): string {
  return parts.filter((part): part is string => Boolean(part && part.trim())).join(' ');
}

function formatStreet(address: AresAddress | undefined): string {
  if (!address) return '';
  const houseNumber = address.cisloDomovni != null ? String(address.cisloDomovni) : '';
  const orientation = joinDefined([
    address.cisloOrientacni != null ? String(address.cisloOrientacni) : '',
    address.cisloOrientacniPismeno,
  ]);
  const numberPart =
    houseNumber && orientation ? `${houseNumber}/${orientation}` : houseNumber || orientation;
  return joinDefined([address.nazevUlice, numberPart]);
}

function formatCity(address: AresAddress | undefined): string {
  if (!address) return '';
  return (
    address.nazevSpravnihoObvodu ||
    address.nazevMestskehoObvodu ||
    address.nazevMestskeCastiObvodu ||
    address.nazevObce ||
    ''
  );
}

function toCompany(body: AresCompanyResponse, ico: string): AresCompany {
  return {
    ico,
    companyName: body.obchodniJmeno?.trim() || '',
    dic: body.dic?.trim() || '',
    street: formatStreet(body.sidlo),
    streetName: body.sidlo?.nazevUlice?.trim() || '',
    houseNumber: body.sidlo?.cisloDomovni != null ? String(body.sidlo.cisloDomovni) : '',
    orientationNumber: joinDefined([
      body.sidlo?.cisloOrientacni != null ? String(body.sidlo.cisloOrientacni) : '',
      body.sidlo?.cisloOrientacniPismeno,
    ]).replace(' ', ''),
    zip: body.sidlo?.psc != null ? formatCzechZip(String(body.sidlo.psc)) : '',
    city: formatCity(body.sidlo),
    country: body.sidlo?.nazevStatu?.trim() || 'Česká republika',
  };
}

export function normalizeIco(value: string): string {
  return value.replace(/\D/g, '');
}

/** The subject with this IČO, or null when the registry has none. */
async function findByIco(ico: string, signal?: AbortSignal): Promise<AresCompany | null> {
  const response = await fetch(`${aresBase}/ekonomicke-subjekty/${ico}`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(unreachable);
  return toCompany((await response.json()) as AresCompanyResponse, ico);
}

export async function apiLookupAresByIco(rawIco: string): Promise<AresCompany> {
  const ico = normalizeIco(rawIco);
  if (ico.length !== 8) {
    throw new Error('IČO musí mít 8 číslic.');
  }

  const company = await findByIco(ico);
  if (!company) {
    throw new Error(`IČO ${ico} v ARES není. Zkontrolujte číslo, nebo údaje vyplňte ručně.`);
  }
  return company;
}

/**
 * Answers the registry already gave in this session. Its terms ask not to repeat the same
 * question, which retyping and corrected typos otherwise would.
 */
const answeredSearches = new Map<string, AresSearchOutcome>();

async function searchByText(
  search: AresTextSearch,
  signal?: AbortSignal,
): Promise<AresSearchOutcome> {
  const key = `${search.name}|${search.address}`.toLowerCase();
  const answered = answeredSearches.get(key);
  if (answered) return answered;

  const outcome = await requestSearch(search, signal);
  answeredSearches.set(key, outcome);
  return outcome;
}

async function requestSearch(
  { name, address }: AresTextSearch,
  signal?: AbortSignal,
): Promise<AresSearchOutcome> {
  const response = await fetch(`${aresBase}/ekonomicke-subjekty/vyhledat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...(name ? { obchodniJmeno: name } : {}),
      ...(address ? { sidlo: { textovaAdresa: address } } : {}),
      start: 0,
      pocet: listedMatches,
    }),
    signal,
  });
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as { subKod?: string } | null;
    if (failure?.subKod === 'VYSTUP_PRILIS_MNOHO_VYSLEDKU') return { kind: 'tooMany' };
    throw new Error('Hledání v ARES se nezdařilo. Zkuste to znovu, nebo údaje vyplňte ručně.');
  }

  const body = (await response.json()) as AresSearchResponse;
  const companies = (body.ekonomickeSubjekty ?? []).flatMap((subject) =>
    subject.ico ? [toCompany(subject, subject.ico)] : [],
  );
  return { kind: 'found', companies, total: Math.max(body.pocetCelkem ?? 0, companies.length) };
}

/**
 * Finds subjects by what the user typed: an IČO, a DIČ that carries one, or free text of a
 * name and an address. Free text can be read several ways; the readings are asked one by one,
 * never at once, and the first that matches anything answers, so a clear search costs a
 * single request.
 */
export async function apiSearchAres(
  text: string,
  signal?: AbortSignal,
): Promise<AresSearchOutcome> {
  const query = parseAresQuery(text);
  if (query.kind === 'incomplete' || query.kind === 'unsearchable') return query;

  if (query.kind === 'ico') {
    const company = await findByIco(query.ico, signal);
    return { kind: 'found', companies: company ? [company] : [], total: company ? 1 : 0 };
  }

  let tooMany = false;
  for (const search of query.searches) {
    const outcome = await searchByText(search, signal);
    if (outcome.kind === 'found' && outcome.companies.length > 0) return outcome;
    tooMany ||= outcome.kind === 'tooMany';
  }
  return tooMany ? { kind: 'tooMany' } : { kind: 'found', companies: [], total: 0 };
}

/**
 * The first name and surname the trade register keeps separately for a self-employed
 * person. Null for anyone it does not list, and when it cannot be reached: the name is
 * then split from the business name instead.
 */
export async function apiLookupAresPersonName(ico: string): Promise<AresPersonName | null> {
  try {
    const response = await fetch(`${aresBase}/ekonomicke-subjekty-rzp/${ico}`);
    if (!response.ok) return null;
    const body = (await response.json()) as AresTradeRegisterResponse;
    const person = body.zaznamy?.[0]?.osobaPodnikatel;
    const firstName = person?.jmeno?.trim() ?? '';
    const lastName = person?.prijmeni?.trim() ?? '';
    return firstName && lastName ? { firstName, lastName } : null;
  } catch {
    return null;
  }
}

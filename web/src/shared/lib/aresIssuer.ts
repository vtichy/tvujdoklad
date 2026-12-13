import type { AresCompany, AresPersonName } from '../api/ares';

const degrees = new Set(['mba', 'csc', 'drsc', 'dis', 'llm', 'msc', 'ba', 'bba']);

const isDegree = (word: string) =>
  word.endsWith('.') || degrees.has(word.replace(/\./g, '').toLowerCase());

/**
 * Splits the name ARES holds for a natural person. Academic degrees and a business name
 * appended after a dash are dropped, the last remaining word is the surname and everything
 * before it the first name.
 */
export function splitPersonName(fullName: string): { firstName: string; lastName: string } {
  const words = fullName
    .split(/,|\s[-–]\s/)[0]!
    .split(/\s+/)
    .filter((word) => word && !isDegree(word));
  if (words.length === 0) return { firstName: '', lastName: '' };
  return { firstName: words.slice(0, -1).join(' '), lastName: words.at(-1)! };
}

export interface AresIssuerFields {
  ico: string;
  firstName: string;
  lastName: string;
  street: string;
  houseNumber: string;
  orientationNumber: string;
  zip: string;
  city: string;
  dic: string;
}

/**
 * The issuer fields a registry record of a self-employed person fills in. The name comes
 * from the trade register where it lists the person, otherwise from the business name.
 */
export function aresIssuerFields(
  company: AresCompany,
  registeredName: AresPersonName | null = null,
): AresIssuerFields {
  return {
    ico: company.ico,
    ...(registeredName ?? splitPersonName(company.companyName)),
    // A village address has no street name; the invoice then prints the municipality there.
    street: company.streetName || company.city,
    houseNumber: company.houseNumber,
    orientationNumber: company.orientationNumber,
    zip: company.zip,
    city: company.city,
    dic: company.dic,
  };
}

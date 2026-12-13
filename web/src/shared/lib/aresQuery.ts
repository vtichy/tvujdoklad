/** One request to the registry: words of the name and words of the registered address. */
export interface AresTextSearch {
  name: string;
  address: string;
}

export type AresQuery =
  /** Too short to search yet, including an IČO still being typed. */
  | { kind: 'incomplete' }
  | { kind: 'ico'; ico: string }
  /** A number ARES cannot look up, such as a DIČ derived from a birth number. */
  | { kind: 'unsearchable' }
  /** Free text, as the readings worth trying, the likeliest first. */
  | { kind: 'text'; searches: AresTextSearch[] };

const shortestText = 3;
const mostSearches = 4;

/** Degrees and legal forms ("Ing.", "s.r.o.") are left out, as records differ in them. */
const phrase = (words: string[]) => words.filter((word) => !word.endsWith('.')).join(' ');

/**
 * The readings of free text as a name followed by an address: first with every word in the
 * name, then with one more word from the end moved to the address each time. A number always
 * belongs to the address.
 */
function textSearches(words: string[]): AresTextSearch[] {
  const firstNumber = words.findIndex((word) => /^\d/.test(word));
  const latestAddressStart = firstNumber === -1 ? words.length : firstNumber;

  const searches = new Map<string, AresTextSearch>();
  for (let start = latestAddressStart; start >= 0; start--) {
    const name = phrase(words.slice(0, start));
    const address = phrase(words.slice(start));
    // An address alone needs more than one word, or it names a whole town.
    if (name.length >= shortestText || (!name && address.includes(' ')))
      searches.set(`${name}|${address}`, { name, address });
  }
  return [...searches.values()].slice(0, mostSearches);
}

/**
 * Reads what the user typed into the registry search: an IČO or a DIČ that carries one,
 * anywhere in the text, or free text of a name and an address in any detail.
 */
export function parseAresQuery(text: string): AresQuery {
  const compact = text.replace(/\s+/g, '');
  const onlyNumber = /^(CZ)?(\d+)$/i.exec(compact);
  if (onlyNumber) {
    const [, prefix, digits] = onlyNumber;
    if (digits!.length === 8) return { kind: 'ico', ico: digits! };
    return digits!.length > 8 || prefix ? { kind: 'unsearchable' } : { kind: 'incomplete' };
  }
  if (compact.length < shortestText) return { kind: 'incomplete' };

  // A postcode typed as "602 00" is registered without the space.
  const words = text
    .replace(/,/g, ' ')
    .replace(/(^|\s)(\d{3})\s+(\d{2})(?=\s|$)/g, '$1$2$3')
    .split(/\s+/)
    .filter(Boolean);

  const ico = words.map((word) => /^(?:CZ)?(\d{8})$/i.exec(word)?.[1]).find(Boolean);
  if (ico) return { kind: 'ico', ico };

  return { kind: 'text', searches: textSearches(words) };
}

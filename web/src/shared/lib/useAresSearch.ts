import { useEffect, useState } from 'react';
import { apiSearchAres, type AresCompany, type AresSearchOutcome } from '../api/ares';
import { parseAresQuery } from './aresQuery';

const typingPauseMs = 500;

export type AresSearchState =
  { phase: 'idle' | 'searching' } | { phase: 'failed'; message: string } | AresSearchResult;

type AresSearchResult = { phase: 'answered'; outcome: AresSearchOutcome };

/** Searches the registry as the user types, once they pause; only the latest search counts. */
export function useAresSearch() {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<AresSearchState>({ phase: 'idle' });

  useEffect(() => {
    if (parseAresQuery(query).kind === 'incomplete') {
      setState({ phase: 'idle' });
      return;
    }

    const request = new AbortController();
    setState({ phase: 'searching' });
    const pause = window.setTimeout(() => {
      apiSearchAres(query, request.signal).then(
        (outcome) => {
          if (!request.signal.aborted) setState({ phase: 'answered', outcome });
        },
        (error: unknown) => {
          if (request.signal.aborted) return;
          setState({
            phase: 'failed',
            message: error instanceof Error ? error.message : 'Hledání v ARES se nezdařilo.',
          });
        },
      );
    }, typingPauseMs);

    return () => {
      window.clearTimeout(pause);
      request.abort();
    };
  }, [query]);

  return { query, setQuery, state, clear: () => setQuery('') };
}

export const aresAddressLine = (company: AresCompany) =>
  [company.street || company.city, `${company.zip} ${company.city}`.trim()]
    .filter(Boolean)
    .join(', ');

export function aresMatchesOf(state: AresSearchState): AresCompany[] {
  return state.phase === 'answered' && state.outcome.kind === 'found'
    ? state.outcome.companies
    : [];
}

/** What to tell the user about the search, or nothing while the matches speak for themselves. */
export function aresNoteOf(state: AresSearchState): string {
  if (state.phase === 'failed') return state.message;
  if (state.phase !== 'answered') return '';

  const { outcome } = state;
  if (outcome.kind === 'unsearchable')
    return 'Podle tohoto čísla ARES nehledá. Zadejte osmimístné IČO, jméno nebo adresu.';
  if (outcome.kind === 'tooMany') return 'Shod je příliš mnoho. Připište obec, ulici nebo IČO.';
  if (outcome.kind !== 'found') return '';
  if (outcome.companies.length === 0)
    return 'V ARES nic neodpovídá. Pište celá slova, třeba jméno s obcí nebo ulicí.';
  if (outcome.total > outcome.companies.length)
    return `Zobrazeno prvních ${outcome.companies.length} z ${outcome.total}. Pokud hledaný chybí, připište obec nebo ulici.`;
  return '';
}

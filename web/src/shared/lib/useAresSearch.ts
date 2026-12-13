import { useEffect, useState } from 'react';
import { apiSearchAres, type AresSearchOutcome } from '../api/ares';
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

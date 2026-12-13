import { useId, useState, type KeyboardEvent } from 'react';
import type { AresCompany } from '../api/ares';
import { useAresSearch, type AresSearchState } from '../lib/useAresSearch';
import { Icon } from './Icon';

interface AresSearchProps {
  label: string;
  placeholder: string;
  onSelect: (company: AresCompany) => void;
}

const addressLine = (company: AresCompany) =>
  [company.street || company.city, `${company.zip} ${company.city}`.trim()]
    .filter(Boolean)
    .join(', ');

function matchesOf(state: AresSearchState): AresCompany[] {
  return state.phase === 'answered' && state.outcome.kind === 'found'
    ? state.outcome.companies
    : [];
}

/** What to tell the user about the search, or nothing while the matches speak for themselves. */
function noteOf(state: AresSearchState): string {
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

/**
 * One field that finds a business or a self-employed person in ARES by name, address, IČO or
 * DIČ and hands the chosen record over. Matches appear below the field as the user types.
 */
export function AresSearch({ label, placeholder, onSelect }: AresSearchProps) {
  const id = useId();
  const listId = `${id}-matches`;
  const { query, setQuery, state, clear } = useAresSearch();
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = matchesOf(state);
  const note = noteOf(state);
  const active = matches[Math.min(activeIndex, matches.length - 1)];

  const handleChange = (value: string) => {
    setQuery(value);
    setActiveIndex(0);
  };

  const handleSelect = (company: AresCompany) => {
    clear();
    onSelect(company);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && query) {
      event.preventDefault();
      clear();
      return;
    }
    // Enter belongs to the search while it holds text, never to the surrounding form.
    if (event.key === 'Enter' && query.trim()) {
      event.preventDefault();
      if (active) handleSelect(active);
      return;
    }
    if (matches.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % matches.length);
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + matches.length) % matches.length);
    }
  };

  return (
    <div className="ares-search">
      <label htmlFor={id}>{label}</label>
      <div className="ares-search-box" data-searching={state.phase === 'searching' || undefined}>
        <Icon name="search" size={16} />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active ? `${id}-${active.ico}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={query}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      </div>
      <ul id={listId} role="listbox" aria-label="Nalezeno v ARES" hidden={matches.length === 0}>
        {matches.map((company) => (
          <li
            key={company.ico}
            id={`${id}-${company.ico}`}
            role="option"
            aria-selected={company === active}
            // Keeps the focus in the field, so the keyboard stays usable after a click.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => handleSelect(company)}
          >
            <b>{company.companyName || 'Bez názvu'}</b>
            <span>
              IČO {company.ico} · {addressLine(company)}
            </span>
          </li>
        ))}
      </ul>
      <p className="ares-search-note" role="status">
        {state.phase === 'searching' ? 'Hledám v ARES…' : note}
      </p>
    </div>
  );
}

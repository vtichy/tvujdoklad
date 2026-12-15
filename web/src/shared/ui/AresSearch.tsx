import { useId, useState, type KeyboardEvent } from 'react';
import type { AresCompany } from '../api/ares';
import { aresAddressLine, aresMatchesOf, aresNoteOf, useAresSearch } from '../lib/useAresSearch';
import { Icon } from './Icon';

interface AresSearchProps {
  label: string;
  placeholder: string;
  onSelect: (company: AresCompany) => void;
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

  const matches = aresMatchesOf(state);
  const note = aresNoteOf(state);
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
              IČO {company.ico} · {aresAddressLine(company)}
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

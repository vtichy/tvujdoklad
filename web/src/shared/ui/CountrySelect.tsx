import { useId, useState, type KeyboardEvent } from 'react';
import { countryCode, countryName, findCountries } from '@tvujdoklad/core/country';

interface CountrySelectProps {
  /** Set by a surrounding field that brings its own label. */
  id?: string;
  label?: string;
  /** A country code, or older text that names no known country. */
  value: string;
  onChange: (code: string) => void;
}

/** A country found by its Czech or English name or code. Text that names none is never stored. */
export function CountrySelect({ id: fieldId, label, value, onChange }: CountrySelectProps) {
  const ownId = useId();
  const id = fieldId ?? ownId;
  /** What the user is typing; null while the field shows the stored country. */
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const code = countryCode(value);
  const matches = open ? findCountries(query ?? '') : [];
  const unknown = query === null && value.trim() !== '' && code === null;
  const noMatch = open && matches.length === 0;

  const scrollTo = (index: number) =>
    requestAnimationFrame(() =>
      document.getElementById(`${id}-option-${index}`)?.scrollIntoView?.({ block: 'nearest' }),
    );
  const show = () => {
    const selected = Math.max(
      findCountries('').findIndex((country) => country.code === code),
      0,
    );
    setOpen(true);
    setActive(selected);
    scrollTo(selected);
  };
  const close = () => {
    setQuery(null);
    setOpen(false);
  };
  const choose = (next: string) => {
    onChange(next);
    close();
  };

  /** Leaving the field takes an unambiguous entry; anything else returns to the stored country. */
  const handleBlur = () => {
    if (query === null) return close();
    if (!query.trim()) return choose('');
    const only = matches.length === 1 ? matches[0].code : null;
    const typed = countryCode(query) ?? only;
    return typed ? choose(typed) : close();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = Math.max(Math.min(active + step, matches.length - 1), 0);
      setActive(next);
      scrollTo(next);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (query !== null && !query.trim()) choose('');
      else if (matches[active]) choose(matches[active].code);
    }
  };

  return (
    <div className="country-select">
      {label && <label htmlFor={id}>{label}</label>}
      <div className="country-select-box">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={matches.length > 0}
          aria-controls={`${id}-options`}
          aria-activedescendant={matches[active] ? `${id}-option-${active}` : undefined}
          aria-invalid={unknown || undefined}
          aria-describedby={unknown || noMatch ? `${id}-note` : undefined}
          value={query ?? countryName(code ?? value, 'cs')}
          onFocus={(event) => {
            event.target.select();
            show();
          }}
          onClick={() => !open && show()}
          onBlur={handleBlur}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={handleKeyDown}
        />
        <ul
          id={`${id}-options`}
          role="listbox"
          aria-label="Země"
          className="option-list"
          hidden={matches.length === 0}
        >
          {matches.map((country, index) => (
            <li
              key={country.code}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps the focus in the field, so leaving it does not close the list first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(country.code)}
            >
              {country.cs}
            </li>
          ))}
        </ul>
      </div>
      {(unknown || noMatch) && (
        <span id={`${id}-note`} role="status" className="field-note field-note--error">
          {unknown
            ? `Zemi „${value.trim()}“ neznáme. Vyberte ji ze seznamu.`
            : 'Žádná země neodpovídá. Zkuste jiný název nebo kód.'}
        </span>
      )}
    </div>
  );
}

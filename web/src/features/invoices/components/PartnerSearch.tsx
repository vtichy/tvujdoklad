import { useId, useState, type KeyboardEvent } from 'react';
import type { Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import type { AresCompany } from '../../../shared/api/ares';
import {
  aresAddressLine,
  aresMatchesOf,
  aresNoteOf,
  useAresSearch,
} from '../../../shared/lib/useAresSearch';
import { Icon } from '../../../shared/ui/Icon';
import { partnerAddress, suggestedContacts } from '../model/partnerSearch';

interface PartnerSearchProps {
  label: string;
  contacts: Contact[];
  invoices: LedgerInvoice[];
  kind: LedgerInvoice['kind'];
  /** Set when the user asked to change the partner, so typing can start at once. */
  autoFocus: boolean;
  onContact: (contact: Contact) => void;
  onAres: (company: AresCompany) => void;
  /** Starts an empty partner, named by the typed text when it is not a number. */
  onManual: (query: string) => void;
}

type Suggestion =
  | { key: string; source: 'contact'; contact: Contact }
  | { key: string; source: 'ares'; company: AresCompany };

/**
 * One field that finds the partner among saved contacts as the user types and in ARES once they
 * pause. Saved contacts come first; a business already saved is not offered twice.
 */
export function PartnerSearch({
  label,
  contacts,
  invoices,
  kind,
  autoFocus,
  onContact,
  onAres,
  onManual,
}: PartnerSearchProps) {
  const id = useId();
  const listId = `${id}-matches`;
  const { query, setQuery, state, clear } = useAresSearch();
  const [open, setOpen] = useState(autoFocus);
  const [activeIndex, setActiveIndex] = useState(0);

  const saved = suggestedContacts(contacts, invoices, kind, query);
  const savedIcos = new Set(saved.map((contact) => contact.ico).filter(Boolean));
  const registry = aresMatchesOf(state).filter((company) => !savedIcos.has(company.ico));
  const suggestions: Suggestion[] = open
    ? [
        ...saved.map((contact) => ({ key: contact.id, source: 'contact' as const, contact })),
        ...registry.map((company) => ({
          key: `ares-${company.ico}`,
          source: 'ares' as const,
          company,
        })),
      ]
    : [];
  const active = suggestions[Math.min(activeIndex, suggestions.length - 1)];
  const note = state.phase === 'searching' ? 'Hledám v ARES…' : aresNoteOf(state);

  const choose = (suggestion: Suggestion) => {
    clear();
    setOpen(false);
    if (suggestion.source === 'contact') onContact(suggestion.contact);
    else onAres(suggestion.company);
  };

  const handleChange = (value: string) => {
    setQuery(value);
    setOpen(true);
    setActiveIndex(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && (open || query)) {
      event.preventDefault();
      if (query) clear();
      else setOpen(false);
      return;
    }
    // Enter belongs to the search while it offers something, never to a surrounding form.
    if (event.key === 'Enter' && active) {
      event.preventDefault();
      choose(active);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    if (suggestions.length === 0) return;
    const step = event.key === 'ArrowDown' ? 1 : -1;
    setActiveIndex((index) => (index + step + suggestions.length) % suggestions.length);
  };

  const option = (suggestion: Suggestion) => {
    const [name, detail] =
      suggestion.source === 'contact'
        ? [suggestion.contact.companyName, partnerIdentity(suggestion.contact)]
        : [
            suggestion.company.companyName,
            `IČO ${suggestion.company.ico} · ${aresAddressLine(suggestion.company)}`,
          ];
    return (
      <li
        key={suggestion.key}
        id={`${id}-${suggestion.key}`}
        role="option"
        aria-selected={suggestion === active}
        // Keeps the focus in the field, so the keyboard stays usable after a click.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(suggestion)}
      >
        <b>{name || 'Bez názvu'}</b>
        {detail && <span>{detail}</span>}
      </li>
    );
  };

  return (
    <div className="ares-search partner-search">
      <label htmlFor={id}>{label}</label>
      <div className="ares-search-box" data-searching={state.phase === 'searching' || undefined}>
        <Icon name="search" size={16} />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active ? `${id}-${active.key}` : undefined}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder="Název firmy, jméno nebo IČO"
          value={query}
          onChange={(event) => handleChange(event.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="Nalezené kontakty a firmy"
        hidden={suggestions.length === 0}
      >
        {saved.length > 0 && (
          <li role="presentation" className="partner-search-group">
            Vaše kontakty
          </li>
        )}
        {suggestions.filter((item) => item.source === 'contact').map(option)}
        {registry.length > 0 && (
          <li role="presentation" className="partner-search-group">
            Z rejstříku ARES
          </li>
        )}
        {suggestions.filter((item) => item.source === 'ares').map(option)}
      </ul>
      <p className="ares-search-note" role="status">
        {note}
      </p>
      <p className="partner-search-help">
        Hledá ve vašich kontaktech a v rejstříku ARES.{' '}
        <button type="button" className="text-button" onClick={() => onManual(query)}>
          Vyplnit ručně
        </button>
      </p>
    </div>
  );
}

const partnerIdentity = (contact: Contact) =>
  [contact.ico && `IČO ${contact.ico}`, partnerAddress(contact)].filter(Boolean).join(' · ');

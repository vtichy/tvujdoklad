import { useId, useState } from 'react';
import { incomeTaxActivities } from '@tvujdoklad/core/nace';

const searchable = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('cs');
const activities = incomeTaxActivities().map((activity) => {
  const label = `${activity.code} · ${activity.name[0]}${activity.name.slice(1).toLocaleLowerCase('cs')}`;
  return { code: activity.code, label, search: searchable(label) };
});

export function IncomeTaxActivity({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = activities.find((activity) => activity.code === value);
  const text = query ?? selected?.label ?? value;
  const words = searchable(text).trim().split(/\s+/);
  const matches = activities.filter((activity) =>
    words.every((word) => activity.search.includes(word)),
  );
  const visible = matches.slice(0, 20);

  function choose(activity: (typeof activities)[number]) {
    onChange(activity.code);
    setQuery(null);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="income-tax-activity">
      <label htmlFor={id}>Hlavní činnost (CZ-NACE)</label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-results`}
        aria-activedescendant={open && active >= 0 ? `${id}-option-${active}` : undefined}
        aria-describedby={`${id}-status`}
        value={text}
        placeholder="Hledejte podle názvu nebo kódu"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          onChange('');
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            const next =
              event.key === 'ArrowDown'
                ? Math.min(active + 1, visible.length - 1)
                : Math.max(active - 1, 0);
            setActive(visible.length ? next : -1);
            document.getElementById(`${id}-option-${next}`)?.scrollIntoView?.({ block: 'nearest' });
          } else if (event.key === 'Enter' && open) {
            event.preventDefault();
            if (visible[active]) choose(visible[active]);
          }
        }}
      />
      {open && (
        <ul
          id={`${id}-results`}
          role="listbox"
          aria-label="Nalezené činnosti"
          className="option-list income-tax-activity-results"
        >
          {visible.map((activity, index) => (
            <li
              key={activity.code}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={active === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(activity)}
            >
              {activity.label}
            </li>
          ))}
        </ul>
      )}
      <small id={`${id}-status`} role="status">
        {open &&
          (matches.length === 0
            ? 'Žádná činnost neodpovídá. Zkuste jiný název nebo kód.'
            : matches.length > visible.length
              ? `Zobrazeno prvních ${visible.length} shod. Upřesněte název nebo kód.`
              : `${matches.length} nalezených činností. Vyberte jednu z výsledků.`)}
        {!open && query !== null && 'Vyberte činnost z výsledků hledání.'}
      </small>
    </div>
  );
}

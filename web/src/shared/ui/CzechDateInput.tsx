import { useEffect, useId, useRef, useState } from 'react';
import {
  calendarDateToIsoStorage,
  formatDateForUi,
  parseDateStringToCalendarDate,
} from '../lib/dates';
import { Icon } from './Icon';

type CzechDateInputProps = {
  value: string | null | undefined;
  /** Valid dates are ISO; incomplete/invalid text stays in the draft for validation. */
  onChange: (value: string) => void;
  placeholder?: string;
};

const displayValue = (value: string | null | undefined): string =>
  parseDateStringToCalendarDate(value) ? formatDateForUi(value) : (value ?? '');

// Browsers without showPicker keep the typed field, which accepts every date as well.
const calendarAvailable =
  typeof HTMLInputElement !== 'undefined' && 'showPicker' in HTMLInputElement.prototype;

/** A typed date with the browser's calendar one click (or Alt+↓) away. */
export function CzechDateInput({
  value,
  onChange,
  placeholder = 'dd.mm.rrrr',
}: CzechDateInputProps) {
  const [editText, setEditText] = useState(() => displayValue(value));
  const [touched, setTouched] = useState(false);
  const lastValue = useRef(value);
  const calendar = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const typedDate = parseDateStringToCalendarDate(editText);
  const invalid = editText.trim() !== '' && !typedDate;

  useEffect(() => {
    // Parent echoes must not reformat text or move the caret during editing.
    if (value !== lastValue.current) {
      setEditText(displayValue(value));
      setTouched(false);
      lastValue.current = value;
    }
  }, [value]);

  const update = (text: string) => {
    setEditText(text);
    const parsed = parseDateStringToCalendarDate(text);
    const next = parsed ? calendarDateToIsoStorage(parsed) : text.trim();
    lastValue.current = next;
    onChange(next);
  };

  const openCalendar = () => {
    try {
      calendar.current?.showPicker();
    } catch {
      // The picker refuses to open without a user gesture; typing still works.
    }
  };

  return (
    <>
      <span className="date-field">
        <input
          type="text"
          autoComplete="off"
          inputMode="text"
          placeholder={placeholder}
          value={editText}
          aria-invalid={(touched && invalid) || undefined}
          aria-describedby={touched && invalid ? errorId : undefined}
          aria-keyshortcuts={calendarAvailable ? 'Alt+ArrowDown' : undefined}
          onChange={(e) => update(e.target.value)}
          onBlur={() => {
            setTouched(true);
            if (typedDate) setEditText(formatDateForUi(typedDate));
            else if (!editText.trim()) setEditText('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === 'ArrowDown' && e.altKey && calendarAvailable) {
              e.preventDefault();
              openCalendar();
            }
          }}
        />
        {calendarAvailable && (
          <>
            {/* The field already takes the keyboard, so the button stays out of the tab order. */}
            <button
              type="button"
              className="date-field-calendar"
              tabIndex={-1}
              aria-label="Vybrat datum v kalendáři"
              title="Vybrat datum v kalendáři"
              onClick={openCalendar}
            >
              <Icon name="calendar" size={18} />
            </button>
            <input
              ref={calendar}
              type="date"
              className="date-field-native"
              tabIndex={-1}
              aria-hidden="true"
              value={typedDate ? calendarDateToIsoStorage(typedDate) : ''}
              onChange={(e) => {
                update(e.target.value);
                setEditText(displayValue(e.target.value));
                setTouched(true);
              }}
            />
          </>
        )}
      </span>
      {touched && invalid && (
        <span id={errorId} className="date-input-error" role="alert">
          Zadejte platné datum, např.{'\u00a0'}31.12.2026.
        </span>
      )}
    </>
  );
}

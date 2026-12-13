import { useEffect, useId, useRef, useState } from 'react';
import {
  calendarDateToIsoStorage,
  formatDateForUi,
  parseDateStringToCalendarDate,
} from '../lib/dates';

type CzechDateInputProps = {
  value: string | null | undefined;
  /** Valid dates are ISO; incomplete/invalid text stays in the draft for validation. */
  onChange: (value: string) => void;
  placeholder?: string;
};

const displayValue = (value: string | null | undefined): string =>
  parseDateStringToCalendarDate(value) ? formatDateForUi(value) : (value ?? '');

export function CzechDateInput({
  value,
  onChange,
  placeholder = 'dd.mm.rrrr',
}: CzechDateInputProps) {
  const [editText, setEditText] = useState(() => displayValue(value));
  const [touched, setTouched] = useState(false);
  const lastValue = useRef(value);
  const errorId = useId();
  const invalid = editText.trim() !== '' && !parseDateStringToCalendarDate(editText);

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

  return (
    <>
      <input
        type="text"
        autoComplete="off"
        inputMode="text"
        placeholder={placeholder}
        value={editText}
        aria-invalid={(touched && invalid) || undefined}
        aria-describedby={touched && invalid ? errorId : undefined}
        onChange={(e) => update(e.target.value)}
        onBlur={() => {
          setTouched(true);
          const parsed = parseDateStringToCalendarDate(editText);
          if (parsed) setEditText(formatDateForUi(parsed));
          else if (!editText.trim()) setEditText('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      {touched && invalid && (
        <span id={errorId} className="date-input-error" role="alert">
          Zadejte platné datum, např. 31.12.2026.
        </span>
      )}
    </>
  );
}

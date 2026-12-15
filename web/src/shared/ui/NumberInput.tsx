import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';

type NumberInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange'
> & {
  value: number | null | undefined;
  /** Null for an empty field and NaN for text that is not a number, so validation rejects it. */
  onChange: (value: number | null) => void;
  integer?: boolean;
};

/** The number written in the field, accepting a decimal comma. */
function parseNumberText(text: string, integer = false): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const pattern = integer ? /^[+-]?\d+$/ : /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;
  return pattern.test(trimmed) ? Number(trimmed.replace(',', '.')) : Number.NaN;
}

const formatNumber = (value: number | null | undefined): string =>
  value === null || value === undefined || Number.isNaN(value)
    ? ''
    : String(value).replace('.', ',');

/** A number typed as text: invalid input stays visible and marked instead of being replaced. */
export function NumberInput({
  value,
  onChange,
  integer = false,
  onBlur,
  ...inputProps
}: NumberInputProps) {
  const [text, setText] = useState(() => formatNumber(value));
  const [touched, setTouched] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const invalid = Number.isNaN(parseNumberText(text, integer));
  const showError = touched && invalid;

  useEffect(() => {
    // The text being typed stays authoritative; computed echoes must not rewrite it.
    if (document.activeElement === input.current) return;
    setText((current) =>
      Object.is(parseNumberText(current, integer), value ?? null) ? current : formatNumber(value),
    );
  }, [value, integer]);

  return (
    <>
      <input
        {...inputProps}
        ref={input}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        autoComplete="off"
        value={text}
        aria-invalid={showError || undefined}
        aria-describedby={
          [showError && errorId, inputProps['aria-describedby']].filter(Boolean).join(' ') ||
          undefined
        }
        onChange={(event) => {
          setText(event.target.value);
          onChange(parseNumberText(event.target.value, integer));
        }}
        onBlur={(event) => {
          setTouched(true);
          if (!invalid) setText(formatNumber(parseNumberText(text, integer)));
          onBlur?.(event);
        }}
      />
      {showError && (
        <span id={errorId} className="field-error" role="alert">
          {integer ? 'Zadejte celé číslo.' : 'Zadejte číslo, např.\u00a01250,50.'}
        </span>
      )}
    </>
  );
}

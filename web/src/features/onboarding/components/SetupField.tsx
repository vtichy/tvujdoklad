import { useId, type ComponentProps, type ReactNode } from 'react';

type SetupFieldProps = Omit<ComponentProps<'input'>, 'onChange' | 'value'> & {
  label: string;
  value: string;
  problem?: string;
  hint?: ReactNode;
  onChange: (value: string) => void;
};

/** A labelled text input with its problem stated directly underneath. */
export function SetupField({ label, value, problem, hint, onChange, ...input }: SetupFieldProps) {
  const id = useId();
  const problemId = `${id}-problem`;
  return (
    <div className="setup-field">
      {/* The hint sits beside the label, not inside it, so it stays out of the field's name. */}
      <div className="setup-label">
        <label htmlFor={id}>{label}</label>
        {hint}
      </div>
      <input
        id={id}
        type="text"
        {...input}
        value={value}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? problemId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {problem && (
        <p id={problemId} className="field-error">
          {problem}
        </p>
      )}
    </div>
  );
}

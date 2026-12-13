import type { ComponentProps, ReactNode } from 'react';

type InputField<Value> = Omit<ComponentProps<'input'>, 'onChange'> & {
  onChange: (value: Value) => void;
};

export function TextField({
  label,
  onChange,
  ...input
}: InputField<string> & { label: ReactNode }) {
  return (
    <label>
      {label}
      <input {...input} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function CheckField({ children, onChange, ...input }: InputField<boolean>) {
  return (
    <label className="check">
      <input {...input} type="checkbox" onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function PasswordField({
  newPassword,
  ...input
}: Omit<InputField<string>, 'type'> & { label: ReactNode; newPassword?: boolean }) {
  return (
    <TextField
      type="password"
      required
      maxLength={256}
      {...input}
      {...(newPassword ? { minLength: 14, autoComplete: 'new-password' } : {})}
    />
  );
}

export function Feedback({ error, message }: { error?: string; message?: string }) {
  return (
    <>
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="notice success">
          {message}
        </p>
      )}
    </>
  );
}

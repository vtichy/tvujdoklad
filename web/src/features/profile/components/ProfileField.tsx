import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';

interface ProfileFieldProps {
  label: string;
  /** An explanation button shown beside the label; kept outside it so the name stays short. */
  hint?: ReactNode;
  wide?: boolean;
  /** The single input or select the label names. */
  children: ReactElement<{ id?: string }>;
}

export function ProfileField({ label, hint, wide = false, children }: ProfileFieldProps) {
  const id = useId();
  return (
    <div className={`profile-field${wide ? ' wide' : ''}`}>
      <div className="profile-label">
        <label htmlFor={id}>{label}</label>
        {hint}
      </div>
      {cloneElement(children, { id })}
    </div>
  );
}

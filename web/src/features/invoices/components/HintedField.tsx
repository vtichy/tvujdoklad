import type { ReactNode } from 'react';
import { Hint } from '../../../shared/ui/Hint';

/**
 * A field with an explanation button at the end of its label row. The button stays outside the
 * label, so the control keeps its plain accessible name.
 */
export function HintedField({
  hintLabel,
  hint,
  children,
}: {
  hintLabel: string;
  hint: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="hinted-field">
      {children}
      <Hint label={hintLabel}>{hint}</Hint>
    </div>
  );
}

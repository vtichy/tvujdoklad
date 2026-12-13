import type { IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import { amountFieldValue, type AmountField as Field } from '../model/incomeTaxSteps';

interface AmountFieldProps {
  field: Field;
  label: string;
  hint?: string;
  draft: IncomeTaxDraft;
  onPatch: (change: Partial<IncomeTaxDraft>) => void;
}

export function AmountField({ field, label, hint, draft, onPatch }: AmountFieldProps) {
  return (
    <label className="income-tax-field">
      <span id={`income-tax-${field}-label`}>{label}</span>
      <span className="income-tax-amount">
        <input
          aria-labelledby={`income-tax-${field}-label`}
          aria-describedby={hint ? `income-tax-${field}-hint` : undefined}
          type="number"
          min="0"
          max="999999999"
          step="0.01"
          value={draft[field] ?? ''}
          onChange={(event) => onPatch({ [field]: amountFieldValue(field, event.target.value) })}
        />
        <span aria-hidden="true">Kč</span>
      </span>
      {hint && <small id={`income-tax-${field}-hint`}>{hint}</small>}
    </label>
  );
}

import type { IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import { NumberInput } from '../../../shared/ui/NumberInput';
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
        <NumberInput
          aria-labelledby={`income-tax-${field}-label`}
          aria-describedby={hint ? `income-tax-${field}-hint` : undefined}
          value={draft[field]}
          onChange={(amount) => onPatch({ [field]: amountFieldValue(field, amount) })}
        />
        <span className="income-tax-amount-unit" aria-hidden="true">
          Kč
        </span>
      </span>
      {hint && <small id={`income-tax-${field}-hint`}>{hint}</small>}
    </label>
  );
}

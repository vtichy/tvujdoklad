import { incomeTaxExportAvailable } from '@tvujdoklad/core/income-tax';
import { incomeTaxSteps, reviewStep } from '../model/incomeTaxSteps';

interface IncomeTaxActionsProps {
  step: number;
  busy: boolean;
  canExport: boolean;
  onBack: () => void;
  onSaveDraft: () => void;
  onExport: () => void;
}

export function IncomeTaxActions({
  step,
  busy,
  canExport,
  onBack,
  onSaveDraft,
  onExport,
}: IncomeTaxActionsProps) {
  return (
    <div className="income-tax-actions">
      {step > 0 && (
        <button type="button" className="btn" disabled={busy} onClick={onBack}>
          Zpět
        </button>
      )}
      <span className="income-tax-actions-gap" />
      <button type="button" className="btn" disabled={busy} onClick={onSaveDraft}>
        Uložit rozpracované
      </button>
      {step < reviewStep ? (
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Ukládám…' : `Pokračovat: ${incomeTaxSteps[step + 1].toLowerCase()}`}
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !canExport || !incomeTaxExportAvailable}
          onClick={onExport}
        >
          {busy ? 'Připravuji…' : 'Stáhnout přiznání k dani z příjmů'}
        </button>
      )}
    </div>
  );
}

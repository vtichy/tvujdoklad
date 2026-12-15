import { useState } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import { Icon } from '../../../shared/ui/Icon';
import { NumberInput } from '../../../shared/ui/NumberInput';
import { shiftVatPeriod, vatPeriodOptions } from '../model/vatReport';

export function VatPeriodControls({
  vatPeriod,
  year,
  period,
  loading,
  calculationBlocked,
  onYearChange,
  onPeriodChange,
  onCalculate,
}: {
  vatPeriod: AppProfile['vatPeriod'];
  year: number;
  /** The selected month or quarter, by the profile's VAT period type. */
  period: number;
  loading: boolean;
  calculationBlocked: boolean;
  onYearChange: (year: number) => void;
  onPeriodChange: (period: number) => void;
  onCalculate: () => void;
}) {
  const [yearUnusable, setYearUnusable] = useState(false);
  // Shifting the period replaces whatever year was typed, even within the same year.
  const [yearFieldKey, setYearFieldKey] = useState(0);
  const handleShift = (delta: number) => {
    setYearUnusable(false);
    setYearFieldKey((key) => key + 1);
    const next = shiftVatPeriod(vatPeriod, year, period, delta);
    onYearChange(next.year);
    onPeriodChange(next.period);
  };
  return (
    <div className="section-head vat-head">
      <h2>DPH a kontrolní hlášení</h2>
      <div className="vat-period">
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Předchozí období"
          onClick={() => handleShift(-1)}
        >
          <span className="vat-period-back">
            <Icon name="chevronRight" size={16} />
          </span>
        </button>
        <label>
          <span className="visually-hidden">Období</span>
          <select
            aria-label="Období přiznání"
            value={period}
            onChange={(event) => onPeriodChange(Number(event.target.value))}
          >
            {vatPeriodOptions(vatPeriod).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="visually-hidden">Rok</span>
          <NumberInput
            key={yearFieldKey}
            integer
            aria-label="Rok přiznání"
            value={year}
            onChange={(typed) => {
              const usable = typed !== null && typed >= 1000 && typed <= 9999;
              setYearUnusable(!usable);
              if (usable) onYearChange(typed);
            }}
          />
        </label>
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Další období"
          onClick={() => handleShift(1)}
        >
          <Icon name="chevronRight" size={16} />
        </button>
        <button
          type="button"
          className="btn"
          disabled={loading || calculationBlocked || yearUnusable}
          onClick={onCalculate}
        >
          {loading ? 'Počítám…' : 'Vypočítat DPH a KH'}
        </button>
      </div>
    </div>
  );
}

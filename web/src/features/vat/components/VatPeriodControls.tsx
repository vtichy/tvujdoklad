import { useState } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import { Icon } from '../../../shared/ui/Icon';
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
  const [yearInput, setYearInput] = useState<string | null>(null);
  const handleShift = (delta: number) => {
    setYearInput(null);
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
          <input
            aria-label="Rok přiznání"
            type="number"
            min={2024}
            max={2099}
            value={yearInput ?? String(year)}
            onChange={(e) => {
              const raw = e.target.value;
              setYearInput(raw);
              if (/^\d{4}$/.test(raw.trim())) onYearChange(Number(raw.trim()));
            }}
            onBlur={() => setYearInput(null)}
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
          disabled={loading || calculationBlocked}
          onClick={onCalculate}
        >
          {loading ? 'Počítám…' : 'Vypočítat DPH a KH'}
        </button>
      </div>
    </div>
  );
}

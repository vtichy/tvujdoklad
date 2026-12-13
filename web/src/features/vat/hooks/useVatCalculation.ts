import { useCallback, useMemo, useRef, useState } from 'react';
import { apiCalculateVat } from '../../../shared/ledger/store';
import type { VatCalculateResponse, TaxPeriod } from '@tvujdoklad/core/types';

type CalculationInput = {
  period: TaxPeriod;
  ledger: string;
  profile: string;
};
type Calculation = { input: CalculationInput } & (
  | { status: 'loading' }
  | { status: 'success'; result: VatCalculateResponse }
  | { status: 'error'; error: string }
);

/** A result belongs to one exact period and ledger/profile snapshot. */
export function useVatCalculation(period: TaxPeriod, ledger: object, profile: object) {
  const ledgerSnapshot = useMemo(() => JSON.stringify(ledger), [ledger]);
  const profileSnapshot = useMemo(() => JSON.stringify(profile), [profile]);
  const { year, type } = period;
  const number = period.type === 'month' ? period.month : period.quarter;
  const input = useMemo(
    () => ({
      period: type === 'month' ? { year, type, month: number } : { year, type, quarter: number },
      ledger: ledgerSnapshot,
      profile: profileSnapshot,
    }),
    [year, type, number, ledgerSnapshot, profileSnapshot],
  );
  const [calculation, setCalculation] = useState<Calculation | null>(null);
  const request = useRef(0);
  const calculate = useCallback(async () => {
    const id = ++request.current;
    setCalculation({ input, status: 'loading' });
    try {
      const result = await apiCalculateVat(input.period);
      if (id === request.current) {
        setCalculation({ input, status: 'success', result });
      }
    } catch (error) {
      if (id === request.current) {
        setCalculation({
          input,
          status: 'error',
          error:
            error instanceof Error ? error.message : 'DPH se nepodařilo spočítat. Zkuste to znovu.',
        });
      }
    }
  }, [input]);
  const current = calculation?.input === input ? calculation : null;
  return {
    calculate,
    result: current?.status === 'success' ? current.result : null,
    errors: current?.status === 'error' ? [current.error] : [],
    loading: current?.status === 'loading',
  };
}

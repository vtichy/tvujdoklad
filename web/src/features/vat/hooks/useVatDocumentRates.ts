import { useEffect, useState } from 'react';
import type { VatCalculateResponse } from '@tvujdoklad/core/types';
import { vaultSession } from '../../../shared/vault/session';
import { vatDocumentRates, type VatDocumentRate } from '../model/vatReport';

/** The exchange rates of the calculated period's foreign-currency documents, read from the vault. */
export function useVatDocumentRates(result: VatCalculateResponse | null) {
  const [rates, setRates] = useState<Record<string, VatDocumentRate>>({});
  useEffect(() => {
    let current = true;
    if (result)
      void vaultSession
        .read()
        .then((ledger) => {
          const rows = vatDocumentRates(ledger, result.period);
          if (current) setRates(rows);
        })
        .catch(() => {
          if (current) setRates({});
        });
    return () => {
      current = false;
    };
  }, [result]);
  return rates;
}

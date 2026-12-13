import { useRef, useState } from 'react';
import type { AppProfile } from '@tvujdoklad/core/types';
import { apiLookupAresByIco, apiLookupAresPersonName } from '../../../shared/api/ares';
import { apiLookupIssuerVat, type PublishedAccount } from '../../../shared/api/vatRegistry';
import { aresIssuerFields } from '../../../shared/lib/aresIssuer';

export interface IssuerAresStatus {
  text: string;
  succeeded: boolean;
}

/**
 * Fills the issuer from ARES by its IČO and lists the accounts a VAT payer has published.
 * The VAT mode stays the owner's choice. An answer for an earlier request is dropped.
 */
export function useIssuerAres(
  ico: string,
  vatPayer: boolean,
  onIssuerChange: (patch: Partial<AppProfile['issuer']>) => void,
) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<IssuerAresStatus | null>(null);
  const [publishedAccounts, setPublishedAccounts] = useState<PublishedAccount[]>([]);
  const sequence = useRef(0);

  const lookup = async () => {
    const current = ++sequence.current;
    setLoading(true);
    setStatus(null);
    setPublishedAccounts([]);
    try {
      const company = await apiLookupAresByIco(ico);
      const [registeredName, vat] = await Promise.all([
        apiLookupAresPersonName(company.ico),
        apiLookupIssuerVat(company.dic),
      ]);
      if (current !== sequence.current) return;

      const { dic, ...fields } = aresIssuerFields(company, registeredName);
      onIssuerChange(vatPayer ? { ...fields, dic } : fields);
      setPublishedAccounts(vat.kind === 'payer' ? vat.accounts : []);
      setStatus({ text: 'Údaje doplněny z ARES. Zkontrolujte je.', succeeded: true });
    } catch (error) {
      if (current !== sequence.current) return;
      setStatus({
        text:
          error instanceof Error
            ? error.message
            : 'Údaje se z ARES nepodařilo načíst. Vyplňte je ručně.',
        succeeded: false,
      });
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  };

  return { loading, status, lookup, publishedAccounts };
}

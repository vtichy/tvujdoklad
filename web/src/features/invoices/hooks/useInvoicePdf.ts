import { useEffect, useState } from 'react';
import type { AppProfile, LedgerData, LedgerInvoice } from '@tvujdoklad/core/types';

/** Loaded on demand: the PDF renderer and its fonts form a separate large chunk. */
const loadInvoicePdf = () => import('../pdf/invoicePdf');

interface PreparedPdf {
  url: string;
  name: string;
  invoiceId: string;
}

interface InvoicePdfOptions {
  data: LedgerData;
  profile: AppProfile;
  onMessage: (message: string) => void;
}

export type InvoicePdfState = ReturnType<typeof useInvoicePdf>;

/**
 * Prepares and downloads the PDF of an issued document. With test identity details the user
 * first decides whether to complete the profile or download anyway.
 */
export function useInvoicePdf({ data, profile, onMessage }: InvoicePdfOptions) {
  const [busy, setBusy] = useState(false);
  const [prepared, setPrepared] = useState<PreparedPdf | null>(null);
  const [testIdentityRequest, setTestIdentityRequest] = useState<LedgerInvoice | null>(null);

  useEffect(
    () => () => {
      if (prepared) URL.revokeObjectURL(prepared.url);
    },
    [prepared],
  );

  const download = (invoice: LedgerInvoice) => {
    setBusy(true);
    onMessage('Připravuji PDF…');
    void loadInvoicePdf()
      .then(async ({ prepareIssuedInvoicePdf }) => {
        const file = await prepareIssuedInvoicePdf(
          invoice,
          invoice.partner!,
          invoice.issuer!,
          profile.defaults.uiLocale,
          profile.defaults,
          profile.identityStatus === 'test',
          data.invoices.find((original) => original.id === invoice.originalInvoiceId)?.number,
        );
        setPrepared({ ...file, invoiceId: invoice.id });
        const anchor = document.createElement('a');
        anchor.href = file.url;
        anchor.download = file.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        onMessage('PDF je připravené. Pokud se nestáhlo, použijte odkaz pod souhrnem.');
      })
      .catch(() => onMessage('PDF se nepodařilo vytvořit. Zkontrolujte profil a údaje faktury.'))
      .finally(() => setBusy(false));
  };

  const request = (invoice: LedgerInvoice) => {
    if (profile.identityStatus === 'test') setTestIdentityRequest(structuredClone(invoice));
    else download(invoice);
  };

  return {
    busy,
    prepared,
    testIdentityRequest,
    dismissTestIdentityRequest: () => setTestIdentityRequest(null),
    request,
    download,
  };
}

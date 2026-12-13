import type { Route, ServerContext } from '../app.ts';
import { clientAddress, json } from '../http.ts';
import { rateLimit, reject } from '../auth.ts';

interface PublishedAccount {
  /** With its prefix, as Czech account numbers are written: 19-2000145399. */
  accountNumber: string;
  bankCode: string;
}

interface VatRegistration {
  vatPayer: boolean;
  accounts: PublishedAccount[];
}

const registryUrl = 'https://adisrws.mfcr.cz/dpr/axis2/services/rozhraniCRPDPH.rozhraniCRPDPHSOAP';
const payerTypes = new Set(['PLATCE_DPH', 'SKUPINA_DPH']);

const subjectRequest = (dic: string) =>
  '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>' +
  `<StatusNespolehlivySubjektRozsirenyV2Request xmlns="http://adis.mfcr.cz/rozhraniCRPDPH/"><dic>${dic}</dic></StatusNespolehlivySubjektRozsirenyV2Request>` +
  '</soapenv:Body></soapenv:Envelope>';

const attribute = (element: string, name: string) =>
  element.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';

/**
 * Reads the registry answer, null when it describes no subject. Only a payer has published
 * accounts. Accounts published as an IBAN are left out: the invoice fields take a domestic
 * account number with a bank code.
 */
function vatRegistration(answer: string): VatRegistration | null {
  const subject = answer.match(/<statusSubjektu\s[^>]*>/)?.[0];
  if (!subject) return null;
  if (!payerTypes.has(attribute(subject, 'typSubjektu'))) return { vatPayer: false, accounts: [] };

  const published = answer.matchAll(/<ucet\s[^>]*><standardniUcet\s[^>]*>/g);
  const accounts = Array.from(published, ([account]) => account)
    .filter((account) => !attribute(account, 'datumZverejneniUkonceni'))
    .map((account) => {
      const prefix = attribute(account, 'predcisli');
      const number = attribute(account, 'cislo');
      return {
        accountNumber: prefix ? `${prefix}-${number}` : number,
        bankCode: attribute(account, 'kodBanky'),
      };
    });
  return { vatPayer: true, accounts };
}

/**
 * Whether a DIČ belongs to a VAT payer and which bank accounts the payer has published.
 * The Financial Administration registry does not answer browsers on other sites, so the
 * public record passes through here; nothing about the request is stored.
 */
export function vatRegistryRoutes({ config, provider }: ServerContext) {
  const lookup: Route = async (request, response, url) => {
    const dic = (url.searchParams.get('dic') ?? '').replace(/^CZ/i, '');
    if (!/^\d{8,10}$/.test(dic)) reject(400, 'INVALID_DIC', 'Provide a Czech DIČ.');
    rateLimit('vat-registry:' + clientAddress(request, config.trustProxy), 30);

    const answer = await provider(registryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body: subjectRequest(dic),
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    }).catch(() => null);
    const registration = answer?.ok ? vatRegistration(await answer.text()) : null;
    if (!registration) reject(502, 'VAT_REGISTRY_UNAVAILABLE', 'The VAT registry is unavailable.');

    return json(response, 200, registration);
  };

  return { 'GET /api/vat-registry': lookup } satisfies Record<string, Route>;
}

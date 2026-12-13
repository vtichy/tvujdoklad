import test from 'node:test';
import assert from 'node:assert/strict';
import { running, apiClient } from './runtime.ts';

const registryUrl = 'https://adisrws.mfcr.cz/dpr/axis2/services/rozhraniCRPDPH.rozhraniCRPDPHSOAP';

const registryAnswer = (subject: string) =>
  '<?xml version="1.0" encoding="utf-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>' +
  '<StatusNespolehlivySubjektRozsirenyResponse xmlns="http://adis.mfcr.cz/rozhraniCRPDPH/">' +
  `<status odpovedGenerovana="2026-12-11" statusCode="0" statusText="OK"/>${subject}` +
  '</StatusNespolehlivySubjektRozsirenyResponse></soapenv:Body></soapenv:Envelope>';

/** A server whose registry knows the given subjects by DIČ and is unavailable for any other. */
async function withRegistry(
  subjects: Record<string, string>,
  check: (api: ReturnType<typeof apiClient>['api']) => Promise<void>,
) {
  const askedDics: string[] = [];
  const registry: typeof fetch = async (input, init) => {
    assert.equal(input, registryUrl);
    const dic = String(init?.body).match(/<dic>(\d+)<\/dic>/)![1]!;
    askedDics.push(dic);
    const subject = subjects[dic];
    return subject === undefined
      ? new Response('unavailable', { status: 503 })
      : new Response(registryAnswer(subject), { headers: { 'content-type': 'text/xml' } });
  };
  const runtime = await running({}, registry);
  try {
    await check(apiClient(runtime.origin).api);
  } finally {
    await runtime.close();
  }
  return askedDics;
}

test('lists the domestic accounts a VAT payer has published', async () => {
  const payer =
    '<statusSubjektu typSubjektu="PLATCE_DPH" dic="80010112" nespolehlivyPlatce="NE" cisloFu="13"><zverejneneUcty>' +
    '<ucet datumZverejneni="2013-04-01"><standardniUcet predcisli="19" cislo="2000145399" kodBanky="0800"/></ucet>' +
    '<ucet datumZverejneni="2014-02-01"><standardniUcet cislo="2900123456" kodBanky="2010"/></ucet>' +
    '<ucet datumZverejneni="2015-01-01"><nestandardniUcet cislo="DE89370400440532013000"/></ucet>' +
    '<ucet datumZverejneni="2013-04-01" datumZverejneniUkonceni="2020-01-01"><standardniUcet cislo="123457" kodBanky="0300"/></ucet>' +
    '</zverejneneUcty></statusSubjektu>';

  await withRegistry({ '80010112': payer }, async (api) => {
    const response = await api('vat-registry?dic=CZ80010112');

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      vatPayer: true,
      accounts: [
        { accountNumber: '19-2000145399', bankCode: '0800' },
        { accountNumber: '2900123456', bankCode: '2010' },
      ],
    });
  });
});

test('tells an identified person apart from a VAT payer', async () => {
  const identifiedPerson =
    '<statusSubjektu typSubjektu="IDENTIFIKOVANA_OSOBA" dic="80010113" nespolehlivyPlatce="NENALEZEN"/>';

  await withRegistry({ '80010113': identifiedPerson }, async (api) => {
    const response = await api('vat-registry?dic=CZ80010113');

    assert.deepEqual(await response.json(), { vatPayer: false, accounts: [] });
  });
});

test('reports an unavailable registry', async () => {
  await withRegistry({}, async (api) => {
    const response = await api('vat-registry?dic=CZ80010115');

    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, 'VAT_REGISTRY_UNAVAILABLE');
  });
});

test('rejects what is not a Czech DIČ without asking the registry', async () => {
  const askedDics = await withRegistry({}, async (api) => {
    const response = await api('vat-registry?dic=SK1234567890');

    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'INVALID_DIC');
  });

  assert.deepEqual(askedDics, []);
});

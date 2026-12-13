import { compareFiling } from '../../core/src/filing-comparison.ts';
import { prepareTaxExport } from '../../core/src/exports.ts';
import { rateRequirements, setRate } from '../../core/src/exchange-rates.ts';
import { previewVat } from '../../core/src/vat.ts';
import type { VaultSession } from '../../core/src/vault.ts';
import type { RegisterTool } from '../server.ts';
import { z, date, currency, period, xml } from '../schemas.ts';

/** Exchange rates and DPH/KH preparation. */
export function registerTaxTools(tool: RegisterTool, session: VaultSession) {
  tool(
    'get_rates',
    'Read required currency/date keys and cached CZK-per-unit rates at one archive revision.',
    { period },
    false,
    async (p) => {
      const { data, envelope } = await session.snapshot();
      return {
        revision: envelope.revision,
        requirements: rateRequirements(data, p.period),
        rates: data.exchangeRates,
      };
    },
  );
  tool(
    'set_rate',
    'Set an evidenced CZK-per-one-unit rate at the revision returned by get_rates. No network call.',
    {
      currency: currency.exclude(['CZK']),
      date,
      czkPerUnit: z.string().max(40),
      expectedRevision: z.uuid(),
    },
    true,
    (p, options) =>
      session.mutate((data) => setRate(data, p.currency, p.date, p.czkPerUnit), {
        ...options,
        expectedRevision: p.expectedRevision,
      }),
  );
  tool(
    'preview_vat',
    'Preview shared-core DPH/KH/SHV XML and per-document contributions without changes.',
    { period },
    false,
    async (p) => previewVat(await session.read(), p.period),
  );
  tool(
    'compare_filing',
    'Compare original submitted XML text with core results, including taxpayer, period, version and individual fields. Never changes data.',
    { period, kind: z.enum(['dph', 'kh', 'shv']), xml },
    false,
    async (p) => compareFiling(await session.read(), p.period, p.kind, p.xml),
  );
  tool(
    'prepare_tax_export',
    'Record exact preview XML in history and return it. Prepares a file; does not submit it.',
    { period, kind: z.enum(['dph', 'kh', 'shv']), expectedXml: xml },
    true,
    (p, options) => prepareTaxExport(session, p.period, p.kind, p.expectedXml, options),
  );
}

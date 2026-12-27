// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { calculateVat } from '@tvujdoklad/core/vat';
import { periodDate } from '@tvujdoklad/core/ledger';
import { emptyLedger } from '@tvujdoklad/core/model';
import golden from '../../test-fixtures/local-vat-golden.json';
import type { AppProfile, LedgerInvoice } from '@tvujdoklad/core/types';

function xmlValues(xml: string) {
  return Array.from(xml.matchAll(/<(\w+)\b([^<>]*?)\/?\s*>/g)).map((match) => [
    match[1],
    Object.fromEntries(
      Array.from(match[2].matchAll(/([\w_]+)="([^"]*)"/g)).map((attr) => [
        attr[1],
        attr[1] === 'd_poddp' ? 'DATE' : attr[2],
      ]),
    ),
  ]);
}
describe('client VAT engine compared with independent Kotlin results', () => {
  for (const sample of golden.cases)
    it(`reproduces totals, all included amounts and XML for ${JSON.stringify(sample.period)}`, async () => {
      const data = {
        ...emptyLedger(),
        profile: golden.profile as AppProfile,
        contacts: golden.ledger.contacts,
        invoices: golden.ledger.invoices as unknown as LedgerInvoice[],
      };
      const period = sample.period as { year: number; quarter: number; month?: number };
      const selected = period.month
        ? { year: period.year, type: 'month' as const, month: period.month }
        : { year: period.year, type: 'quarter' as const, quarter: period.quarter };
      const actual = calculateVat(data, selected);
      const {
        year,
        quarter,
        month,
        dphXml: expectedDph,
        khXml: expectedKh,
        includedInvoices: expectedInvoices,
        ...expected
      } = sample.expected;
      const { dphXml, khXml, shvXml, ...values } = actual;
      expect(values).toEqual({
        ...expected,
        euServicesOutputBase: 0,
        nonEuServicesOutputBase: 0,
        shvRequired: false,
        includedInvoices: expectedInvoices.map((item) => ({
          ...item,
          euServiceBase: 0,
          nonEuServiceBase: 0,
        })),
        period: month ? { year, type: 'month', month } : { year, type: 'quarter', quarter },
      });
      expect(xmlValues(dphXml)).toEqual(xmlValues(expectedDph));
      expect(xmlValues(khXml)).toEqual(xmlValues(expectedKh));
      expect(dphXml + khXml + shvXml).not.toMatch(/\{\w+}/);
      await mkdir('../output/local-vat', { recursive: true });
      const label = period.month ?? `Q${period.quarter}`;
      await writeFile(`../output/local-vat/dph-${label}.xml`, dphXml);
      await writeFile(`../output/local-vat/kh-${label}.xml`, khXml);
    });
  it('uses next-month 15th for EU goods and preserves the original exchange rate on corrections', () => {
    const invoice = {
      ...golden.ledger.invoices[0],
      kind: 'received',
      vatRegime: 'euGoods',
      issueDate: '2026-12-20',
      taxableDate: '2026-10-31',
    } as unknown as LedgerInvoice;
    expect(periodDate(invoice)).toBe('2026-11-15');
    expect(
      periodDate({ ...invoice, documentType: 'creditNote', correctionDate: '2026-12-01' }),
    ).toBe('2026-12-01');
  });
});

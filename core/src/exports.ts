import { previewVat } from './vat.ts';
import { fail } from './errors.ts';
import type { TaxExport, TaxPeriod } from './types.ts';
import type { VaultSession, MutationOptions } from './vault.ts';
export async function prepareTaxExport(
  session: VaultSession,
  period: TaxPeriod,
  kind: 'dph' | 'kh' | 'shv',
  expectedXml: string,
  options: MutationOptions = {},
): Promise<TaxExport> {
  return session.mutate((data) => {
    if (data.profile.identityStatus === 'test') fail('TEST_PROFILE');
    const result = previewVat(data, period);
    if (kind === 'kh' && !result.khRequired) fail('KH_NOT_REQUIRED');
    if (kind === 'shv' && !result.shvRequired) fail('SHV_NOT_REQUIRED');
    const xml = kind === 'dph' ? result.dphXml : kind === 'kh' ? result.khXml : result.shvXml;
    if (xml !== expectedXml) fail('STALE_VAT_EXPORT');
    const existing = data.exports.find((item) => item.kind === kind && item.xml === xml);
    if (existing) return existing;
    const report: TaxExport = {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      kind,
      period,
      xml,
    };
    data.exports.push(report);
    return report;
  }, options);
}

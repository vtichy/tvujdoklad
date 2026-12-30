import { XMLBuilder } from 'fast-xml-parser';
import { isIncomeTaxActivity } from './nace.ts';
import { whole, sum } from './money.ts';
import { countryCode } from './country.ts';
import { fail } from './errors.ts';
import { stripXmlControlChars } from './vat-id.ts';
import type { LocalLedger } from './model.ts';
import type { VaultSession } from './vault.ts';
import type { TaxExport } from './types.ts';
import {
  calculateIncomeTax,
  saveIncomeTaxDraft,
  incomeTaxExportAvailable,
  type IncomeTaxDraft,
} from './income-tax.ts';

/** Candidate XML for structural validation; release through prepareIncomeTaxExport only. */
export function incomeTaxXml(data: LocalLedger, draft: IncomeTaxDraft): string {
  const r = calculateIncomeTax(data, draft);
  const p = data.profile.issuer;
  const birthNumber = draft.birthNumber.replace('/', '');
  if (
    !/^\d{9,10}$/.test(birthNumber) ||
    !draft.citizenship.trim() ||
    !p.firstName.trim() ||
    !p.lastName.trim() ||
    !p.city.trim() ||
    !p.houseNumber.trim() ||
    !/^\d{5}$/.test(p.zip.replace(/\s/g, '')) ||
    !data.profile.dphXml.taxOfficeCode ||
    !data.profile.dphXml.taxOfficeOfficeCode ||
    countryCode(p.country) !== 'CZ'
  )
    fail('INCOME_TAX_IDENTITY_REQUIRED');
  if (r.businessIncome > 0 && !isIncomeTaxActivity(draft.activityCode))
    fail('INCOME_TAX_ACTIVITY_REQUIRED');
  if (draft.other.some((row) => !row.description.trim())) fail('INCOME_TAX_OTHER_DESCRIPTION');
  const attributes = (values: Record<string, string | number>) =>
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        `@_${key}`,
        typeof value === 'string' ? stripXmlControlChars(value) : value,
      ]),
    );
  const hasBusiness = r.businessIncome > 0;
  const hasAnnex2 = r.rent > 0 || r.rentExpenses > 0 || draft.other.length > 0;
  const body = {
    '@_verzePis': '01.01.02',
    VetaD: attributes({
      dokument: 'DP7',
      k_uladis: 'DPF',
      dap_typ: draft.filingType === 'regular' ? 'B' : 'O',
      rok: draft.year,
      zdobd_od: `01.01.${draft.year}`,
      zdobd_do: `31.12.${draft.year}`,
      c_ufo_cil: data.profile.dphXml.taxOfficeCode,
      pln_moc: 'N',
      audit: 'N',
      da_slezap: r.taxBeforeRounding,
      da_celod13: r.taxBeforeCredit,
      kc_dztrata: r.loss,
      kc_op15_1a: 30_840,
      uhrn_slevy35ba: 30_840,
      da_slevy35ba: r.tax,
      da_slevy35c: r.tax,
      kc_dan_celk: r.tax,
      kc_dan_po_db: r.tax,
      kc_db_po_odpd: 0,
      kc_zalzavc: whole(draft.employmentAdvances),
      kc_zalpred: whole(draft.advances),
      kc_zbyvpred: r.balance,
    }),
    VetaP: attributes({
      rod_c: birthNumber,
      dic: p.dic.replace(/^CZ/i, '') || birthNumber,
      st_prislus: draft.citizenship,
      jmeno: p.firstName,
      prijmeni: p.lastName,
      ulice: p.street,
      c_pop: p.houseNumber,
      c_orient: p.orientationNumber,
      naz_obce: p.city,
      psc: p.zip.replace(/\s/g, ''),
      stat: 'ČESKÁ REPUBLIKA',
      c_pracufo: data.profile.dphXml.taxOfficeOfficeCode,
      ...(p.email ? { email: p.email } : {}),
      ...(p.phone ? { c_telef: p.phone.replace(/\s/g, '') } : {}),
    }),
    VetaO: attributes({
      kc_prij6: r.employment,
      kc_zd6p: r.employment,
      kc_zd6: r.employment,
      ...(hasBusiness ? { kc_zd7: r.businessBase } : {}),
      kc_zakldan8: r.capital,
      ...(hasAnnex2 ? { kc_zd9: r.rentBase, kc_zd10: r.otherBase } : {}),
      kc_uhrn: r.nonEmploymentBase,
      kc_zakldan23: r.base,
      kc_zakldan: r.base,
    }),
    VetaS: attributes({
      kc_op15_8: r.giftDeduction,
      kc_op28_5: whole(draft.mortgage),
      ...(draft.mortgage ? { m_uroky: draft.mortgageMonths } : {}),
      kc_op15_12: whole(draft.pension),
      kc_op15_13: whole(draft.lifeInsurance),
      kc_op15_inpr: whole(draft.investment),
      kc_op15_pece: whole(draft.careInsurance),
      kc_odcelk: r.deductions,
      kc_zdsniz: r.reducedBase,
      kc_zdzaokr: r.roundedBase,
      da_dan16: r.taxBeforeRounding,
    }),
    VetaB: attributes({
      ...(hasBusiness ? { priloha1: '1' } : {}),
      ...(hasAnnex2 ? { priloha2: '1' } : {}),
      priloh_celk: Number(hasBusiness) + Number(hasAnnex2),
    }),
    ...(hasBusiness
      ? {
          VetaT: attributes({
            vyd7proc: 'A',
            c_nace: draft.activityCode,
            kc_prij7: r.businessIncome,
            kc_vyd7: r.businessExpenses,
            kc_hosp_rozd: r.businessBase,
            kc_zd7p: r.businessBase,
            pr_prij7: r.businessIncome,
            pr_vyd7: r.businessExpenses,
            pr_sazba: draft.expensePercent!,
            celk_pr_prij7: r.businessIncome,
            celk_pr_vyd7: r.businessExpenses,
          }),
        }
      : {}),
    ...(hasAnnex2
      ? {
          VetaV: attributes({
            vyd9proc: draft.rentPercent ? 'A' : 'N',
            spol_jm_manz: draft.rentJointOwnership ? 'A' : 'N',
            kc_prij9: r.rent,
            kc_par9_nem: whole(draft.propertyRent),
            kc_vyd9: r.rentExpenses,
            kc_rozdil9: r.rentBase,
            kc_zd9p: r.rentBase,
            kc_prij10: sum(r.other.map((row) => row.income)),
            kc_vyd10: sum(r.other.map((row) => row.expenses)),
            kc_zd10p: r.otherBase,
            uhrn_prijmy10: sum(r.other.map((row) => row.income)),
            uhrn_vydaje10: sum(r.other.map((row) => row.expenses)),
            uhrn_rozdil10: r.otherBase,
          }),
          VetaJ: r.other.map((row) =>
            attributes({
              kod_dr_prij10: row.kind,
              druh_prij10: row.description,
              prijmy10: row.income,
              vydaje10: row.expenses,
              rozdil10: row.base,
            }),
          ),
        }
      : {}),
  };
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    new XMLBuilder({ ignoreAttributes: false, format: true }).build({
      Pisemnost: { '@_nazevSW': 'Tvuj Doklad', DPFDP7: body },
    })
  );
}
export async function prepareIncomeTaxExport(
  session: VaultSession,
  draft: IncomeTaxDraft,
  expectedXml: string,
): Promise<TaxExport> {
  if (!incomeTaxExportAvailable) fail('INCOME_TAX_EXPORT_YEAR_UNAVAILABLE');
  return session.mutate((data) => {
    if (data.profile.identityStatus === 'test') fail('TEST_PROFILE');
    const xml = incomeTaxXml(data, draft);
    if (xml !== expectedXml) fail('STALE_INCOME_TAX_EXPORT');
    saveIncomeTaxDraft(data, draft);
    const existing = data.exports.find((item) => item.kind === 'dpfo' && item.xml === xml);
    if (existing) return existing;
    const report: TaxExport = {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      kind: 'dpfo',
      period: { type: 'year', year: draft.year },
      xml,
    };
    data.exports.push(report);
    return report;
  });
}

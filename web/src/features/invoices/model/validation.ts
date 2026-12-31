import {
  isIssuedEuService,
  isIssuedNonEuService,
  isIssuedServiceAbroad,
  isNonEuCountry,
} from '@tvujdoklad/core/ledger';
import { isValidEuVatId } from '@tvujdoklad/core/vat-id';
import { parseDateStringToCalendarDate } from '../../../shared/lib/dates';
import type { InvoiceLine, LedgerInvoice } from '@tvujdoklad/core/types';
import {
  invoiceTotalsFromLines,
  lineBaseMatchesRoundedUnitPrice,
  lineTotalsAreExact,
  moneyAmountsEqual,
  VAT_RATE_CHOICES,
} from '@tvujdoklad/core/money';
import { newPartnerOf, partnerRole } from './invoiceEditor';

function isBlank(s: string | undefined | null): boolean {
  return s === undefined || s === null || String(s).trim() === '';
}

function finiteNum(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

function validateInvoiceLine(line: InvoiceLine, rowIndex: number, vatPayer: boolean): string[] {
  const errors: string[] = [];
  const label = `Řádek ${rowIndex}`;
  if (!line.description?.trim()) errors.push(`${label}: vyplňte popis položky.`);
  if (!finiteNum(line.quantity) || line.quantity === 0) {
    errors.push(`${label}: zadejte nenulové množství. U dobropisu je záporné.`);
  }
  if (!line.unit?.trim()) errors.push(`${label}: vyplňte měrnou jednotku, například ks nebo hod.`);

  if (!finiteNum(line.unitPriceWithoutVat)) {
    errors.push(
      `${label}: ${vatPayer ? 'jednotková cena bez DPH' : 'jednotková cena'} musí být číslo.`,
    );
  }

  if (!finiteNum(line.vatRatePercent)) {
    errors.push(`${label}: sazba DPH musí být číslo.`);
  } else if (!(VAT_RATE_CHOICES as readonly number[]).includes(Number(line.vatRatePercent))) {
    errors.push(`${label}: sazba DPH musí být 0 %, 12 % nebo 21 %.`);
  }

  if (
    !finiteNum(line.lineTotalWithoutVat) ||
    !finiteNum(line.lineVatAmount) ||
    !finiteNum(line.lineTotalWithVat)
  ) {
    errors.push(`${label}: základ, DPH a částka s DPH musí být čísla.`);
  } else if (
    !lineTotalsAreExact({
      lineTotalWithoutVat: line.lineTotalWithoutVat,
      lineVatAmount: line.lineVatAmount,
      lineTotalWithVat: line.lineTotalWithVat,
    })
  ) {
    errors.push(`${label}: základ a DPH dohromady nedávají částku s DPH.`);
  } else if (
    finiteNum(line.quantity) &&
    finiteNum(line.unitPriceWithoutVat) &&
    finiteNum(line.vatRatePercent)
  ) {
    if (
      !lineBaseMatchesRoundedUnitPrice({
        quantity: line.quantity,
        unitPriceWithoutVat: line.unitPriceWithoutVat,
        lineTotalWithoutVat: line.lineTotalWithoutVat,
      })
    ) {
      errors.push(`${label}: základ neodpovídá množství krát jednotková cena.`);
    }
  }

  return errors;
}

export function validateLedgerInvoice(inv: LedgerInvoice): string[] {
  const errors: string[] = [];
  if (inv.kind === 'received' && inv.documentType !== 'receipt' && isBlank(inv.number))
    errors.push('Vyplňte číslo faktury podle dokladu od dodavatele.');
  if (isBlank(inv.description)) errors.push('Vyplňte popis dokladu.');
  const partner = partnerRole(inv.kind).object;
  const newPartner = newPartnerOf(inv);
  if (!inv.partnerId.trim() && !newPartner) errors.push(`Vyberte ${partner}.`);
  if (newPartner && isBlank(newPartner.companyName)) errors.push(`Vyplňte název ${partner}.`);
  if (isBlank(inv.issueDate)) errors.push('Vyplňte datum vystavení.');
  if (inv.vatPayer && isBlank(inv.taxableDate)) errors.push('Vyplňte datum plnění (DUZP).');
  if (inv.kind === 'received' && isBlank(inv.receivedDate)) {
    errors.push('Vyplňte datum, kdy jste doklad přijali.');
  }
  const dates = [
    ['Datum vystavení', inv.issueDate],
    ...(inv.vatPayer ? [['DUZP', inv.taxableDate]] : []),
    ...(inv.kind === 'received' ? [['Datum přijetí', inv.receivedDate]] : []),
    ...(inv.documentType !== 'receipt' ? [['Splatnost', inv.dueDate]] : []),
  ];
  for (const [label, value] of dates) {
    if (!isBlank(value) && !parseDateStringToCalendarDate(value)) {
      errors.push(`${label}: zadejte datum ve tvaru dd.mm.rrrr.`);
    }
  }
  if (inv.documentType === 'creditNote') {
    if (!inv.originalInvoiceId?.trim())
      errors.push('Vyberte původní doklad, ke kterému dobropis patří.');
    if (!inv.correctionDate || !parseDateStringToCalendarDate(inv.correctionDate))
      errors.push(
        inv.vatPayer
          ? 'Vyplňte datum opravy; podle něj se dobropis zařadí do období DPH.'
          : 'Vyplňte datum opravy.',
      );
    if (!inv.correctionReason?.trim()) errors.push('Vyplňte důvod opravy.');
    if (inv.totalWithVat >= 0)
      errors.push('Dobropis musí vyjít záporně. Vracené položky zadejte se záporným množstvím.');
    const rates = new Set(inv.lines.map((line) => line.vatRatePercent));
    for (const rate of rates) {
      const totals = invoiceTotalsFromLines(
        inv.lines.filter((line) => line.vatRatePercent === rate),
      );
      if (totals.totalWithoutVat > 0 || totals.vatAmount > 0) {
        errors.push(`Položky dobropisu v sazbě ${rate} % musí původní částky snižovat.`);
      }
    }
  }
  if (
    inv.vatPayer &&
    (!Number.isFinite(inv.vatDeductionRatio) ||
      inv.vatDeductionRatio < 0 ||
      inv.vatDeductionRatio > 1)
  )
    errors.push('Poměrný odpočet musí být v rozmezí 0 až 100 %.');
  if (isIssuedEuService(inv)) {
    const dic = (inv.partnerDic ?? '').trim().toUpperCase();
    if (!isValidEuVatId(dic, false)) {
      errors.push('U služby do EU musí mít odběratel platné DIČ jiné země EU.');
    }
  }
  if (isIssuedNonEuService(inv) && newPartner && !isNonEuCountry(newPartner.country))
    errors.push('U služby pro firmu mimo EU vyplňte zemi odběratele, která není v EU.');
  if (isIssuedServiceAbroad(inv)) {
    if ((inv.lines ?? []).some((line) => (line.vatRatePercent ?? 0) !== 0 || line.lineVatAmount)) {
      errors.push('Položky u služby do zahraničí musí mít sazbu DPH 0 %.');
    }
  }
  const lines = inv.lines ?? [];
  const roundingDifference = Number(inv.roundingDifference) || 0;
  if (lines.length === 0) {
    errors.push('Přidejte alespoň jednu položku.');
  } else {
    lines.forEach((line, i) => {
      errors.push(...validateInvoiceLine(line, i + 1, inv.vatPayer));
    });
    const sums = invoiceTotalsFromLines(lines);
    if (!moneyAmountsEqual(sums.totalWithoutVat + sums.vatAmount, sums.totalWithVat)) {
      errors.push('Součet základů a DPH položek nedává celkovou částku s DPH.');
    }
    if (!moneyAmountsEqual(sums.totalWithVat + roundingDifference, inv.totalWithVat)) {
      errors.push('Částka k úhradě neodpovídá součtu položek a zaokrouhlení.');
    }
  }

  return errors;
}

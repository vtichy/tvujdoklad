import { useState } from 'react';
import type { InvoiceCurrency, InvoiceLine } from '@tvujdoklad/core/types';
import { normalizeVatRatePercent } from '@tvujdoklad/core/money';
import { grossLineTotalPatch, grossUnitPricePatch } from '@tvujdoklad/core/invoice-draft';
import { formatMoney } from '../../../shared/lib/money';
import { optionalNumField, parseOptionalNumber } from '../../../shared/ledger/invoice-helpers';
import { IconTrash } from '../../../shared/ui/editorIcons';
import {
  isUnsupportedVatRate,
  lineUnitPriceWithVat,
  unitPriceLabel,
  type UnitPriceInputMode,
} from '../model/invoiceLines';

type LineNumberField = 'quantity' | 'unitPriceWithoutVat';
type GrossPatch = (line: InvoiceLine, value: number) => Partial<InvoiceLine>;

/** Writes the committed number back to the input, so a blank or invalid entry shows its fallback. */
function commitDecimalInput(
  input: HTMLInputElement,
  fallbackValue: number,
  apply: (value: number) => void,
) {
  const parsedValue = parseOptionalNumber(input.value) ?? fallbackValue;
  input.value = optionalNumField(parsedValue);
  apply(parsedValue);
}

export function InvoiceLineRow({
  line,
  index,
  lineKey,
  currency,
  showVat,
  zeroRate,
  priceMode,
  defaultVatRatePercent,
  onPatch,
  onRemove,
}: {
  line: InvoiceLine;
  index: number;
  lineKey: string;
  currency: InvoiceCurrency;
  showVat: boolean;
  /** Sales at 0 % are not supported in the VAT return, so only purchases offer the rate. */
  zeroRate: boolean;
  priceMode: UnitPriceInputMode;
  defaultVatRatePercent: number;
  onPatch: (patch: Partial<InvoiceLine>) => void;
  onRemove: () => void;
}) {
  const [editingGrossTotal, setEditingGrossTotal] = useState(false);
  const position = index + 1;

  // A price entered with VAT stays the agreed price when the quantity changes.
  const decimalPatch = (field: LineNumberField, value: number): Partial<InvoiceLine> =>
    field === 'quantity' && priceMode === 'withVat'
      ? {
          quantity: value,
          ...grossUnitPricePatch({ ...line, quantity: value }, lineUnitPriceWithVat(line)),
        }
      : { [field]: value };

  const handleDecimalChange = (field: LineNumberField, text: string) => {
    const parsedValue = parseOptionalNumber(text);
    if (parsedValue !== null) onPatch(decimalPatch(field, parsedValue));
  };
  const handleDecimalBlur = (
    field: LineNumberField,
    input: HTMLInputElement,
    fallbackValue: number,
  ) => commitDecimalInput(input, fallbackValue, (value) => onPatch(decimalPatch(field, value)));

  const handleGrossChange = (text: string, toPatch: GrossPatch) => {
    const parsedValue = parseOptionalNumber(text);
    if (parsedValue !== null) onPatch(toPatch(line, parsedValue));
  };
  const handleGrossBlur = (input: HTMLInputElement, fallbackValue: number, toPatch: GrossPatch) =>
    commitDecimalInput(input, fallbackValue, (value) => onPatch(toPatch(line, value)));

  return (
    <li className="invoice-line">
      <label className="invoice-line-field invoice-line-description">
        <span className="invoice-line-label">Popis položky</span>
        <textarea
          rows={1}
          maxLength={2000}
          aria-label={`Popis položky ${position}`}
          value={line.description}
          onChange={(e) => onPatch({ description: e.target.value })}
        />
      </label>
      <label className="invoice-line-field">
        <span className="invoice-line-label">Množství</span>
        <input
          key={`${lineKey}:quantity`}
          className="narrow"
          inputMode="decimal"
          aria-label={`Množství položky ${position}`}
          defaultValue={optionalNumField(line.quantity)}
          onChange={(event) => handleDecimalChange('quantity', event.target.value)}
          onBlur={(event) => handleDecimalBlur('quantity', event.currentTarget, 1)}
        />
      </label>
      <label className="invoice-line-field">
        <span className="invoice-line-label">Jednotka</span>
        <input
          className="narrow"
          aria-label={`Měrná jednotka položky ${position}`}
          maxLength={20}
          value={line.unit}
          onChange={(e) => onPatch({ unit: e.target.value })}
        />
      </label>
      <label className="invoice-line-field invoice-line-price">
        <span className="invoice-line-label" title="Cena za jednu jednotku">
          {unitPriceLabel(priceMode, showVat)}
        </span>
        {priceMode === 'withVat' ? (
          <input
            key={`${lineKey}:unitPriceWithVat:${line.vatRatePercent}`}
            className="money"
            inputMode="decimal"
            aria-label={`Cena s DPH položky ${position}`}
            defaultValue={optionalNumField(lineUnitPriceWithVat(line))}
            onChange={(event) => handleGrossChange(event.target.value, grossUnitPricePatch)}
            onBlur={(event) =>
              handleGrossBlur(event.currentTarget, lineUnitPriceWithVat(line), grossUnitPricePatch)
            }
          />
        ) : (
          <input
            key={`${lineKey}:unitPriceWithoutVat:${line.vatRatePercent}`}
            className="money"
            inputMode="decimal"
            aria-label={`${showVat ? 'Cena bez DPH' : 'Cena'} položky ${position}`}
            defaultValue={optionalNumField(line.unitPriceWithoutVat)}
            onChange={(event) => handleDecimalChange('unitPriceWithoutVat', event.target.value)}
            onBlur={(event) => handleDecimalBlur('unitPriceWithoutVat', event.currentTarget, 0)}
          />
        )}
      </label>
      {showVat && (
        <label className="invoice-line-field">
          <span className="invoice-line-label">Sazba DPH</span>
          <select
            className="narrow"
            aria-label={`Sazba DPH položky ${position}`}
            value={normalizeVatRatePercent(line.vatRatePercent, defaultVatRatePercent)}
            onChange={(e) => onPatch({ vatRatePercent: Number(e.target.value) })}
          >
            {isUnsupportedVatRate(line) && (
              <option value={Number(line.vatRatePercent)}>
                {line.vatRatePercent} % (nepodporovaná sazba)
              </option>
            )}
            {(zeroRate || !line.vatRatePercent) && <option value={0}>0 %</option>}
            <option value={12}>12 %</option>
            <option value={21}>21 %</option>
          </select>
        </label>
      )}
      <div className="invoice-line-totals">
        {showVat && (
          <div className="invoice-line-field">
            <span className="invoice-line-label">Bez DPH</span>
            <div className="invoice-line-amount">
              {line.lineTotalWithoutVat === null
                ? '-'
                : formatMoney(line.lineTotalWithoutVat, currency)}
            </div>
          </div>
        )}
        {showVat && (
          <div className="invoice-line-field">
            <span className="invoice-line-label">DPH</span>
            <div className="invoice-line-amount">
              {line.lineVatAmount === null ? '-' : formatMoney(line.lineVatAmount, currency)}
            </div>
          </div>
        )}
        <div className="invoice-line-field invoice-line-total">
          <span className="invoice-line-label">{showVat ? 'Celkem s DPH' : 'Celkem'}</span>
          <div className="invoice-line-amount">
            {priceMode === 'withVat' ? (
              <input
                key={
                  editingGrossTotal
                    ? `${lineKey}:lineTotalWithVat:editing`
                    : `${lineKey}:lineTotalWithVat:${line.quantity}:${line.unitPriceWithoutVat}:${line.vatRatePercent}`
                }
                className="money"
                inputMode="decimal"
                aria-label={`Celkem s DPH položky ${position}`}
                defaultValue={optionalNumField(line.lineTotalWithVat)}
                onFocus={() => setEditingGrossTotal(true)}
                onChange={(event) => handleGrossChange(event.target.value, grossLineTotalPatch)}
                onBlur={(event) => {
                  handleGrossBlur(
                    event.currentTarget,
                    Number(line.lineTotalWithVat) || 0,
                    grossLineTotalPatch,
                  );
                  setEditingGrossTotal(false);
                }}
              />
            ) : line.lineTotalWithVat === null ? (
              '-'
            ) : (
              formatMoney(line.lineTotalWithVat, currency)
            )}
          </div>
        </div>
      </div>
      <div className="invoice-line-actions">
        <button
          type="button"
          className="btn line-remove"
          aria-label="Smazat položku"
          title="Smazat položku"
          onClick={onRemove}
        >
          <IconTrash />
          <span className="line-remove-text">Smazat položku</span>
        </button>
      </div>
    </li>
  );
}

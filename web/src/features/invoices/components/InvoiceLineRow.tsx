import type { InvoiceCurrency, InvoiceLine } from '@tvujdoklad/core/types';
import { normalizeVatRatePercent } from '@tvujdoklad/core/money';
import { grossLineTotalPatch, grossUnitPricePatch } from '@tvujdoklad/core/invoice-draft';
import { formatMoney } from '../../../shared/lib/money';
import { NumberInput } from '../../../shared/ui/NumberInput';
import { IconTrash } from '../../../shared/ui/editorIcons';
import {
  isUnsupportedVatRate,
  lineUnitPriceWithVat,
  unitPriceLabel,
  type UnitPriceInputMode,
} from '../model/invoiceLines';

type GrossPatch = (line: InvoiceLine, value: number) => Partial<InvoiceLine>;

const isNumber = (value: number | null): value is number =>
  value !== null && Number.isFinite(value);

// A price that is not a number leaves the line without amounts, so validation stops the save.
const missingPrice: Partial<InvoiceLine> = { unitPriceWithoutVat: null };

export function InvoiceLineRow({
  line,
  index,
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
  currency: InvoiceCurrency;
  showVat: boolean;
  /** Sales at 0 % are not supported in the VAT return, so only purchases offer the rate. */
  zeroRate: boolean;
  priceMode: UnitPriceInputMode;
  defaultVatRatePercent: number;
  onPatch: (patch: Partial<InvoiceLine>) => void;
  onRemove: () => void;
}) {
  const position = index + 1;

  // A price entered with VAT stays the agreed price when the quantity changes.
  const changeQuantity = (value: number | null) => {
    const quantity = value ?? Number.NaN;
    onPatch(
      priceMode === 'withVat'
        ? { quantity, ...grossUnitPricePatch({ ...line, quantity }, lineUnitPriceWithVat(line)) }
        : { quantity },
    );
  };
  const changeNetPrice = (value: number | null) =>
    onPatch(isNumber(value) ? { unitPriceWithoutVat: value } : missingPrice);
  const changeGross = (value: number | null, toPatch: GrossPatch) =>
    onPatch(isNumber(value) ? toPatch(line, value) : missingPrice);
  const priceWithVat = line.unitPriceWithoutVat === null ? null : lineUnitPriceWithVat(line);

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
        <NumberInput
          className="narrow"
          aria-label={`Množství položky ${position}`}
          value={line.quantity}
          onChange={changeQuantity}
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
          <NumberInput
            className="money"
            aria-label={`Cena s DPH položky ${position}`}
            value={priceWithVat}
            onChange={(value) => changeGross(value, grossUnitPricePatch)}
          />
        ) : (
          <NumberInput
            className="money"
            aria-label={`${showVat ? 'Cena bez DPH' : 'Cena'} položky ${position}`}
            value={line.unitPriceWithoutVat}
            onChange={changeNetPrice}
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
              <NumberInput
                className="money"
                aria-label={`Celkem s DPH položky ${position}`}
                value={line.lineTotalWithVat}
                onChange={(value) => changeGross(value, grossLineTotalPatch)}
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

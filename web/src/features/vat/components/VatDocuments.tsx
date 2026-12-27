import type { InvoiceCurrency, VatIncludedInvoice } from '@tvujdoklad/core/types';
import { sum } from '@tvujdoklad/core/money';
import { formatDateForUi } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/money';
import type { VatDocumentRate } from '../model/vatReport';

type Props = {
  entries: VatIncludedInvoice[];
  rates: Record<string, VatDocumentRate>;
  onOpen: (invoiceId: string) => void;
};

function kindLabel(entry: VatIncludedInvoice): string {
  if (entry.kind === 'issued' && entry.vatMode === 'euService') return 'Služba do EU';
  if (entry.kind === 'issued' && entry.vatMode === 'nonEuService') return 'Služba mimo EU';
  if (entry.vatMode === 'euService') return 'Služba, dodavatel s DIČ z EU';
  if (entry.vatMode === 'euGoods') return 'Pořízení zboží z EU';
  if (entry.vatMode === 'nonEuService') return 'Služba, dodavatel bez DIČ z EU';
  return entry.kind === 'issued' ? 'Vydaná faktura' : 'Přijatý doklad';
}

function TaxAmounts({
  title,
  rows,
  currency,
}: {
  title: string;
  rows: { rate: number; base: number; tax: number }[];
  currency: InvoiceCurrency;
}) {
  const included = rows.filter(({ base, tax }) => base !== 0 || tax !== 0);
  if (!included.length) return null;
  return (
    <section>
      <h4>{title}</h4>
      <dl className="vat-detail-values">
        {included.map(({ rate, base, tax }) => (
          <div key={rate}>
            <dt>Sazba {rate} %</dt>
            <dd>
              <span>Základ: {formatMoney(base, currency)}</span>
              <span>DPH: {formatMoney(tax, currency)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function VatDocuments({ entries, rates, onOpen }: Props) {
  return (
    <ol className="vat-documents" aria-label="Doklady zahrnuté do výpočtu">
      {entries.map((entry) => {
        const output = [
          { rate: 21, base: entry.outputBase21, tax: entry.outputVat21 },
          { rate: 12, base: entry.outputBase12, tax: entry.outputVat12 },
        ];
        const input = [
          { rate: 21, base: entry.inputBase21, tax: entry.inputVat21 },
          { rate: 12, base: entry.inputBase12, tax: entry.inputVat12 },
        ];
        const hasOutput = output.some(({ base, tax }) => base !== 0 || tax !== 0);
        const hasInput = input.some(({ base, tax }) => base !== 0 || tax !== 0);
        const exchange = rates[entry.invoiceId];
        return (
          <li className="vat-document" key={entry.invoiceId}>
            <div className="vat-document-row">
              <div className="vat-document-identity">
                <button className="text-button" onClick={() => onOpen(entry.invoiceId)}>
                  {entry.number || 'Účtenka bez čísla'}
                </button>
                <p>{entry.partnerName || 'Bez partnera'}</p>
                <p className="vat-document-kind">{kindLabel(entry)}</p>
              </div>
              <dl className="vat-document-summary">
                <div>
                  <dt>Datum pro DPH</dt>
                  <dd>
                    <time dateTime={entry.periodDate}>{formatDateForUi(entry.periodDate)}</time>
                  </dd>
                </div>
                <div>
                  <dt>Celkem doklad</dt>
                  <dd>{formatMoney(entry.totalWithVat, entry.sourceCurrency)}</dd>
                </div>
                {entry.euServiceBase !== 0 && (
                  <div>
                    <dt>Řádek 21 a souhrnné hlášení</dt>
                    <dd>{formatMoney(entry.euServiceBase, entry.calculationCurrency)}</dd>
                  </div>
                )}
                {entry.nonEuServiceBase !== 0 && (
                  <div>
                    <dt>Řádek 26 přiznání</dt>
                    <dd>{formatMoney(entry.nonEuServiceBase, entry.calculationCurrency)}</dd>
                  </div>
                )}
                {hasOutput && (
                  <div>
                    <dt>DPH na výstupu</dt>
                    <dd>
                      {formatMoney(sum(output.map(({ tax }) => tax)), entry.calculationCurrency)}
                    </dd>
                  </div>
                )}
                {hasInput && (
                  <div>
                    <dt>Odpočet DPH</dt>
                    <dd>
                      {formatMoney(sum(input.map(({ tax }) => tax)), entry.calculationCurrency)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <details className="vat-document-details">
              <summary>Rozpis DPH a data dokladu</summary>
              <div className="vat-document-detail-grid">
                <section>
                  <h4>Částky dokladu</h4>
                  <dl className="vat-detail-values">
                    <div>
                      <dt>Bez DPH</dt>
                      <dd>{formatMoney(entry.totalWithoutVat, entry.sourceCurrency)}</dd>
                    </div>
                    <div>
                      <dt>DPH</dt>
                      <dd>{formatMoney(entry.vatAmount, entry.sourceCurrency)}</dd>
                    </div>
                    <div>
                      <dt>S DPH</dt>
                      <dd>{formatMoney(entry.totalWithVat, entry.sourceCurrency)}</dd>
                    </div>
                  </dl>
                </section>
                <TaxAmounts
                  title="DPH na výstupu"
                  rows={output}
                  currency={entry.calculationCurrency}
                />
                <TaxAmounts title="Odpočet DPH" rows={input} currency={entry.calculationCurrency} />
                <section>
                  <h4>Data dokladu</h4>
                  <dl className="vat-detail-values">
                    {[
                      ['Vystaveno', entry.issueDate],
                      ['Datum plnění', entry.taxableDate],
                      ['Přijato', entry.receivedDate],
                    ].map(([label, date]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>
                          <time dateTime={date}>{formatDateForUi(date)}</time>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>
              {entry.partnerDic && <p>DIČ partnera: {entry.partnerDic}</p>}
              {entry.kind === 'received' && entry.vatDeductionRatio !== 1 && (
                <p>Poměrný odpočet: {Number((entry.vatDeductionRatio * 100).toFixed(2))} %</p>
              )}
              {entry.sourceCurrency !== entry.calculationCurrency && (
                <p>
                  {exchange ? (
                    <>
                      1 {entry.sourceCurrency} ={' '}
                      {Number(exchange.rate).toLocaleString('cs-CZ', { maximumFractionDigits: 6 })}{' '}
                      Kč · kurz z {formatDateForUi(exchange.date)}
                      {exchange.originalNumber && <> · původní faktura {exchange.originalNumber}</>}
                    </>
                  ) : (
                    <>
                      Přepočet z {entry.sourceCurrency} do {entry.calculationCurrency}
                    </>
                  )}
                </p>
              )}
            </details>
          </li>
        );
      })}
    </ol>
  );
}

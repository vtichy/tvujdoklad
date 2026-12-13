import { useMemo, useState } from 'react';
import { overview } from '@tvujdoklad/core/overview';
import type { LedgerData, LedgerOverviewGranularity } from '@tvujdoklad/core/types';
import { IconChevronLeft, IconChevronRight } from '../../../shared/ui/editorIcons';
import { formatMoney } from '../../../shared/lib/money';
import {
  documentCount,
  overviewFigures,
  shiftPeriod,
  withGranularity,
  type OverviewPeriod,
} from '../model/overviewFigures';
import { OverviewBarChart } from './OverviewBarChart';
import { VatTurnover } from './VatTurnover';

const granularities: Array<[LedgerOverviewGranularity, string]> = [
  ['months', 'Měsíce'],
  ['quarters', 'Čtvrtletí'],
  ['years', 'Roky'],
];

const currentMonth = () => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
};

export function OverviewPanel({ data, vatPayer }: { data: LedgerData; vatPayer: boolean }) {
  const [period, setPeriod] = useState<OverviewPeriod>(() => ({
    granularity: 'months',
    ...currentMonth(),
  }));
  const [amountsWithVat, setAmountsWithVat] = useState(true);
  const withVat = !vatPayer || amountsWithVat;
  const ledgerOverview = useMemo(
    () =>
      overview(
        data,
        period.granularity,
        period.year,
        period.granularity === 'months' ? period.month : undefined,
      ),
    [data, period],
  );
  const { stats } = ledgerOverview;
  const figures = overviewFigures(stats, vatPayer, withVat);

  return (
    <>
      <section className="card overview" aria-labelledby="overview-title">
        <header className="overview-head">
          <h1 id="overview-title" className="page-title">
            Přehled
          </h1>
          <div className="overview-controls" role="group" aria-label="Nastavení přehledu">
            <div className="overview-period-nav">
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Předchozí období"
                onClick={() => setPeriod((current) => shiftPeriod(current, -1))}
              >
                <IconChevronLeft />
              </button>
              <span className="overview-period-label" aria-live="polite">
                {ledgerOverview.periodLabel}
              </span>
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Následující období"
                onClick={() => setPeriod((current) => shiftPeriod(current, 1))}
              >
                <IconChevronRight />
              </button>
            </div>
            <div className="segmented" role="group" aria-label="Rozlišení grafu">
              {granularities.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="btn"
                  aria-pressed={period.granularity === value}
                  onClick={() =>
                    setPeriod((current) => withGranularity(current, value, currentMonth()))
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            {vatPayer && (
              <div className="segmented" role="group" aria-label="Zobrazení částek">
                <button
                  type="button"
                  className="btn"
                  aria-pressed={!amountsWithVat}
                  onClick={() => setAmountsWithVat(false)}
                >
                  Bez DPH
                </button>
                <button
                  type="button"
                  className="btn"
                  aria-pressed={amountsWithVat}
                  onClick={() => setAmountsWithVat(true)}
                >
                  S DPH
                </button>
              </div>
            )}
          </div>
        </header>

        <dl className="overview-figures">
          {figures.map((figure) => (
            <div key={figure.key} className="overview-figure">
              <dt>{figure.label}</dt>
              <dd className="overview-figure-amount">{formatMoney(figure.amount)}</dd>
              <dd className="overview-figure-detail">{documentCount(figure.count)}</dd>
            </div>
          ))}
          {vatPayer && (
            <div className="overview-figure">
              <dt>DPH: rozdíl</dt>
              <dd className="overview-figure-amount">{formatMoney(stats.vatCombined)}</dd>
              <dd className="overview-figure-detail">
                Na výstupu {formatMoney(stats.vatFromIssued)}, odpočet{' '}
                {formatMoney(stats.vatFromReceived)}
              </dd>
            </div>
          )}
        </dl>

        <div className="overview-charts">
          <OverviewBarChart
            title="Vydané doklady"
            series="issued"
            bars={ledgerOverview.issued}
            withVat={withVat}
          />
          {vatPayer && (
            <OverviewBarChart
              title="Přijaté doklady"
              series="received"
              bars={ledgerOverview.received}
              withVat={withVat}
            />
          )}
        </div>
      </section>
      {!vatPayer && <VatTurnover invoices={data.invoices} />}
    </>
  );
}

import type { CSSProperties } from 'react';
import type { LedgerOverviewBar } from '@tvujdoklad/core/types';
import { formatMoney } from '../../../shared/lib/money';
import { createNiceAxisScale } from '../model/axisScale';

const axisNumber = new Intl.NumberFormat('cs-CZ', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

type OverviewBarChartProps = {
  title: string;
  series: 'issued' | 'received';
  bars: LedgerOverviewBar[];
  withVat: boolean;
};

export function OverviewBarChart({ title, series, bars, withVat }: OverviewBarChartProps) {
  const values = bars.map((bar) => (withVat ? bar.totalWithVat : bar.totalWithoutVat));
  const hasNegative = values.some((value) => value < 0);
  const dataMax = Math.max(...values.map(Math.abs), 1);
  const scale = createNiceAxisScale(dataMax, 4);
  const axisValues = hasNegative
    ? [scale.max, scale.max / 2, 0, -scale.max / 2, -scale.max]
    : scale.ticks;
  const classes = [
    'overview-chart',
    `overview-chart--${series}`,
    bars.length > 20 ? 'overview-chart--dense' : '',
    hasNegative ? 'overview-chart--signed' : '',
  ];

  return (
    <figure className={classes.filter(Boolean).join(' ')}>
      <figcaption className="overview-chart-title">{title}</figcaption>
      <div className="overview-chart-plot">
        <div className="overview-chart-yaxis" aria-hidden="true">
          {axisValues.map((value) => (
            <span key={value} className="overview-chart-ylabel">
              {axisNumber.format(value)} Kč
            </span>
          ))}
        </div>
        <div className="overview-chart-bars">
          <div className="overview-chart-grid" aria-hidden="true">
            {axisValues.map((value) => (
              <span
                key={value}
                className={`overview-chart-gridline${value === 0 ? ' overview-chart-gridline--zero' : ''}`}
              />
            ))}
          </div>
          {bars.map((bar, index) => {
            const total = values[index] ?? 0;
            const share = (Math.abs(total) / scale.max) * 100;
            return (
              <div
                key={bar.key}
                className="overview-chart-col"
                style={
                  {
                    '--tooltip-position': `${bars.length > 1 ? (index / (bars.length - 1)) * 100 : 50}%`,
                    '--bar-size': `${share}%`,
                  } as CSSProperties
                }
              >
                <button
                  type="button"
                  className="overview-chart-bar-button"
                  aria-label={`${bar.label}: ${formatMoney(total)}`}
                >
                  <span className="overview-chart-tooltip" role="status">
                    <strong>{formatMoney(total)}</strong>
                    <span>{bar.label}</span>
                  </span>
                  <span
                    className={`overview-chart-bar${total < 0 ? ' overview-chart-bar--negative' : ''}`}
                  />
                </button>
                <span className="overview-chart-xlabel" aria-hidden="true">
                  {bar.label.replace(/\b\d{4}\b/g, (year) => year.slice(-2))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </figure>
  );
}

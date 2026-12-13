import type { LedgerInvoice } from '@tvujdoklad/core/types';
import {
  vatTurnover,
  VAT_REGISTRATION_LIMIT,
  VAT_IMMEDIATE_LIMIT,
} from '@tvujdoklad/core/vat-turnover';
import { calendarDateToIsoStorage, formatDateForUi } from '../../../shared/lib/dates';
import { formatMoney } from '../../../shared/lib/money';
import { TurnoverRules } from './TurnoverRules';

export function VatTurnover({
  invoices,
  today = new Date(),
}: {
  invoices: LedgerInvoice[];
  today?: Date;
}) {
  const year = today.getFullYear();
  const asOf = calendarDateToIsoStorage(today);
  const current = vatTurnover(invoices, year, asOf);
  const previous = vatTurnover(invoices, year - 1, asOf);
  const exceeded = current.registrationExceededOn !== null;
  const urgent = current.immediateExceededOn !== null;
  const approaching = current.amount >= VAT_REGISTRATION_LIMIT * 0.9;
  const status = urgent
    ? 'Překročen vyšší limit'
    : exceeded
      ? 'Překročen první limit'
      : approaching
        ? 'Blížíte se prvnímu limitu'
        : 'Průběžné sledování';

  return (
    <section className="card vat-turnover" aria-labelledby="vat-turnover-title">
      <header className="vat-turnover-heading">
        <div>
          <h2 id="vat-turnover-title">Hlídání obratu pro DPH</h2>
          <p className="vat-turnover-muted">
            Kalendářní rok {year}, od 1. 1. do {formatDateForUi(today)}
          </p>
        </div>
        <span className={`chip${exceeded ? ' danger' : approaching ? ' warning' : ' success'}`}>
          {status}
        </span>
      </header>
      <div className="vat-turnover-body">
        <div className="vat-turnover-total">
          <span>Orientační obrat z dokladů</span>
          <strong>{formatMoney(current.amount)}</strong>
        </div>
        <div className="vat-turnover-limits">
          {[
            {
              limit: VAT_REGISTRATION_LIMIT,
              date: current.registrationExceededOn,
              consequence: `Plátcem od 1. 1. ${year + 1}`,
            },
            {
              limit: VAT_IMMEDIATE_LIMIT,
              date: current.immediateExceededOn,
              consequence: 'Plátcem hned následující den',
            },
          ].map(({ limit, date, consequence }) => (
            <div className={`vat-turnover-limit${date ? ' exceeded' : ''}`} key={limit}>
              <div className="vat-turnover-limit-label">
                <strong>{formatMoney(limit)}</strong>
                <span>{consequence}</span>
              </div>
              <progress
                value={Math.max(0, Math.min(current.amount, limit))}
                max={limit}
                aria-label={`Obrat vůči limitu ${formatMoney(limit)}`}
              />
              <p className="vat-turnover-muted">
                {date
                  ? `V evidenci překročeno ${formatDateForUi(date)}`
                  : current.amount === limit
                    ? 'Dosaženo přesně · rozhoduje až překročení'
                    : `Do hranice zbývá ${formatMoney(limit - current.amount)}`}
              </p>
            </div>
          ))}
        </div>
      </div>
      {(exceeded || approaching) && (
        <div className={`notice ${exceeded ? 'error' : 'warning'}`} role="status">
          <strong>
            {exceeded
              ? 'Ověřte obrat a řešte registraci'
              : 'Před další fakturou zkontrolujte celý obrat'}
          </strong>
          <p>
            {urgent
              ? 'Při překročení 2 536 500 Kč vzniká plátcovství následující den. Do 10 pracovních dnů podejte přihlášku znovu, i pokud jste ji už podali po překročení prvního limitu.'
              : exceeded
                ? 'Přihlášku podejte do 10 pracovních dnů od překročení 2 000 000 Kč. Nečekejte na leden. Vyšší limit sledujte dál až do konce roku.'
                : 'Započítejte také plnění mimo tuto aplikaci. Skutečný obrat pro DPH může být vyšší než zde uvedená částka.'}
          </p>
        </div>
      )}
      {year > 2025 && previous.registrationExceededOn && (
        <div className="notice warning" role="status">
          <strong>Pozor na obrat za rok {year - 1}</strong>
          <p>
            Evidence za minulý rok překročila 2 000 000 Kč. Ověřte, zda jste se již nestali plátcem,
            nejpozději od 1. 1. {year}. Nový rok tuto povinnost neruší.
          </p>
        </div>
      )}
      {current.excludedCount > 0 && (
        <p className="notice warning">
          Nezahrnuté doklady: {current.excludedCount}. Doklady v cizí měně a jiném režimu vyžadují
          kontrolu místa plnění a případný přepočet na Kč. Zobrazený součet není úplný.
        </p>
      )}
      <TurnoverRules />
    </section>
  );
}

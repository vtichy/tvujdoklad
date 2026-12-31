import type { TaxPeriod } from '@tvujdoklad/core/types';
import { useEffect, useState } from 'react';

import { vaultSession } from '../../../shared/vault/session';
import { rateRequirements, ensureRates, setRate } from '@tvujdoklad/core/exchange-rates';
import { localMessage } from '../../../shared/api/messages';
import { NumberInput } from '../../../shared/ui/NumberInput';

export function ExchangeRates({ period, onChange }: { period: TaxPeriod; onChange: () => void }) {
  const year = period.year;
  const type = period.type;
  const number = period.type === 'month' ? period.month : period.quarter;
  const [rates, setRates] = useState<Record<string, string>>({});
  const [required, setRequired] = useState<ReturnType<typeof rateRequirements>>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    setRequired([]);
    setMessage('');
    const refresh = () => {
      void vaultSession
        .read()
        .then((data) => {
          if (current) {
            setRates(data.exchangeRates);
            setRequired(
              rateRequirements(
                data,
                type === 'month' ? { year, type, month: number } : { year, type, quarter: number },
              ),
            );
          }
        })
        .catch((cause) => {
          if (current) setMessage(localMessage(cause));
        });
    };
    refresh();
    window.addEventListener('dock:changed', refresh);
    return () => {
      current = false;
      window.removeEventListener('dock:changed', refresh);
    };
  }, [year, type, number]);
  if (!required.length) return null;
  return (
    <details className="disclosure exchange-rates">
      <summary>Použité kurzy a ruční úprava</summary>
      <p>
        Doklady se samovyměřením a faktury za služby do zahraničí v cizí měně se přepočítávají
        kurzem ČNB ke dni plnění, u zboží z EU ke dni vystavení dokladu, nejpozději k 15. dni
        následujícího měsíce. Chybějící kurzy se při výpočtu načtou a uloží do evidence. Dobropis
        používá kurz původního dokladu. Když ČNB není dostupná, zadejte kurz ručně.
      </p>
      <button
        className="btn"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void ensureRates(vaultSession, period)
            .then(async () => {
              setRates((await vaultSession.read()).exchangeRates);
              setMessage('Chybějící kurzy jsou načtené.');
              onChange();
            })
            .catch(() =>
              setMessage(
                'Kurzy se z ČNB nepodařilo načíst. Zkuste to později, nebo chybějící kurz zadejte ručně.',
              ),
            )
            .finally(() => setBusy(false));
        }}
      >
        Načíst chybějící kurzy z ČNB
      </button>
      {message && <p role="status">{message}</p>}
      {required.map(({ key, documents }) => {
        const [currency, date] = key.split(':');
        return (
          <div key={key} className="exchange-rate-row">
            <p className="small muted">
              {documents
                .map((doc) =>
                  doc.originalNumber
                    ? `Dobropis ${doc.number} používá kurz původní faktury ${doc.originalNumber} z ${date.slice(8, 10)}. ${Number(date.slice(5, 7))}. ${date.slice(0, 4)}.`
                    : `Kurz pro doklad ${doc.number}.`,
                )
                .join(' ')}
            </p>
            <form
              key={key}
              className="inline-controls"
              onSubmit={(event) => {
                event.preventDefault();
                void vaultSession
                  .mutate((data) => {
                    if (currency !== 'EUR' && currency !== 'PLN' && currency !== 'USD')
                      throw new Error('INVALID_EXCHANGE_RATE');
                    setRate(data, currency, date, rates[key] ?? '');
                  })
                  .then(() => {
                    setMessage('Kurz je uložený.');
                    onChange();
                  })
                  .catch((cause) => setMessage(localMessage(cause)));
              }}
            >
              <label>
                {Number(date.slice(8, 10))}. {Number(date.slice(5, 7))}. {date.slice(0, 4)} ·{' '}
                {currency}
                <NumberInput
                  required
                  value={rates[key] ? Number(rates[key]) : null}
                  onChange={(rate) =>
                    setRates({ ...rates, [key]: rate === null ? '' : String(rate) })
                  }
                />
              </label>
              <span>Kč / 1 {currency}</span>
              <button className="btn">Uložit kurz</button>
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt?date=${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`}
              >
                Ověřit u ČNB
              </a>
            </form>
          </div>
        );
      })}
    </details>
  );
}

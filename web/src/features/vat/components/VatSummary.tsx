import type { VatCalculateResponse } from '@tvujdoklad/core/types';
import { formatMoney } from '../../../shared/lib/money';
import { Hint } from '../../../shared/ui/Hint';
import { Icon } from '../../../shared/ui/Icon';
import { vatOutcome, type TaxExportKind } from '../model/vatReport';

const outcomeLabels = {
  due: 'K úhradě finančnímu úřadu',
  excess: 'Nadměrný odpočet',
  none: 'Bez daně k úhradě',
};

/** The result of the period first, then the two files for the tax office. */
export function VatSummary({
  result,
  onExport,
}: {
  result: VatCalculateResponse;
  onExport: (kind: TaxExportKind) => void;
}) {
  const outcome = vatOutcome(result);
  return (
    <>
      <section className="vat-result" aria-label="Výsledek období">
        <div className={`vat-result-main vat-result-${outcome}`}>
          <span>
            {outcomeLabels[outcome]}
            <Hint label="Jak se výsledek počítá">
              Daň na výstupu z vydaných dokladů minus odpočet z přijatých. Kladný rozdíl je vlastní
              daň (řádek 64 přiznání), záporný nadměrný odpočet (řádek 65). Částky v přiznání jsou
              zaokrouhlené na celé Kč.
            </Hint>
          </span>
          <strong>
            {formatMoney(outcome === 'excess' ? result.excessDeduction : result.taxDue)}
          </strong>
        </div>
        <dl className="vat-result-parts">
          <div>
            <dt>
              Daň na výstupu <small>ř. 62</small>
            </dt>
            <dd>{formatMoney(result.returnOutputVat)}</dd>
          </div>
          <div>
            <dt>
              Odpočet daně <small>ř. 63</small>
            </dt>
            <dd>{formatMoney(result.returnInputVat)}</dd>
          </div>
          {result.euServicesOutputBase !== 0 && (
            <div>
              <dt>
                Služby do EU <small>ř. 21</small>
              </dt>
              <dd>{formatMoney(result.euServicesOutputBase)}</dd>
            </div>
          )}
          {result.nonEuServicesOutputBase !== 0 && (
            <div>
              <dt>
                Služby mimo EU <small>ř. 26</small>
              </dt>
              <dd>{formatMoney(result.nonEuServicesOutputBase)}</dd>
            </div>
          )}
        </dl>
      </section>
      <section className="vat-filing" aria-label="Soubory pro finanční úřad">
        <div className="vat-filing-copy">
          <h3>Soubory pro finanční úřad</h3>
          <p>
            Stažením nic nepodáváte. Soubory nahrajte do elektronických podání finanční správy
            (EPO), zkontrolujte je a podejte tam.
          </p>
        </div>
        <div className="vat-filing-actions">
          <button type="button" className="btn btn-primary" onClick={() => onExport('dph')}>
            <Icon name="download" />
            Stáhnout přiznání k DPH
          </button>
          <button
            type="button"
            className="btn"
            disabled={!result.khRequired}
            onClick={() => onExport('kh')}
          >
            <Icon name="download" />
            Stáhnout kontrolní hlášení
          </button>
          {result.shvRequired && (
            <button type="button" className="btn" onClick={() => onExport('shv')}>
              <Icon name="download" />
              Stáhnout souhrnné hlášení
            </button>
          )}
        </div>
        {!result.khRequired && (
          <p className="vat-filing-note">
            V tomto období nemáte žádný doklad, který se uvádí v kontrolním hlášení. Řádné kontrolní
            hlášení se v takovém případě nepodává.
          </p>
        )}
        <p className="vat-filing-note">
          Výpočet počítá s{'\u00a0'}tuzemskými doklady v{'\u00a0'}korunách (sazby 12 a{'\u00a0'}21
          {'\u00a0'}%), se{'\u00a0'}službami pro podnikatele v{'\u00a0'}zahraničí a{'\u00a0'}s
          {'\u00a0'}přijatými službami ze{'\u00a0'}zahraničí (včetně samovyměření z{'\u00a0'}EU).
          Nezahrnuje tuzemské přenesení daňové povinnosti, prodej zboží do zahraničí ani zálohy.{' '}
          <a href="/docs/danovy-rozsah" target="_blank" rel="noreferrer">
            Podrobný přehled v{'\u00a0'}nápovědě
          </a>
          .
        </p>
        <p className="vat-filing-note">
          Soubory jsou řádná podání fyzické osoby za zvolené období. Opravné, dodatečné nebo
          následné podání upravte v EPO.
        </p>
        {result.shvRequired && (
          <p className="vat-filing-note">
            V souhrnném hlášení se částka za každého odběratele zaokrouhluje na celé koruny nahoru,
            proto se součet může od řádku 21 mírně lišit.
          </p>
        )}
      </section>
    </>
  );
}

import { useState } from 'react';
import type { calculateIncomeTax } from '@tvujdoklad/core/income-tax';
import { downloadText } from '../../../shared/vault/downloads';
import { formatMoney } from '../../../shared/lib/money';

const insurers = [
  ['111', 'VZP', 'https://www.vzp.cz/platci/formulare/prehled-o-vysi-danoveho-zakladu-osvc'],
  ['201', 'VoZP', 'https://www.vozp.cz/formulare-osvc'],
  ['205', 'ČPZP', 'https://portal.cpzp.cz/app/pojistne-rozcestnik/'],
  ['207', 'OZP', 'https://www.ozp.cz/formulare/prehled-osvc'],
  ['209', 'ZP Škoda', 'https://www.zpskoda.cz/osvc'],
  ['211', 'ZP MV ČR', 'https://eforms.zpmvcr.cz/eforms/verejnost'],
  ['213', 'RBP', 'https://www.my213.cz/samoplatce/rozcestnik'],
];

export function InsuranceSummary({
  year,
  result,
  reviewed,
  testProfile = false,
}: {
  year: number;
  result: Pick<
    ReturnType<typeof calculateIncomeTax>,
    'businessIncome' | 'businessExpenses' | 'businessBase'
  >;
  reviewed: boolean;
  testProfile?: boolean;
}) {
  const [insurerCode, setInsurerCode] = useState('');
  const [notice, setNotice] = useState('');
  const insurer = insurers.find(([code]) => code === insurerCode);
  async function copyBase() {
    try {
      await navigator.clipboard.writeText(String(result.businessBase));
      setNotice('Daňový základ je zkopírovaný do schránky.');
    } catch {
      setNotice('Částku se nepodařilo zkopírovat. Označte ji a zkopírujte ručně.');
    }
  }
  function download() {
    downloadText(
      [
        ...(testProfile ? ['TESTOVACÍ PODKLAD. Smyšlené údaje, neslouží k podání.'] : []),
        `Podklady pro přehledy OSVČ za rok ${year}`,
        `Příjmy ze samostatné činnosti: ${result.businessIncome} Kč`,
        `Výdaje ze samostatné činnosti: ${result.businessExpenses} Kč`,
        `Daňový základ ze samostatné činnosti (§ 7): ${result.businessBase} Kč`,
        '',
        'Zdroj: zkontrolovaný výpočet v průvodci přiznáním k dani z příjmů.',
        'Podklad neobsahuje pojistné, doplatek ani nové zálohy a není formulářem k podání.',
        'Přehledy dokončete a podejte na ePortálu ČSSZ a u zdravotní pojišťovny.',
      ].join('\n'),
      `podklady-prehledy-osvc-${year}.txt`,
      'text/plain;charset=utf-8',
    );
    setNotice('Stahování podkladů začalo.');
  }
  return (
    <section className="insurance" aria-labelledby="insurance-heading">
      <h3 id="insurance-heading">Podklady pro OSSZ a zdravotní pojišťovnu</h3>
      {testProfile && (
        <p className="notice">
          Testovací profil: tyto podklady neslouží k podání. Pro skutečné podklady upravte vlastní
          údaje v Profilu.
        </p>
      )}
      <p className="income-tax-scope">
        Částky za rok {year} vycházejí ze stejného výpočtu jako přiznání výše.
      </p>
      <dl className="income-tax-summary">
        <div>
          <dt>Příjmy ze samostatné činnosti</dt>
          <dd>{formatMoney(result.businessIncome)}</dd>
        </div>
        <div>
          <dt>Výdaje ze samostatné činnosti</dt>
          <dd>{formatMoney(result.businessExpenses)}</dd>
        </div>
        <div className="income-tax-total">
          <dt>Daňový základ ze samostatné činnosti (§ 7)</dt>
          <dd>{formatMoney(result.businessBase)}</dd>
        </div>
      </dl>
      {!reviewed && (
        <p className="income-tax-note">
          Kopírování a stažení se zpřístupní, až výše potvrdíte kontrolu údajů.
        </p>
      )}
      <div className="income-tax-actions">
        <button type="button" className="btn" disabled={!reviewed} onClick={() => void copyBase()}>
          Kopírovat daňový základ
        </button>
        <button type="button" className="btn" disabled={!reviewed} onClick={download}>
          Stáhnout podklady
        </button>
      </div>
      <p className="insurance-status" role="status">
        {reviewed ? notice : ''}
      </p>
      <section className="insurance-filing" aria-labelledby="insurance-filing-heading">
        <h4 id="insurance-filing-heading">Dokončení a podání přehledů</h4>
        <p>
          Částky výše jsou vstupem do přehledů, ne výpočtem pojistného. Měsíce činnosti, zaplacené
          zálohy a další údaje doplníte ve formulářích ČSSZ a zdravotní pojišťovny. Tam se dozvíte
          doplatek i nové zálohy a přehledy podáte.
        </p>
        <div className="insurance-destinations">
          <div className="insurance-destination">
            <h4>OSSZ</h4>
            <a
              href="https://www.cssz.gov.cz/prehled-o-prijmech-a-vydajich"
              target="_blank"
              rel="noreferrer"
            >
              Otevřít přehled OSVČ u ČSSZ
            </a>
          </div>
          <div className="insurance-destination">
            <h4>Zdravotní pojišťovna</h4>
            <label>
              Vyberte pojišťovnu
              <select value={insurerCode} onChange={(event) => setInsurerCode(event.target.value)}>
                <option value="">Vybrat pojišťovnu</option>
                {insurers.map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} · {name}
                  </option>
                ))}
              </select>
            </label>
            {insurer && (
              <a href={insurer[2]} target="_blank" rel="noreferrer">
                Otevřít přehled OSVČ u {insurer[1]}
              </a>
            )}
          </div>
        </div>
        <small>
          Odkazy otevřou web instituce v nové kartě. Aplikace tam žádné údaje nepřenáší.
        </small>
      </section>
    </section>
  );
}

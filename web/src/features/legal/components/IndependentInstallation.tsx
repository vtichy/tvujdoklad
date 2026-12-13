import type { DockConfig } from '../../../shared/api/client';

export function IndependentInstallation({
  page,
  config,
}: {
  page: 'terms' | 'privacy';
  config: DockConfig;
}) {
  if (page === 'terms')
    return (
      <>
        <h2 id="rozsah">Použití vlastní instalace</h2>
        <p>
          Tuto instalaci spravuje její provozovatel. K používání programu nepotřebujete předplatné
          na tvujdoklad.cz. Program je dostupný pod licencí AGPL-3.0-or-later bez záruky správnosti
          výpočtů.
        </p>
        <h2 id="povinnosti">Co je na vás</h2>
        <p>
          Doklady a daňové výstupy před použitím zkontrolujte. Soubory pro finanční úřad podáváte
          sami. Podívejte se, <a href="/docs/danovy-rozsah">které případy aplikace podporuje</a>.
        </p>
        <p>
          Pravidelně si stahujte <a href="/docs/zalohy">zálohu evidence</a> mimo pracovní zařízení.
          K otevření archivu potřebujete jeho heslo nebo obnovovací klíč.
        </p>
      </>
    );

  return (
    <>
      <h2 id="sifrovani">Kde jsou vaše doklady</h2>
      <p>
        Bez účtu se evidence ukládá zašifrovaná v tomto prohlížeči spolu s klíčem k otevření. Kdo má
        přístup k vašemu profilu prohlížeče, může doklady otevřít. Po smazání dat prohlížeče
        obnovíte jen to, co máte ve stažené záloze.
      </p>
      <p>
        Pokud na této instalaci používáte účet, server ukládá e-mail, přihlašovací údaje v
        zabezpečené podobě a zašifrovanou evidenci. Klíč k otevření evidence server nedostává. Na
        umístění serveru, příjemce údajů, zálohování a odstranění účtu se zeptejte provozovatele
        této instalace.
      </p>
      <h2 id="ai-import">AI import dokladů</h2>
      {config.aiAvailable && config.aiProvider ? (
        <p>
          Po vašem potvrzení se vybrané fotografie a obrázky stran PDF odešlou v čitelné podobě přes
          server této instalace ke zpracování službou <strong>{config.aiProvider}</strong>. Server
          aplikace obsah požadavku neukládá. Podmínky uchování u poskytovatele si před odesláním
          ověřte u provozovatele. Načtené údaje porovnejte s originálem.
        </p>
      ) : (
        <p>Na této instalaci teď není AI import dostupný.</p>
      )}
      <h2 id="prijemci">Dotazy na veřejné služby</h2>
      <p>
        Při hledání v ARES se odesílá zadaný název, jméno, adresa nebo IČO. Při ověření plátce DPH
        se finanční správě předává DIČ. Při načtení kurzu dostává ČNB datum kurzu.
      </p>
      <h2 id="cookies">Údaje v prohlížeči</h2>
      <p>
        Prohlížeč uchovává nastavení a soubory aplikace. Při přihlášení používá cookies pro relaci
        účtu.
      </p>
      {import.meta.env.VITE_UMAMI_WEBSITE_ID && (
        <button className="button" onClick={() => window.dispatchEvent(new Event('dock:privacy'))}>
          Nastavení soukromí
        </button>
      )}
    </>
  );
}

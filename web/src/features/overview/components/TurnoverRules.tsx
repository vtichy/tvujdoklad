/** What the turnover watch counts and how registration works; closed until asked for. */
export function TurnoverRules() {
  return (
    <details className="disclosure vat-turnover-details">
      <summary>Co výpočet zahrnuje a jak funguje registrace</summary>
      <div>
        <p>
          <strong>Počítají se i příjmy z jiných „paragrafů“</strong>
          <br />
          Obrat pro DPH není jen podnikání podle § 7. Zahrnovat může také nájem nemovitostí podle §
          9 a další ekonomické činnosti téže osoby, i mimo tuto aplikaci. Rozhoduje povaha plnění
          podle zákona o DPH, nikoli paragraf daně z příjmů. Mzda ze zaměstnání se nezapočítává.
        </p>
        <p>
          Sčítají se vydané doklady v Kč ve standardním režimu bez DPH, včetně neuhrazených.
          Koncepty, přijaté doklady a budoucí data se vynechávají. Dobropisy snižují součet k datu
          opravy; již zaznamenané překročení zůstává upozorněním k ověření.
        </p>
        <p>
          U neplátce se používá datum vystavení, u dokladů plátce DUZP. Pro zákonný obrat je
          rozhodující uskutečnění plnění, nikoli úhrada ani samotné vystavení faktury. Ověřte
          zejména zálohy, místo plnění v tuzemsku a prodej dlouhodobého majetku, který obvykle do
          obratu nevstupuje.
        </p>
        <p>
          Oba limity se od roku 2025 sledují od ledna do prosince. Po překročení prvního limitu lze
          ve včasné přihlášce zvolit plátcovství už od následujícího dne. Přihlášku je nutné podat
          do 10 pracovních dnů od překročení každého limitu.
        </p>
        <p>
          Nájem a vybraná další osvobozená plnění se zahrnují, pokud nejde o doplňkovou činnost
          uskutečňovanou příležitostně. Při výhradně osvobozených plněních bez nároku na odpočet
          platí zvláštní pravidla § 6 odst. 3. Přeshraniční činnosti mohou založit jiné povinnosti,
          například identifikovanou osobu, i pod limity.
        </p>
        <p>
          Jde o orientační hlídání pro osobu se sídlem v ČR, nikoli potvrzení daňového statusu.
          Chybějící plnění a jejich zařazení ověřte s účetní.
        </p>
        <a
          href="https://financnisprava.gov.cz/assets/cs/prilohy/d-seznam-dani/11977_25_Informace_ke_zmenam_v_platcovstv2025.pdf"
          target="_blank"
          rel="noreferrer"
        >
          Pravidla registrace · Finanční správa
        </a>
        <a
          href="https://portal.gov.cz/informace/registrace-k-dph-INF-204"
          target="_blank"
          rel="noreferrer"
        >
          Podmínky a výjimky · Portál veřejné správy
        </a>
      </div>
    </details>
  );
}

export function Privacy() {
  return (
    <>
      <h2 id="ucet">Účet a provoz webu</h2>
      <p>
        Provozovatel uvedený níže je správcem údajů k vašemu účtu. Patří mezi ně e-mail, zabezpečené
        přihlašovací údaje, záznamy o přijetí podmínek, přihlášení, objednávkách, platbách a počtu
        AI importů i komunikace s podporou. Zpracovává je, aby mohl plnit smlouvu o službě, a
        záznamy o platbách také kvůli zákonným účetním a daňovým povinnostem. IP adresu a technické
        údaje připojení zpracovává server a poskytovatelé hostingu a připojení krátkodobě kvůli
        ochraně služby před zneužitím; jde o oprávněný zájem provozovatele.
      </p>
      <h2 id="sifrovani">Evidence a AI import</h2>
      <p>
        Evidence i přílohy se šifrují ve vašem zařízení a bez použití cloudu zůstávají u vás. Pokud
        cloud využíváte, ukládají se zašifrované na server provozovatele v ČR a do jeho záloh.
        Provozovatel vidí, ke kterému účtu data patří, jejich velikost a časy změn, ale klíč k
        jejich otevření nedostává. Šifrování neochrání odemčenou evidenci na napadeném zařízení ani
        před škodlivou aktualizací aplikace. Zabezpečení zatím neprošlo nezávislým auditem.
      </p>
      <p id="ai-import">
        Při AI importu se po vašem potvrzení odešlou vybrané fotografie a obrázky stran vybraných
        PDF v čitelné podobě na server provozovatele a společnosti Scaleway, která je zpracuje v
        datovém centru v Paříži. Ostatní doklady ani klíč k evidenci se neposílají. Obsah dokladu se
        na serveru neukládá, originál i načtené údaje se uloží do vaší šifrované evidence. Výsledek
        vždy porovnejte s originálem.
      </p>
      <p>
        Scaleway podle svých pravidel obsah požadavků neukládá. Výjimkou je vyšetřování chyby služby
        nebo jejího zneužití, kdy může požadavek uchovat nejdéle dva týdny. Podrobnosti uvádějí{' '}
        <a href="https://www.scaleway.com/en/docs/generative-apis/security/data-privacy/">
          pravidla ochrany dat služby Scaleway Generative APIs
        </a>
        .
      </p>
      <h2 id="prijemci">Komu dalšímu se údaje předávají</h2>
      <ul>
        <li>Mollie B.V., Nizozemsko: údaje potřebné pro platby.</li>
        <li>
          Scaleway SAS, Francie: e-mailová adresa a obsah ověřovacích a bezpečnostních e-mailů; při
          AI importu také vybrané doklady; druhá kopie zašifrovaných záloh.
        </li>
        <li>
          Hetzner Online GmbH, Německo: vstupní server, přes který prochází připojení ke službě, a
          denní zálohy databáze služby s údaji účtů a šifrovanými evidencemi, před odesláním
          zašifrované provozovatelem.
        </li>
        <li>ARES: název, jméno, adresa nebo IČO, které zadáte do hledání v ARES.</li>
        <li>
          Finanční správa ČR: DIČ podnikatele vybraného v ARES, aby se zjistilo, zda je plátcem DPH
          a jaké bankovní účty zveřejnil. Dotaz prochází serverem provozovatele, který ho neukládá.
        </li>
        <li>ČNB: datum požadovaného kurzu, nikoli částky ani doklady.</li>
        <li>
          Google Ireland Limited (YouTube): když na veřejných stránkách spustíte video, načte se
          přehrávač YouTube a Google zpracovává údaje o vašem připojení a prohlížeči podle svých
          pravidel. Do spuštění se z YouTube nic nenačítá.
        </li>
      </ul>
      <h2 id="cookies">Prohlížeč a měření návštěvnosti</h2>
      <p>
        Pro přihlášení se používají cookies s platností sedm dní. Když při přihlášení zvolíte Zůstat
        přihlášeni na tomto zařízení, zůstanou cookies v prohlížeči nejdéle rok a přihlášení platí
        30&nbsp;dní od posledního použití. Prohlížeč si také ukládá nastavení a soubory aplikace.
        Místní evidenci ukládá zašifrovanou spolu s klíčem, kterým ji otevírá bez hesla. Cloudová
        evidence se ukládá na serveru; doklady jsou při práci pouze dočasně v paměti prohlížeče,
        stejně jako klíč k nim. Pokud zůstanete přihlášeni, uloží se klíč i v zařízení. Po
        odhlášení, konci přihlášení nebo změně hesla už evidenci neotevře. Heslo ani obnovovací klíč
        se neukládají. Přístup k profilu prohlížeče může zpřístupnit místní evidenci a také cloudové
        doklady, pokud jste zůstali přihlášeni. Napadení aplikace může zpřístupnit i právě otevřené
        doklady. Heslo a obnovovací klíč chrání přenosný archiv a cloud.
      </p>
      <p>
        S vaším souhlasem měří návštěvnost veřejných stránek nástroj Umami na serveru provozovatele.
        Práce v aplikaci se nesleduje a do měření se neposílají údaje účtu ani doklady. Měření
        můžete odmítnout bez omezení aplikace. Vaše volba se uchovává nejvýše 180 dní a můžete ji
        kdykoli změnit.
      </p>
      <button className="button" onClick={() => window.dispatchEvent(new Event('dock:privacy'))}>
        Nastavení soukromí
      </button>
      <h2 id="prava">Uchování, odstranění a vaše práva</h2>
      <p>
        Údaje účtu se uchovávají po dobu jeho trvání. Pokud chcete účet ukončit a odstranit evidenci
        ze serveru, napište na kontakt níže; provozovatel je odstraní do 30 dnů a ze záloh zmizí,
        jakmile je přepíšou novější. Záznamy o platbách se uchovávají 10 let podle daňových
        předpisů.
      </p>
      <p>
        Kopie ve svých zařízeních a stažené soubory spravujete sami. Smazáním dat prohlížeče
        odstraníte místní evidenci, ale evidence v cloudovém účtu zůstane na serveru. Než data
        smažete, <a href="/docs#zalohy">stáhněte zálohu</a>.
      </p>
      <p>
        Na kontaktu níže můžete uplatnit svá práva na přístup k údajům, jejich opravu, výmaz,
        omezení zpracování nebo přenositelnost. V případech stanovených zákonem můžete proti
        zpracování také vznést námitku. Stížnost můžete podat{' '}
        <a href="https://uoou.gov.cz/">Úřadu pro ochranu osobních údajů</a>.
      </p>
      <h2 id="zpracovani-evidence">Podmínky zpracování evidence</h2>
      <p>
        Tato část je součástí smlouvy o cloudu. Obsah evidence určujete vy a jako správce odpovídáte
        za oprávněnost vložení údajů svých zákazníků, dodavatelů a jejich zástupců. Provozovatel je
        zpracovatelem těchto identifikačních, kontaktních a platebních údajů. Po dobu služby podle
        vašich doložených pokynů ukládá, přenáší a odstraňuje šifrovanou evidenci a na váš pokyn
        provádí AI import. Údaje nepoužívá pro vlastní účely.
      </p>
      <p>
        Provozovatel zajistí mlčenlivost osob s přístupem k údajům, omezení přístupu, šifrovaný
        přenos a zabezpečení podle článku 32 GDPR. Pomůže vám s vyřizováním žádostí týkajících se
        osobních údajů, posouzením rizik i řešením úniku dat a o zjištěném porušení zabezpečení vás
        informuje bez zbytečného odkladu. Dodržování těchto povinností na požádání doloží a umožní
        přiměřený audit. Pokud bude váš pokyn v rozporu s právními předpisy, upozorní vás na to.
      </p>
      <p>
        Pro AI import a zálohy povolujete zapojení společnosti Scaleway a pro připojení a zálohy
        společnosti Hetzner Online za zde popsaných podmínek. Údaje se zpracovávají pouze v EU. Před
        zapojením dalších zpracovatelů evidence vás provozovatel informuje a umožní vám vznést
        námitku. Další zpracovatelé budou mít stejné povinnosti při ochraně údajů. Po ukončení
        služby podle vašeho pokynu data vrátí nebo vymaže včetně kopií, pokud zákon nevyžaduje
        uchování.
      </p>
    </>
  );
}

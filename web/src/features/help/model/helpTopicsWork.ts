import { aiRecipient } from '../../../shared/lib/aiRecipient';
import type { HelpInstallation, HelpTopic } from './helpTopics';

function aiImportNote({ aiAvailable, aiProvider, aiMonthlyLimit }: HelpInstallation): string {
  if (aiAvailable === false)
    return 'AI import zde nyní není dostupný, doklady proto zadávejte ručně.';
  if (aiAvailable === null)
    return 'Kde je dostupný AI import, načtete doklad z PDF nebo fotografie. Vybrané soubory se přitom odešlou na server a službě, která z nich rozpozná údaje. Načtené údaje vždy porovnejte s originálem.';
  return `Pro načtení PDF nebo fotografie zvolte Importovat doklad a vyberte soubory, nebo je přetáhněte na stránku s doklady. Každý doklad vyberte jako samostatný soubor. Tlačítkem Odeslat a importovat potvrdíte jejich odeslání na server a ${aiRecipient(aiProvider)}. PDF může mít nejvýše 12 stran. Načtené údaje se uloží do evidence, kde je porovnejte s originálem. Měsíčně máte ${aiMonthlyLimit} pokusů, počítá se i neúspěšné zpracování.`;
}

/** Topics about everyday work: documents, VAT and income tax. */
export const workTopics = (installation: HelpInstallation): HelpTopic[] => [
  {
    id: 'prvni-faktura',
    title: 'Vystavit první fakturu',
    summary: 'Od otevření aplikace po PDF s platebním QR kódem.',
    description:
      'Postup, jak v aplikaci Tvůj Doklad doplnit údaje z ARES a registru plátců DPH, vystavit první fakturu s QR kódem, stáhnout PDF a zapsat úhradu.',
    screens: ['overview', 'issued', 'payments', 'contacts', 'profile', 'issuer'],
    steps: [
      'Otevřete aplikaci. Evidence vznikne automaticky v prohlížeči, bez hesla a registrace.',
      'Na Přehledu se najděte v rejstříku ARES podle jména, adresy nebo IČO a vyberte se ze seznamu. Zkontrolujte jméno a adresu. Pokud jste plátce DPH, doplní se DIČ a bankovní účet zveřejněný v registru plátců DPH; zkontrolujte, zda podáváte přiznání měsíčně, nebo čtvrtletně. Jako neplátce doplňte bankovní účet ručně. Potvrďte, že jsou údaje vaše, a zvolte Uložit údaje.',
      'Zvolte Vystavit první fakturu. Další faktury založíte tlačítkem Nová faktura v menu. Do pole Odběratel napište název firmy, jméno nebo IČO a vyberte odběratele z vašich kontaktů nebo z rejstříku ARES. Pokud v ARES není, zvolte Vyplnit ručně. Nový odběratel se uloží do Kontaktů spolu s fakturou. Pak vyplňte položky.',
      'Fakturu uložte a zvolte Stáhnout PDF. Až odběratel zaplatí, zapište úhradu. Zaznamenat můžete i částečné zaplacení.',
    ],
    notes: [
      'Dokud Profil obsahuje testovací údaje, je stažené PDF označené jako testovací doklad.',
    ],
    details: [
      {
        title: 'Oprava vystavené faktury',
        paragraphs: [
          'Chybu v částce nebo v dani na vystavené faktuře opravíte dobropisem. Na faktuře zvolte Vytvořit dobropis, vyplňte důvod a datum opravy a ponechte jen vracené položky se zápornou částkou. Dobropis uvádí číslo dokladu, který opravuje.',
        ],
      },
      {
        title: 'Údaje a vzhled faktury',
        paragraphs: [
          'Pod IČO a DIČ se tiskne údaj o zápisu v rejstříku, například „Fyzická osoba zapsaná v živnostenském rejstříku.“ Živnostníkům nalezeným v ARES se doplní při úvodním nastavení. Změníte ho v Profilu v poli Údaj o zápisu v rejstříku.',
          'Vydaná faktura i přijatý doklad si pamatují údaje kontaktu z prvního uložení, faktura také vaše údaje z Profilu. Pozdější změna kontaktu nebo Profilu platí pro další doklady. Na už uloženém dokladu ji převezmete volbou Použít aktuální údaje kontaktu nebo Použít aktuální údaje z Profilu a uložením.',
          'Vzhled PDF vydaných faktur a dobropisů vyberete v Profilu v části Vzhled faktur.',
        ],
      },
      {
        title: 'Anglická faktura a služba pro firmu v zahraničí',
        paragraphs: [
          'V poli Jazyk PDF můžete u faktury zvolit angličtinu. Popisky a výchozí údaj o zápisu v živnostenském rejstříku se vytisknou anglicky. Názvy položek a vlastní text údaje o zápisu zůstanou tak, jak je napíšete.',
          'Když jako plátce DPH fakturujete službu podnikateli v jiné zemi EU, zvolte v poli Režim DPH možnost Služba do EU, daň odvede zákazník. Faktura je bez DPH a odběratel na ní musí mít platné DIČ své země. Měnu vyberete z korun, eur, zlotých a amerických dolarů. Faktura vstoupí do řádku 21 přiznání k DPH a do souhrnného hlášení.',
          'Službu pro firmu mimo EU, například v USA, fakturujte v režimu Služba pro firmu mimo EU. Faktura je bez DPH, měna se nastaví na americké dolary a odběratel musí mít vyplněnou zemi mimo EU. Částka se přepočítá kurzem ČNB ke dni plnění a vstoupí do řádku 26 přiznání k DPH, do kontrolního ani souhrnného hlášení nepatří. Datem plnění je den poskytnutí služby, nebo den vystavení faktury, pokud ji vystavíte dřív. Uschovejte si doklad, že je odběratel podnikatel, například jeho daňové číslo nebo výpis z rejstříku.',
          'Režim nepoužívejte pro zboží, soukromé osoby a služby se zvláštními pravidly, například u nemovitosti, vstupné, stravování nebo krátkodobý pronájem vozidla.',
        ],
      },
      {
        title: 'Hlídání obratu pro DPH',
        paragraphs: [
          'Neplátcům ukazuje Přehled orientační obrat vůči limitům pro registraci k DPH. Započítejte také plnění mimo aplikaci, například nájem. Podrobnosti a registrační lhůty najdete přímo v panelu.',
        ],
      },
    ],
  },
  {
    id: 'prijate-doklady',
    title: 'Zapsat přijaté doklady',
    summary: 'Přijaté faktury a účtenky s přiloženým originálem, pro plátce DPH.',
    description:
      'Jak v aplikaci Tvůj Doklad zapsat přijaté faktury a účtenky, přiložit PDF nebo fotku originálu, použít AI import a zadat doklady v cizí měně s kurzem ČNB.',
    screens: ['received', 'receipts'],
    steps: [
      'V menu otevřete Přijaté faktury nebo Účtenky. Tyto části se zobrazují jen plátcům DPH.',
      'Přidejte doklad a vyplňte dodavatele, data, částky a sazby DPH.',
      'Přiložte originál jako PDF nebo fotografii a doklad uložte.',
    ],
    notes: [
      aiImportNote(installation),
      'Doklad ve formátu ISDOC nebo PDF s vloženým ISDOC načtete tlačítkem Importovat doklad nebo přetažením na stránku s doklady i bez předplatného. Zpracuje se v prohlížeči a nikam se neodesílá.',
    ],
    details: [
      {
        title: 'Nákup bez DPH',
        paragraphs: [
          'Nákup od neplátce nebo osvobozené plnění, například pojištění, zapište jako běžný doklad se sazbou 0 %. Do přiznání k DPH ani do kontrolního hlášení takové položky nevstoupí.',
          'Doklad v tuzemském přenesení daňové povinnosti, typicky stavební práce od českého plátce, takto nezapisujte. Daň z něj přiznáváte vy, aplikace tento režim neumí a v přiznání by chyběla.',
        ],
      },
      {
        title: 'Doklady ze zahraničí a samovyměření',
        paragraphs: [
          'U služby nebo zboží od dodavatele z jiné země EU a u služby od dodavatele mimo EU zvolte v poli Režim DPH samovyměření. Doklad je bez DPH a daň si vyměříte sami sazbou, kterou má stejné plnění v Česku. Skoro vždy je to 21 %; 12 % platí například pro potraviny.',
          'Poměrný odpočet u těchto dokladů snižuje jen odpočet. Daň se do přiznání uvede celá.',
        ],
      },
      {
        title: 'Doklady v cizí měně',
        paragraphs: [
          'Přijaté doklady lze vést v korunách, eurech, zlotých a amerických dolarech. U dokladů se samovyměřením v cizí měně se doplní kurz ČNB ke dni plnění, u zboží z EU ke dni vystavení dokladu, nejpozději k 15. dni následujícího měsíce. Kurz můžete změnit ručně. Faktury vystavujete v korunách, jinou měnu lze zvolit jen u služby pro firmu v zahraničí. Přehled sčítá jen doklady v korunách.',
        ],
      },
    ],
    link: { href: '/privacy#ai-import', label: 'Zpracování dat při AI importu' },
  },
  {
    id: 'dph',
    title: 'Připravit přiznání k DPH a kontrolní hlášení',
    summary: 'Výpočet za měsíc nebo čtvrtletí a soubory k nahrání do EPO.',
    description:
      'Jak spočítat měsíční nebo čtvrtletní přiznání k DPH a kontrolní hlášení, zkontrolovat doklady a stáhnout soubory XML k nahrání na portál EPO.',
    screens: ['vat', 'received', 'receipts'],
    steps: [
      'V části DPH a KH vyberte období. Výpočet se spustí sám, znovu ho spustíte tlačítkem Vypočítat DPH a KH.',
      'Zkontrolujte doklady a opravte hlášené chyby.',
      'Zvolte Stáhnout přiznání k DPH a Stáhnout kontrolní hlášení. Pokud jste v období fakturovali službu do jiné země EU, zvolte také Stáhnout souhrnné hlášení.',
      'Stažené soubory načtěte do elektronických podání finanční správy (EPO), zkontrolujte je tam a podejte.',
    ],
    notes: [
      'Stažené soubory podáváte sami. Kopie každého staženého souboru zůstane v Historii změn.',
    ],
    details: [
      {
        title: 'Odpočet a jeho lhůta',
        paragraphs: [
          'Odpočet se zařadí do období podle data přijetí dokladu, nejdříve však podle data plnění. U dokladu s datem plnění od roku 2025 musíte přiznání s odpočtem podat do konce druhého následujícího roku; u plnění, ze kterých daň přiznáváte sami, tato lhůta neplatí. Doklad s plněním v roce 2025 tak naposledy uplatníte v přiznání za listopad nebo za 3. čtvrtletí 2027. Po lhůtě aplikace výpočet zastaví, dokud u dokladu nenastavíte poměrný odpočet 0 %.',
          'Poměrný odpočet říká, kolik procent nákupu používáte pro podnikání. Například domácí internet, který slouží i rodině: při polovičním pracovním využití zadejte 50 a z DPH 100 Kč si odečtete 50 Kč. Nákup jen pro podnikání nechte na 100, nákup bez nároku na odpočet dejte na 0. U dokladů se samovyměřením procento snižuje jen odpočet, daň se přizná celá.',
          'Používáte-li auto i soukromě, nastavte v Profilu Odpočet DPH u dokladů k vozidlu, například 80. AI import pak toto procento doplní u rozpoznaných dokladů za palivo, servis nebo parkování a upozorní na to. U ručně zadaných dokladů a dokladů ISDOC nastavte poměrný odpočet sami.',
          'Jiný případ je, když část vašeho podnikání je od DPH osvobozená, například vedle běžných služeb zprostředkováváte pojištění. U výdajů společných pro obě činnosti (kancelář, účetní) se odpočet krátí ročním koeficientem a to tato aplikace neumí.',
        ],
      },
      {
        title: 'Souhrnné hlášení',
        paragraphs: [
          'Souhrnné hlášení se nabídne, když máte v období fakturu za službu do jiné země EU. Částka v cizí měně se přepočítá kurzem ČNB ke dni plnění, který můžete změnit ručně. Částka za každého odběratele se zaokrouhluje na celé koruny nahoru, proto se součet může od řádku 21 přiznání mírně lišit.',
        ],
      },
      {
        title: 'Dobropisy v kontrolním hlášení',
        paragraphs: [
          'O zařazení dobropisu rozhoduje absolutní hodnota opravy. Dobropis do 10 000 Kč včetně DPH se vykazuje souhrnně, i když opravuje doklad nad tuto částku.',
        ],
      },
    ],
    link: { href: '/docs#danovy-rozsah', label: 'Co výpočet DPH pokrývá' },
  },
  {
    id: 'dan-z-prijmu',
    title: 'Připravit daň z příjmů',
    summary: 'Průvodce výpočtem za rok 2026 s výdajovým paušálem, i pro neplátce DPH.',
    description:
      'Průvodce výpočtem daně z příjmů fyzických osob za rok 2026 s výdajovým paušálem, slevou na poplatníka, odpočty a volbou činnosti CZ-NACE v Tvůj Doklad.',
    screens: ['incomeTax'],
    steps: [
      'Zkontrolujte příjmy z úhrad a doplňte další příjmy a odpočty. Vlastní částka v poli Celkové příjmy z podnikání nahradí součet z evidence. Každý druh ostatních příjmů zadejte jednou jako roční součet příjmů a výdajů.',
      'Zkontrolujte výsledek a vyberte hlavní činnost podle názvu nebo kódu CZ-NACE. Osobní údaje a finanční úřad upravíte v Profilu.',
      'Zvolte Uložit rozpracované. Přiznání dokončete a podejte v MOJE daně.',
    ],
    notes: [
      'Export přiznání bude dostupný až po ověření ve formuláři MOJE daně pro rok 2026. Rozpracované údaje zůstávají v šifrované evidenci a Historii změn.',
    ],
    details: [
      {
        title: 'Co průvodce podporuje',
        paragraphs: [
          'Tuzemské příjmy českých daňových rezidentů: podnikání s jedinou sazbou výdajového paušálu, zaměstnání, kapitálový majetek, nájem a ostatní příjmy podle dostupných polí. Zahrnuje základní slevu na poplatníka a uvedené odpočty.',
        ],
      },
      {
        title: 'Co výpočet daně z příjmů nezahrnuje',
        paragraphs: [
          'Děti, další slevy, vyplacené daňové bonusy, zahraniční zdanění, zahrnutí srážkově zdaněných příjmů, dřívější ztráty, více sazeb paušálu, skutečné výdaje podnikání, účetnictví, spolupracující osoby, paušální daň ani hazardní hry.',
          'Nepokrývá ani kombinaci starých a nových bytových potřeb, změnu způsobu výdajů a další úpravy základu daně. Chybějící údaje, dokladové přílohy a žádost o vrácení přeplatku doplňte v MOJE daně. Pojistné aplikace nepočítá.',
        ],
      },
    ],
  },
  {
    id: 'prehledy-osvc',
    title: 'Podklady pro přehledy OSVČ',
    summary: 'Částky pro OSSZ a zdravotní pojišťovnu ze stejného výpočtu jako přiznání.',
    description:
      'Kde v aplikaci Tvůj Doklad najdete daňový základ a podklady pro přehledy OSVČ pro ČSSZ a zdravotní pojišťovnu a jak si je zkopírovat nebo stáhnout.',
    screens: ['incomeTax'],
    steps: [
      'V průvodci daní z příjmů přejděte na krok Kontrola a stažení a potvrďte kontrolu údajů. Potvrzení se vyžaduje při každém otevření přiznání znovu.',
      'V části Podklady pro OSSZ a zdravotní pojišťovnu zvolte Kopírovat daňový základ nebo Stáhnout podklady.',
      'Pomocí odkazů přejděte na web ČSSZ a své pojišťovny. Tam doplníte zbývající údaje, zjistíte pojistné a přehledy podáte.',
    ],
    notes: [
      'Stažený text slouží pro vaši potřebu, není to formulář k podání. Aplikace institucím žádné údaje neposílá.',
    ],
    details: [],
  },
];

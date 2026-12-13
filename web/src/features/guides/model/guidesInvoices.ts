import type { Guide } from './guides';

const civilCode = { label: 'Občanský zákoník, § 435', href: 'https://e-sbirka.gov.cz/sb/2012/89' };
const vatAct = {
  label: 'Zákon o dani z přidané hodnoty, § 26 až 35',
  href: 'https://e-sbirka.gov.cz/sb/2004/235',
};

export const invoiceGuides: Guide[] = [
  {
    slug: 'faktura-online-zdarma',
    title: 'Faktura online zdarma a bez registrace',
    description:
      'Jak vystavit fakturu online zdarma: bez registrace, bez omezení počtu faktur a odběratelů, s PDF a QR kódem pro platbu.',
    lead: 'V aplikaci Tvůj Doklad vystavíte fakturu v prohlížeči během několika minut. Nepotřebujete účet a počet faktur ani odběratelů není omezený. Evidence zůstává zašifrovaná ve vašem zařízení.',
    sections: [
      {
        heading: 'Jak fakturu vystavit',
        link: { label: 'Vystavit fakturu v aplikaci', href: '/app' },
        paragraphs: [],
        steps: [
          'Otevřete aplikaci. Evidence vznikne v prohlížeči sama, bez hesla a registrace.',
          'Na Přehledu se najděte v rejstříku ARES podle jména nebo IČO. Jméno, adresa a údaj o zápisu v rejstříku se doplní. Plátcům DPH se doplní také DIČ a zveřejněný bankovní účet. Zkontrolujte údaje, případně doplňte číslo účtu. Potvrďte, že údaje patří vám, a zvolte Uložit údaje.',
          'Zvolte Vystavit první fakturu, vyberte odběratele (i jeho najdete v ARES) a vyplňte položky.',
          'Fakturu uložte a zvolte Stáhnout PDF. PDF obsahuje QR kód pro platbu.',
        ],
      },
      {
        heading: 'Co je zdarma',
        paragraphs: [
          'Zdarma jsou faktury, dobropisy a úhrady bez omezení počtu, pro plátce DPH také přijaté doklady, přiznání k DPH a kontrolní hlášení, a průvodce daní z příjmů.',
          'Placený je jen cloud: přístup ke stejným dokladům z více zařízení a automatické ukládání na server.',
        ],
      },
      {
        heading: 'Kde jsou vaše data',
        link: { label: 'Jak stáhnout a obnovit zálohu', href: '/docs/zalohy' },
        paragraphs: [
          'Bez účtu je evidence uložená jen ve vašem prohlížeči. Zálohu si proto pravidelně stahujte: jde o jeden šifrovaný soubor, který uložíte například na externí disk. Když v prohlížeči smažete data webu, zůstane vám jen to, co je v poslední stažené záloze.',
        ],
      },
    ],
    questions: [
      {
        question: 'Mohu aplikaci používat jako neplátce DPH?',
        answer:
          'Ano. Neplátce v aplikaci vidí faktury, úhrady a daň z příjmů. Přijaté doklady a výkazy k DPH se zobrazují jen plátcům.',
      },
    ],
    sources: [],
  },
  {
    slug: 'fakturacni-program-zdarma-pro-osvc',
    title: 'Fakturační program zdarma pro OSVČ: co hlídat při výběru',
    description:
      'Na co se zaměřit při výběru bezplatného fakturačního programu pro živnostníky: limity odběratelů, registrace, export DPH do EPO a vlastnictví dat.',
    lead: 'Bezplatné tarify fakturačních služeb se výrazně liší. Někde narazíte po několika odběratelích na placený tarif, jinde chybí podpora DPH nebo si doklady snadno neodnesete jinam.',
    sections: [
      {
        heading: 'Limity bezplatné verze',
        paragraphs: [
          'Řada služeb nabízí tarif zdarma jen pro omezený počet odběratelů nebo faktur za měsíc. Jakmile přibudou zákazníci, musíte přejít na předplatné. Pokud fakturujete pravidelně, zkontrolujte předem, zda bezplatná verze neomezuje počet kontaktů, faktur ani stažení PDF.',
          'V aplikaci Tvůj Doklad není počet faktur, dobropisů, úhrad ani odběratelů omezený. Placený je pouze volitelný cloud pro přístup ze dvou a více zařízení.',
        ],
      },
      {
        heading: 'Plátci DPH a exporty pro finanční úřad',
        paragraphs: [
          'Neplátci DPH obvykle vystačí s vystavením faktury, doplněním údajů z ARES, QR kódem pro platbu a evidencí úhrad. Plátci DPH navíc potřebují evidovat přijaté doklady a připravovat přiznání k DPH a kontrolní hlášení.',
          'Zkontrolujte, zda nástroj exportuje oba výkazy ve formátu XML pro portál EPO a hlídá rozdělení dokladů podle částky a sazeb. V aplikaci Tvůj Doklad jsou tyto funkce součástí bezplatné verze.',
        ],
      },
      {
        heading: 'Kde jsou vaše data a jak zálohovat',
        paragraphs: [
          'Zjistěte, zda si můžete kdykoli stáhnout kompletní zálohu evidence včetně příloh a co se stane, když službu přestanete platit.',
          'Tvůj Doklad ukládá evidenci zašifrovaně přímo v prohlížeči bez registrace. Kdykoli si stáhnete jeden šifrovaný archiv se všemi doklady, přílohami a historií. Zdrojový kód je veřejný pod licencí AGPL-3.0-or-later.',
        ],
      },
      {
        heading: 'Kdy zvolit jiný nástroj',
        link: { label: 'Které daňové situace pokrývá Tvůj Doklad', href: '/docs/danovy-rozsah' },
        paragraphs: [
          'Žádný jednoduchý program pro OSVČ nepokrývá všechny účetní situace. Tvůj Doklad se nehodí pro podvojné účetnictví, mzdy, zálohové faktury, tuzemské faktury v cizí měně, tuzemské přenesení daňové povinnosti ani režim OSS.',
        ],
      },
    ],
    questions: [],
    sources: [],
  },
  {
    slug: 'vzor-faktury',
    title: 'Vzor faktury pro plátce i neplátce DPH',
    description:
      'Stáhněte si zdarma šablonu faktury pro plátce nebo neplátce DPH ve Wordu či vyplnitelném PDF. Zjistěte, jak ji vyplnit a co ověřit před odesláním.',
    lead: 'Šablonu vyberte podle toho, zda jste plátcem DPH vy jako dodavatel. Obě varianty jsou pro živnostníky, kteří fakturují firmě v Česku v korunách po dodání bez předchozí zálohy.',
    sections: [
      {
        heading: 'Jak šablonu vyplnit',
        paragraphs: [
          'Varianta pro plátce počítá s běžným zdanitelným plněním v jedné sazbě. Nehodí se pro osvobozená plnění ani přenesení daňové povinnosti.',
        ],
        steps: [
          'Přidělte faktuře jedinečné číslo. Vyplňte jméno nebo název, sídlo a IČO dodavatele i odběratele.',
          'Zkontrolujte předvyplněný údaj o zápisu v živnostenském rejstříku. Pokud jste zapsaní v obchodním rejstříku, uveďte místo něj rejstříkový soud, oddíl a vložku. U jiné evidence doplňte zápis podle svého výpisu.',
          'Doplňte datum vystavení, datum dodání nebo plnění a splatnost. Uveďte účet a variabilní symbol.',
          'U každé položky popište dodané zboží nebo službu, množství a jednotkovou cenu. Sečtěte částky za jednotlivé položky.',
          'Jako plátce doplňte svoje DIČ a DIČ odběratele, pokud mu bylo přiděleno. Uveďte jednotkové ceny bez DPH, případnou slevu nezahrnutou v ceně, základ daně, sazbu a výši DPH v korunách.',
        ],
        link: { label: 'Co musí obsahovat faktura', href: '/navody/nalezitosti-faktury' },
      },
      {
        heading: 'Kontrola před odesláním',
        paragraphs: [
          'Ověřte číslo účtu, variabilní symbol a celkovou částku k úhradě. Ve Wordu se ujistěte, že jste nahradili všechny údaje v hranatých závorkách. V PDF uložte vyplněnou kopii a znovu ji otevřete. Zkontrolujte, že jsou vidět všechny údaje.',
          'Pokud do Wordu vkládáte QR kód, vytvořte ho až po kontrole částky. Po každé změně platebních údajů vložte nový obrázek.',
        ],
        link: { label: 'Vytvořit QR kód k platbě', href: '/navody/qr-platba-na-fakture#generator' },
      },
    ],
    questions: [
      {
        question: 'Jak přidám další položky?',
        answer:
          'Ve Wordu klikněte do poslední buňky tabulky s položkami a stiskněte Tab. Přibude nový řádek. Ve vyplnitelném PDF se počet řádků změnit nedá.',
      },
      {
        question: 'Mohu nechat částky spočítat automaticky?',
        answer:
          'Ano, pokud fakturu vystavíte v aplikaci Tvůj Doklad. Po zadání položek aplikace spočítá celkovou částku a připraví PDF s QR kódem.',
      },
    ],
    sources: [civilCode, vatAct],
  },
  {
    slug: 'nalezitosti-faktury',
    title: 'Náležitosti faktury: co musí obsahovat',
    description:
      'Povinné údaje na faktuře plátce a neplátce DPH, zjednodušený daňový doklad do 10 000 Kč, lhůta pro vystavení a doba uchování.',
    lead: 'Neplátce DPH uvádí na faktuře své jméno, sídlo, IČO a údaj o zápisu v rejstříku. Plátce DPH k tomu přidává údaje daňového dokladu: DIČ obou stran, datum plnění, základ daně, sazbu a výši daně.',
    sections: [
      {
        heading: 'Faktura neplátce DPH',
        paragraphs: ['Podnikatel musí na každé faktuře uvést údaje podle občanského zákoníku:'],
        items: [
          'jméno a sídlo',
          'IČO, pokud mu bylo přiděleno',
          'údaj o zápisu v obchodním nebo jiném rejstříku, u živnostníka například „Fyzická osoba zapsaná v živnostenském rejstříku“',
        ],
      },
      {
        heading: 'Co na faktuře v praxi nechybí',
        paragraphs: [
          'Aby odběratel věděl, co a jak má zaplatit, a aby faktura obstála jako doklad v jeho evidenci, uvádí se také:',
        ],
        items: [
          'označení odběratele',
          'číslo faktury',
          'datum vystavení a datum splatnosti',
          'popis toho, co fakturujete, a cena',
          'bankovní účet a variabilní symbol',
        ],
      },
      {
        heading: 'Daňový doklad plátce DPH',
        paragraphs: ['Zákon o DPH vyžaduje na běžném daňovém dokladu:'],
        items: [
          'označení a DIČ dodavatele',
          'označení odběratele a jeho DIČ, pokud mu bylo přiděleno',
          'evidenční číslo dokladu',
          'rozsah a předmět plnění',
          'den vystavení',
          'den uskutečnění plnění nebo přijetí platby, pokud se liší od dne vystavení',
          'jednotkovou cenu bez daně a případnou slevu, pokud ji už cena nezahrnuje',
          'základ daně, sazbu daně a výši daně v korunách',
        ],
      },
      {
        heading: 'Zjednodušený doklad, lhůty a uchování',
        paragraphs: [
          'Je-li celková částka včetně DPH nejvýše 10 000 Kč, může plátce vystavit zjednodušený daňový doklad. Nelze ho použít například u plnění, ze kterého přiznává daň odběratel, nebo u dodání zboží do jiného členského státu. Zjednodušený doklad nemusí obsahovat údaje o odběrateli, jednotkovou cenu, základ daně ani výši daně; uvádí se na něm částka celkem a sazba.',
          'Daňový doklad plátce vystavuje do 15 dnů ode dne uskutečnění plnění, nebo ode dne přijetí platby, pokud ji dostal dříve. Plátce uchovává daňové doklady 10 let od konce zdaňovacího období, ve kterém se plnění uskutečnilo.',
        ],
      },
      {
        heading: 'Kontrola údajů před vystavením',
        paragraphs: [
          'V Profilu zkontrolujte údaj o zápisu v rejstříku a bankovní účet. U odběratele vyhledaného podle IČO v ARES ověřte název a sídlo.',
        ],
        link: {
          label: 'Jak doplnit údaje do faktury v aplikaci Tvůj Doklad',
          href: '/docs/prvni-faktura',
        },
      },
    ],
    questions: [
      {
        question: 'Musí neplátce na faktuře uvádět „Nejsem plátce DPH“?',
        answer:
          'Zákon to nevyžaduje. Poznámka se ale běžně uvádí, aby odběratel nehledal na faktuře daň.',
      },
      {
        question: 'Uvádí neplátce DPH na faktuře DIČ?',
        answer:
          'Nemusí. DIČ je povinný údaj daňového dokladu, který vystavuje plátce DPH nebo identifikovaná osoba.',
      },
    ],
    sources: [civilCode, vatAct],
  },
  {
    slug: 'faktura-neplatce-dph',
    title: 'Faktura neplátce DPH',
    description:
      'Jak má vypadat faktura neplátce DPH, které údaje jsou povinné, co se na ní neuvádí a kdy se neplátce stává identifikovanou osobou.',
    lead: 'Neplátce DPH fakturuje jen cenu, bez daně. Na faktuře uvádí jméno, sídlo, IČO a údaj o zápisu v rejstříku; DIČ, sazbu daně ani datum zdanitelného plnění neuvádí.',
    sections: [
      {
        heading: 'Co na faktuře neplátce je a co ne',
        link: {
          label: 'Stáhnout šablonu faktury neplátce DPH',
          href: '/navody/vzor-faktury#sablony',
        },
        paragraphs: [
          'Povinné jsou jméno, sídlo, IČO a údaj o zápisu v rejstříku. K nim patří označení odběratele, číslo faktury, datum vystavení, splatnost, popis plnění, cena a platební údaje.',
          'Neuvádí se sazba ani výše DPH a faktura se neoznačuje jako daňový doklad. Kdo jako neplátce na faktuře daň uvede, musí ji přiznat a zaplatit finančnímu úřadu.',
          'Když v Profilu nejste plátce DPH, Tvůj Doklad na faktuře skryje pole k dani a doplní poznámku, že nejste plátce.',
        ],
      },
      {
        heading: 'Kdy řešit registraci k DPH',
        link: {
          label: 'Limity obratu a termíny registrace k DPH',
          href: '/navody/kdy-se-stat-platcem-dph',
        },
        paragraphs: [
          'Jakmile váš obrat v tuzemsku za kalendářní rok přesáhne 2 000 000 Kč, sledujte i druhou hranici 2 536 500 Kč. Na překročeném limitu závisí, od kdy budete fakturovat s DPH. Přihlášku k registraci podáváte do 10 pracovních dnů od překročení, sledujte proto obrat průběžně.',
          'Identifikovanou osobou se stanete i s nižším obratem, typicky když přijmete službu od dodavatele, který nemá sídlo v Česku, například reklamu nebo software. Daň z takové služby pak přiznáváte, přestože v tuzemsku dál fakturujete bez DPH. Přiznání identifikované osoby aplikace nepřipraví.',
        ],
      },
    ],
    questions: [
      {
        question: 'Může neplátce fakturovat plátci DPH?',
        answer:
          'Ano. Fakturuje cenu bez daně a odběratel si z takové faktury žádnou DPH neodečítá.',
      },
      {
        question: 'Musí neplátce vystavovat faktury?',
        answer:
          'Zákon mu to obecně neukládá, ale odběratelé fakturu jako doklad k platbě běžně vyžadují a vy podle ní evidujete příjmy.',
      },
    ],
    sources: [
      civilCode,
      {
        label: 'Finanční správa: změny v plátcovství DPH od roku 2025',
        href: 'https://financnisprava.gov.cz/cs/financni-sprava/novinky/novinky-2025/informace-ke-zmenam-v-platcovstvi-dph-2025',
      },
    ],
  },
  {
    slug: 'qr-platba-na-fakture',
    title: 'QR platba na faktuře',
    description:
      'Vytvořte si zdarma QR kód k platbě v korunách a stáhněte ho jako obrázek PNG do faktury.',
    lead: 'QR platba je kód, který odběratel načte bankovní aplikací a ta sama vyplní příkaz k úhradě: číslo účtu, částku a variabilní symbol. Odběratel údaje zkontroluje a platbu potvrdí.',
    sections: [
      {
        heading: 'Co QR kód obsahuje',
        paragraphs: [
          'Kód používá formát QR Platba, který zavedla Česká bankovní asociace a který čtou mobilní aplikace tuzemských bank. Obsahuje číslo účtu ve formátu IBAN, částku, měnu a variabilní symbol, případně zprávu pro příjemce a datum splatnosti.',
          'QR kód není povinnou náležitostí faktury. Platební údaje na ní proto nechte i vypsané.',
        ],
      },
      {
        heading: 'Jak přidat QR kód na fakturu',
        paragraphs: [
          'Ve Wordu vložte stažený obrázek PNG vedle platebních údajů. Při změně částky nebo účtu vytvořte nový kód a obrázek nahraďte.',
          'Tvůj Doklad přidá QR kód na PDF faktury, jakmile máte v Profilu vyplněné vlastní údaje a bankovní účet. Nic dalšího se nenastavuje.',
        ],
        link: { label: 'Stáhnout šablonu faktury pro Word', href: '/navody/vzor-faktury#sablony' },
      },
      {
        heading: 'Kdy se QR kód nehodí',
        paragraphs: [
          'Kód platí pro konkrétní částku. U částečných úhrad nebo po vystavení dobropisu zadá odběratel částku ručně.',
        ],
      },
    ],
    questions: [
      {
        question: 'Stojí QR platba něco?',
        answer:
          'Vytvoření QR kódu je zdarma. Případný poplatek za převod závisí na tarifu vaší banky.',
      },
      {
        question: 'Funguje QR platba u všech bank?',
        answer:
          'Formát podporují mobilní aplikace tuzemských bank. Zahraniční banka ho načíst nemusí.',
      },
    ],
    sources: [{ label: 'QR Platba: popis formátu', href: 'https://qr-platba.cz/' }],
  },
  {
    slug: 'dobropis',
    title: 'Dobropis: jak opravit vystavenou fakturu',
    description:
      'Kdy vystavit dobropis (opravný daňový doklad), co musí obsahovat, do kdy ho vystavit a jak se vykazuje v kontrolním hlášení.',
    lead: 'Vystavenou fakturu nepřepisujte. Chybnou částku, slevu nebo vrácené zboží opravíte dobropisem: dokladem se zápornou částkou, který odkazuje na původní fakturu. Plátce DPH ho vystavuje jako opravný daňový doklad do 15 dnů ode dne, kdy důvod opravy nastal.',
    sections: [
      {
        heading: 'Kdy se dobropis vystavuje',
        paragraphs: [],
        items: [
          'fakturovali jste vyšší cenu, než jaká platí',
          'poskytli jste slevu až po vystavení faktury',
          'odběratel vrátil zboží nebo se plnění zrušilo',
        ],
      },
      {
        heading: 'Co musí opravný daňový doklad obsahovat',
        paragraphs: [
          'Neplátci DPH zákon o DPH lhůtu ani náležitosti dobropisu nepředepisuje. I on ale opravu dokládá samostatným dokladem s odkazem na původní fakturu.',
          'Plátce DPH na opravném daňovém dokladu uvádí:',
        ],
        items: [
          'označení a DIČ dodavatele i odběratele',
          'evidenční číslo opravného dokladu a číslo původní faktury',
          'důvod opravy',
          'rozdíl mezi původním a opraveným základem daně',
          'rozdíl mezi původní a opravenou daní',
          'rozdíl mezi původní a opravenou částkou celkem',
          'den, kdy nastaly skutečnosti rozhodné pro opravu',
        ],
      },
      {
        heading: 'Jak vystavit dobropis v aplikaci',
        paragraphs: [
          'V aplikaci Tvůj Doklad zvolíte na faktuře Vytvořit dobropis, vyplníte důvod a datum opravy a ponecháte jen vracené položky. Dobropis uvádí číslo opravované faktury a do přiznání k DPH i kontrolního hlášení se zařadí sám.',
        ],
        link: { label: 'Jak opravit fakturu v aplikaci Tvůj Doklad', href: '/docs/prvni-faktura' },
      },
      {
        heading: 'Dobropis v kontrolním hlášení',
        paragraphs: [
          'O zařazení dobropisu rozhoduje absolutní hodnota opravy. Dobropis do 10 000 Kč včetně DPH se vykazuje souhrnně, i když opravuje fakturu nad tuto částku.',
        ],
      },
    ],
    questions: [
      {
        question: 'Mohu místo dobropisu fakturu smazat a vystavit novou?',
        answer:
          'Fakturu, kterou už odběratel dostal, opravte dobropisem. Číselná řada tak zůstane úplná a oprava je doložená.',
      },
      {
        question: 'Jaký je rozdíl mezi dobropisem a opravným daňovým dokladem?',
        answer:
          'Dobropis je vžité označení. Opravný daňový doklad je název, který pro doklad plátce DPH používá zákon.',
      },
    ],
    sources: [
      {
        label: 'Zákon o dani z přidané hodnoty, § 42 a 45',
        href: 'https://e-sbirka.gov.cz/sb/2004/235',
      },
    ],
  },
];

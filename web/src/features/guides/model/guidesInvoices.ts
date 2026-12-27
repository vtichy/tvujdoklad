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
          'Na Přehledu se najděte ve veřejném rejstříku podnikatelů podle jména nebo IČO. Jméno, adresa a údaj o zápisu v rejstříku se doplní. Plátcům DPH se doplní také DIČ a zveřejněný bankovní účet. Zkontrolujte údaje, případně doplňte číslo účtu. Potvrďte, že údaje patří vám, a zvolte Uložit údaje.',
          'Zvolte Vystavit první fakturu, vyberte odběratele (i jeho najdete v rejstříku) a vyplňte položky.',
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
          'Ano. Neplátce v ní vystavuje faktury, zapisuje úhrady a počítá daň z příjmů. Části pro DPH se mu nezobrazují a na přehledu může hlídat, zda se obrat neblíží limitu pro registraci k DPH.',
      },
    ],
    sources: [],
  },
  {
    slug: 'fakturacni-program-zdarma-pro-osvc',
    title: 'Fakturační program zdarma pro OSVČ: co hlídat při výběru',
    description:
      'Na co se zaměřit při výběru bezplatného fakturačního programu pro živnostníky: limity odběratelů, registrace, příprava přiznání k DPH a vlastnictví dat.',
    lead: 'Bezplatné tarify fakturačních služeb se výrazně liší. Někde narazíte po několika odběratelích na placený tarif, jinde chybí podpora DPH nebo si doklady snadno neodnesete jinam.',
    sections: [
      {
        heading: 'Limity bezplatné verze',
        paragraphs: [
          'Řada služeb nabízí tarif zdarma jen pro omezený počet odběratelů nebo faktur za měsíc. Jakmile přibudou zákazníci, musíte přejít na předplatné. Pokud fakturujete pravidelně, zkontrolujte předem, zda bezplatná verze neomezuje počet kontaktů, faktur ani stažení PDF.',
        ],
      },
      {
        heading: 'Plátci DPH a exporty pro finanční úřad',
        paragraphs: [
          'Neplátci DPH obvykle vystačí s vystavením faktury, doplněním údajů z veřejného rejstříku podnikatelů, QR kódem pro platbu a evidencí úhrad. Plátci DPH navíc potřebují evidovat přijaté doklady a připravovat přiznání k DPH a kontrolní hlášení.',
          'Zkontrolujte, zda nástroj připraví oba výkazy jako soubory k nahrání na portál MOJE daně a hlídá rozdělení dokladů podle částky a sazeb. Pokud fakturujete služby podnikatelům v jiných zemích EU, potřebujete také souhrnné hlášení.',
        ],
      },
      {
        heading: 'Kde jsou vaše data a jak zálohovat',
        paragraphs: [
          'Zjistěte, zda si můžete kdykoli stáhnout kompletní zálohu evidence včetně příloh a co se stane, když službu přestanete platit.',
        ],
      },
      {
        heading: 'Jednoduchý program nestačí na všechno',
        paragraphs: [
          'Programy pro živnostníky obvykle nepokrývají podvojné účetnictví, mzdy ani zvláštní daňové režimy. Pokud takové situace řešíte, ověřte si před výběrem, zda je nástroj zvládne, nebo počítejte s účetním.',
        ],
      },
      {
        heading: 'V aplikaci Tvůj Doklad',
        paragraphs: [
          'Tvůj Doklad je zdarma, bez registrace a bez omezení počtu faktur i odběratelů. Plátcům DPH připraví i přiznání k DPH a kontrolní hlášení.',
        ],
        link: { label: 'Otevřít aplikaci Tvůj Doklad', href: '/app' },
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
      {
        heading: 'V aplikaci Tvůj Doklad',
        paragraphs: [
          'V aplikaci Tvůj Doklad se částky spočítají samy a PDF dostane QR kód pro platbu. Zdarma a bez registrace.',
        ],
        link: { label: 'Otevřít aplikaci Tvůj Doklad', href: '/app' },
      },
    ],
    questions: [
      {
        question: 'Jak přidám další položky?',
        answer:
          'Ve Wordu klikněte do poslední buňky tabulky s položkami a stiskněte Tab. Přibude nový řádek. Ve vyplnitelném PDF se počet řádků změnit nedá.',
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
        heading: 'Údaje, které uvádí každý podnikatel',
        paragraphs: ['Plátce i neplátce DPH uvádí na faktuře podle občanského zákoníku:'],
        items: [
          'jméno a sídlo',
          'IČO, pokud mu bylo přiděleno',
          'údaj o zápisu v obchodním nebo jiném rejstříku, u živnostníka například „Fyzická osoba zapsaná v živnostenském rejstříku“',
        ],
      },
      {
        heading: 'Další běžné údaje',
        paragraphs: [
          'Neplátci je zákon výslovně nepředepisuje, odběratel je ale potřebuje, aby fakturu zaplatil a zapsal:',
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
        paragraphs: [
          'Plátce DPH vystavuje fakturu jako daňový doklad. Zákon o DPH na něm vyžaduje:',
        ],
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
        heading: 'Když daň přiznává odběratel',
        paragraphs: [
          'U služby pro podnikatele v jiné zemi EU přiznává daň odběratel. Faktura je bez DPH, uvádí DIČ odběratele a sdělení „daň odvede zákazník“.',
          'Služba pro firmu mimo EU má podle základního pravidla místo plnění mimo Česko. Faktura je bez české DPH a plátce ji uvádí v řádku 26 přiznání.',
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
        heading: 'V aplikaci Tvůj Doklad',
        paragraphs: [
          'V aplikaci Tvůj Doklad vystavíte fakturu zdarma a bez registrace. Vaše údaje i údaje odběratele se doplní z veřejného rejstříku podle IČO.',
        ],
        link: { label: 'Otevřít aplikaci Tvůj Doklad', href: '/app' },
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
          'Nemusí. DIČ patří mezi povinné údaje daňového dokladu, který neplátce nevystavuje.',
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
        ],
      },
      {
        heading: 'Kdy řešit registraci k DPH',
        link: {
          label: 'Limity obratu a termíny registrace k DPH',
          href: '/navody/kdy-se-stat-platcem-dph',
        },
        paragraphs: [
          'Když obrat za kalendářní rok přesáhne 2 000 000 Kč, stáváte se plátcem DPH od 1. ledna následujícího roku. Přesáhne-li 2 536 500 Kč, jste plátcem už ode dne následujícího po překročení. Do obratu se sčítají všechny vaše ekonomické činnosti, nejen faktury ze živnosti, tedy například i pronájem. Přihlášku k registraci podáváte do 10 pracovních dnů od překročení limitu, obrat proto sledujte průběžně.',
          'Identifikovanou osobou se stanete i s nižším obratem, typicky když přijmete službu od dodavatele, který nemá sídlo v Česku, například reklamu nebo software. Daň z takové služby pak přiznáváte, přestože v tuzemsku dál fakturujete bez DPH.',
        ],
      },
      {
        heading: 'V aplikaci Tvůj Doklad',
        paragraphs: [
          'Tvůj Doklad je zdarma i pro neplátce DPH a průběžně ukazuje obrat vůči limitům pro registraci.',
        ],
        link: { label: 'Otevřít aplikaci Tvůj Doklad', href: '/app' },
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
        ],
        link: { label: 'Stáhnout šablonu faktury pro Word', href: '/navody/vzor-faktury#sablony' },
      },
      {
        heading: 'Kdy se QR kód nehodí',
        paragraphs: [
          'Kód platí pro konkrétní částku. U částečných úhrad nebo po vystavení dobropisu zadá odběratel částku ručně.',
          'Formát je určený pro platby v korunách. U faktury v cizí měně uveďte platební údaje jen textem.',
        ],
      },
      {
        heading: 'V aplikaci Tvůj Doklad',
        paragraphs: [
          'Tvůj Doklad přidá QR platbu na každou fakturu v korunách sám. Zdarma a bez registrace.',
        ],
        link: { label: 'Otevřít aplikaci Tvůj Doklad', href: '/app' },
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
        paragraphs: ['Plátce DPH na opravném daňovém dokladu uvádí:'],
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
        heading: 'Dobropis v kontrolním hlášení',
        paragraphs: [
          'O zařazení dobropisu rozhoduje absolutní hodnota opravy. Dobropis do 10 000 Kč včetně DPH se vykazuje souhrnně, i když opravuje fakturu nad tuto částku.',
        ],
      },
      {
        heading: 'V aplikaci Tvůj Doklad',
        paragraphs: [
          'V aplikaci Tvůj Doklad vytvoříte dobropis přímo z původní faktury, zdarma a bez registrace.',
        ],
        link: { label: 'Otevřít aplikaci Tvůj Doklad', href: '/app' },
      },
    ],
    questions: [
      {
        question: 'Mohu místo dobropisu fakturu smazat a vystavit novou?',
        answer:
          'Fakturu, kterou už odběratel dostal, opravte dobropisem. Číselná řada tak zůstane úplná a oprava je doložená.',
      },
      {
        question: 'Vystavuje dobropis i neplátce DPH?',
        answer:
          'Ano. Zákon o DPH mu lhůtu ani náležitosti dobropisu nepředepisuje, opravu ale také dokládá samostatným dokladem s odkazem na původní fakturu.',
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

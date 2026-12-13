import type { Guide } from './guides';

export const incomeGuides: Guide[] = [
  {
    slug: 'vydajovy-pausal',
    title: 'Výdajový paušál OSVČ: procenta a limity',
    description:
      'Výdajové paušály 80, 60, 40 a 30 % pro OSVČ: které činnosti kam patří, nejvyšší částky výdajů a co musíte evidovat.',
    lead: 'S výdajovým paušálem neprokazujete skutečné výdaje. Od příjmů odečtete procento podle druhu činnosti: 80 %, 60 %, 40 % nebo 30 %. Paušál lze uplatnit nejvýše z příjmů 2 000 000 Kč.',
    sections: [
      {
        heading: 'Sazby a nejvyšší výdaje',
        paragraphs: [],
        items: [
          '80 %, nejvýše 1 600 000 Kč: řemeslné živnosti a zemědělská výroba, lesní a vodní hospodářství',
          '60 %, nejvýše 1 200 000 Kč: ostatní živnosti',
          '40 %, nejvýše 800 000 Kč: jiné podnikání a nezávislá povolání, například autorské honoráře, lékaři, advokáti nebo daňoví poradci',
          '30 %, nejvýše 600 000 Kč: příjmy z nájmu, včetně nájmu majetku zařazeného v obchodním majetku',
        ],
      },
      {
        heading: 'Co s paušálem evidujete',
        link: {
          label: 'Jak spočítat daň z příjmů v aplikaci Tvůj Doklad',
          href: '/docs/dan-z-prijmu',
        },
        paragraphs: [
          'Vedete záznamy o příjmech a evidenci pohledávek, tedy vystavených a dosud nezaplacených faktur. Účtenky za výdaje pro daň z příjmů nepotřebujete. Plátce DPH je uchovává dál kvůli odpočtu.',
          'V paušálu jsou zahrnuté všechny výdaje. Zaplacené pojistné ani jiné náklady k němu už přičíst nelze.',
          'Průvodce daní z příjmů v aplikaci Tvůj Doklad sečte přijaté úhrady za rok, uplatní zvolenou sazbu paušálu a spočítá daň. Počítá s jednou sazbou paušálu. Přiznání dokončíte a podáte na portálu MOJE daně.',
        ],
      },
      {
        heading: 'Paušál není paušální daň',
        paragraphs: [
          'Výdajový paušál je způsob, jak určit výdaje v daňovém přiznání. Paušální daň je jiný režim: jedna měsíční platba, která nahrazuje daň i pojistné. Kdo podmínky režimu splní po celý rok, nepodává přiznání ani přehledy.',
        ],
      },
    ],
    questions: [
      {
        question: 'Kdy se vyplatí paušál a kdy skutečné výdaje?',
        answer:
          'Paušál se vyplatí, pokud jsou vaše skutečné výdaje nižší než procento, na které máte nárok. Při vyšších výdajích je výhodnější vést daňovou evidenci.',
      },
      {
        question: 'Mohu uplatnit paušál jako plátce DPH?',
        answer:
          'Ano. Paušál se týká daně z příjmů, plátcovství DPH ho nevylučuje. Příjmem je pak částka bez DPH.',
      },
    ],
    sources: [
      {
        label: 'Zákon o daních z příjmů, § 7 odst. 7 a § 9 odst. 4',
        href: 'https://e-sbirka.gov.cz/sb/1992/586',
      },
    ],
  },
  {
    slug: 'prehledy-osvc',
    title: 'Přehledy OSVČ pro ČSSZ a zdravotní pojišťovnu',
    description:
      'Přehled o příjmech a výdajích OSVČ: kdo ho podává, do kdy, z čeho se počítá pojistné a kdy zaplatit doplatek.',
    lead: 'Každá OSVČ podává po skončení roku dva přehledy: správě sociálního zabezpečení a své zdravotní pojišťovně. Výjimkou jsou OSVČ, jejichž daň z příjmů je za daný rok rovna paušální dani.',
    sections: [
      {
        heading: 'Z čeho se pojistné počítá',
        link: {
          label: 'Kde v aplikaci najdete podklady pro přehledy',
          href: '/docs/prehledy-osvc',
        },
        paragraphs: [
          'Oba přehledy vycházejí z daňového základu z podnikání, tedy z příjmů po odečtení výdajů. Vyměřovacím základem je 55 % daňového základu pro sociální pojištění a 50 % pro zdravotní pojištění. Pojistné se zpravidla platí nejméně z minimálního vyměřovacího základu; výjimky platí například při souběhu se zaměstnáním.',
          'Z přehledu vyjde doplatek nebo přeplatek za uplynulý rok a nová výše měsíčních záloh.',
          'Tvůj Doklad připraví daňový základ ze stejného výpočtu jako daň z příjmů. V posledním kroku průvodce zvolíte Kopírovat daňový základ nebo Stáhnout podklady a údaje přenesete do formulářů ČSSZ a pojišťovny. Pojistné aplikace nepočítá a přehledy nepodává.',
        ],
      },
      {
        heading: 'Termíny a podání',
        paragraphs: [
          'Přehledy se podávají do jednoho měsíce po uplynutí lhůty pro podání daňového přiznání. Kdo přiznání nepodává, podává přehled zdravotní pojišťovně do 8. dubna. Přesná data pro daný rok zveřejňuje ČSSZ a každá zdravotní pojišťovna. Doplatek je splatný do 8 dnů po dni, kdy jste přehled podali nebo měli podat.',
          'Zdravotní pojišťovně se přehled podává jen elektronicky, přes její portál nebo datovou schránkou. ČSSZ přijímá přehled přes ePortál nebo datovou schránkou.',
        ],
      },
    ],
    questions: [
      {
        question: 'Podávám přehledy, i když jsem měl ztrátu nebo nulové příjmy?',
        answer: 'Ano. Přehledy se podávají i tehdy, když z nich nevychází žádný doplatek.',
      },
      {
        question: 'Co když podnikám při zaměstnání?',
        answer:
          'Přehledy podáváte také. Minimální vyměřovací základ zdravotního pojištění pro vás neplatí, pokud za vás po celý rok odvádí pojistné zaměstnavatel alespoň z minimální mzdy. Sociální pojištění z vedlejší činnosti platíte, až když daňový základ za rok dosáhne rozhodné částky. Za vedlejší se činnost považuje při zaměstnání, které zakládá účast na nemocenském pojištění; oznamujete ho ČSSZ nejpozději v přehledu.',
      },
    ],
    sources: [
      { label: 'Česká správa sociálního zabezpečení', href: 'https://www.cssz.cz/' },
      {
        label: 'VZP: termíny pro podání přehledu OSVČ',
        href: 'https://www.vzp.cz/platci/informace/osvc/prehled-o-vysi-danoveho-zakladu-osvc-a-doplatek-pojistneho/aktualni-terminy-pro-podani-prehledu',
      },
    ],
  },
];

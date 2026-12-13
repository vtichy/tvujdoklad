import type { Guide } from './guides';

const vatAct = {
  label: 'Zákon o dani z přidané hodnoty',
  href: 'https://e-sbirka.gov.cz/sb/2004/235',
};
const taxPortal = {
  label: 'Portál MOJE daně: elektronická podání',
  href: 'https://adisspr.mfcr.cz/pmd/home',
};
const payerChanges = {
  label: 'Finanční správa: změny v plátcovství DPH od roku 2025',
  href: 'https://financnisprava.gov.cz/cs/financni-sprava/novinky/novinky-2025/informace-ke-zmenam-v-platcovstvi-dph-2025',
};

export const vatGuides: Guide[] = [
  {
    slug: 'kontrolni-hlaseni',
    title: 'Kontrolní hlášení: kdo ho podává, kdy a jak',
    description:
      'Kontrolní hlášení k DPH pro živnostníky: kdo ho podává, termíny pro měsíční a čtvrtletní plátce, hranice 10 000 Kč a pokuty.',
    lead: 'Kontrolní hlášení podává plátce DPH elektronicky. Živnostník ho podává ve lhůtě pro přiznání k DPH a jen tehdy, když má za dané období co vykázat.',
    sections: [
      {
        heading: 'Co se v hlášení uvádí',
        paragraphs: [
          'Živnostník v hlášení nejčastěji uvádí vydané a přijaté tuzemské doklady s DPH. O zařazení rozhoduje celková částka dokladu včetně daně:',
        ],
        items: [
          'vydané doklady nad 10 000 Kč pro odběratele s českým DIČ se uvádějí jednotlivě s tímto DIČ (oddíl A.4)',
          'ostatní vydané doklady se uvádějí jedním součtem (oddíl A.5)',
          'přijaté doklady nad 10 000 Kč, ze kterých uplatňujete odpočet, se uvádějí jednotlivě s DIČ dodavatele a číslem dokladu (oddíl B.2)',
          'přijaté doklady do 10 000 Kč, ze kterých uplatňujete odpočet, se uvádějí jedním součtem (oddíl B.3)',
        ],
      },
      {
        heading: 'Termín a způsob podání',
        link: {
          label: 'Jak připravit kontrolní hlášení v aplikaci Tvůj Doklad',
          href: '/docs/dph',
        },
        paragraphs: [
          'Jako OSVČ podejte hlášení do 25 dnů po skončení měsíce nebo čtvrtletí podle svého zdaňovacího období. Lhůtu nelze prodloužit. Připadne-li poslední den na víkend nebo svátek, posouvá se na nejbližší pracovní den. Hlášení se podává jen elektronicky jako soubor XML, obvykle spolu s přiznáním k DPH.',
          'Tvůj Doklad sestaví kontrolní hlášení z dokladů, které už v evidenci máte, a rozdělí je do oddílů podle částky. Zvolíte Stáhnout kontrolní hlášení, soubor nahrajete do elektronických podání finanční správy, zkontrolujete ho tam a podáte.',
        ],
      },
      {
        heading: 'Výzva finančního úřadu a pokuty',
        paragraphs: [
          'Když finanční úřad vyzve ke změně, doplnění nebo potvrzení údajů, odpovídá se následným kontrolním hlášením do 17 dnů ode dne, kdy byla výzva dodána do datové schránky. Kdo datovou schránku nemá, odpovídá do 5 pracovních dnů od oznámení výzvy.',
          'Výše pokuty závisí na tom, zda hlášení podáte sami se zpožděním, až po výzvě, nebo vůbec. U fyzických osob se některé pokuty snižují na polovinu.',
        ],
      },
    ],
    questions: [
      {
        question: 'Podává kontrolní hlášení neplátce DPH?',
        answer: 'Ne. Kontrolní hlášení podávají jen plátci DPH.',
      },
      {
        question: 'Musím podat kontrolní hlášení, když jsem nic nefakturoval?',
        answer:
          'Plátce hlášení nepodává, pokud za dané období nemá žádné plnění ani odpočet, které se v něm uvádějí. Přiznání k DPH se podává i tak.',
      },
    ],
    sources: [
      vatAct,
      taxPortal,
      {
        label: 'Finanční správa: sankce u kontrolního hlášení',
        href: 'https://financnisprava.gov.cz/cs/dane/dane/dan-z-pridane-hodnoty/kontrolni-hlaseni-DPH/sankce',
      },
    ],
  },
  {
    slug: 'priznani-k-dph',
    title: 'Přiznání k DPH: termíny a podání',
    description:
      'Přiznání k DPH pro živnostníky: měsíční a čtvrtletní období, termín podání a platby, sazby daně a elektronické podání souboru XML.',
    lead: 'Plátce DPH podává přiznání elektronicky do 25 dnů po skončení měsíce nebo čtvrtletí, a to i za období, ve kterém mu žádná daň k přiznání nevznikla. Ve stejné lhůtě je daň splatná.',
    sections: [
      {
        heading: 'Měsíčně, nebo čtvrtletně',
        paragraphs: [
          'Základním zdaňovacím obdobím je měsíc. Čtvrtletí si může zvolit plátce, jehož obrat za předchozí kalendářní rok nepřesáhl 15 000 000 Kč a který splňuje další podmínky zákona; změnu oznamuje finančnímu úřadu do konce ledna. Nově registrovaný plátce je měsíční v roce registrace a zpravidla i v roce následujícím.',
        ],
      },
      {
        heading: 'Co se v přiznání počítá',
        paragraphs: [
          'Na výstupu je daň z vašich vydaných dokladů, na vstupu odpočet z přijatých. Rozdíl je daň k úhradě, nebo nadměrný odpočet, který finanční úřad vrací. Základní sazba je 21 %, snížená 12 %.',
          'Odpočet uplatníte nejdříve v období, kdy máte daňový doklad. Nelze ho uplatnit po uplynutí druhého kalendářního roku následujícího po roce, kdy nárok vznikl.',
        ],
      },
      {
        heading: 'Jak se přiznání podává',
        link: { label: 'Jak připravit přiznání k DPH v aplikaci Tvůj Doklad', href: '/docs/dph' },
        paragraphs: [
          'Přiznání se podává jen elektronicky, přes portál MOJE daně nebo jako soubor XML datovou schránkou. E-mailem ho podat nelze. Spolu s ním se obvykle podává kontrolní hlášení.',
          'V části DPH a KH aplikace Tvůj Doklad vyberete období a zvolíte Vypočítat DPH a KH. Aplikace upozorní na chyby v dokladech a po kontrole stáhnete přiznání k DPH jako soubor XML. Soubor načtěte do elektronických podání finanční správy, zkontrolujte a podejte.',
        ],
      },
    ],
    questions: [
      {
        question: 'Do kdy se přiznání k DPH podává?',
        answer:
          'Do 25 dnů po skončení zdaňovacího období. Připadne-li poslední den na víkend nebo svátek, posouvá se lhůta na nejbližší pracovní den.',
      },
      {
        question: 'Podává se přiznání, když je nulové?',
        answer: 'Ano. Plátce podává přiznání za každé zdaňovací období.',
      },
    ],
    sources: [vatAct, taxPortal],
  },
  {
    slug: 'kdy-se-stat-platcem-dph',
    title: 'Kdy se stát plátcem DPH',
    description:
      'Limity obratu pro povinnou registraci k DPH: 2 000 000 Kč za kalendářní rok a 2 536 500 Kč, lhůta pro přihlášku a co se změní na fakturách.',
    lead: 'Plátcem DPH se stanete, když váš obrat za kalendářní rok přesáhne 2 000 000 Kč: plátcem jste pak od 1. ledna následujícího roku. Přesáhnete-li v průběhu roku 2 536 500 Kč, jste plátcem hned od následujícího dne.',
    sections: [
      {
        heading: 'Dva limity obratu',
        paragraphs: [
          'Od roku 2025 se obrat sleduje za kalendářní rok, už ne za dvanáct po sobě jdoucích měsíců.',
        ],
        items: [
          'Nad 2 000 000 Kč: plátcem se stáváte od 1. ledna následujícího roku. Můžete se jím stát už dnem následujícím po překročení, pokud to uvedete ve včas podané přihlášce.',
          'Nad 2 536 500 Kč: plátcem se stáváte dnem následujícím po překročení a daň přiznáváte už z dalších plnění.',
        ],
      },
      {
        heading: 'Přihláška k registraci',
        paragraphs: [
          'Přihlášku podejte elektronicky do 10 pracovních dnů ode dne, kdy jste limit překročili. Do obratu se počítají úplaty bez daně za plnění s místem plnění v tuzemsku. Prodej dlouhodobého majetku se nepočítá, pokud není součástí vaší obvyklé činnosti.',
        ],
      },
      {
        heading: 'Co se změní na fakturách',
        link: {
          label: 'Co zahrnuje výpočet DPH v aplikaci Tvůj Doklad',
          href: '/docs/danovy-rozsah',
        },
        paragraphs: [
          'Na fakturách začnete uvádět DIČ, datum plnění, základ daně, sazbu a daň. Pravidelně podáváte přiznání k DPH a kontrolní hlášení a z přijatých dokladů uplatňujete odpočet.',
          'V aplikaci Tvůj Doklad změníte režim DPH v Profilu. Od té chvíle faktury obsahují údaje daňového dokladu a zpřístupní se přijaté doklady, přiznání k DPH a kontrolní hlášení. Dříve uložené doklady se nemění.',
        ],
      },
    ],
    questions: [
      {
        question: 'Mohu se stát plátcem DPH dobrovolně?',
        answer:
          'Ano, pokud nejste nespolehlivou osobou. Vyplatí se hlavně tomu, kdo fakturuje plátcům a sám nakupuje s DPH, protože si daň z nákupů odečte.',
      },
      {
        question: 'Co je identifikovaná osoba?',
        answer:
          'Neplátce, který přizná DPH jen z vybraných přeshraničních plnění, například z reklamy nakoupené od zahraničního dodavatele. V tuzemsku dál fakturuje bez daně.',
      },
    ],
    sources: [payerChanges, vatAct],
  },
];

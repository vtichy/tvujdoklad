import type { HelpInstallation, HelpTopic } from './helpTopics';

const paymentStep =
  'Vyberte měsíční nebo roční předplatné, zkontrolujte cenu, potvrďte souhlas s objednávkou a zvolte Objednat a zaplatit. Po zaplacení se vrátíte do aplikace a znovu zadáte heslo k účtu.';

/** Topics about where the evidence lives: backups, access, devices and the supported scope. */
export const dataTopics = ({
  canOrderCloud,
  selfHosted,
  emailEnabled,
}: HelpInstallation): HelpTopic[] => [
  {
    id: 'zalohy',
    title: 'Zálohovat a načíst zálohu',
    summary: 'Evidence bez účtu je jen v tomto prohlížeči. Zálohu si stahujete sami.',
    description:
      'Jak v aplikaci Tvůj Doklad stáhnout šifrovanou zálohu evidence v souboru tvuj-doklad.vault, bezpečně uložit obnovovací klíč a zálohu znovu načíst.',
    screens: ['data', 'activity'],
    steps: [
      'V pruhu nad obsahem zvolte Zálohovat a potom Stáhnout zálohu. Stejnou nabídku najdete v části Vaše data.',
      'Při prvním stažení zadejte heslo k archivu a zvolte Nastavit heslo a pokračovat. Obnovovací klíč si uložte jinam než archiv, potvrďte „Klíč mám bezpečně uložený.“ a zvolte Stáhnout zálohu.',
      'Stažený soubor uložte mimo zařízení, například na externí disk.',
    ],
    notes: [
      'Stažený archiv se sám neaktualizuje. Po dalších uložených změnách se pruh objeví znovu a zálohu je potřeba stáhnout znovu.',
      'Když v prohlížeči smažete data webu nebo o zařízení přijdete, zůstane vám jen to, co je v poslední stažené záloze.',
    ],
    details: [
      {
        title: 'Co záloha obsahuje',
        paragraphs: [
          'Záloha je jeden šifrovaný archiv tvuj-doklad.vault s uloženou evidencí, přílohami a historií. Další zálohy z téhož prohlížeče mají stejné heslo i obnovovací klíč.',
        ],
      },
      {
        title: 'Rozepsané změny při stahování',
        paragraphs: [
          'Máte-li rozepsané změny, aplikace nabídne Uložit změny a stáhnout zálohu. Neúplný formulář se uložit nedá: zvolte Vrátit se k formuláři a opravte ho, nebo zvolte Stáhnout bez rozepsaných změn. Rozepsané změny pak v záloze nebudou.',
        ],
      },
      {
        title: 'Načtení zálohy',
        paragraphs: [
          'Zálohu načtete volbou Zálohovat a Načíst zálohu, případně v části Vaše data. Tlačítkem Vybrat archiv vyberte soubor, zadejte heslo k archivu a zvolte Načíst zálohu.',
          'Evidence se uloží do prohlížeče. Vybraný soubor se nezmění a další změny se do něj nezapisují. Pokud už v prohlížeči máte vlastní uložená data nebo rozepsané změny, aplikace se před jejich nahrazením zeptá. Chcete-li je uchovat, nejprve stáhněte jejich zálohu.',
        ],
      },
    ],
  },
  {
    id: 'heslo',
    anchors: ['sifrovani'],
    title: 'Obnovit přístup',
    summary: 'Zapomenuté heslo k archivu nebo k účtu a role obnovovacího klíče.',
    description:
      'Co dělat při zapomenutém heslu k šifrované záloze nebo cloudovému účtu v Tvůj Doklad, jak použít obnovovací klíč a jak nastavit nové heslo.',
    screens: ['data'],
    steps: [],
    notes: [
      'Pokud nemáte původní heslo ani obnovovací klíč, doklady obnovit nelze. Klíč uchovávejte jinde než archiv a nikomu ho neposílejte.',
    ],
    details: [
      {
        title: 'Záloha v souboru',
        paragraphs: [
          'Při načítání zálohy zvolte Zapomenuté heslo k archivu a zadejte obnovovací klíč, který jste si uložili při prvním stažení zálohy. Zálohu staženou z cloudového účtu otevřete heslem k účtu, které platilo při jejím stažení.',
          'Dokud máte evidenci otevřenou v prohlížeči, nastavíte pro další zálohy nové heslo i nový obnovovací klíč volbou Zálohovat a Nastavit nové heslo k archivu. Dříve stažené zálohy se tím nezmění.',
        ],
      },
      {
        title: 'Cloudový účet',
        paragraphs: [
          'Na přihlašovací obrazovce zvolte Zapomenuté heslo k účtu a Poslat kód pro obnovu hesla. Zadejte kód z e-mailu a nové heslo a zvolte Uložit nové heslo. Ostatní přihlášení se tím ukončí.',
          'Nové heslo vás přihlásí k účtu, doklady ale samo neotevře. Aplikace si proto vyžádá obnovovací klíč, který jste si uložili při vytvoření účtu, a potom vám zobrazí nový.',
        ],
      },
    ],
  },
  {
    id: 'cloud',
    anchors: ['predplatne'],
    title: 'Pracovat na více zařízeních',
    summary: 'Cloudový účet ukládá evidenci na server a otevře ji všude, kde se přihlásíte.',
    description:
      'Jak v aplikaci Tvůj Doklad založit cloudový účet, převést místní evidenci na více zařízení, stáhnout vlastní zálohu nebo obnovit přístup.',
    screens: ['data'],
    steps: [
      'Pro nový účet zvolte Používat cloud a Vytvořit účet.',
      ...(emailEnabled === false
        ? []
        : [
            'Ověřte e-mail kódem z doručené zprávy. Kód platí 15 minut. Pokud nepřišel, podívejte se do nevyžádané pošty nebo po minutě zvolte Poslat kód znovu.',
          ]),
      ...(selfHosted === true ? [] : [paymentStep]),
      'Uložte si obnovovací klíč, potvrďte „Klíč mám bezpečně uložený.“ a zvolte Uložit evidenci a pokračovat. Místní evidence, ve které už máte vlastní data, se přitom převede do účtu. Jinak začnete s prázdnou evidencí.',
    ],
    notes: [
      ...(canOrderCloud === false
        ? [
            selfHosted
              ? 'Registrace nových účtů je vypnutá. K přenosu evidence můžete použít zálohu.'
              : 'Nové předplatné zde nyní nelze objednat. Evidenci můžete na jiné zařízení přenést zálohou: na jednom zařízení ji stáhněte a na druhém načtěte.',
          ]
        : []),
      'Pokud už účet máte, zvolte Používat cloud a přihlaste se. Otevřou se doklady z účtu. Místní evidence v tomto prohlížeči zůstane zachovaná odděleně.',
    ],
    details: [
      ...(selfHosted
        ? []
        : [
            {
              title: 'Dokončení registrace a platby',
              paragraphs: [
                'Do zaplacení zůstává evidence jen v prohlížeči a můžete s ní dál pracovat zdarma. Do účtu se převede až po zaplacení, proto registraci dokončete ve stejném prohlížeči, ve kterém jste ji začali. Pokud převáděnou evidenci chrání jiné heslo, aplikace si ho vyžádá. Čeká-li platba na potvrzení, zvolte Ověřit platbu.',
              ],
            },
          ]),
      {
        title: 'Přihlášení bez opakovaného zadávání hesla',
        paragraphs: [
          'Při přihlášení můžete zvolit Zůstat přihlášeni na tomto zařízení. Doklady se pak po otevření aplikace načtou z účtu bez hesla. Přihlášení skončí, když aplikaci 30\u00a0dní nepoužijete, odhlásíte se nebo změníte heslo k účtu, nejpozději však po roce.',
          'Doklady otevře i každý, kdo má přístup k odemčenému zařízení. Na sdíleném zařízení proto volbu nezapínejte.',
        ],
      },
      {
        title: 'Ukládání a výpadek připojení',
        paragraphs: [
          'Změny se ukládají přímo do účtu na serveru a v prohlížeči nezůstávají. Při výpadku připojení zůstávají rozepsané změny jen v otevřené kartě. Než kartu zavřete nebo přejdete na jiné zařízení, počkejte na stav Uloženo v účtu.',
          'Pokud se evidence mezitím změnila na jiném zařízení, změna se neuloží a rozepsané změny zůstanou ve formuláři.',
        ],
      },
      {
        title: 'Vlastní záloha a změna hesla',
        paragraphs: [
          'Vlastní šifrovanou zálohu stáhnete v části Vaše data volbou Stáhnout zálohu. Otevírá se heslem k účtu, které platilo při stažení.',
          'Heslo změníte na obrazovce Účet v části Změnit heslo k účtu. Dostanete přitom nový obnovovací klíč a odhlásíte se na všech zařízeních.',
        ],
      },
      {
        title: 'Odhlášení a práce bez účtu',
        paragraphs: [
          'Volbou Odhlásit se práci s účtem ukončíte. Doklady zůstanou uložené na serveru a v prohlížeči po odhlášení dostupné nejsou. Volba Pokračovat bez účtu otevře samostatnou místní evidenci, nikoli doklady z cloudového účtu.',
        ],
      },
      ...(selfHosted
        ? []
        : [
            {
              title: 'Zrušení automatického obnovení',
              paragraphs: [
                'Na obrazovce Účet otevřete Měsíční předplatné nebo Roční předplatné a zvolte Zrušit automatické obnovení. Cloud můžete dál používat do konce zaplaceného období.',
              ],
              link: { href: '/terms#predplatne', label: 'Podmínky předplatného' },
            },
          ]),
    ],
  },
  {
    id: 'telefon',
    title: 'Používat aplikaci na telefonu a offline',
    summary: 'Přidání na plochu telefonu a práce bez připojení.',
    description:
      'Jak přidat Tvůj Doklad na plochu na iPhonu, iPadu a Androidu, co funguje bez připojení k internetu a jak zabezpečit místní evidenci v prohlížeči.',
    screens: [],
    steps: [],
    notes: [
      'Po prvním úplném načtení můžete s místní evidencí pracovat i bez připojení. Internet potřebujete pro cloud, AI import, doplnění údajů z ARES a registru plátců DPH a nové kurzy ČNB.',
      'Místní evidence se v prohlížeči otevírá bez hesla. Otevře ji tedy každý, kdo má k prohlížeči přístup, proto ji nepoužívejte na sdíleném počítači. U cloudového účtu po práci zvolte Odhlásit se.',
    ],
    details: [
      {
        title: 'iPhone a iPad',
        paragraphs: [
          'V Safari zvolte Sdílet, potom Přidat na plochu a Přidat. Volbu Otevřít jako webovou aplikaci nechte zapnutou, pokud se nabídne.',
        ],
      },
      {
        title: 'Android',
        paragraphs: [
          'V nabídce Chromu zvolte Nainstalovat a vytvořit zástupce a potom Nainstalovat. Volba se může jmenovat i Přidat na plochu nebo Instalovat aplikaci.',
        ],
      },
    ],
  },
  {
    id: 'danovy-rozsah',
    title: 'Co aplikace pokrývá a co ne',
    summary: 'Podporované doklady a daňové výstupy a případy, které aplikace neřeší.',
    description:
      'Přehled dokladů a daňových výstupů, které Tvůj Doklad podporuje pro plátce i neplátce DPH, včetně výjimek a případů, které aplikace nepokrývá.',
    screens: ['vat', 'incomeTax', 'overview'],
    steps: [],
    notes: [
      'Neplátci: vydané faktury, úhrady a daň z příjmů v rozsahu popsaném u průvodce.',
      'Plátci (fyzické osoby): běžné tuzemské korunové doklady se sazbami 12 a 21 %, účtenky, dobropisy, služby pro podnikatele v jiných zemích EU i mimo EU a pořízení zboží a služeb z EU a služeb od dodavatelů mimo EU se samovyměřením. Měsíční nebo čtvrtletní DPH, kontrolní hlášení a souhrnné hlášení podle Profilu, včetně poměrného odpočtu.',
      'Protože i výpočty mohou obsahovat chyby, výstupy před použitím zkontrolujte.',
    ],
    details: [
      {
        title: 'Co výpočet DPH nepokrývá',
        paragraphs: [],
        items: [
          'prodej zboží do EU a vývoz mimo EU',
          'služby pro soukromé osoby mimo EU bez české DPH',
          'tuzemské přenesení daňové povinnosti',
          'vydané doklady za osvobozená plnění a tuzemské vydané doklady v cizí měně',
          'dovoz zboží ze zemí mimo EU',
          'zálohové faktury a daňové doklady k přijatým platbám',
          'krácení odpočtu koeficientem a úpravy odpočtu u dlouhodobého majetku',
          'řádek 47 přiznání o pořízení dlouhodobého majetku',
          'opravu odpočtu u vlastních závazků neuhrazených do konce šestého měsíce po měsíci splatnosti',
          'zvláštní režim jednoho správního místa (OSS)',
          'přiznání identifikované osoby',
          'dodatečné a opravné přiznání a následné kontrolní hlášení',
        ],
      },
      {
        title: 'Další omezení',
        paragraphs: [
          'Aplikace nevede mzdy ani úplné účetnictví a nevystavuje zálohové faktury. U nepodporovaného režimu daňový export zastaví a označí problém.',
          'U dokladů se samovyměřením a faktur za služby do zahraničí v cizí měně se doplní kurz ČNB ke dni plnění, u zboží z EU ke dni vystavení dokladu, nejpozději k 15. dni následujícího měsíce. Kurz můžete změnit ručně. Změna režimu DPH v Profilu nemění dříve uložené doklady.',
        ],
      },
    ],
  },
];

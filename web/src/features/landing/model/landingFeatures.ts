export interface LandingFeature {
  /** How often the task comes up; the page orders the tasks by this rhythm. */
  cadence: string;
  title: string;
  description: string;
  scopeUrl?: string;
}

/** What the landing page promises, with AI import only where this installation offers it. */
export const landingFeatures = (aiAvailable: boolean): LandingFeature[] => [
  {
    cadence: 'Průběžně',
    title: 'Vystavíte fakturu',
    description:
      'Odběratele najdete v ARES podle názvu nebo IČO a jeho údaje se doplní samy. Fakturu stáhnete jako PDF s QR kódem pro platbu. Když zákazník zaplatí, třeba jen část, zapíšete úhradu a hned vidíte, kolik ještě zbývá.',
  },
  {
    cadence: 'Průběžně',
    title: 'Zapíšete přijaté doklady',
    description: aiAvailable
      ? 'Jako plátce DPH si evidujete přijaté faktury a účtenky a ke každé přiložíte originál. S cloudem je nemusíte opisovat: AI import je načte z PDF nebo fotky a vy je jen zkontrolujete.'
      : 'Jako plátce DPH si evidujete přijaté faktury a účtenky a ke každé přiložíte originál.',
  },
  {
    cadence: 'Měsíčně nebo čtvrtletně',
    title: 'Připravíte DPH a kontrolní hlášení',
    description:
      'Přiznání k DPH i kontrolní hlášení se sestaví z dokladů, které už v evidenci máte, u faktur za služby do jiné země EU také souhrnné hlášení. Soubory stáhnete, nahrajete do EPO, zkontrolujete a podáte.',
    scopeUrl: '/docs/danovy-rozsah',
  },
  {
    cadence: 'Jednou ročně',
    title: 'Spočítáte daň z příjmů a připravíte podklady pro přehledy',
    description:
      'Průvodce s vámi projde výpočet daně z přijatých úhrad a výdajového paušálu a připraví částky do přehledů pro OSSZ a zdravotní pojišťovnu. Samotné přiznání dokončíte na portálu MOJE daně.',
    scopeUrl: '/docs/dan-z-prijmu',
  },
];

export interface PublicPage {
  /** The browser title and the heading search results show. */
  title: string;
  description: string;
}

/** Every public address of the web with the text that introduces it outside the page itself. */
export const publicPages: Record<string, PublicPage> = {
  '/': {
    title: 'Fakturace zdarma pro OSVČ bez registrace · Tvůj Doklad',
    description:
      'Vystavte fakturu v PDF s QR kódem zdarma a bez registrace. Sledujte úhrady, připravte přiznání k DPH a kontrolní hlášení nebo spočítejte daň z příjmů.',
  },
  '/navody': {
    title: 'Návody k fakturaci, DPH a dani z příjmů · Tvůj Doklad',
    description:
      'Návody pro živnostníky: vzor a náležitosti faktury, faktura neplátce DPH, dobropis, kontrolní hlášení, přiznání k DPH, výdajový paušál a přehledy OSVČ.',
  },
  '/docs': {
    title: 'Nápověda · Tvůj Doklad',
    description:
      'Postupy pro vystavení faktury, zápis přijatých dokladů, přiznání k DPH, kontrolní hlášení, daň z příjmů, zálohy a práci na více zařízeních.',
  },
  '/terms': {
    title: 'Podmínky služby · Tvůj Doklad',
    description:
      'Co je v aplikaci Tvůj Doklad zdarma, kolik stojí cloud, jak zrušit předplatné a za co odpovídá provozovatel.',
  },
  '/privacy': {
    title: 'Soukromí a cookies · Tvůj Doklad',
    description:
      'Které údaje provozovatel služby Tvůj Doklad zpracovává, jak je evidence šifrovaná, komu se údaje předávají a jaká máte práva.',
  },
};

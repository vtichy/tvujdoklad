export interface LandingQuestion {
  question: string;
  answer: string;
}

/** What visitors ask before they open the application. */
export const landingQuestions = (selfHosted: boolean): LandingQuestion[] => [
  {
    question: 'Je Tvůj Doklad opravdu zdarma?',
    answer: selfHosted
      ? 'Ano. V této instalaci můžete používat účet bez předplatného, pokud vám ho provozovatel zpřístupní.'
      : 'Ano. Faktury, úhrady, přiznání k DPH, kontrolní hlášení i průvodce daní z příjmů jsou zdarma a bez omezení počtu dokladů. Platí se jen cloud, tedy ukládání na server a přístup z více zařízení.',
  },
  {
    question: 'Musím se registrovat?',
    answer:
      'Ne. Aplikaci otevřete a hned pracujete. Účet potřebujete až ve chvíli, kdy si zapnete cloud.',
  },
  {
    question: 'Kde jsou uložené moje doklady?',
    answer:
      'Bez účtu jen ve vašem prohlížeči, zašifrované. Zálohu si stahujete sami jako jeden šifrovaný soubor. S cloudem se doklady zašifrují u vás a na server se ukládají už zašifrované.',
  },
  {
    question: 'Hodí se aplikace pro neplátce DPH?',
    answer:
      'Ano. Neplátce v ní vystavuje faktury, zapisuje úhrady a počítá daň z příjmů. Části pro DPH se mu nezobrazují a na přehledu může hlídat, zda se obrat neblíží limitu pro registraci k DPH.',
  },
  {
    question: 'Podá aplikace přiznání za mě?',
    answer:
      'Ne. Připraví soubory s přiznáním k DPH a kontrolním hlášením. Vy je nahrajete do elektronických podání finanční správy, zkontrolujete a podáte.',
  },
  ...(selfHosted
    ? []
    : [
        {
          question: 'Co když cloud přestanu platit?',
          answer:
            'Evidenci si stáhnete a pokračujete v bezplatné verzi v prohlížeči. O doklady nepřijdete.',
        },
      ]),
];

export interface LegalSection {
  id: string;
  title: string;
}

/** The headings of each legal page in reading order, for the section navigation. */
export const legalSections: Record<'terms' | 'privacy', LegalSection[]> = {
  terms: [
    { id: 'rozsah', title: 'Co je zdarma a za co platíte' },
    { id: 'povinnosti', title: 'Co je na vás' },
    { id: 'predplatne', title: 'Cena a zrušení předplatného' },
    { id: 'odpovednost', title: 'Problémy a odpovědnost' },
    { id: 'kontakt', title: 'Provozovatel a kontakt' },
  ],
  privacy: [
    { id: 'ucet', title: 'Účet a provoz webu' },
    { id: 'sifrovani', title: 'Evidence a AI import' },
    { id: 'prijemci', title: 'Komu dalšímu se údaje předávají' },
    { id: 'cookies', title: 'Prohlížeč a měření návštěvnosti' },
    { id: 'prava', title: 'Uchování, odstranění a vaše práva' },
    { id: 'zpracovani-evidence', title: 'Podmínky zpracování evidence' },
    { id: 'kontakt', title: 'Provozovatel a kontakt' },
  ],
};

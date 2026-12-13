import { incomeGuides } from './guidesIncome';
import { invoiceGuides } from './guidesInvoices';
import { vatGuides } from './guidesVat';

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  items?: string[];
  link?: GuideLink;
  /** Ordered steps that use the button names shown in the application. */
  steps?: string[];
}

export interface GuideLink {
  label: string;
  href: string;
}

/** A public article that answers one question a sole trader searches for. */
export interface Guide {
  slug: string;
  title: string;
  description: string;
  /** The answer in brief, readable without the rest of the article. */
  lead: string;
  sections: GuideSection[];
  questions: { question: string; answer: string }[];
  /** Official texts the article relies on. */
  sources: GuideLink[];
}

/** The day the articles were last compared with the rules they describe. */
export const guidesReviewed = '2026-12-13';

export const guideGroups = [
  { id: 'fakturace', title: 'Faktury a dobropisy', articles: invoiceGuides },
  { id: 'dph', title: 'DPH a kontrolní hlášení', articles: vatGuides },
  { id: 'prijmy', title: 'Daň z příjmů a přehledy OSVČ', articles: incomeGuides },
];

export const guides = guideGroups.flatMap((group) => group.articles);

export const guidePath = (guide: Guide) => `/navody/${guide.slug}`;

export const guideAt = (path: string) => guides.find((guide) => guidePath(guide) === path) ?? null;

export const guideImage = (guide: Guide, small = false) =>
  `/clanky/${guide.slug}${small ? '-maly' : ''}.webp`;

export const invoiceTemplates = [
  { title: 'Neplátce DPH', path: '/vzory/faktura-neplatce-dph' },
  { title: 'Plátce DPH', path: '/vzory/faktura-platce-dph' },
];

export const templateFormats =
  'Ve Wordu můžete přidávat položky. Vyplnitelné PDF má čtyři řádky a vejde se na jednu stránku A4. V obou šablonách počítejte částky ručně.';

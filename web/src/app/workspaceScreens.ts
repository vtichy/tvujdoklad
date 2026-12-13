export type Screen =
  | 'overview'
  | 'issued'
  | 'received'
  | 'receipts'
  | 'contacts'
  | 'incomeTax'
  | 'vat'
  | 'payments'
  | 'profile'
  | 'activity'
  | 'data';

export type NavigationItem = [Screen, string];

const navigationItems: NavigationItem[] = [
  ['overview', 'Přehled'],
  ['issued', 'Vydané faktury'],
  ['received', 'Přijaté faktury'],
  ['receipts', 'Účtenky'],
  ['payments', 'Úhrady'],
  ['contacts', 'Kontakty'],
  ['vat', 'DPH a KH'],
  ['incomeTax', 'Daň z příjmů'],
  ['activity', 'Historie změn'],
  ['data', 'Vaše data'],
  ['profile', 'Profil'],
];

export interface NavigationGroup {
  /** Null for the ungrouped first entry. */
  label: string | null;
  items: NavigationItem[];
}

const groups: Array<[string | null, Screen[]]> = [
  [null, ['overview']],
  ['Doklady', ['issued', 'received', 'receipts', 'payments', 'contacts']],
  ['Daně', ['vat', 'incomeTax']],
  ['Evidence', ['activity', 'data', 'profile']],
];

const vatPayerScreens: Screen[] = ['vat', 'received', 'receipts'];

const isScreen = (value: unknown): value is Screen =>
  navigationItems.some(([key]) => key === value);

export type DocumentScreen = Extract<Screen, 'issued' | 'received' | 'receipts'>;

export const isDocumentScreen = (value: string): value is DocumentScreen =>
  value === 'issued' || value === 'received' || value === 'receipts';

/** A cloud or checkout return always lands on the data screen; otherwise the remembered one. */
export function initialScreen(search: string, remembered: string | null): Screen {
  const query = new URLSearchParams(search);
  if (query.has('checkout') || query.has('cloud')) return 'data';
  return isScreen(remembered) ? remembered : 'overview';
}

/** The screen a recovered editor returns to, unless a cloud or checkout return decides it. */
export function recoveredScreen(search: string, saved: string): Screen | null {
  const query = new URLSearchParams(search);
  if (query.has('cloud') || query.has('checkout')) return null;
  return isScreen(saved) ? saved : null;
}

export function visibleNavigation(vatPayer: boolean): NavigationItem[] {
  return navigationItems.filter(([key]) => vatPayer || !vatPayerScreens.includes(key));
}

/** The visible navigation in the groups the sidebar shows; empty groups are left out. */
export function navigationGroups(navigation: NavigationItem[]): NavigationGroup[] {
  return groups
    .map(([label, screens]) => ({
      label,
      items: navigation.filter(([key]) => screens.includes(key)),
    }))
    .filter((group) => group.items.length > 0);
}

export interface UnsavedWork {
  incomeTax: boolean;
  invoice: boolean;
  contact: boolean;
  payment: boolean;
}

/** The question to confirm before leaving a screen with unsaved work, or null. */
export function leaveWarning(screen: Screen, unsaved: UnsavedWork): string | null {
  if (screen === 'incomeTax' && unsaved.incomeTax)
    return 'Přiznání má neuložené změny. Zahodit je a přejít jinam?';
  if (isDocumentScreen(screen) && unsaved.invoice)
    return 'Máte neuložené změny dokladu. Opravdu přejít na jinou sekci?';
  if (screen === 'contacts' && unsaved.contact)
    return 'Máte neuložené změny kontaktu. Opravdu přejít na jinou sekci?';
  if (screen === 'payments' && unsaved.payment)
    return 'Máte neuložený koncept úhrady. Opravdu přejít na jinou sekci?';
  return null;
}

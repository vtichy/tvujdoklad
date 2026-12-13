export type ThemeChoice = 'system' | 'light' | 'dark';

const key = 'tvujdoklad.theme';

/** The appearance the owner picked on this device; `system` follows the device setting. */
export function themeChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(key);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, choice);
  } catch {
    /* The choice still applies to this page. */
  }
  applyTheme(choice);
}

/** Puts the choice on the root element, where the colour tokens read it. */
export function applyTheme(choice: ThemeChoice = themeChoice()) {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
}

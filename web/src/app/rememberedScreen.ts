const screenKey = 'tvujdoklad.screen';
const cloudReturnKey = 'tvujdoklad.cloud-return';

/** The screen this tab showed last, so a reload returns to it. */
export function rememberedScreen(): string | null {
  try {
    return sessionStorage.getItem(screenKey);
  } catch {
    return null;
  }
}

export function rememberScreen(screen: string) {
  try {
    sessionStorage.setItem(screenKey, screen);
  } catch {
    /* Optional tab navigation state. */
  }
}

/** The screen to return to when the owner closes the cloud dialog. */
export function rememberCloudReturn(screen: string) {
  sessionStorage.setItem(cloudReturnKey, screen);
}

/**
 * Remembers the screen to show after the cloud dialog: the preferred one, else the screen the
 * dialog was opened from, else the last screen.
 */
export function restoreScreenAfterCloud(preferred: string | null | undefined) {
  const target =
    preferred ??
    sessionStorage.getItem(cloudReturnKey) ??
    sessionStorage.getItem(screenKey) ??
    'issued';
  sessionStorage.setItem(screenKey, target);
  sessionStorage.removeItem(cloudReturnKey);
}

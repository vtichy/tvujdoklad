type UmamiPayload = {
  website: string;
  hostname: string;
  url: string;
  title: string;
  screen: string;
  language: string;
};
declare global {
  interface Window {
    umami?: { track: (payload: UmamiPayload) => void };
  }
}
const key = 'tvujdoklad.analytics.v1';

export function analyticsChoice(): boolean | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value?.version === 1 &&
      typeof value.allowed === 'boolean' &&
      Date.now() - value.at < 180 * 86400000
      ? value.allowed
      : null;
  } catch {
    return null;
  }
}
export function setAnalyticsChoice(allowed: boolean) {
  localStorage.setItem(key, JSON.stringify({ version: 1, allowed, at: Date.now() }));
  if (!allowed) {
    document.getElementById('dock-umami')?.remove();
    delete window.umami;
  }
}
export function trackPublicPage(path: string) {
  const website = import.meta.env.VITE_UMAMI_WEBSITE_ID;
  const host = import.meta.env.VITE_UMAMI_URL;
  if (!website || !host || analyticsChoice() !== true || path === '/app') return;
  const track = () => {
    if (analyticsChoice() === true && location.pathname !== '/app')
      window.umami?.track({
        website,
        hostname: location.hostname,
        url: path,
        title: 'Tvůj Doklad',
        screen: `${screen.width}x${screen.height}`,
        language: navigator.language,
      });
  };
  if (document.getElementById('dock-umami')) {
    track();
    return;
  }
  const script = document.createElement('script');
  script.id = 'dock-umami';
  script.async = true;
  script.src = `${host.replace(/\/$/, '')}/script.js`;
  script.dataset.websiteId = website;
  script.dataset.autoTrack = 'false';
  script.onload = track;
  document.head.appendChild(script);
}

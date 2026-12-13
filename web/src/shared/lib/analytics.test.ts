import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsChoice, setAnalyticsChoice, trackPublicPage } from './analytics';

describe('public page analytics consent', () => {
  beforeEach(() => {
    localStorage.clear();
    document.getElementById('dock-umami')?.remove();
    delete window.umami;
    vi.stubEnv('VITE_UMAMI_WEBSITE_ID', 'test-website');
    vi.stubEnv('VITE_UMAMI_URL', 'https://analytics.example.test');
    history.replaceState(null, '', '/');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('loads no tracker before consent, after refusal or within the ledger', () => {
    trackPublicPage('/');
    expect(document.getElementById('dock-umami')).toBeNull();
    setAnalyticsChoice(false);
    trackPublicPage('/');
    expect(document.getElementById('dock-umami')).toBeNull();
    setAnalyticsChoice(true);
    history.replaceState(null, '', '/app');
    trackPublicPage('/app');
    expect(document.getElementById('dock-umami')).toBeNull();
  });

  it('tracks only the public path and stops when consent is withdrawn before the script loads', () => {
    setAnalyticsChoice(true);
    history.replaceState(null, '', '/?email=private@example.test');
    trackPublicPage('/');
    const script = document.getElementById('dock-umami') as HTMLScriptElement;
    expect(script.dataset.autoTrack).toBe('false');
    const track = vi.fn();
    window.umami = { track };
    script.dispatchEvent(new Event('load'));
    expect(track).toHaveBeenCalledWith(expect.objectContaining({ url: '/', title: 'Tvůj Doklad' }));
    expect(JSON.stringify(track.mock.calls)).not.toContain('private@');
    setAnalyticsChoice(false);
    expect(window.umami).toBeUndefined();
    expect(document.getElementById('dock-umami')).toBeNull();
    script.dispatchEvent(new Event('load'));
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('asks again when consent is older than 180 days', () => {
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now - 181 * 86400000);
    setAnalyticsChoice(true);
    vi.restoreAllMocks();
    expect(analyticsChoice()).toBeNull();
  });
});

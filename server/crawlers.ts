import { isbot, isbotMatch } from 'isbot';

/**
 * Crawlers run no scripts and give no consent, so the browser tracker never sees them. The server
 * reports their visits to a separate Umami website: only the path and the crawler's name, never
 * the request of a person.
 */
export function crawlerReporter(
  analyticsUrl: string,
  websiteId: string,
  hostname: string,
  provider: typeof fetch,
) {
  const endpoint = analyticsUrl && websiteId ? `${analyticsUrl.replace(/\/+$/, '')}/api/send` : '';

  return function reportCrawler(userAgent: string | undefined, path: string) {
    const crawler = endpoint && crawlerName(userAgent);
    if (!crawler) return;
    const visit = {
      type: 'event',
      payload: {
        website: websiteId,
        hostname,
        url: path,
        title: crawler,
        language: '',
        screen: '',
      },
    };
    provider(endpoint, {
      method: 'POST',
      // Umami discards requests whose own user agent looks automated.
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64)',
      },
      body: JSON.stringify(visit),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  };
}

/** `Googlebot`, `GPTBot` or `facebookexternalhit` when named, otherwise the detected pattern. */
function crawlerName(userAgent: string | undefined) {
  if (!userAgent || !isbot(userAgent)) return null;
  const named = userAgent.match(/[a-z][\w.-]*?(bot|crawler|spider|externalhit|fetcher)\b/i);
  return named?.[0] ?? isbotMatch(userAgent);
}

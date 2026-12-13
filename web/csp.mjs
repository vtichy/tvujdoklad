export function contentSecurityPolicy(privatePage, analyticsUrl = '') {
  const analytics = analyticsUrl ? new URL(analyticsUrl) : null;
  if (analytics && analytics.protocol !== 'https:')
    throw new Error('Analytics URL must use HTTPS.');
  const trackingOrigin = !privatePage && analytics ? ` ${analytics.origin}` : '';
  return `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'${trackingOrigin}; style-src 'self' 'unsafe-inline'; connect-src 'self' https://ares.gov.cz${trackingOrigin}; img-src 'self' data: blob:; font-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
}

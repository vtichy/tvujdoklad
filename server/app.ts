import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, resolve } from 'node:path';
import { contentSecurityPolicy } from '../web/csp.mjs';
import { json, serveStatic } from './http.ts';
import { renderPublicSite } from './public-site.ts';
import { crawlerReporter } from './crawlers.ts';
import { Store } from './store.ts';
import { defaultConfig, type ServerConfig } from './config.ts';
import { HttpError, reject } from './auth.ts';
import { AccountMail } from './mail.ts';
import { Billing } from './billing.ts';
import {
  authRoutes,
  clientConfig,
  extendSession,
  signedInAccount,
  type Account,
} from './routes/auth.ts';
import { billingRoutes } from './routes/billing.ts';
import { aiRoutes } from './routes/ai.ts';
import { storageRoutes } from './routes/storage.ts';
import { exchangeRateRoutes } from './routes/exchange-rates.ts';
import { vatRegistryRoutes } from './routes/vat-registry.ts';

export interface ServerContext {
  config: ServerConfig;
  store: Store;
  billing: Billing;
  mail: AccountMail;
  provider: typeof fetch;
}
/** Routes are keyed by `METHOD /path`. */
export type Route = (request: IncomingMessage, response: ServerResponse, url: URL) => Promise<void>;
export type AccountRoute = (
  request: IncomingMessage,
  response: ServerResponse,
  who: Account,
) => Promise<void>;

// Financial records remain client-side. The paid extraction route handles only the explicitly uploaded input.
const accountPaths =
  /^\/api\/(auth\/(me|logout|password|setup)|billing\/(status|checkout|confirm|cancel)|ai\/extract|storage\/(vault|blobs\/[^/]+))$/;

export function createDockServer(
  options: Partial<ServerConfig> = {},
  provider: typeof fetch = fetch,
  staticRoot = resolve('web/dist'),
) {
  const config = { ...defaultConfig(), ...options };
  if (config.publicUrl !== new URL(config.publicUrl).origin)
    throw new Error('Public URL must be an exact origin.');
  const store = new Store(config.database);
  const billing = new Billing(store, config, provider);
  const mail = new AccountMail(store, config, provider);
  const mailTimer = setInterval(() => {
    void mail.flush();
  }, 60_000);
  mailTimer.unref();

  const context: ServerContext = { config, store, billing, mail, provider };
  const auth = authRoutes(context);
  const payments = billingRoutes(context);
  const storage = storageRoutes(context);
  const publicRoutes = new Map(
    Object.entries({
      ...exchangeRateRoutes(context),
      ...vatRegistryRoutes(context),
      ...auth.publicRoutes,
      ...payments.publicRoutes,
    }),
  );
  const accountRoutes = new Map(
    Object.entries({
      ...auth.accountRoutes,
      ...payments.accountRoutes,
      ...aiRoutes(context),
      ...storage.accountRoutes,
    }),
  );

  const reportCrawler = crawlerReporter(
    config.analyticsUrl,
    config.crawlerWebsiteId,
    new URL(config.publicUrl).hostname,
    provider,
  );
  // Rendered on the first request, when the public origin is final.
  let publicSite: ReturnType<typeof renderPublicSite> | undefined;

  async function dispatch(request: IncomingMessage, response: ServerResponse, url: URL) {
    if (url.pathname === '/api/health' && request.method === 'GET')
      return json(response, 200, { status: 'ok' });
    const publicHost = new URL(config.publicUrl).host;
    // One address per page: the www alias moves readers and crawlers to the public origin.
    if (request.headers.host === `www.${publicHost}`) {
      response.writeHead(301, { Location: config.publicUrl + url.pathname + url.search });
      response.end();
      return;
    }
    if (request.headers.host !== publicHost) reject(403, 'INVALID_HOST', 'Host is not allowed.');
    const path = url.pathname;
    if (
      !['GET', 'HEAD'].includes(request.method ?? '') &&
      path !== '/api/billing/webhook' &&
      request.headers.origin !== config.publicUrl
    )
      reject(403, 'INVALID_ORIGIN', 'Request origin is not allowed.');

    const publicRoute = publicRoutes.get(`${request.method} ${path}`);
    if (publicRoute) return publicRoute(request, response, url);

    if (path.startsWith('/api/')) {
      if (!accountPaths.test(path)) reject(404, 'NOT_FOUND', 'Endpoint not found.');
      const who = signedInAccount(store, request);
      const expectedAccount = request.headers['x-tvujdoklad-account'];
      if (expectedAccount && expectedAccount !== who.id)
        reject(409, 'ACCOUNT_CHANGED', 'The signed-in account changed.');
      extendSession(store, request);
      const accountRoute = accountRoutes.get(`${request.method} ${path}`);
      if (accountRoute) return accountRoute(request, response, who);
      if (await storage.blob(request, response, who, path)) return;
      reject(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    }

    if (!['GET', 'HEAD'].includes(request.method ?? ''))
      reject(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
    if (path === '/index.html') {
      response.writeHead(301, { Location: `${config.publicUrl}/${url.search}` });
      response.end();
      return;
    }
    publicSite ??= renderPublicSite(staticRoot, clientConfig(config), config.publicUrl);
    const site = await publicSite;
    if (path.length > 1 && path.endsWith('/')) {
      const canonical = path.replace(/\/+$/, '') || '/';
      if (canonical === '/app' || (site && Object.hasOwn(site.files, canonical))) {
        response.writeHead(301, { Location: config.publicUrl + canonical + url.search });
        response.end();
        return;
      }
    }
    const page = site && Object.hasOwn(site.files, path) ? site.files[path] : null;
    if (path === '/app') response.setHeader('X-Robots-Tag', 'noindex');
    const unknown = site && path !== '/app' && !extname(path);
    if (!page && !unknown) return serveStatic(request, response, path, staticRoot);
    reportCrawler(request.headers['user-agent'], path);
    response.writeHead(page ? 200 : 404, {
      ...(page && path.endsWith('.md')
        ? { Link: `<${config.publicUrl}${path.slice(0, -3)}>; rel="canonical"` }
        : {}),
      'Content-Type': page?.type ?? 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    response.end(request.method === 'HEAD' ? undefined : (page?.body ?? site!.notFound));
  }

  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Frame-Options', 'DENY');
    try {
      // A target such as `//` is not a path; it must be refused, not stop the process.
      const url =
        URL.parse(request.url ?? '/', config.publicUrl) ??
        reject(400, 'BAD_REQUEST', 'Invalid request target.');
      response.setHeader(
        'Content-Security-Policy',
        contentSecurityPolicy(url.pathname.startsWith('/app'), config.analyticsUrl),
      );
      await dispatch(request, response, url);
    } catch (error) {
      failure(response, error);
    }
  });
  server.requestTimeout = 60000;
  server.headersTimeout = 10000;
  server.on('close', () => clearInterval(mailTimer));
  return { server, store, config, mail };
}

function failure(response: ServerResponse, error: unknown) {
  if (response.headersSent) {
    response.destroy();
    return;
  }
  if (
    error instanceof Error &&
    ['REMOTE_WRITE_CONFLICT', 'REMOTE_OBJECT_CONFLICT', 'ATTACHMENT_MISSING'].includes(
      error.message,
    )
  )
    json(response, 409, {
      code: error.message,
      message: 'Encrypted storage changed or a referenced object is missing.',
    });
  else if (error instanceof HttpError)
    json(response, error.status, { code: error.code, message: error.message });
  else {
    const validation =
      error instanceof Error &&
      ['INVALID_VAULT', 'UNSUPPORTED_VAULT_VERSION', 'VAULT_TOO_LARGE'].includes(error.message);
    if (!validation)
      console.error('Request failed:', error instanceof Error ? error.name : 'UnknownError');
    json(response, validation ? 400 : 500, {
      code: validation ? 'INVALID_CIPHERTEXT' : 'REQUEST_FAILED',
      message: validation ? 'Invalid encrypted archive.' : 'Request could not be completed.',
    });
  }
}

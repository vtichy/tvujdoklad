import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
export function offlinePlugin(): Plugin {
  return {
    name: 'tvujdoklad-offline',
    apply: (_config, env) => env.command === 'build' && !env.isSsrBuild,
    async closeBundle() {
      const assets = (await readdir('dist/assets')).map((name) => `/assets/${name}`);
      const fonts = (await readdir('dist/fonts'))
        .filter((name) => /\.(?:ttf|woff2)$/.test(name))
        .map((name) => `/fonts/${name}`);
      const files = [
        '/',
        '/app',
        '/manifest.webmanifest',
        '/icon.svg',
        '/apple-touch-icon.png',
        '/icon-512.png',
        '/demo-ledger.json',
        ...assets,
        ...fonts,
      ];
      const version = createHash('sha256')
        .update(workerSource(files, ''))
        .update(await readFile('dist/index.html'))
        .digest('hex')
        .slice(0, 16);
      await writeFile('dist/sw.js', workerSource(files, version));
    },
  };
}

export function workerSource(files: string[], version: string) {
  return `
const CACHE = 'tvujdoklad-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
// Keep older bundles available to tabs that are still editing with that version.
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const navigation = event.request.mode === 'navigate';
  if (!navigation && !FILES.includes(url.pathname) && !url.pathname.startsWith('/assets/')) return;
  event.respondWith((async () => {
    // An unchanged asset keeps its name across releases, but an older cache may hold it with
    // outdated response headers. Older caches only serve bundles missing from this release.
    if (url.pathname.startsWith('/assets/')) {
      const current = await caches.open(CACHE);
      const asset = await current.match(url.pathname) || await caches.match(url.pathname);
      if (asset) return asset;
    }
    try {
      const response = await fetch(event.request, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error('APP_FETCH_FAILED');
      return response;
    } catch {
      const key = navigation ? (url.pathname.startsWith('/app') ? '/app' : '/') : url.pathname;
      const cache = await caches.open(CACHE);
      const cached = await cache.match(key) || await caches.match(key);
      if (cached) return cached;
      return Response.error();
    }
  })());
});
`;
}

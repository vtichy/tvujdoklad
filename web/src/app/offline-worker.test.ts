// @vitest-environment node
import { runInNewContext } from 'node:vm';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { workerSource } from '../../offline-plugin';

function worker(source = workerSource(['/', '/app', '/assets/current.js'], 'current')) {
  const handlers = new Map<string, (event: unknown) => void>();
  const cached = new Response('offline application');
  const match = vi.fn().mockResolvedValue(cached);
  const matchAnyVersion = vi.fn().mockResolvedValue(cached);
  const addAll = vi.fn<(requests: Request[]) => Promise<void>>().mockResolvedValue(undefined);
  const network = vi.fn().mockResolvedValue(new Response('current application'));
  const skipWaiting = vi.fn().mockResolvedValue(undefined);
  const claim = vi.fn().mockResolvedValue(undefined);
  const origin = 'https://example.test';
  runInNewContext(source, {
    self: {
      location: { origin },
      skipWaiting,
      clients: { claim },
      addEventListener: (name: string, handler: (event: unknown) => void) =>
        handlers.set(name, handler),
    },
    caches: { open: async () => ({ match, addAll }), match: matchAnyVersion },
    fetch: network,
    URL,
    Response,
    AbortSignal,
    Request: class extends Request {
      constructor(input: string, options: RequestInit) {
        super(new URL(input, origin), options);
      }
    },
  });
  async function dispatch(name: string, request?: object) {
    let result: Promise<unknown> | undefined;
    handlers.get(name)!({
      request,
      respondWith: (pending: Promise<unknown>) => {
        result = pending;
      },
      waitUntil: (pending: Promise<unknown>) => {
        result = pending;
      },
    });
    return (await result) as Response | undefined;
  }
  const navigate = () =>
    dispatch('fetch', { url: `${origin}/app`, method: 'GET', mode: 'navigate' });
  return {
    dispatch,
    navigate,
    network,
    match,
    matchAnyVersion,
    addAll,
    skipWaiting,
    claim,
    cached,
  };
}

it('opens the current online application even when an older page is cached', async () => {
  const app = worker();
  expect(await (await app.navigate())!.text()).toBe('current application');
  expect(app.network.mock.calls[0][1].cache).toBe('no-store');
  expect(app.match).not.toHaveBeenCalled();
});

it.each(['network', 'server'])(
  'uses the saved application only after a %s failure',
  async (failure) => {
    const app = worker();
    if (failure === 'server') app.network.mockResolvedValue(new Response('', { status: 503 }));
    else app.network.mockRejectedValue(new Error(failure));
    expect(await app.navigate()).toBe(app.cached);
    expect(app.network).toHaveBeenCalledOnce();
  },
);

it('opens the saved application after a hanging request reaches its timeout', async () => {
  const timeout = new AbortController();
  const clock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
  try {
    const app = worker();
    app.network.mockImplementation(
      (_request: unknown, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal!.reason));
        }),
    );
    const navigation = app.navigate();
    expect(clock).toHaveBeenCalledWith(10000);
    expect(app.match).not.toHaveBeenCalled();
    timeout.abort(new DOMException('Request timed out', 'TimeoutError'));
    expect(await navigation).toBe(app.cached);
  } finally {
    clock.mockRestore();
  }
});

it('activates an update after caching its complete bundle, without waiting for old tabs to close', async () => {
  const app = worker();
  await app.dispatch('install');
  expect(app.addAll).toHaveBeenCalledOnce();
  expect(app.skipWaiting).toHaveBeenCalledOnce();
  await app.dispatch('activate');
  expect(app.claim).toHaveBeenCalledOnce();
});

it('includes every self-hosted UI font in the installed offline bundle', async () => {
  const stylesheet = await readFile(new URL('./styles/fonts.css', import.meta.url), 'utf8');
  const requiredFonts = [...stylesheet.matchAll(/url\('([^']+)'\)/g)]
    .map((match) => match[1])
    .filter((path) => path.startsWith('/fonts/'));
  expect(requiredFonts.length).toBeGreaterThan(0);
  const directory = await mkdtemp(join(tmpdir(), 'tvujdoklad-offline-'));
  try {
    await mkdir(join(directory, 'dist/assets'), { recursive: true });
    await cp(new URL('../../public/fonts', import.meta.url), join(directory, 'dist/fonts'), {
      recursive: true,
    });
    await writeFile(join(directory, 'dist/index.html'), 'application shell');
    const plugin = fileURLToPath(new URL('../../offline-plugin.ts', import.meta.url));
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { offlinePlugin } from ${JSON.stringify(plugin)}; await offlinePlugin().closeBundle();`,
      ],
      { cwd: directory },
    );
    const app = worker(await readFile(join(directory, 'dist/sw.js'), 'utf8'));
    await app.dispatch('install');
    const downloaded = app.addAll.mock.calls[0][0].map((request) => new URL(request.url).pathname);
    expect(downloaded).toEqual(expect.arrayContaining(requiredFonts));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('does not activate an update whose offline bundle could not be downloaded', async () => {
  const app = worker();
  app.addAll.mockRejectedValue(new Error('Incomplete download'));
  await expect(app.dispatch('install')).rejects.toThrow('Incomplete download');
  expect(app.skipWaiting).not.toHaveBeenCalled();
});

it('does not intercept account or financial API requests', async () => {
  const app = worker();
  expect(
    await app.dispatch('fetch', { url: 'https://example.test/api/storage', method: 'GET' }),
  ).toBeUndefined();
  expect(app.network).not.toHaveBeenCalled();
});

it('reuses immutable hashed assets while checking the main page online', async () => {
  const app = worker();
  const response = await app.dispatch('fetch', {
    url: 'https://example.test/assets/current.js',
    method: 'GET',
    mode: 'cors',
  });
  expect(response).toBe(app.cached);
  expect(app.network).not.toHaveBeenCalled();
});

it('prefers the current release over an older cached copy of the same asset', async () => {
  const app = worker();
  app.matchAnyVersion.mockResolvedValue(new Response('copy from an older release'));
  const response = await app.dispatch('fetch', {
    url: 'https://example.test/assets/current.js',
    method: 'GET',
    mode: 'cors',
  });
  expect(response).toBe(app.cached);
});

it('keeps serving an older bundle to a tab that still uses it', async () => {
  const app = worker();
  const olderBundle = new Response('older bundle');
  app.match.mockResolvedValue(undefined);
  app.matchAnyVersion.mockResolvedValue(olderBundle);
  const response = await app.dispatch('fetch', {
    url: 'https://example.test/assets/older.js',
    method: 'GET',
    mode: 'cors',
  });
  expect(response).toBe(olderBundle);
});

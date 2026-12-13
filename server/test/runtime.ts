import { HostedRemote } from '../../core/src/remote.ts';
import { createDockServer } from '../app.ts';
export async function running(
  options: Parameters<typeof createDockServer>[0] = {},
  provider: typeof fetch = fetch,
) {
  const emails: { to: { email: string }[]; text: string; subject: string }[] = [];
  const mailProvider: typeof fetch = async (input, init) => {
    if (
      String(input) ===
      'https://api.scaleway.com/transactional-email/v1alpha1/regions/fr-par/emails'
    ) {
      emails.push(JSON.parse(init!.body as string));
      return Response.json({ emails: [{ id: 'synthetic-mail' }] });
    }
    return provider(input, init);
  };
  const runtime = createDockServer(
    {
      database: ':memory:',
      mailKey: 'synthetic-test-mail-key',
      mailProject: 'synthetic-test-project',
      mailFrom: 'sender@example.test',
      publicUrl: 'http://127.0.0.1:0',
      registrationOpen: true,
      selfHosted: true,
      secureCookies: false,
      ...options,
    },
    mailProvider,
  );
  await new Promise<void>((resolve) => runtime.server.listen(0, '127.0.0.1', resolve));
  const port = (runtime.server.address() as { port: number }).port;
  runtime.config.publicUrl = `http://127.0.0.1:${port}`;
  return {
    ...runtime,
    origin: runtime.config.publicUrl,
    async emailCode(email: string) {
      await runtime.mail.flush();
      const message = emails.findLast(
        (item) =>
          item.to.some((recipient) => recipient.email === email) && /\n\n\d{8}\n/.test(item.text),
      );
      if (!message) throw new Error('Test email not found.');
      return message.text.match(/\n\n(\d{8})\n/)![1];
    },
    close: async () => {
      runtime.server.closeAllConnections();
      await new Promise<void>((resolve) => runtime.server.close(() => resolve()));
      runtime.store.close();
    },
  };
}

export function apiClient(origin: string, requestOrigin = origin) {
  let cookie = '';
  const request: typeof fetch = async (input, options) => {
    const headers = new Headers(options?.headers);
    if (!headers.has('Origin')) headers.set('Origin', requestOrigin);
    if (!headers.has('Cookie')) headers.set('Cookie', cookie);
    const response = await fetch(String(input).startsWith('http') ? input : origin + input, {
      ...options,
      headers,
    });
    const next = response.headers.get('set-cookie');
    if (next) cookie = next.split(';')[0];
    return response;
  };
  const api = (path: string, value?: unknown, method?: string) =>
    request('/api/' + path, {
      method: method ?? (value === undefined ? 'GET' : 'POST'),
      headers: value === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
  return { request, api };
}

export async function accountRemote(client: ReturnType<typeof apiClient>) {
  const account = await (await client.api('auth/me')).json();
  const { setup } = await (await client.api('auth/setup')).json();
  return new HostedRemote(client.request, '/api/storage', account.id, setup?.id);
}

export async function saveEvidence(
  session: import('../../core/src/vault.ts').VaultSession,
  remote: HostedRemote,
) {
  const envelope = await session.archive();
  const current = await remote.read();
  for (const [id, blob] of Object.entries(envelope.blobs ?? {})) await remote.writeBlob(id, blob);
  const remoteRevision = await remote.write(
    envelope,
    current?.revision ?? null,
    Object.keys(envelope.blobs ?? {}),
  );
  return { remoteRevision };
}

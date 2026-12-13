import { validateEnvelope, type Sealed, type VaultEnvelope } from './crypto.ts';
export interface RemoteVault {
  envelope: VaultEnvelope;
  revision: string;
  editor: Sealed | null;
}
export interface VaultRemote {
  dispose?(): void;
  read(): Promise<RemoteVault | null>;
  readBlob(id: string): Promise<Sealed | null>;
  writeBlob(id: string, sealed: Sealed): Promise<void>;
  write(
    envelope: VaultEnvelope,
    expected: string | null,
    objects: string[],
    editor?: Sealed,
  ): Promise<string>;
}

export class RemoteRequestError extends Error {
  readonly status: number;
  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

export class HostedRemote implements VaultRemote {
  private snapshot: RemoteVault | null = null;
  private generation = 0;
  dispose() {
    this.generation++;
    this.snapshot = null;
  }
  private readonly request: typeof fetch;
  private readonly base: string;
  private readonly accountId: string | undefined;
  private readonly setupId: string | undefined;
  private readonly assertCurrent: (() => void) | undefined;
  constructor(
    request: typeof fetch = fetch,
    base = '/api/storage',
    accountId?: string,
    setupId?: string,
    assertCurrent?: () => void,
  ) {
    this.request = request;
    this.base = base;
    this.accountId = accountId;
    this.setupId = setupId;
    this.assertCurrent = assertCurrent;
  }
  private async call(path: string, body?: unknown, etag?: string): Promise<Response> {
    this.assertCurrent?.();
    const request = this.request;
    const response = await request(this.base + path, {
      method: body === undefined ? 'GET' : 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
      headers: {
        ...(this.setupId ? { 'X-Tvujdoklad-Setup': this.setupId } : {}),
        ...(etag ? { 'If-None-Match': etag } : {}),
        ...(this.accountId ? { 'X-Tvujdoklad-Account': this.accountId } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    this.assertCurrent?.();
    const error = response.ok
      ? null
      : ((await response
          .clone()
          .json()
          .catch(() => ({}))) as { code?: string });
    this.assertCurrent?.();
    const expectedReadStatus =
      body === undefined &&
      ((response.status === 404 && (path !== '/vault' || error?.code === 'REMOTE_VAULT_MISSING')) ||
        (response.status === 304 && etag !== undefined));
    if (!response.ok && !expectedReadStatus) {
      this.snapshot = null;
      throw new RemoteRequestError(error?.code ?? 'REMOTE_REQUEST_FAILED', response.status);
    }
    return response;
  }
  async read(): Promise<RemoteVault | null> {
    const generation = this.generation;
    const cached = this.snapshot;
    const response = await this.call(
      '/vault',
      undefined,
      cached ? `"${cached.revision}"` : undefined,
    );
    if (generation !== this.generation) throw new Error('ACCOUNT_CHANGED');
    if (response.status === 404) {
      this.snapshot = null;
      return null;
    }
    if (response.status === 304 && cached) return structuredClone(cached);
    const body = (await response.json()) as {
      envelope: unknown;
      revision: string;
      editor?: Sealed | null;
    };
    this.assertCurrent?.();
    if (generation !== this.generation) throw new Error('ACCOUNT_CHANGED');
    let envelope: VaultEnvelope;
    try {
      envelope = validateEnvelope(body.envelope);
    } catch {
      throw new Error('REMOTE_VAULT_INVALID');
    }
    const vault = { envelope, revision: body.revision, editor: body.editor ?? null };
    this.snapshot = structuredClone(vault);
    return vault;
  }
  async readBlob(id: string): Promise<Sealed | null> {
    const response = await this.call(`/blobs/${encodeURIComponent(id)}`);
    const blob = response.status === 404 ? null : ((await response.json()) as Sealed);
    this.assertCurrent?.();
    return blob;
  }
  async writeBlob(id: string, sealed: Sealed): Promise<void> {
    await this.call(`/blobs/${encodeURIComponent(id)}`, sealed);
  }
  async write(
    envelope: VaultEnvelope,
    expected: string | null,
    objects: string[],
    editor?: Sealed,
  ): Promise<string> {
    const generation = this.generation;
    const { blobs: _blobs, ...manifest } = envelope;
    void _blobs;
    const previous = this.snapshot?.revision === expected ? this.snapshot.envelope.records : null;
    const records = Object.fromEntries(
      Object.entries(manifest.records).filter(
        ([id, value]) => previous?.[id]?.iv !== value.iv || previous?.[id]?.data !== value.data,
      ),
    );
    const response = await this.call('/vault', {
      envelope: { ...manifest, records },
      expected,
      objects,
      recordIds: Object.keys(manifest.records),
      ...(editor === undefined ? {} : { editor }),
    });
    const { revision } = (await response.json()) as { revision: string };
    this.assertCurrent?.();
    if (generation !== this.generation) throw new Error('ACCOUNT_CHANGED');
    this.snapshot = {
      envelope: structuredClone(manifest),
      revision,
      editor: editor ?? this.snapshot?.editor ?? null,
    };
    return revision;
  }
}

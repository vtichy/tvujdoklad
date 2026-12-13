import test from 'node:test';
import assert from 'node:assert/strict';
import { HostedRemote } from '../src/remote.ts';

test('cloud access calls the provided browser fetch function without changing its receiver', async () => {
  const request: typeof fetch = async function (this: unknown, input, options) {
    assert.equal(this, undefined, 'Browser fetch rejects a foreign receiver');
    assert.equal(input, '/api/storage/vault');
    assert.equal(options?.credentials, 'same-origin');
    return new Response(JSON.stringify({ code: 'REMOTE_VAULT_MISSING' }), { status: 404 });
  };
  assert.equal(await new HostedRemote(request).read(), null);
});

test('a missing cloud attachment is readable as absent but a failed upload must reject', async () => {
  const remote = new HostedRemote(async () =>
    Response.json({ code: 'NOT_FOUND' }, { status: 404 }),
  );
  assert.equal(await remote.readBlob('synthetic-original'), null);
  await assert.rejects(
    remote.writeBlob('synthetic-original', { iv: 'encrypted-iv', data: 'encrypted-data' }),
    { message: 'NOT_FOUND' },
  );
});

test('an unexpected not-modified response cannot confirm an attachment upload', async () => {
  const remote = new HostedRemote(async () => new Response(null, { status: 304 }));
  await assert.rejects(
    remote.writeBlob('synthetic-original', { iv: 'encrypted-iv', data: 'encrypted-data' }),
    { message: 'REMOTE_REQUEST_FAILED' },
  );
});

test('missing cloud API, unavailable storage and expired authentication remain failures, not an empty vault', async () => {
  for (const [status, code] of [
    [404, 'NOT_FOUND'],
    [503, 'STORAGE_UNAVAILABLE'],
    [401, 'AUTHENTICATION_REQUIRED'],
  ] as const) {
    const remote = new HostedRemote(async () => Response.json({ code }, { status }));
    await assert.rejects(remote.read(), { message: code, status });
  }
});

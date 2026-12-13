import { encodeArchive } from '@tvujdoklad/core/sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { running, apiClient as client, accountRemote } from './runtime.ts';
import { ArchiveStorage } from '../../core/src/archive.ts';
import { VaultSession } from '../../core/src/vault.ts';
import { HostedRemote } from '../../core/src/remote.ts';
import { saveEvidence } from './runtime.ts';
import { emptyLedger } from '../../core/src/model.ts';
import { MAX_VAULT_BYTES } from '../../core/src/limits.ts';

const accountPassword = 'Separate account password 2026!';
async function register(
  c: ReturnType<typeof client>,
  email: string,
  runtime: Awaited<ReturnType<typeof running>>,
  setup?: { id: string; kind: string; sourceId: string | null },
) {
  const response = await c.api('auth/register', {
    email,
    password: accountPassword,
    acceptedVersion: runtime.config.legalVersion,
    setup,
  });
  assert.equal(response.status, 200);
  assert.equal(
    (await c.api('auth/verify-email', { email, code: await runtime.emailCode(email) })).status,
    200,
  );
  const login = await c.api('auth/login', { email, password: accountPassword });
  assert.equal(login.status, 200);
  return login.json();
}
test('hosted storage keeps only ciphertext, restores originals on another runtime and protects concurrent writes and account boundaries', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dock-storage-test-'));
  const runtime = await running({ database: join(directory, 'accounts.sqlite') });
  try {
    const alice = client(runtime.origin),
      bob = client(runtime.origin);
    await register(alice, 'alice-storage@example.test', runtime);
    await register(bob, 'bob-storage@example.test', runtime);
    await assert.rejects(
      new HostedRemote(alice.request, '/api/storage', crypto.randomUUID()).read(),
      /ACCOUNT_CHANGED/,
    );
    const source = new VaultSession(new ArchiveStorage());
    const data = emptyLedger();
    data.profile.issuer.firstName = 'Secret customer identity';
    const password = 'Vault secret never transmitted to storage!';
    const recovery = await source.create(password, data);
    const id = crypto.randomUUID();
    const original = new TextEncoder().encode('%PDF-secret-content');
    await source.mutate(async (data, files) => {
      data.attachments.push({
        id,
        invoiceId: null,
        fileName: 'secret-invoice.pdf',
        mimeType: 'application/pdf',
        createdAt: new Date().toISOString(),
        ...(await files.put(id, original)),
      });
    });
    const transfers: { path: string; status: number; body: string | undefined }[] = [];
    const tracked: typeof fetch = async (input, options) => {
      const response = await alice.request(input, options);
      transfers.push({
        path: String(input),
        status: response.status,
        body: options?.body as string | undefined,
      });
      return response;
    };
    const { setup } = await (await alice.api('auth/setup')).json();
    const remote = new HostedRemote(tracked, '/api/storage', undefined, setup.id);
    let checkpoint = await saveEvidence(source, remote);
    const stored = await remote.read();
    assert(stored);
    assert.equal(transfers.at(-1)!.status, 304);
    const encrypted =
      JSON.stringify(runtime.store.db.prepare('SELECT content FROM manifest').all()) +
      JSON.stringify(runtime.store.db.prepare('SELECT iv,data FROM ciphertext').all());
    for (const text of [
      password,
      recovery,
      'Secret customer identity',
      'secret-invoice.pdf',
      '%PDF-secret-content',
    ])
      assert(!encrypted.includes(text));
    assert.equal(await new HostedRemote(bob.request).read(), null);
    assert.equal(await new HostedRemote(bob.request).readBlob(id), null);
    const target = new VaultSession(new ArchiveStorage());
    await target.restore(await encodeArchive(stored.envelope), recovery, true, (id) =>
      remote.readBlob(id),
    );
    assert.deepEqual(Array.from(await target.attachment(id)), Array.from(original));
    assert.equal((await target.read()).profile.issuer.firstName, 'Secret customer identity');
    await source.mutate((data) => {
      data.profile.issuer.firstName = 'Second version';
    });
    checkpoint = await saveEvidence(source, remote);
    const upload = JSON.parse(
      transfers.filter((item) => item.body && item.path.endsWith('/vault')).at(-1)!.body!,
    );
    assert.equal(Object.keys(upload.envelope.records).length, 2);
    assert(upload.recordIds.length > 2);
    await assert.rejects(
      remote.write(stored.envelope, stored.revision, [id]),
      /REMOTE_WRITE_CONFLICT/,
    );
    runtime.config.quotaBytes = 1;
    await source.mutate((data) => {
      data.profile.issuer.firstName = 'Quota rejection';
    });
    await assert.rejects(saveEvidence(source, remote), /STORAGE_QUOTA_EXCEEDED/);
    runtime.config.quotaBytes = MAX_VAULT_BYTES;
    const before = (await remote.read())!;
    const expected = (await source.manifest()).revision;
    await source.replace(before.envelope, expected, (id) => remote.readBlob(id));
    const nextRecovery = await source.changePassword(password, 'Changed vault password 2026!');
    checkpoint = await saveEvidence(source, remote);
    const changed = (await remote.read())!;
    const recovered = new VaultSession(new ArchiveStorage());
    await recovered.restore(await encodeArchive(changed.envelope), nextRecovery, true, (id) =>
      remote.readBlob(id),
    );
    assert.deepEqual(Array.from(await recovered.attachment(id)), Array.from(original));
    assert.deepEqual(await remote.readBlob(id), await source.encryptedAttachment(id));
    await source.mutate((data) => {
      data.attachments = [];
    });
    checkpoint = await saveEvidence(source, remote);
    assert(await remote.readBlob(id));
    const historyRestore = new VaultSession(new ArchiveStorage());
    const afterDeletion = (await remote.read())!;
    await historyRestore.restore(
      await encodeArchive(afterDeletion.envelope),
      nextRecovery,
      true,
      (id) => remote.readBlob(id),
    );
    const previousVersion = (await historyRestore.read()).history.at(-2)!.id;
    await historyRestore.restoreVersion(
      previousVersion,
      (await historyRestore.manifest()).revision,
    );
    assert.deepEqual(Array.from(await historyRestore.attachment(id)), Array.from(original));
    await runtime.store.backup(join(directory, 'backup.sqlite'));
    const bytes = await readFile(join(directory, 'backup.sqlite'));
    assert(!bytes.includes(Buffer.from('Secret customer identity')));
    // Start an independent server from a restored copy, never over the working database.
    const restored = await running({ database: join(directory, 'backup.sqlite') });
    const restoredSession = new VaultSession(new ArchiveStorage());
    try {
      const restoredClient = client(restored.origin);
      assert.equal(
        (
          await restoredClient.api('auth/login', {
            email: 'alice-storage@example.test',
            password: accountPassword,
          })
        ).status,
        200,
      );
      const restoredRemote = new HostedRemote(restoredClient.request);
      const snapshot = await restoredRemote.read();
      await restoredSession.restore(
        await encodeArchive(snapshot!.envelope),
        nextRecovery,
        true,
        (id) => restoredRemote.readBlob(id),
      );
      assert.deepEqual(await restoredSession.read(), await source.read());
      await restoredSession.restoreVersion(
        previousVersion,
        (await restoredSession.manifest()).revision,
      );
      assert.deepEqual(Array.from(await restoredSession.attachment(id)), Array.from(original));
    } finally {
      restoredSession.lock();
      await restored.close();
    }
    const bad = await alice.api(
      'storage/vault',
      { envelope: { secret: password }, expected: checkpoint.remoteRevision },
      'PUT',
    );
    assert.equal(bad.status, 400);
    const denied = await fetch(runtime.origin + '/api/storage/vault', {
      method: 'PUT',
      headers: { Origin: 'https://attacker.example', 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(denied.status, 403);
  } finally {
    await runtime.close();
    await rm(directory, { recursive: true, force: true });
  }
});
test('expiry blocks uploads while account recovery revokes sessions and preserves encrypted downloads', async () => {
  const runtime = await running();
  try {
    const alice = client(runtime.origin),
      oldSession = client(runtime.origin);
    await register(alice, 'alice-recovery@example.test', runtime);
    await oldSession.api('auth/login', {
      email: 'alice-recovery@example.test',
      password: accountPassword,
    });
    const session = new VaultSession(new ArchiveStorage());
    await session.create('Independent vault password 2026!');
    const remote = await accountRemote(alice);
    await saveEvidence(session, remote);
    runtime.config.selfHosted = false;
    assert((await remote.read()) !== null);
    await assert.rejects(
      remote.write(await session.manifest(), (await remote.read())!.revision, []),
      /SUBSCRIPTION_REQUIRED/,
    );
    await alice.api('auth/forgot-password', { email: 'alice-recovery@example.test' });
    const recovered = await alice.api('auth/reset-password', {
      email: 'alice-recovery@example.test',
      password: 'A new separate account password 2026!',
      code: await runtime.emailCode('alice-recovery@example.test'),
    });
    assert.equal(recovered.status, 200);
    assert.equal((await oldSession.api('auth/me')).status, 401);
    assert.equal(
      (
        await alice.api('auth/login', {
          email: 'alice-recovery@example.test',
          password: 'A new separate account password 2026!',
        })
      ).status,
      200,
    );
    assert((await remote.read()) !== null);
  } finally {
    await runtime.close();
  }
});

test('reserves a pending setup across devices without replacing an existing cloud', async () => {
  const runtime = await running();
  try {
    const original = client(runtime.origin);
    const source = new VaultSession(new ArchiveStorage());
    await source.create('Synthetic local evidence password 2026!');
    const envelope = await source.archive();
    const setup = { id: crypto.randomUUID(), kind: 'transfer', sourceId: envelope.id };
    const account = await register(original, 'setup@example.test', runtime, setup);
    const other = client(runtime.origin);
    await other.api('auth/login', { email: 'setup@example.test', password: accountPassword });
    assert.deepEqual(await (await original.api('auth/setup')).json(), { setup });
    assert.deepEqual(await (await other.api('auth/setup')).json(), { setup });
    assert.deepEqual(await (await other.api('auth/setup')).json(), { setup });
    await assert.rejects(
      new HostedRemote(original.request).write(envelope, null, []),
      /SETUP_SOURCE_REQUIRED/,
    );
    assert.equal(await new HostedRemote(other.request).read(), null);
    const target = new HostedRemote(original.request, '/api/storage', account.id, setup.id);
    const revision = await target.write(envelope, null, []);
    assert.equal((await new HostedRemote(other.request).read())?.envelope.id, envelope.id);
    await assert.rejects(target.write(envelope, null, []), /REMOTE_WRITE_CONFLICT/);
    assert.equal((await target.read())?.revision, revision);
    source.lock();
  } finally {
    await runtime.close();
  }
});

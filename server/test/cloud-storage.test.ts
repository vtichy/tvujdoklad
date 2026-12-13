import { test } from 'node:test';
import assert from 'node:assert/strict';
import { running, apiClient, accountRemote } from './runtime.ts';
import { CloudVaultStorage } from '../../core/src/cloud-storage.ts';
import { HostedRemote } from '../../core/src/remote.ts';
import { VaultSession } from '../../core/src/vault.ts';
import { changeVaultPassword } from '../../core/src/crypto.ts';
import { MAX_VAULT_BYTES } from '../../core/src/limits.ts';

const password = 'Synthetic direct storage password 2026!';
async function account(runtime: Awaited<ReturnType<typeof running>>) {
  const client = apiClient(runtime.origin);
  const email = `direct-${crypto.randomUUID()}@example.test`;
  assert.equal(
    (
      await client.api('auth/register', {
        email,
        password,
        acceptedVersion: runtime.config.legalVersion,
      })
    ).status,
    200,
  );
  await client.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
  const identity = await (await client.api('auth/login', { email, password })).json();
  const remote = await accountRemote(client);
  return { client, remote, identity };
}
async function open(remote: HostedRemote) {
  const storage = new CloudVaultStorage(remote, await remote.read());
  const session = new VaultSession(storage);
  await session.unlock(password);
  return { session, storage };
}

test('a newer queued draft survives a history restore and a fresh server read', async () => {
  const runtime = await running();
  let release = () => {};
  try {
    const { client, remote } = await account(runtime);
    const seed = new VaultSession(new CloudVaultStorage(remote, null));
    await seed.create(password);
    const id = crypto.randomUUID();
    await seed.mutate(async (data, files) => {
      data.attachments.push({
        id,
        invoiceId: null,
        fileName: 'synthetic.txt',
        mimeType: 'text/plain',
        createdAt: '2026-01-01T00:00:00Z',
        ...(await files.put(id, new Uint8Array([1, 2, 3]))),
      });
    });
    await seed.mutate((data) => {
      data.profile.issuer.city = 'Later city';
    });
    let arrived = () => {};
    const entered = new Promise<void>((resolve) => {
      arrived = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { session } = await open(
      new HostedRemote(async (input, init) => {
        if (String(input).includes('/blobs/') && (!init?.method || init.method === 'GET')) {
          arrived();
          await gate;
        }
        return client.request(input, init);
      }),
    );
    const data = await session.read();
    const restoring = session.restoreVersion(
      data.history.at(-1)!.id,
      (await session.manifest()).revision,
    );
    await entered;
    const draft = { number: 'NEW-AFTER-RESTORE' };
    const saving = session.saveEditor(draft);
    release();
    await Promise.all([restoring, saving]);
    const fresh = await open(new HostedRemote(client.request));
    assert.deepEqual(await fresh.session.loadEditor(), draft);
    assert.deepEqual(await fresh.session.attachment(id), new Uint8Array([1, 2, 3]));
  } finally {
    release();
    await runtime.close();
  }
});

test('queued draft, committed change and newer draft persist in submission order', async () => {
  const runtime = await running();
  try {
    const { client, remote } = await account(runtime);
    const session = new VaultSession(new CloudVaultStorage(remote, null));
    await session.create(password);
    await Promise.all([
      session.saveEditor({ number: 'OLD' }),
      session.mutate(
        (data) => {
          data.profile.issuer.city = 'Committed city';
        },
        { clearEditor: true },
      ),
      session.saveEditor({ number: 'NEW' }),
    ]);
    const { session: fresh } = await open(new HostedRemote(client.request));
    assert.equal((await fresh.read()).profile.issuer.city, 'Committed city');
    assert.equal((await fresh.read()).history.length, 1);
    assert.deepEqual(await fresh.loadEditor(), { number: 'NEW' });
  } finally {
    await runtime.close();
  }
});

test('a save refused because another device committed first succeeds when repeated and keeps both changes', async () => {
  const runtime = await running();
  try {
    const { client, remote } = await account(runtime);
    const first = new VaultSession(new CloudVaultStorage(remote, null));
    await first.create(password);
    const second = (await open(new HostedRemote(client.request))).session;
    await first.mutate((data) => {
      data.profile.issuer.city = 'First device';
    });
    const operation = { id: crypto.randomUUID(), fingerprint: 'a'.repeat(64) };
    const save = () =>
      second.mutate(
        (data) => {
          data.profile.issuer.street = 'Second device';
        },
        { operation },
      );

    await assert.rejects(save(), /REMOTE_WRITE_CONFLICT/);
    await save();

    const { issuer } = (await (await open(new HostedRemote(client.request))).session.read())
      .profile;
    assert.equal(issuer.city, 'First device');
    assert.equal(issuer.street, 'Second device');
  } finally {
    await runtime.close();
  }
});

test('direct server commits retain history originals and one encrypted draft on a fresh device; draft and domain CAS reject other writers', async () => {
  const runtime = await running();
  try {
    const { client, remote } = await account(runtime);
    const storage = new CloudVaultStorage(remote, null);
    const session = new VaultSession(storage);
    await session.create(password);
    const stale = await open(new HostedRemote(client.request));
    const initial = (await remote.read())!;
    await session.saveEditor({ number: 'Unconfirmed document', amount: '123.45' });
    const drafted = (await remote.read())!;
    assert.equal(drafted.envelope.revision, initial.envelope.revision);
    assert.notEqual(drafted.revision, initial.revision);
    await assert.rejects(
      stale.session.saveEditor({ number: 'Other draft' }),
      /REMOTE_WRITE_CONFLICT/,
    );
    const id = crypto.randomUUID();
    const original = new TextEncoder().encode('Synthetic private original');
    await session.mutate(async (data, files) => {
      data.profile.issuer.city = 'Confirmed city';
      data.attachments.push({
        id,
        invoiceId: null,
        fileName: 'synthetic.txt',
        mimeType: 'text/plain',
        createdAt: '2026-01-01T00:00:00Z',
        ...(await files.put(id, original)),
      });
    });
    await session.mutate((data) => {
      data.attachments = [];
    });
    const fresh = await open(new HostedRemote(client.request));
    assert.deepEqual(await fresh.session.loadEditor(), {
      number: 'Unconfirmed document',
      amount: '123.45',
    });
    const data = await fresh.session.read();
    assert.equal(data.profile.issuer.city, 'Confirmed city');
    assert(data.history.length >= 2);
    assert(await new HostedRemote(client.request).readBlob(id));
    const previous = data.history.at(-2)!;
    await fresh.session.restoreVersion(previous.id, (await fresh.session.manifest()).revision);
    assert.deepEqual(await fresh.session.attachment(id), original);
    assert.equal(await fresh.session.loadEditor(), null);
    const encrypted = JSON.stringify(
      runtime.store.db.prepare('SELECT iv,data FROM ciphertext').all(),
    );
    assert(!encrypted.includes('Confirmed city'));
    assert(!encrypted.includes('Unconfirmed document'));
    assert.equal(
      (await client.api('storage/blobs/editor-state%3Acloud', { iv: 'bad', data: 'bad' }, 'PUT'))
        .status,
      400,
    );
    session.lock();
    storage.dispose();
    stale.session.lock();
    stale.storage.dispose();
    fresh.session.lock();
    fresh.storage.dispose();
  } finally {
    await runtime.close();
  }
});

for (const failure of ['before-commit', 'after-ack', 'blob-staging'] as const) {
  test(`direct write handles ${failure} without duplicating a committed operation`, async () => {
    const runtime = await running();
    try {
      const { client, remote } = await account(runtime);
      const seed = new CloudVaultStorage(remote, null);
      const initial = new VaultSession(seed);
      await initial.create(password);
      let armed = true;
      const request: typeof fetch = async (input, init) => {
        const path = String(input);
        const selected =
          init?.method === 'PUT' &&
          (failure === 'blob-staging' ? path.includes('/blobs/') : path.endsWith('/vault'));
        if (selected && armed) {
          armed = false;
          if (failure === 'after-ack') await client.request(input, init);
          throw new TypeError('Synthetic lost connection');
        }
        return client.request(input, init);
      };
      const destination = new HostedRemote(request);
      const active = await open(destination);
      const id = crypto.randomUUID();
      const operation = { id: crypto.randomUUID(), fingerprint: 'b'.repeat(64) };
      const action = async (
        data: Awaited<ReturnType<VaultSession['read']>>,
        files: Parameters<Parameters<VaultSession['mutate']>[0]>[1],
      ) => {
        data.profile.issuer.city = 'One successful operation';
        data.attachments.push({
          id,
          invoiceId: null,
          fileName: 'synthetic.txt',
          mimeType: 'text/plain',
          createdAt: '2026-01-01T00:00:00Z',
          ...(await files.put(id, new Uint8Array([1, 2, 3]))),
        });
        return id;
      };
      if (failure === 'after-ack')
        assert.equal(await active.session.mutate(action, { operation, clearEditor: true }), id);
      else {
        await assert.rejects(active.session.mutate(action, { operation, clearEditor: true }));
        assert.equal((await active.session.read()).attachments.length, 0);
        assert.equal(await active.session.mutate(action, { operation, clearEditor: true }), id);
      }
      assert.equal(await active.session.mutate(action, { operation, clearEditor: true }), id);
      const fresh = await open(new HostedRemote(client.request));
      const result = await fresh.session.read();
      assert.equal(result.attachments.length, 1);
      assert.equal(result.operationReceipts.length, 1);
      assert.equal(result.history.length, 1);
      assert.deepEqual(await fresh.session.attachment(id), new Uint8Array([1, 2, 3]));
      assert.equal(await fresh.session.loadEditor(), null);
    } finally {
      await runtime.close();
    }
  });
}

test('password replacement preserves editor, rejects stale draft token, and expired access exports without a write', async () => {
  const runtime = await running();
  try {
    const { client, remote, identity } = await account(runtime);
    const storage = new CloudVaultStorage(remote, null);
    const session = new VaultSession(storage);
    await session.create(password);
    await session.saveEditor({ number: 'Retained password draft' });
    const before = (await remote.read())!;
    const replacement = await changeVaultPassword(before.envelope, password, password + ' changed');
    assert.equal(
      (
        await client.api('auth/password', {
          currentPassword: password,
          password: 'a'.repeat(64),
          expected: before.revision,
          envelope: { ...replacement.envelope, records: {} },
          recordIds: Object.keys(replacement.envelope.records),
        })
      ).status,
      200,
    );
    await client.api('auth/login', { email: identity.email, password: 'a'.repeat(64) });
    const currentRemote = new HostedRemote(client.request);
    const after = (await currentRemote.read())!;
    assert.deepEqual(after.editor, before.editor);
    runtime.config.selfHosted = false;
    const reader = new VaultSession(new CloudVaultStorage(currentRemote, after));
    await reader.unlock(replacement.recovery, true);
    assert.deepEqual(await reader.loadEditor(), { number: 'Retained password draft' });
    assert((await reader.export()).length > 0);
    await assert.rejects(
      reader.saveEditor({ number: 'Denied new draft' }),
      /SUBSCRIPTION_REQUIRED/,
    );
    assert.deepEqual((await currentRemote.read())!.editor, before.editor);
  } finally {
    await runtime.close();
  }
});

test('editor CAS acknowledgment is exact after a lost response and quota/reference failures roll back manifest and editor together', async () => {
  const runtime = await running();
  try {
    const { client, remote } = await account(runtime);
    const initial = new VaultSession(new CloudVaultStorage(remote, null));
    await initial.create(password);
    let drop = true;
    const intercepted = new HostedRemote(async (input, init) => {
      const response = await client.request(input, init);
      if (drop && init?.method === 'PUT' && String(input).endsWith('/vault')) {
        drop = false;
        throw new TypeError('Lost editor acknowledgment');
      }
      return response;
    });
    const current = await open(intercepted);
    await current.session.saveEditor({ number: 'Exactly acknowledged editor' });
    const saved = (await remote.read())!;
    const fresh = await open(new HostedRemote(client.request));
    assert.deepEqual(await fresh.session.loadEditor(), { number: 'Exactly acknowledged editor' });
    runtime.config.quotaBytes = 1;
    await assert.rejects(
      current.session.saveEditor({ number: 'Quota must not overwrite editor' }),
      /STORAGE_QUOTA_EXCEEDED/,
    );
    assert.deepEqual(await remote.read(), saved);
    runtime.config.quotaBytes = MAX_VAULT_BYTES;
    const missing = await client.api(
      'storage/vault',
      {
        envelope: saved.envelope,
        expected: saved.revision,
        objects: [crypto.randomUUID()],
        recordIds: Object.keys(saved.envelope.records),
        editor: saved.editor,
      },
      'PUT',
    );
    assert.equal(missing.status, 409);
    assert.deepEqual(await remote.read(), saved);
    assert.equal(
      (
        await client.api(
          'storage/vault',
          {
            envelope: saved.envelope,
            expected: saved.revision,
            objects: [],
            recordIds: Object.keys(saved.envelope.records),
            editor: null,
          },
          'PUT',
        )
      ).status,
      400,
    );
    assert.equal((await client.api('storage/vault')).headers.get('cache-control'), 'no-store');
  } finally {
    await runtime.close();
  }
});

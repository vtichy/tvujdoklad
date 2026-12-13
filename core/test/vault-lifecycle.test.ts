import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveStorage } from '../src/archive.ts';
import type { Sealed, VaultEnvelope } from '../src/crypto.ts';
import { VaultSession } from '../src/vault.ts';

const password = 'Synthetic lifecycle archive password 2026!';

function barrier() {
  let signal!: () => void;
  let release!: () => void;
  const entered = new Promise<void>((resolve) => {
    signal = resolve;
  });
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    entered,
    release,
    wait: async () => {
      signal();
      await released;
    },
  };
}

class PausedStorage extends ArchiveStorage {
  nextRead: ReturnType<typeof barrier> | null = null;
  nextWrite: ReturnType<typeof barrier> | null = null;
  writes = 0;

  override async read() {
    const pause = this.nextRead;
    this.nextRead = null;
    const snapshot = await super.read();
    await pause?.wait();
    return snapshot;
  }

  override async write(
    envelope: VaultEnvelope,
    expected: string | null,
    blobs?: Record<string, Sealed>,
  ) {
    this.writes++;
    const pause = this.nextWrite;
    this.nextWrite = null;
    await pause?.wait();
    await super.write(envelope, expected, blobs);
  }
}

async function archive() {
  const source = new VaultSession(new ArchiveStorage());
  await source.create(password);
  return source.archive();
}

for (const operation of ['create', 'unlock', 'resume', 'restore'] as const) {
  test(`lock cancels ${operation} while its initial storage read is pending`, async () => {
    const storage = new PausedStorage();
    const events: string[] = [];
    const session = new VaultSession(storage, (event) => events.push(event));
    const source = await archive();
    if (operation !== 'create') await storage.write(source, null);
    if (operation !== 'create') await session.unlock(password);
    const token = operation === 'resume' ? await session.resumeToken() : null;
    const before = await storage.read();
    const writes = storage.writes;
    const pause = barrier();
    storage.nextRead = pause;
    const pending =
      operation === 'create'
        ? session.create(password)
        : operation === 'unlock'
          ? session.unlock(password)
          : operation === 'resume'
            ? session.resume(token!)
            : session.restore(source, password, false, undefined, true);
    await pause.entered;
    session.lock();
    events.length = 0;
    const rejected = assert.rejects(pending, /VAULT_LOCKED/);
    pause.release();
    await rejected;
    assert.equal(session.unlocked, false);
    assert.deepEqual(events, []);
    assert.equal(storage.writes, writes);
    assert.deepEqual(await storage.read(), before);
    await assert.rejects(session.read(), /VAULT_LOCKED/);
  });
}

for (const operation of ['create', 'unlock', 'resume', 'restore'] as const) {
  test(`lock during ${operation} cryptography prevents its final activation`, async (context) => {
    const storage = new PausedStorage();
    const events: string[] = [];
    const session = new VaultSession(storage, (event) => events.push(event));
    const source = await archive();
    if (operation !== 'create') {
      await storage.write(source, null);
      await session.unlock(password);
    }
    const token = operation === 'resume' ? await session.resumeToken() : null;
    const before = await storage.read();
    const writes = storage.writes;
    const pause = barrier();
    const method = operation === 'create' ? 'encrypt' : 'decrypt';
    const crypt = crypto.subtle[method].bind(crypto.subtle);
    let paused = false;
    context.mock.method(crypto.subtle, method, async (...args: Parameters<typeof crypt>) => {
      const result = await crypt(args[0], args[1], args[2]);
      if (!paused) {
        paused = true;
        await pause.wait();
      }
      return result;
    });
    const pending =
      operation === 'create'
        ? session.create(password)
        : operation === 'unlock'
          ? session.unlock(password)
          : operation === 'resume'
            ? session.resume(token!)
            : session.restore(source, password, false, undefined, true);
    await pause.entered;
    session.lock();
    events.length = 0;
    const rejected = assert.rejects(pending, /VAULT_LOCKED/);
    pause.release();
    await rejected;
    assert.equal(session.unlocked, false);
    assert.deepEqual(events, []);
    assert.equal(storage.writes, writes);
    assert.deepEqual(await storage.read(), before);
  });
}

test('lock during replacement approval prevents external preparation and local writes', async () => {
  const storage = new PausedStorage();
  const session = new VaultSession(storage);
  await session.create(password);
  const before = await storage.read();
  const writes = storage.writes;
  let prepared = false;
  await assert.rejects(
    session.restore(await archive(), password, false, undefined, true, {
      approveReplacement: async () => {
        session.lock();
        return true;
      },
      beforeWrite: async () => {
        prepared = true;
      },
    }),
    /VAULT_LOCKED/,
  );
  assert.equal(prepared, false);
  assert.equal(session.unlocked, false);
  assert.equal(storage.writes, writes);
  assert.deepEqual(await storage.read(), before);
});

test('lock during restore preparation prevents replacing the working evidence', async () => {
  const storage = new PausedStorage();
  const events: string[] = [];
  const session = new VaultSession(storage, (event) => events.push(event));
  await session.create(password);
  const before = await storage.read();
  const writes = storage.writes;
  const replacement = await archive();
  const pause = barrier();
  const pending = session.restore(replacement, password, false, undefined, true, {
    beforeWrite: pause.wait,
  });
  await pause.entered;
  session.lock();
  events.length = 0;
  const rejected = assert.rejects(pending, /VAULT_LOCKED/);
  pause.release();
  await rejected;
  assert.equal(session.unlocked, false);
  assert.deepEqual(events, []);
  assert.equal(storage.writes, writes);
  assert.deepEqual(await storage.read(), before);
  const reopened = new VaultSession(storage);
  await reopened.unlock(password);
  assert.equal((await reopened.manifest()).id, before!.id);
});

for (const operation of ['create', 'restore'] as const) {
  test(`lock after ${operation} enters storage.write prevents activation even if storage commits`, async () => {
    const storage = new PausedStorage();
    const events: string[] = [];
    const session = new VaultSession(storage, (event) => events.push(event));
    const source = await archive();
    const pause = barrier();
    storage.nextWrite = pause;
    const pending =
      operation === 'create' ? session.create(password) : session.restore(source, password);
    await pause.entered;
    session.lock();
    events.length = 0;
    const rejected = assert.rejects(pending, /VAULT_LOCKED/);
    pause.release();
    await rejected;
    assert.equal(session.unlocked, false);
    assert.deepEqual(events, []);
    assert.ok(await storage.read());
    const reopened = new VaultSession(storage);
    await reopened.unlock(password);
    assert.equal(reopened.unlocked, true);
  });
}

for (const operation of ['unlock', 'resume', 'restore'] as const) {
  test(`an older ${operation} cannot reactivate its archive after a newer restore`, async () => {
    const storage = new PausedStorage();
    const events: string[] = [];
    const session = new VaultSession(storage, (event) => events.push(event));
    await session.create(password);
    const original = await session.archive();
    const token = await session.resumeToken();
    const replacement = await archive();
    const pause = barrier();
    storage.nextRead = pause;
    const pending =
      operation === 'unlock'
        ? session.unlock(password)
        : operation === 'resume'
          ? session.resume(token)
          : session.restore(original, password, false, undefined, true);
    await pause.entered;
    await session.restore(replacement, password, false, undefined, true);
    events.length = 0;
    const writes = storage.writes;
    const rejected = assert.rejects(pending, /VAULT_LOCKED/);
    pause.release();
    await rejected;
    assert.equal(session.unlocked, true);
    assert.equal((await session.manifest()).id, replacement.id);
    await session.read();
    assert.deepEqual(events, []);
    assert.equal(storage.writes, writes);
  });
}

test('starting a newer opening cancels a prepared restore before the newer opening completes', async () => {
  const storage = new PausedStorage();
  const session = new VaultSession(storage);
  await session.create(password);
  const original = await storage.read();
  const replacement = await archive();
  const preparation = barrier();
  const restoring = session.restore(replacement, password, false, undefined, true, {
    beforeWrite: preparation.wait,
  });
  await preparation.entered;
  const opening = barrier();
  storage.nextRead = opening;
  const unlocking = session.unlock(password);
  await opening.entered;
  const rejected = assert.rejects(restoring, /VAULT_LOCKED/);
  preparation.release();
  await rejected;
  assert.deepEqual(await storage.read(), original);
  opening.release();
  await unlocking;
  assert.equal((await session.manifest()).id, original!.id);
});

test('a stale read cannot cancel a newer unlock after the owner locks the evidence', async () => {
  const storage = new PausedStorage();
  const session = new VaultSession(storage);
  await session.create(password);
  const reading = barrier();
  storage.nextRead = reading;
  const oldRead = session.read();
  await reading.entered;
  session.lock();
  const opening = barrier();
  storage.nextRead = opening;
  const unlocking = session.unlock(password);
  await opening.entered;
  const rejected = assert.rejects(oldRead, /VAULT_LOCKED/);
  reading.release();
  await rejected;
  opening.release();
  await unlocking;
  assert.equal(session.unlocked, true);
  await session.read();
});

test('reopening the same revision retains its working draft and emits the existing unlocked event', async () => {
  const storage = new PausedStorage();
  const events: string[] = [];
  const session = new VaultSession(storage, (event) => events.push(event), 'lifecycle');
  await session.create(password);
  const source = await session.archive();
  const draft = { incomplete: true, number: 'SYNTHETIC-DRAFT' };
  await session.saveEditor(draft);
  const writes = storage.writes;
  session.lock();
  events.length = 0;
  assert.equal(await session.restore(source, password, false, undefined, true), true);
  assert.equal(session.unlocked, true);
  assert.deepEqual(await session.loadEditor(), draft);
  assert.equal(storage.writes, writes);
  assert.deepEqual(events, ['dock:unlocked']);
});

for (const operation of ['unlock', 'resume', 'restore'] as const) {
  test(`a departed opening cannot activate the same archive through ${operation}`, async () => {
    const storage = new PausedStorage();
    const session = new VaultSession(storage);
    await session.create(password);
    const envelope = (await storage.read())!;
    const token = await session.resumeToken();
    session.lock();
    let valid = true;
    const options = {
      assertCurrent: () => {
        if (!valid) throw new Error('DEPARTED_ACCOUNT');
      },
    };
    const initialRead = barrier();
    const activationRead = barrier();
    storage.nextRead = initialRead;
    const opening =
      operation === 'unlock'
        ? session.unlock(password, false, options)
        : operation === 'resume'
          ? session.resume(token, options)
          : session.restore(envelope, password, false, undefined, true, options);
    const rejected = assert.rejects(opening, /DEPARTED_ACCOUNT/);
    await initialRead.entered;
    storage.nextRead = activationRead;
    initialRead.release();
    await activationRead.entered;
    valid = false;
    activationRead.release();
    await rejected;
    assert.equal(session.unlocked, false);
    assert.deepEqual(await storage.read(), envelope);
    storage.dispose();
  });
}

test('a departed restore is rejected at physical persistence after entering the storage write', async () => {
  const initial = await archive();
  delete initial.blobs;
  const replacement = await archive();
  const pause = barrier();
  let bytes: Uint8Array | null = null;
  let hold = false;
  let valid = true;
  const storage = new ArchiveStorage(undefined, {
    read: async () => bytes,
    replace: async (next, _expected, assertCurrent) => {
      if (hold) await pause.wait();
      assertCurrent?.();
      bytes = next;
    },
  });
  const session = new VaultSession(storage);
  await session.restore(initial, password);
  session.lock();
  hold = true;
  const opening = session.restore(replacement, password, false, undefined, true, {
    assertCurrent: () => {
      if (!valid) throw new Error('DEPARTED_ACCOUNT');
    },
  });
  await pause.entered;
  valid = false;
  pause.release();
  await assert.rejects(opening, /DEPARTED_ACCOUNT/);
  assert.deepEqual(await storage.read(), initial);
  assert.equal(session.unlocked, false);
  storage.dispose();
});

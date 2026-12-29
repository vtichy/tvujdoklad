import test from 'node:test';
import assert from 'node:assert/strict';
import { running, apiClient as client, accountRemote } from './runtime.ts';
import { accountCredential } from '../../core/src/account.ts';
import { ArchiveStorage } from '../../core/src/archive.ts';
import { VaultSession } from '../../core/src/vault.ts';
import { saveEvidence } from './runtime.ts';
import { changeVaultPassword, unlockVault } from '../../core/src/crypto.ts';
import { AccountMail } from '../mail.ts';
import { MAX_VAULT_BYTES } from '../../core/src/limits.ts';

test('operator storage access is independent of a payment, and password changes atomically rewrap data and revoke sessions', async () => {
  const runtime = await running({
    selfHosted: false,
    operatorName: 'Synthetic operator',
    operatorIco: '12345678',
    operatorAddress: 'Synthetic address',
    contactEmail: 'operator@example.test',
  });
  try {
    const alice = client(runtime.origin),
      other = client(runtime.origin);
    const email = 'account@example.test',
      oldPassword = 'Synthetic account password 2026!',
      newPassword = 'Replacement account password 2026!';
    const oldCredential = await accountCredential(email, oldPassword),
      newCredential = await accountCredential(email, newPassword);
    const registered = await alice.api('auth/register', {
      email,
      password: oldCredential,
      acceptedVersion: runtime.config.legalVersion,
    });
    assert.equal(registered.status, 200);
    assert.equal(registered.headers.get('set-cookie'), null);
    assert.equal((await alice.api('auth/me')).status, 401);
    assert.deepEqual(
      await (await alice.api('auth/login', { email, password: oldCredential })).json(),
      { verificationRequired: true },
    );
    assert.equal(
      (await alice.api('auth/verify-email', { email, code: await runtime.emailCode(email) }))
        .status,
      200,
    );
    const login = await alice.api('auth/login', { email, password: oldCredential });
    const { id } = (await login.json()) as { id: string };
    await other.api('auth/login', { email, password: oldCredential });
    assert.equal(runtime.store.paidUntil(id), null);
    const local = new VaultSession(new ArchiveStorage());
    await local.create(oldPassword);
    await local.mutate((data) => {
      data.profile.issuer.firstName = 'Encrypted private owner';
    });
    const remote = await accountRemote(alice);
    await assert.rejects(saveEvidence(local, remote), /SUBSCRIPTION_REQUIRED/);
    runtime.store.db
      .prepare('INSERT INTO storage_grant VALUES(?,?,?,?)')
      .run(crypto.randomUUID(), id, Date.now() + 86400000, 'operator-test');
    assert.equal(runtime.store.paidUntil(id), null);
    const status = (await (await alice.api('billing/status')).json()) as {
      storageEnabled: boolean;
      aiAvailable: boolean;
    };
    assert.equal(status.storageEnabled, true);
    assert.equal(status.aiAvailable, false);
    await saveEvidence(local, remote);
    const stored = (await remote.read())!;
    const replacement = await changeVaultPassword(stored.envelope, oldPassword, newPassword);
    const input = {
      currentPassword: oldCredential,
      password: newCredential,
      envelope: { ...replacement.envelope, records: {} },
      recordIds: Object.keys(replacement.envelope.records),
      expected: crypto.randomUUID(),
    };
    assert.equal((await alice.api('auth/password', input)).status, 409);
    assert.equal((await other.api('auth/login', { email, password: oldCredential })).status, 200);
    assert.equal(
      (await alice.api('auth/password', { ...input, expected: stored.revision })).status,
      200,
    );
    assert.equal((await other.api('auth/me')).status, 401);
    assert.equal((await alice.api('auth/login', { email, password: oldCredential })).status, 401);
    assert.equal((await alice.api('auth/login', { email, password: newCredential })).status, 200);
    const next = (await remote.read())!;
    assert.equal(
      (await unlockVault(next.envelope, newPassword)).data.profile.issuer.firstName,
      'Encrypted private owner',
    );
    await assert.rejects(unlockVault(next.envelope, oldPassword), /VAULT_UNLOCK_FAILED/);
  } finally {
    await runtime.close();
  }
});

test('account mail retries the persisted message from the configured sender and never contains secrets', async () => {
  const runtime = await running();
  try {
    runtime.store.db
      .prepare('INSERT INTO account VALUES(?,?,?,?,?,?)')
      .run('mail-account', 'recipient@example.test', 'hash', Date.now(), 'test', Date.now());
    const config = {
      ...runtime.config,
      mailKey: 'synthetic-provider-key',
      mailProject: 'synthetic-project',
      mailFrom: 'Tvůj Doklad <sender@example.test>',
    };
    const calls: { headers: Record<string, string>; body: string }[] = [];
    const request: typeof fetch = async (_url, options) => {
      calls.push({
        headers: options!.headers as Record<string, string>,
        body: options!.body as string,
      });
      return new Response('{}', { status: calls.length === 1 ? 503 : 200 });
    };
    const first = new AccountMail(runtime.store, config, request);
    first.enqueue('mail-account', 'password-changed');
    await first.flush();
    assert.equal(
      (runtime.store.db.prepare('SELECT sent_at FROM mail_outbox').get() as { sent_at: null })
        .sent_at,
      null,
    );
    runtime.store.db.exec('UPDATE mail_outbox SET next_attempt=0');
    await new AccountMail(runtime.store, config, request).flush();
    assert.equal(calls.length, 2);
    assert.equal(calls[0].body, calls[1].body);
    assert.equal(calls[1].headers['X-Auth-Token'], 'synthetic-provider-key');
    const message = JSON.parse(calls[1].body);
    assert.equal(message.project_id, 'synthetic-project');
    assert.deepEqual(message.from, { name: 'Tvůj Doklad', email: 'sender@example.test' });
    assert.deepEqual(message.to, [{ email: 'recipient@example.test' }]);
    assert.equal(message.subject, 'Heslo k účtu Tvůj Doklad bylo změněno');
    assert(!calls[1].body.includes('synthetic-provider-key'));
    await new AccountMail(runtime.store, config, request).flush();
    assert.equal(calls.length, 2);
  } finally {
    await runtime.close();
  }
});

test('email verification codes expire, allow five attempts and are replaced only after the resend delay', async () => {
  const runtime = await running();
  try {
    const alice = client(runtime.origin);
    const email = 'verification@example.test';
    await alice.api('auth/register', {
      email,
      password: 'Synthetic account password 2026!',
      acceptedVersion: runtime.config.legalVersion,
    });
    const first = await runtime.emailCode(email);
    assert.equal((await alice.api('auth/me')).status, 401);
    runtime.store.db.exec('UPDATE account_challenge SET expires=0');
    assert.equal((await alice.api('auth/verify-email', { email, code: first })).status, 400);
    runtime.store.db.exec('UPDATE account_challenge SET created_at=0');
    await alice.api('auth/request-verification', { email });
    const second = await runtime.emailCode(email);
    await alice.api('auth/request-verification', { email });
    assert.equal(await runtime.emailCode(email), second);
    for (let attempt = 0; attempt < 5; attempt++)
      assert.equal((await alice.api('auth/verify-email', { email, code: 'invalid' })).status, 400);
    assert.equal((await alice.api('auth/verify-email', { email, code: second })).status, 400);
    runtime.store.db.exec('UPDATE account_challenge SET created_at=0');
    await alice.api('auth/request-verification', { email });
    const third = await runtime.emailCode(email);
    assert.equal((await alice.api('auth/verify-email', { email, code: third })).status, 200);
    assert.equal((await alice.api('auth/verify-email', { email, code: third })).status, 400);
  } finally {
    await runtime.close();
  }
});

test('email reset does not disclose unknown accounts, consumes the code once and preserves encrypted evidence', async () => {
  const runtime = await running();
  try {
    const alice = client(runtime.origin),
      other = client(runtime.origin);
    const email = 'reset@example.test';
    const password = 'Synthetic account password 2026!';
    const nextPassword = 'Replacement account password 2026!';
    await alice.api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    const verification = await runtime.emailCode(email);
    assert.equal(
      (
        await alice.api('auth/reset-password', {
          email,
          code: verification,
          password: nextPassword,
        })
      ).status,
      400,
    );
    await alice.api('auth/verify-email', { email, code: verification });
    await alice.api('auth/login', { email, password });
    await other.api('auth/login', { email, password });
    const local = new VaultSession(new ArchiveStorage());
    const recovery = await local.create('Independent evidence password 2026!');
    const remote = await accountRemote(alice);
    await saveEvidence(local, remote);
    const before = await remote.read();
    const known = await alice.api('auth/forgot-password', { email });
    const unknown = await alice.api('auth/forgot-password', { email: 'unknown@example.test' });
    assert.equal(known.status, unknown.status);
    assert.deepEqual(await known.json(), await unknown.json());
    const code = await runtime.emailCode(email);
    assert.equal(
      (await alice.api('auth/reset-password', { email, code, password: nextPassword })).status,
      200,
    );
    assert.equal((await other.api('auth/me')).status, 401);
    assert.equal(
      (await alice.api('auth/reset-password', { email, code, password: nextPassword })).status,
      400,
    );
    assert.equal((await alice.api('auth/login', { email, password })).status, 401);
    assert.equal((await alice.api('auth/login', { email, password: nextPassword })).status, 200);
    const after = await remote.read();
    assert.deepEqual(after, before);
    assert.deepEqual(
      (await unlockVault(after!.envelope, recovery, true)).data,
      (await local.snapshot()).data,
    );
    await assert.rejects(unlockVault(after!.envelope, nextPassword), /VAULT_UNLOCK_FAILED/);
    assert.equal(
      (
        runtime.store.db
          .prepare('SELECT COUNT(*) AS count FROM mail_outbox WHERE code IS NOT NULL')
          .get() as { count: number }
      ).count,
      0,
    );
  } finally {
    await runtime.close();
  }
});

test('hosted registration remains closed until transactional email is configured', async () => {
  const runtime = await running({
    selfHosted: false,
    operatorName: 'Synthetic operator',
    operatorIco: '12345678',
    operatorAddress: 'Synthetic address',
    contactEmail: 'operator@example.test',
    mailKey: '',
    mailProject: '',
    mailFrom: '',
  });
  try {
    const alice = client(runtime.origin);
    assert.equal((await (await alice.api('auth/config')).json()).registrationOpen, false);
    assert.equal(
      (
        await alice.api('auth/register', {
          email: 'closed@example.test',
          password: 'Synthetic account password 2026!',
          acceptedVersion: runtime.config.legalVersion,
        })
      ).status,
      503,
    );
  } finally {
    await runtime.close();
  }
});

test('the email owner can reset a password even if registration verification was interrupted', async () => {
  const runtime = await running();
  try {
    const alice = client(runtime.origin);
    const email = 'interrupted@example.test';
    const password = 'Synthetic account password 2026!';
    await alice.api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    await alice.api('auth/forgot-password', { email });
    const code = await runtime.emailCode(email);
    assert.equal((await alice.api('auth/reset-password', { email, code, password })).status, 200);
    const login = await alice.api('auth/login', { email, password });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).email, email);
    assert.equal((await alice.api('auth/me')).status, 200);
  } finally {
    await runtime.close();
  }
});

test('registration commits its selected source atomically and a failed intent insert leaves no account on a fresh connection', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { Store } = await import('../store.ts');
  const directory = await mkdtemp(join(tmpdir(), 'cloud-registration-'));
  const database = join(directory, 'accounts.sqlite');
  const runtime = await running({ database });
  try {
    const browser = client(runtime.origin);
    const email = 'atomic-register@example.test';
    const input = {
      email,
      password: await accountCredential(email, 'Synthetic registration password 2026!'),
      acceptedVersion: runtime.config.legalVersion,
      setup: { id: crypto.randomUUID(), kind: 'transfer', sourceId: crypto.randomUUID() },
    };
    runtime.store.db.exec(
      "CREATE TRIGGER reject_setup BEFORE INSERT ON account_setup BEGIN SELECT RAISE(ABORT, 'synthetic setup failure'); END",
    );
    assert.equal((await browser.api('auth/register', input)).status, 500);
    const fresh = new Store(database);
    try {
      assert.equal(fresh.db.prepare('SELECT count(*) AS count FROM account').get()!.count, 0);
      assert.equal(fresh.db.prepare('SELECT count(*) AS count FROM account_setup').get()!.count, 0);
    } finally {
      fresh.close();
    }
    runtime.store.db.exec('DROP TRIGGER reject_setup');
    assert.equal((await browser.api('auth/register', input)).status, 200);
    await browser.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    await browser.api('auth/login', { email, password: input.password });
    assert.deepEqual(await (await browser.api('auth/setup')).json(), { setup: input.setup });
    await browser.api('auth/logout', {});
    await browser.api('auth/login', { email, password: input.password });
    assert.deepEqual(await (await browser.api('auth/setup')).json(), { setup: input.setup });
  } finally {
    await runtime.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('logout is idempotent for missing and expired cookies and preserves origin, host and current account binding', async () => {
  const runtime = await running();
  try {
    const browser = client(runtime.origin);
    assert.equal((await browser.api('auth/logout', {})).status, 200);
    const email = 'logout-boundary@example.test';
    const password = await accountCredential(email, 'Synthetic logout password 2026!');
    await browser.api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    await browser.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    const account = await (await browser.api('auth/login', { email, password })).json();
    const logout = (headers: Record<string, string>) =>
      browser.request('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: '{}',
      });
    assert.equal((await logout({ Origin: 'https://other.example.test' })).status, 403);
    const { request } = await import('node:http');
    const wrongHost = await new Promise<number>((resolve, reject) => {
      const call = request(
        runtime.origin + '/api/auth/logout',
        {
          method: 'POST',
          headers: { Host: 'other.example.test', Origin: runtime.origin },
        },
        (response) => {
          response.resume();
          resolve(response.statusCode!);
        },
      );
      call.on('error', reject);
      call.end('{}');
    });
    assert.equal(wrongHost, 403);
    assert.equal((await logout({ 'X-Tvujdoklad-Account': crypto.randomUUID() })).status, 409);
    assert.equal((await browser.api('auth/me')).status, 200);
    runtime.store.db.prepare('UPDATE session SET expires=0').run();
    assert.equal((await browser.api('auth/me')).status, 401);
    const expired = await browser.request('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tvujdoklad-Account': account.id },
      body: JSON.stringify({ sessionRef: account.sessionRef }),
    });
    assert.equal(expired.status, 200);
    assert.equal(expired.headers.get('set-cookie'), null);
    assert.equal(runtime.store.db.prepare('SELECT count(*) AS count FROM session').get()!.count, 0);
    assert.equal((await logout({ 'X-Tvujdoklad-Account': account.id })).status, 200);
  } finally {
    await runtime.close();
  }
});

test('explicit login replaces only its cookie session after valid credentials and logout stays bound to that session', async () => {
  const runtime = await running();
  try {
    const browser = client(runtime.origin);
    const email = 'session-lifetimes@example.test';
    const password = await accountCredential(email, 'Synthetic session password 2026!');
    await browser.api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    await browser.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    const a1 = await (await browser.api('auth/login', { email, password })).json();
    const metadata = await (await browser.api('auth/me')).json();
    assert.equal(metadata.sessionRef, a1.sessionRef);
    assert.match(a1.sessionRef, /^[a-f0-9-]{36}$/);
    assert.equal(
      (await browser.api('auth/login', { email, password: 'incorrect credential' })).status,
      401,
    );
    assert.equal((await (await browser.api('auth/me')).json()).sessionRef, a1.sessionRef);
    const a2 = await (await browser.api('auth/login', { email, password })).json();
    assert.notEqual(a2.sessionRef, a1.sessionRef);
    assert.equal(runtime.store.db.prepare('SELECT count(*) AS count FROM session').get()!.count, 1);
    const logout = (sessionRef: string, accountId = a2.id) =>
      browser.request('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tvujdoklad-Account': accountId },
        body: JSON.stringify({ sessionRef }),
      });
    assert.equal((await logout(a1.sessionRef)).status, 409);
    assert.equal((await browser.api('auth/me')).status, 200);
    assert.equal((await logout(a2.sessionRef, crypto.randomUUID())).status, 409);
    const anonymous = client(runtime.origin);
    assert.equal(
      (
        await anonymous.request('/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tvujdoklad-Account': a2.id },
          body: JSON.stringify({ sessionRef: a2.sessionRef }),
        })
      ).status,
      200,
    );
    assert.equal((await browser.api('auth/me')).status, 200);
    const response = await logout(a2.sessionRef);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal((await browser.api('auth/me')).status, 401);
    assert.equal((await logout(a2.sessionRef)).status, 200);
  } finally {
    await runtime.close();
  }
});

test('a remembered session lasts 30 days from its last use and any other session seven days', async (context) => {
  const runtime = await running();
  try {
    const remembered = client(runtime.origin);
    const ordinary = client(runtime.origin);
    const email = 'remembered-session@example.test';
    const password = await accountCredential(email, 'Synthetic remembered password 2026!');
    await remembered.api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    await remembered.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    const day = 86_400_000;
    const start = Date.now();
    context.mock.timers.enable({ apis: ['Date'], now: start });

    const login = await remembered.api('auth/login', { email, password, remember: true });
    assert.equal((await login.json()).remembered, true);
    const shortLogin = await ordinary.api('auth/login', { email, password });
    assert.equal((await shortLogin.json()).remembered, false);
    assert.ok(shortLogin.headers.getSetCookie().every((cookie) => /Max-Age=604800/.test(cookie)));

    context.mock.timers.setTime(start + 6 * day);
    assert.deepEqual((await ordinary.api('auth/me')).headers.getSetCookie(), []);
    context.mock.timers.setTime(start + 8 * day);
    assert.equal((await ordinary.api('auth/me')).status, 401);

    context.mock.timers.setTime(start + 29 * day);
    const used = await remembered.api('storage/vault');
    const cookies = used.headers.getSetCookie();
    assert.deepEqual(
      cookies.map((cookie) => cookie.split('=')[0]),
      ['dock_session', 'dock_session_ref'],
    );
    assert.ok(cookies.every((cookie) => /Max-Age=2592000/.test(cookie)));
    context.mock.timers.setTime(start + 58 * day);
    assert.equal((await remembered.api('auth/me')).status, 200);
    context.mock.timers.setTime(start + 88 * day + 1);
    assert.equal((await remembered.api('auth/me')).status, 401);
  } finally {
    await runtime.close();
  }
});

test('account stores nothing before its storage is paid and then one quota-bounded encrypted evidence', async () => {
  const runtime = await running({
    selfHosted: false,
    operatorName: 'Synthetic operator',
    operatorIco: '12345678',
    operatorAddress: 'Synthetic address',
    contactEmail: 'operator@example.test',
  });
  try {
    const owner = client(runtime.origin);
    const email = 'initial-storage@example.test';
    const password = await accountCredential(email, 'Synthetic first write password!');
    const source = new VaultSession(new ArchiveStorage());
    await source.create('Synthetic evidence password!');
    const envelope = await source.archive();
    const setup = { id: crypto.randomUUID(), kind: 'transfer', sourceId: envelope.id };
    await owner.api('auth/register', {
      email,
      password,
      setup,
      acceptedVersion: runtime.config.legalVersion,
    });
    assert.equal((await owner.api('auth/me')).status, 401);
    await owner.api('auth/verify-email', { email, code: await runtime.emailCode(email) });
    const sessionRef = crypto.randomUUID();
    const login = await owner.api('auth/login', { email, password, sessionRef });
    const account = await login.json();
    assert.equal(account.sessionRef, sessionRef);
    const cookies = login.headers.getSetCookie();
    assert.ok(
      cookies.some((value) => value.startsWith('dock_session=') && value.includes('HttpOnly')),
    );
    assert.ok(
      cookies.some(
        (value) =>
          value.startsWith(`dock_session_ref=${sessionRef};`) && !value.includes('HttpOnly'),
      ),
    );
    const remote = await accountRemote(owner);
    const { HostedRemote } = await import('../../core/src/remote.ts');
    const blobId = crypto.randomUUID();
    const blob = {
      iv: Buffer.alloc(12).toString('base64'),
      data: Buffer.alloc(32).toString('base64'),
    };
    await assert.rejects(remote.write(envelope, null, []), /SUBSCRIPTION_REQUIRED/);
    await assert.rejects(remote.writeBlob(blobId, blob), /SUBSCRIPTION_REQUIRED/);
    assert.equal(await remote.read(), null);
    const unpaid = await (await owner.api('billing/status')).json();
    assert.equal(unpaid.storageEnabled, false);
    assert.equal(unpaid.aiAvailable, false);

    runtime.store.db
      .prepare('INSERT INTO storage_grant VALUES(?,?,?,?)')
      .run(crypto.randomUUID(), account.id, Date.now() + 60_000, 'Synthetic operator grant');
    const wrong = new HostedRemote(owner.request, '/api/storage', account.id, crypto.randomUUID());
    await assert.rejects(wrong.write(envelope, null, []), /SETUP_SOURCE_REQUIRED/);
    runtime.config.quotaBytes = 1;
    await assert.rejects(remote.writeBlob(blobId, blob), /STORAGE_QUOTA_EXCEEDED/);
    assert.equal(runtime.store.evidence(account.id).blob(blobId), null);
    runtime.config.quotaBytes = MAX_VAULT_BYTES;
    await remote.writeBlob(blobId, blob);
    await remote.writeBlob(blobId, blob);
    await assert.rejects(
      remote.writeBlob(blobId, { ...blob, data: Buffer.alloc(33).toString('base64') }),
      /REMOTE_OBJECT_CONFLICT/,
    );
    runtime.store.transaction(() => {
      const insert = runtime.store.db.prepare("INSERT INTO ciphertext VALUES(?,'blob',?,?,?)");
      for (let index = 1; index < 10000; index++)
        insert.run(account.id, crypto.randomUUID(), Buffer.alloc(12), Buffer.alloc(16));
    });
    await remote.writeBlob(blobId, blob);
    await assert.rejects(remote.writeBlob(crypto.randomUUID(), blob), /TOO_MANY_OBJECTS/);
    runtime.store.db
      .prepare("DELETE FROM ciphertext WHERE scope=? AND kind='blob' AND id!=?")
      .run(account.id, blobId);
    runtime.config.quotaBytes = 1;
    await assert.rejects(remote.write(envelope, null, [blobId]), /STORAGE_QUOTA_EXCEEDED/);
    assert.equal(await remote.read(), null);
    runtime.config.quotaBytes = MAX_VAULT_BYTES;
    const revision = await remote.write(envelope, null, [blobId]);
    assert.equal((await remote.read())?.revision, revision);
    await assert.rejects(remote.write(envelope, null, [blobId]), /REMOTE_WRITE_CONFLICT/);
    assert.equal(runtime.store.paidUntil(account.id), null);
    runtime.config.aiEnabled = true;
    runtime.config.aiKey = 'synthetic-unused';
    runtime.config.aiBaseUrl = 'https://ai.example.test/v1';
    runtime.config.aiModel = 'synthetic-unused';
    runtime.config.aiTestEntitlements = true;
    assert.equal((await owner.api('ai/extract', {})).status, 403);
    assert.equal((await remote.read())?.envelope.id, envelope.id);
    source.lock();
  } finally {
    await runtime.close();
  }
});

test('independent installation without mail registers accounts that sign in immediately', async () => {
  const runtime = await running({ selfHosted: true, mailKey: '', mailProject: '', mailFrom: '' });
  try {
    const owner = client(runtime.origin);
    const email = 'self-hosted@example.test',
      password = 'Synthetic account password 2026!';

    const config = await (await owner.api('auth/config')).json();
    const registered = await owner.api('auth/register', {
      email,
      password,
      acceptedVersion: runtime.config.legalVersion,
    });
    const login = await owner.api('auth/login', { email, password });
    const access = await (await owner.api('billing/status')).json();

    assert.equal(config.registrationOpen, true);
    assert.equal(config.emailEnabled, false);
    assert.deepEqual(await registered.json(), { verificationRequired: false });
    assert.equal((await login.json()).email, email);
    assert.equal(access.storageEnabled, true);
    assert.equal((await owner.api('auth/forgot-password', { email })).status, 503);
  } finally {
    await runtime.close();
  }
});

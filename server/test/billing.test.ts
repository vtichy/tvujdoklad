import test from 'node:test';
import assert from 'node:assert/strict';
import { running, apiClient } from './runtime.ts';
import { accountCredential } from '../../core/src/account.ts';

let scenarioNumber = 0;

async function scenario(plan: 'monthly' | 'annual' = 'monthly', testMode = true) {
  let total = plan === 'annual' ? '603.79' : '71.39';
  const interval = plan === 'annual' ? '12 months' : '1 month';
  const payments = new Map<string, Record<string, unknown>>();
  let subscription: Record<string, unknown> | null = null;
  let subscriptionRequests = 0;
  let failSubscription = false;
  let unavailablePayment: string | null = null;
  const provider: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    const body = init?.body ? JSON.parse(init.body as string) : null;
    if (path === '/v2/customers') return Response.json({ id: 'cst_synthetic' });
    if (path === '/v2/payments' && body) {
      assert.deepEqual(body.amount, { value: total, currency: 'CZK' });
      assert.equal(body.sequenceType, 'first');
      assert.equal(body.customerId, 'cst_synthetic');
      const id = 'tr_first' + payments.size;
      const payment = {
        ...body,
        mode: testMode ? 'test' : 'live',
        id,
        status: 'open',
        _links: { checkout: { href: 'https://checkout.example.test/' + id } },
      };
      payments.set(id, payment);
      return Response.json(payment);
    }
    if (path.endsWith('/subscriptions/sub_synthetic/payments'))
      return Response.json({
        _embedded: { payments: [...payments.values()].filter((item) => item.subscriptionId) },
      });
    if (path.includes('/subscriptions')) {
      if (init?.method === 'POST') {
        subscriptionRequests++;
        if (failSubscription) return Response.json({}, { status: 503 });
        assert.equal(body.interval, interval);
        assert.deepEqual(body.amount, { currency: 'CZK', value: total });
        subscription = {
          ...body,
          id: 'sub_synthetic',
          status: 'active',
          nextPaymentDate: body.startDate,
        };
      }
      if (init?.method === 'DELETE')
        subscription = { ...subscription, status: 'canceled', nextPaymentDate: null };
      return Response.json(subscription);
    }
    if (path === '/v2/payments/' + unavailablePayment) return Response.json({}, { status: 503 });
    const payment = payments.get(path.split('/').at(-1)!);
    assert.ok(payment, path);
    return Response.json(payment);
  };
  const runtime = await running(
    {
      selfHosted: false,
      billingEnabled: true,
      mollieKey: testMode ? 'test_synthetic_only' : 'live_synthetic_only',
      aiEnabled: true,
      aiKey: 'synthetic-ai-key',
      aiBaseUrl: 'https://api.scaleway.ai/synthetic-project/v1',
      aiModel: 'synthetic-model',
      vatRate: 21,
      operatorName: 'Synthetic operator',
      operatorIco: '12345678',
      operatorAddress: 'Synthetic address',
      contactEmail: 'owner@example.test',
    },
    provider,
  );
  runtime.config.publicUrl = runtime.origin.replace('http:', 'https:');
  const owner = apiClient(runtime.origin, runtime.config.publicUrl);
  const { api } = owner;
  const email = `billing-${++scenarioNumber}@example.test`;
  const password = await accountCredential(email, 'Synthetic billing password 2026!');
  assert.equal(
    (await api('auth/register', { email, password, acceptedVersion: runtime.config.legalVersion }))
      .status,
    200,
  );
  await api('auth/verify-email', { email, code: await runtime.emailCode(email) });
  const account = await (await api('auth/login', { email, password })).json();
  const checkout = async () => {
    const response = await api('billing/checkout', {
      plan,
      amount: total,
      currency: 'CZK',
      acceptedVersion: runtime.config.legalVersion,
    });
    assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
    return response.json();
  };
  const confirm = (payment: Record<string, unknown>) =>
    api('billing/confirm', { orderId: (payment.metadata as { orderId: string }).orderId });
  const webhook = async (id: string) =>
    fetch(runtime.origin + '/api/billing/webhook', {
      method: 'POST',
      headers: {
        Host: new URL(runtime.config.publicUrl).host,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ id }),
    });
  return {
    ...runtime,
    changeMonthlyPrice(net: number, gross: string) {
      runtime.config.monthlyPriceCzk = net;
      total = gross;
    },
    api,
    checkout,
    confirm,
    webhook,
    payments,
    account,
    email,
    get subscription() {
      return subscription;
    },
    get subscriptionRequests() {
      return subscriptionRequests;
    },
    failPayment(id: string | null) {
      unavailablePayment = id;
    },
    failActivation(value: boolean) {
      failSubscription = value;
    },
  };
}

test('monthly checkout charges 59 CZK plus VAT, verifies ownership, renews once and cancellation retains paid access', async () => {
  const s = await scenario();
  try {
    assert.equal((await (await s.api('auth/config')).json()).monthlyTotalCzk, 71.39);
    const checkout = await s.checkout();
    assert.equal(checkout.amount, '71.39');
    const repeated = await s.checkout();
    assert.equal(repeated.checkoutUrl, checkout.checkoutUrl);
    assert.equal(repeated.orderId, checkout.orderId);
    assert.match(checkout.orderId, /^[a-f0-9-]{36}$/);
    assert.equal(s.payments.size, 1);
    const payment = [...s.payments.values()][0];
    assert.equal((await (await s.confirm(payment)).json()).status, 'open');
    assert.equal(s.store.paidUntil(s.account.id), null);
    payment.status = 'paid';
    payment.paidAt = new Date().toISOString();
    const amount = payment.amount;
    payment.amount = { value: '59.00', currency: 'CZK' };
    assert.equal((await s.confirm(payment)).status, 409);
    payment.amount = amount;
    assert.equal((await s.confirm(payment)).status, 200);
    const paidUntil = s.store.paidUntil(s.account.id)!;
    assert.ok(paidUntil > Date.now());
    assert.equal((await (await s.api('billing/status')).json()).subscription.status, 'active');
    assert.equal((await s.webhook(payment.id as string)).status, 200);
    assert.equal(s.subscriptionRequests, 1);
    assert.equal(s.store.paidUntil(s.account.id), paidUntil);
    assert.equal(
      (
        await s.api('billing/checkout', {
          acceptedVersion: s.config.legalVersion,
          plan: 'monthly',
          amount: '71.39',
          currency: 'CZK',
        })
      ).status,
      409,
    );
    const recurring = {
      ...payment,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_synthetic',
      metadata: s.subscription!.metadata,
      paidAt: new Date(paidUntil).toISOString(),
      status: 'failed',
    };
    s.payments.set(recurring.id, recurring);
    assert.equal((await s.webhook(recurring.id)).status, 200);
    assert.equal(s.store.paidUntil(s.account.id), paidUntil);
    recurring.status = 'paid';
    assert.equal((await s.webhook(recurring.id)).status, 200);
    const renewed = s.store.paidUntil(s.account.id)!;
    assert.ok(renewed > paidUntil);
    await s.webhook(recurring.id);
    assert.equal(s.store.paidUntil(s.account.id), renewed);
    assert.equal((await s.api('billing/cancel', {})).status, 200);
    assert.equal((await (await s.api('billing/status')).json()).subscription.status, 'canceled');
    assert.equal(s.store.paidUntil(s.account.id), renewed);
    await s.api('billing/cancel', {});
    assert.equal(s.store.paidUntil(s.account.id), renewed);
    await s.api('auth/logout', { sessionRef: s.account.sessionRef });
    assert.equal((await s.confirm(payment)).status, 401);
  } finally {
    await s.close();
  }
});

test('storage outlasts the renewal day, a renewal with a lost webhook is recovered and a failed one can be paid again', async () => {
  const s = await scenario();
  const day = 86400000;
  const expire = (ago: number) =>
    s.store.db
      .prepare('UPDATE checkout SET expires=? WHERE account_id=?')
      .run(Date.now() - ago, s.account.id);
  const storageEnabled = async () => (await (await s.api('billing/status')).json()).storageEnabled;
  try {
    await s.checkout();
    const payment = [...s.payments.values()][0];
    Object.assign(payment, { status: 'paid', paidAt: new Date().toISOString() });
    assert.equal((await s.confirm(payment)).status, 200);

    expire(day);
    assert.equal(await storageEnabled(), true);
    expire(3 * day);
    assert.equal(await storageEnabled(), false);

    const renewal = {
      ...payment,
      id: 'tr_renewal',
      sequenceType: 'recurring',
      subscriptionId: 'sub_synthetic',
      metadata: s.subscription!.metadata,
      status: 'failed',
    };
    s.payments.set(renewal.id, renewal);
    assert.equal(await storageEnabled(), false);
    renewal.status = 'paid';
    assert.equal(await storageEnabled(), true);

    expire(3 * day);
    renewal.status = 'failed';
    const again = await s.checkout();
    assert.equal(s.subscription!.status, 'canceled');
    assert.notEqual(again.orderId, (payment.metadata as { orderId: string }).orderId);
  } finally {
    await s.close();
  }
});

test('subscription activation retries after a provider outage and refund remains revoked after an old webhook', async () => {
  const s = await scenario();
  try {
    await s.checkout();
    const payment = [...s.payments.values()][0];
    payment.status = 'paid';
    payment.paidAt = '2028-01-31T12:00:00Z';
    s.failActivation(true);
    const confirmed = await s.confirm(payment);
    assert.equal(confirmed.status, 200);
    assert.equal((await confirmed.json()).status, 'paid');
    assert.equal(s.store.paidUntil(s.account.id), Date.parse('2028-02-29T00:00:00Z'));
    const duringOutage = await s.api('billing/status');
    assert.equal(duringOutage.status, 200);
    const access = await duringOutage.json();
    assert.equal(access.storageEnabled, true);
    assert.equal(access.subscription.verified, false);
    s.failActivation(false);
    assert.equal((await s.confirm(payment)).status, 200);
    assert.equal(s.subscriptionRequests, 3);
    payment.amountRefunded = { value: '71.39' };
    assert.equal((await s.webhook(payment.id as string)).status, 200);
    assert.equal(s.store.paidUntil(s.account.id), null);
    payment.amountRefunded = { value: '0.00' };
    await s.webhook(payment.id as string);
    assert.equal(s.store.paidUntil(s.account.id), null);
    assert.equal((await (await s.api('billing/status')).json()).subscription.status, 'canceled');
    assert.equal(
      (await s.api('billing/confirm', { orderId: '00000000-0000-4000-8000-000000000000' })).status,
      404,
    );
  } finally {
    await s.close();
  }
});

test('annual plan charges 499 CZK plus VAT and renews on the following calendar year', async () => {
  const s = await scenario('annual');
  try {
    assert.equal((await s.checkout()).amount, '603.79');
    const payment = [...s.payments.values()][0];
    payment.status = 'paid';
    payment.paidAt = '2028-02-29T12:00:00Z';
    assert.equal((await s.confirm(payment)).status, 200);
    assert.equal(s.store.paidUntil(s.account.id), Date.parse('2029-02-28T00:00:00Z'));
    const status = await (await s.api('billing/status')).json();
    assert.equal(status.subscription.plan, 'annual');
    assert.equal(status.subscription.priceCzk, 603.79);
    assert.equal(
      (await s.api('billing/checkout', { acceptedVersion: s.config.legalVersion, plan: 'invalid' }))
        .status,
      400,
    );
  } finally {
    await s.close();
  }
});

test('paid registration stores its first evidence despite an activation outage and a lost upload response', async () => {
  const s = await scenario();
  const { VaultSession } = await import('../../core/src/vault.ts');
  const { ArchiveStorage } = await import('../../core/src/archive.ts');
  const { HostedRemote } = await import('../../core/src/remote.ts');
  const { emptyLedger } = await import('../../core/src/model.ts');
  const session = new VaultSession(new ArchiveStorage());
  const fresh = new VaultSession(new ArchiveStorage());
  try {
    // scenario registers through HTTP, intercepts the verification email, verifies
    // its real code and logs in with the browser-derived account credential.
    const browser = apiClient(s.origin, s.config.publicUrl);
    const email = s.email;
    const password = 'Synthetic billing password 2026!';
    assert.equal(
      (
        await browser.api('auth/login', {
          email,
          password: await accountCredential(email, password),
        })
      ).status,
      200,
    );
    const { setup } = await (await browser.api('auth/setup')).json();
    assert.deepEqual(await (await s.api('auth/setup')).json(), { setup });
    const ledger = emptyLedger();
    ledger.profile.issuer.firstName = 'Synthetic first cloud evidence';
    const recovery = await session.create(password, ledger);
    const envelope = await session.archive();
    let uploads = 0;
    const interrupted: typeof fetch = async (input, init) => {
      const response = await browser.request(input, init);
      if (String(input).endsWith('/vault') && init?.method === 'PUT' && response.ok) {
        uploads++;
        if (uploads === 1) throw new TypeError('Synthetic lost response after server commit');
      }
      return response;
    };
    const target = new HostedRemote(interrupted, '/api/storage', s.account.id, setup.id);
    assert.equal(await target.read(), null);
    const order = await s.checkout();
    assert.equal((await (await s.api('billing/status')).json()).storageEnabled, false);
    const payment = [...s.payments.values()][0];
    payment.status = 'paid';
    payment.paidAt = new Date().toISOString();
    s.failActivation(true);
    const confirmed = await browser.api('billing/confirm', { orderId: order.orderId });
    assert.equal(confirmed.status, 200);
    assert.equal((await confirmed.json()).status, 'paid');
    assert.equal((await (await s.api('billing/status')).json()).storageEnabled, true);
    await assert.rejects(target.write(envelope, null, []), /Synthetic lost response/);
    // The setup retry reads the committed identity before attempting another PUT.
    const committed = await target.read();
    assert.equal(committed?.envelope.id, envelope.id);
    assert.equal(committed?.envelope.revision, envelope.revision);
    assert.equal(uploads, 1);
    assert.equal(s.store.db.prepare('SELECT count(*) AS count FROM manifest').get()!.count, 1);
    await assert.rejects(target.write(envelope, null, []), /REMOTE_WRITE_CONFLICT/);
    assert.equal((await target.read())?.revision, committed!.revision);
    // A separate HTTP session downloads and decrypts the persisted server data.
    const other = apiClient(s.origin, s.config.publicUrl);
    assert.equal(
      (
        await other.api('auth/login', {
          email,
          password: await accountCredential(email, password),
        })
      ).status,
      200,
    );
    const downloaded = await new HostedRemote(other.request, '/api/storage', s.account.id).read();
    await fresh.restore(downloaded!.envelope, recovery, true);
    assert.equal((await fresh.read()).profile.issuer.firstName, ledger.profile.issuer.firstName);
    s.failActivation(false);
    assert.equal((await s.webhook(payment.id as string)).status, 200);
    assert.equal(s.subscriptionRequests, 3);
  } finally {
    session.lock();
    fresh.lock();
    await s.close();
  }
});

for (const [testMode, allowTest] of [
  [true, false],
  [true, true],
  [false, false],
])
  test(`${testMode ? 'test' : 'live'} checkout with test AI opt-in ${allowTest} grants the configured access and revokes it on refund`, async () => {
    const s = await scenario('monthly', testMode);
    s.config.aiTestEntitlements = allowTest;
    const aiEnabled = !testMode || allowTest;
    try {
      const config = await (await s.api('auth/config')).json();
      assert.equal(config.billingTestMode, testMode);
      assert.equal(config.aiAvailable, aiEnabled);
      await s.checkout();
      const payment = [...s.payments.values()][0];
      payment.status = 'paid';
      payment.paidAt = new Date().toISOString();
      assert.equal((await s.confirm(payment)).status, 200);
      const status = await (await s.api('billing/status')).json();
      assert.equal(status.storageEnabled, true);
      assert.equal(status.billingTestMode, testMode);
      assert.equal(status.aiAvailable, aiEnabled);
      assert.equal(Boolean(s.store.aiUntil(s.account.id, allowTest)), aiEnabled);
      if (testMode) {
        assert.equal((await s.api('ai/extract', {})).status, allowTest ? 400 : 503);
        // A later key change cannot turn historical simulated purchases into paid AI access.
        s.config.mollieKey = 'live_synthetic_only';
        assert.equal((await (await s.api('billing/status')).json()).aiAvailable, false);
        assert.equal((await s.api('ai/extract', {})).status, 403);
        assert.equal((await s.confirm(payment)).status, 409);
        assert.equal(s.store.aiUntil(s.account.id), null);
        s.config.mollieKey = 'test_synthetic_only';
        if (allowTest) {
          s.config.aiTestEntitlements = false;
          assert.equal((await s.api('ai/extract', {})).status, 503);
          s.config.aiTestEntitlements = true;
          s.store.db
            .prepare('UPDATE checkout SET expires=? WHERE account_id=?')
            .run(Date.now() - 3 * 86400000, s.account.id);
          assert.equal((await s.api('ai/extract', {})).status, 403);
        }
      }
      payment.amountRefunded = { value: '71.39' };
      assert.equal((await s.confirm(payment)).status, 200);
      assert.equal(s.store.aiUntil(s.account.id, true), null);
    } finally {
      await s.close();
    }
  });

test('a late prior renewal does not confirm a different checkout when its payment cannot be verified', async () => {
  const s = await scenario();
  try {
    await s.checkout();
    const first = [...s.payments.values()][0];
    first.status = 'paid';
    first.paidAt = '2020-01-01T12:00:00Z';
    assert.equal((await s.confirm(first)).status, 200);
    const prior = structuredClone(s.subscription!);
    assert.equal((await s.api('billing/cancel', {})).status, 200);
    const order = await s.checkout();
    const second = [...s.payments.values()][1];
    const renewal = {
      ...first,
      id: 'tr_priorrenewal',
      sequenceType: 'recurring',
      subscriptionId: prior.id,
      metadata: prior.metadata,
      paidAt: new Date().toISOString(),
    };
    s.payments.set(renewal.id, renewal);
    assert.equal((await s.webhook(renewal.id)).status, 200);
    s.failPayment(second.id as string);
    assert.equal((await s.confirm(second)).status, 502);
    assert.equal((await (await s.api('billing/status')).json()).storageEnabled, true);
    assert.equal(
      s.store.db.prepare('SELECT paid FROM checkout WHERE id=?').get(order.orderId)!.paid,
      0,
    );
    s.failPayment(null);
    assert.equal((await (await s.confirm(second)).json()).status, 'open');
  } finally {
    await s.close();
  }
});

test('checkout rejects a stale price, different currency or changed plan before contacting the provider', async () => {
  const s = await scenario();
  try {
    const quote = {
      plan: 'monthly',
      amount: '71.39',
      currency: 'CZK',
      acceptedVersion: s.config.legalVersion,
    };
    for (const change of [
      { amount: '47.19' },
      { currency: 'EUR' },
      { plan: 'annual' },
      { amount: undefined },
    ]) {
      const response = await s.api('billing/checkout', { ...quote, ...change });
      assert.equal(response.status, 409);
      assert.equal((await response.json()).code, 'PRICE_CHANGED');
    }
    assert.equal(s.payments.size, 0);
  } finally {
    await s.close();
  }
});

test('a new price waits until the open checkout with the previous price closes', async () => {
  const s = await scenario();
  try {
    const original = await s.checkout();
    const first = [...s.payments.values()][0];
    s.changeMonthlyPrice(39, '47.19');
    const quote = {
      plan: 'monthly',
      amount: '47.19',
      currency: 'CZK',
      acceptedVersion: s.config.legalVersion,
    };
    const blocked = await s.api('billing/checkout', quote);
    assert.equal((await blocked.json()).code, 'PAYMENT_PENDING');
    assert.equal(s.payments.size, 1);
    first.status = 'expired';
    const updated = await s.checkout();
    assert.notEqual(updated.checkoutUrl, original.checkoutUrl);
    assert.equal(updated.amount, '47.19');
    assert.equal(updated.plan, 'monthly');
  } finally {
    await s.close();
  }
});

import { createServer } from 'node:https';
import { request } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { running } from '../server/test/runtime.ts';

// Only mail and the payment provider are synthetic. App requests use the real
// HTTPS API, session cookies, billing and a disposable on-disk SQLite database.
export async function paymentRuntime() {
  const directory = await mkdtemp(join(tmpdir(), 'tvujdoklad-payment-'));
  const key = join(directory, 'key.pem');
  const cert = join(directory, 'cert.pem');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      key,
      '-out',
      cert,
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
    ],
    { stdio: 'ignore' },
  );
  let origin = '';
  let payment:
    | (Record<string, unknown> & { status: string; paidAt?: string; metadata: { orderId: string } })
    | null = null;
  let subscription: Record<string, unknown> | null = null;
  let activationFailure: 'unavailable' | 'network' | null = 'unavailable';
  let orders = 0;
  const accountHeaders: boolean[] = [];
  const app = await running(
    {
      database: join(directory, 'accounts.sqlite'),
      selfHosted: false,
      secureCookies: true,
      billingEnabled: true,
      mollieKey: 'test_synthetic_only',
      operatorName: 'Synthetic operator',
      operatorIco: '12345678',
      operatorAddress: 'Synthetic address',
      contactEmail: 'owner@example.test',
    },
    async (input, init) => {
      const path = new URL(String(input)).pathname;
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      if (path === '/v2/customers') return Response.json({ id: 'cst_synthetic' });
      if (path === '/v2/payments' && body) {
        orders++;
        payment = {
          ...body,
          id: 'tr_synthetic',
          mode: 'test',
          status: 'open',
          _links: {
            checkout: { href: origin.replace('localhost', '127.0.0.1') + '/synthetic-checkout' },
          },
        };
        return Response.json(payment);
      }
      if (path === '/v2/payments/tr_synthetic') return Response.json(payment);
      if (path.endsWith('/subscriptions') && body) {
        if (activationFailure === 'network')
          throw new TypeError('Synthetic provider connection failure');
        if (activationFailure) return Response.json({}, { status: 503 });
        subscription ??= {
          ...body,
          id: 'sub_synthetic',
          status: 'active',
          nextPaymentDate: body.startDate,
        };
        return Response.json(subscription);
      }
      if (path.endsWith('/subscriptions/sub_synthetic')) return Response.json(subscription);
      throw new Error('Unexpected synthetic provider path');
    },
  );
  const tls = createServer({ key: await readFile(key), cert: await readFile(cert) }, (req, res) => {
    if (req.url === '/synthetic-checkout') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        `<a href="${origin}/app?checkout=${payment!.metadata.orderId}">Vrátit se do aplikace</a>`,
      );
    } else {
      if (
        /^\/api\/(billing\/(status|checkout|confirm)|auth\/setup|storage\/)/.test(req.url ?? '')
      ) {
        const account = app.store.db.prepare('SELECT id FROM account').get();
        // Bound reads must agree; setup, confirmation and uploads must always bind.
        const header = req.headers['x-tvujdoklad-account'];
        if (account && (header || req.url !== '/api/billing/status'))
          accountHeaders.push(header === account.id);
      }
      app.server.emit('request', req, res);
    }
  });
  await new Promise<void>((resolve) => tls.listen(0, '0.0.0.0', resolve));
  origin = `https://localhost:${(tls.address() as { port: number }).port}`;
  app.config.publicUrl = origin;
  return {
    origin,
    app,
    get orders() {
      return orders;
    },
    accountHeaders,
    set activationFailure(value: typeof activationFailure) {
      activationFailure = value;
    },
    paid() {
      payment!.status = 'paid';
      payment!.paidAt = new Date().toISOString();
    },
    async webhook() {
      // Public webhook over the actual HTTP listener, with the deployed Host.
      return new Promise<{ status: number }>((resolve, reject) => {
        const req = request(
          app.origin + '/api/billing/webhook',
          {
            method: 'POST',
            headers: {
              Host: new URL(origin).host,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
          },
          (res) => {
            res.resume();
            res.on('end', () => resolve({ status: res.statusCode! }));
          },
        );
        req.on('error', reject);
        req.end('id=tr_synthetic');
      });
    },
    async close() {
      tls.closeAllConnections();
      await new Promise<void>((resolve) => tls.close(() => resolve()));
      await app.close();
      await rm(directory, { recursive: true, force: true });
    },
  };
}

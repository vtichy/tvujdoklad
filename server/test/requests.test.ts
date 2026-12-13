import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { running, apiClient as client } from './runtime.ts';

function statusOf(origin: string, path: string) {
  return new Promise<number>((resolve, reject) => {
    const { hostname, port } = new URL(origin);
    request({ hostname, port, path }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    })
      .on('error', reject)
      .end();
  });
}

test('a malformed request target is refused and the server keeps answering', async () => {
  const runtime = await running();
  try {
    assert.equal(await statusOf(runtime.origin, '//'), 400);
    assert.equal(await statusOf(runtime.origin, '//host:port'), 400);

    assert.equal(await statusOf(runtime.origin, '/api/health'), 200);
  } finally {
    await runtime.close();
  }
});

test('behind a trusted proxy one client exhausting its attempts does not lock out another', async () => {
  const runtime = await running({ trustProxy: true });
  try {
    const login = (address: string, email: string) =>
      client(runtime.origin).request('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `203.0.113.200, ${address}`,
        },
        body: JSON.stringify({ email, password: 'Synthetic account password 2026!' }),
      });

    let noisy = 0;
    for (let attempt = 0; attempt <= 100; attempt++)
      noisy = (await login('198.51.100.1', `noisy${attempt}@example.test`)).status;
    const quiet = await login('198.51.100.2', 'quiet@example.test');

    assert.equal(noisy, 429);
    assert.notEqual(quiet.status, 429);
  } finally {
    await runtime.close();
  }
});

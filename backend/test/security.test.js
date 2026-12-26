const test = require('node:test');
const assert = require('node:assert/strict');

process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.ADMIN_USER = 'test-admin';
process.env.ADMIN_PASS = 'test-password';
const app = require('../index');
const authorization = `Basic ${Buffer.from(
  `${process.env.ADMIN_USER}:${process.env.ADMIN_PASS}`,
).toString('base64')}`;

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('security headers are set and Express identification is disabled', async () => {
  const response = await fetch(`${baseUrl}/not-found`);

  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-powered-by'), null);
});

test('CORS permits only configured browser origins', async () => {
  const allowedResponse = await fetch(`${baseUrl}/api/status`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:3000',
      'Access-Control-Request-Method': 'GET',
    },
  });
  const deniedResponse = await fetch(`${baseUrl}/api/status`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://untrusted.example',
      'Access-Control-Request-Method': 'GET',
    },
  });

  assert.equal(
    allowedResponse.headers.get('access-control-allow-origin'),
    'http://localhost:3000',
  );
  assert.equal(deniedResponse.headers.get('access-control-allow-origin'), null);
});

test('API requires valid configured administrator credentials', async () => {
  const unauthenticatedResponse = await fetch(`${baseUrl}/api/auth`);
  const invalidCredentialsResponse = await fetch(`${baseUrl}/api/auth`, {
    headers: {
      Authorization: `Basic ${Buffer.from('test-admin:wrong-password').toString(
        'base64',
      )}`,
    },
  });
  const authenticatedResponse = await fetch(`${baseUrl}/api/auth`, {
    headers: { Authorization: authorization },
  });

  assert.equal(unauthenticatedResponse.status, 401);
  assert.equal(
    unauthenticatedResponse.headers.get('www-authenticate'),
    'Basic realm="Docker Mailserver GUI", charset="UTF-8"',
  );
  assert.equal(invalidCredentialsResponse.status, 401);
  assert.equal(authenticatedResponse.status, 200);
  assert.deepEqual(await authenticatedResponse.json(), { authenticated: true });
});

test(
  'account routes reject incorrectly typed fields without contacting Docker',
  async () => {
    const response = await fetch(`${baseUrl}/api/accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authorization,
      },
      body: JSON.stringify({ email: ['admin@example.com'], password: 'pass' }),
    });

    assert.equal(response.status, 400);
  },
);

test('JSON request bodies larger than the configured limit are rejected', async () => {
  const response = await fetch(`${baseUrl}/api/accounts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authorization,
    },
    body: JSON.stringify({ email: 'a'.repeat(20_000), password: 'pass' }),
  });

  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { error: 'Request body too large' });
});

test('malformed JSON receives a generic JSON error response', async () => {
  const response = await fetch(`${baseUrl}/api/accounts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authorization,
    },
    body: '{invalid',
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Invalid JSON body' });
});
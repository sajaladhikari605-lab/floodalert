const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('./app');

test('health and unknown-route responses are safe and API responses are not cacheable', async (context) => {
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await new Promise((resolve) => server.once('listening', resolve));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const healthResponse = await fetch(`${baseUrl}/health`);
  const health = await healthResponse.json();
  assert.equal(healthResponse.status, 503);
  assert.equal(health.status, 'unavailable');
  assert.equal(health.server, 'running');
  assert.equal(health.database, 'disconnected');
  assert.equal(JSON.stringify(health).includes('MONGO_URI'), false);

  const viteCorsResponse = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(viteCorsResponse.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const capacitorCorsResponse = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'http://localhost' },
  });
  assert.equal(capacitorCorsResponse.headers.get('access-control-allow-origin'), 'http://localhost');

  const androidWebViewCorsResponse = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'https://localhost' },
  });
  assert.equal(androidWebViewCorsResponse.headers.get('access-control-allow-origin'), 'https://localhost');

  const untrustedCorsResponse = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'https://untrusted.example' },
  });
  assert.equal(untrustedCorsResponse.headers.get('access-control-allow-origin'), null);

  const missingResponse = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(missingResponse.status, 404);
  assert.equal(missingResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await missingResponse.json(), { message: 'Route not found' });

  const unauthorizedAdminResponse = await fetch(`${baseUrl}/api/admin/users`);
  assert.equal(unauthorizedAdminResponse.status, 401);
  assert.equal((await unauthorizedAdminResponse.json()).message, 'Authentication required');

  const unauthorizedAlertResponse = await fetch(`${baseUrl}/api/admin/alerts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(unauthorizedAlertResponse.status, 401);

  const unauthorizedChatResponse = await fetch(`${baseUrl}/api/chat/conversations?limit=0`);
  assert.equal(unauthorizedChatResponse.status, 401);
  assert.equal((await unauthorizedChatResponse.json()).message, 'Authentication required');
  assert.equal(unauthorizedChatResponse.headers.get('cache-control'), 'no-store');

  const unauthorizedReportResponse = await fetch(`${baseUrl}/api/reports`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(unauthorizedReportResponse.status, 401);

  const invalidJsonResponse = await fetch(`${baseUrl}/api/chat/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  });
  assert.equal(invalidJsonResponse.status, 400);
  assert.equal((await invalidJsonResponse.json()).message, 'Request body contains invalid JSON');
});

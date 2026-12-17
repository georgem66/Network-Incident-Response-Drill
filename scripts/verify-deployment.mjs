#!/usr/bin/env node
// Post-deployment smoke test. Usage: node scripts/verify-deployment.mjs [baseUrl]
// Exits non-zero if a required check fails.

const baseUrl = (process.argv[2] || process.env.DEPLOY_URL || 'http://localhost:3001').replace(/\/$/, '');

const results = [];
let csrfCookie = '';

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, pass: true, detail: detail || 'ok' });
  } catch (error) {
    results.push({ name, pass: false, detail: error.message });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

await check('health endpoint returns 200 with status ok', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const body = await response.json();
  assert(body.status === 'ok', 'missing status=ok');
  return `environment=${body.environment}`;
});

await check('security headers are present', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert(response.headers.get('x-powered-by') === null, 'x-powered-by header is exposed');
  assert(response.headers.get('x-content-type-options') === 'nosniff', 'x-content-type-options missing');
  return 'helmet headers present';
});

await check('unauthenticated API request is rejected', async () => {
  const response = await fetch(`${baseUrl}/api/scenarios`);
  assert(response.status === 401, `expected 401, got ${response.status}`);
  const body = await response.json();
  assert(body.success === false, 'expected error envelope');
  return '401 returned';
});

await check('mutation without CSRF token is rejected', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'nobody', password: 'nothing' }),
  });
  assert(response.status === 403, `expected 403, got ${response.status}`);
  return '403 returned';
});

await check('CSRF endpoint issues a token cookie', async () => {
  const response = await fetch(`${baseUrl}/api/auth/csrf`);
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const body = await response.json();
  assert(typeof body.data?.csrfToken === 'string', 'csrfToken missing');
  const cookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
  const csrf = cookies.find((line) => line.startsWith('ir_csrf='));
  assert(csrf, 'ir_csrf cookie missing');
  assert(!/HttpOnly/i.test(csrf), 'ir_csrf cookie must be readable by the page');
  csrfCookie = csrf.split(';')[0];
  return 'cookie issued';
});

await check('CORS preflight allows the configured web origin', async () => {
  const origin = process.env.WEB_ORIGIN || 'http://localhost:3000';
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Content-Type, X-CSRF-Token',
    },
  });
  const allowOrigin = response.headers.get('access-control-allow-origin');
  assert(response.status === 204 || response.status === 200, `preflight returned ${response.status}`);
  assert(allowOrigin === origin, `expected allow-origin ${origin}, got ${allowOrigin}`);
  assert(response.headers.get('access-control-allow-credentials') === 'true', 'credentials not allowed');
  return `origin ${origin} allowed`;
});

await check('login rejects an invalid account without creating a session', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfCookie ? csrfCookie.split('=')[1] : '',
      Cookie: csrfCookie,
    },
    body: JSON.stringify({ username: 'definitely-not-a-user', password: 'WrongPassword9!' }),
  });
  assert(response.status === 401, `expected 401, got ${response.status}`);
  return '401 returned';
});

await check('API docs availability matches environment (informational)', async () => {
  const response = await fetch(`${baseUrl}/api-docs/`);
  return response.status === 200 ? 'docs enabled (non-production)' : `docs status ${response.status} (disabled in production)`;
});

let passed = 0;
for (const result of results) {
  const mark = result.pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m';
  console.log(`${mark} ${result.name} — ${result.detail}`);
  if (result.pass) passed += 1;
}
const failed = results.length - passed;
console.log(`\n${passed}/${results.length} checks passed${failed ? `, ${failed} failed` : ''}.`);
process.exit(failed === 0 ? 0 : 1);

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookieParser = require('cookie-parser');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'http://localhost:3000';

const { validatePasswordPolicy, generateStrongPassword } = require('../services/password');
const {
  signAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashToken,
  generateCsrfToken,
  setAuthCookies,
  clearAuthCookies,
  parseCookieHeader,
  timingSafeEqualStrings,
} = require('../services/tokens');
const { requireCsrf } = require('../middleware/csrf');

test('password policy rejects weak passwords and accepts strong ones', () => {
  assert.match(validatePasswordPolicy('short1A'), /at least 10/);
  assert.match(validatePasswordPolicy('alllowercase1'), /uppercase/);
  assert.match(validatePasswordPolicy('ALLUPPERCASE1'), /lowercase/);
  assert.match(validatePasswordPolicy('NoDigitsHere'), /number/);
  assert.match(validatePasswordPolicy('Admin123'), /at least 10|common/);
  assert.match(validatePasswordPolicy('password123'), /uppercase|common/);
  assert.match(validatePasswordPolicy('P@ssw0rd123'), /too common/i);
  assert.match(validatePasswordPolicy('Welcome1234'), /too common/i);
  assert.equal(validatePasswordPolicy('CorrectHorse9!'), null);
  assert.equal(validatePasswordPolicy('DrillRange2026!'), null);
  assert.equal(validatePasswordPolicy(undefined), 'Password is required');
});

test('generated bootstrap passwords pass the policy and are unique', () => {
  const first = generateStrongPassword();
  const second = generateStrongPassword();
  assert.equal(first.length, 20);
  assert.equal(validatePasswordPolicy(first), null);
  assert.notEqual(first, second);
});

test('access tokens are verified with type and audience checks', () => {
  const token = signAccessToken({ id: 'user-1', role: 'student' });
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.userId, 'user-1');
  assert.equal(decoded.role, 'student');
  assert.equal(decoded.tokenType, 'access');

  const forged = jwt.sign({ userId: 'user-1', role: 'admin', tokenType: 'refresh' }, process.env.JWT_SECRET, {
    expiresIn: '5m',
    issuer: 'ir-drill',
    audience: 'ir-drill-web',
  });
  assert.throws(() => verifyAccessToken(forged), /Invalid token type|invalid/i);

  const expired = jwt.sign({ userId: 'user-1', role: 'student', tokenType: 'access' }, process.env.JWT_SECRET, {
    expiresIn: -10,
    issuer: 'ir-drill',
    audience: 'ir-drill-web',
  });
  assert.throws(() => verifyAccessToken(expired), (error) => error.name === 'TokenExpiredError');
});

test('refresh token hashing and CSRF tokens use strong random values', () => {
  const a = generateRefreshToken();
  const b = generateRefreshToken();
  assert.equal(a.length, 96);
  assert.notEqual(a, b);
  assert.equal(hashToken(a).length, 64);
  assert.equal(hashToken(a), hashToken(a));
  const csrf = generateCsrfToken();
  assert.match(csrf, /^[a-f0-9]{64}$/);
  assert.equal(timingSafeEqualStrings('abc', 'abc'), true);
  assert.equal(timingSafeEqualStrings('abc', 'abd'), false);
  assert.equal(timingSafeEqualStrings('abc', 'abcd'), false);
});

test('cookie parsing handles the Socket.IO handshake header', () => {
  const cookies = parseCookieHeader('ir_access=abc%2Edef; theme=dark');
  assert.equal(cookies.ir_access, 'abc.def');
  assert.equal(cookies.theme, 'dark');
  assert.deepEqual(parseCookieHeader(undefined), {});
});

test('auth cookies are httpOnly where required and scoped', async () => {
  const app = express();
  app.get('/set', (req, res) => {
    setAuthCookies(res, { accessToken: 'access-token', refreshToken: 'refresh-token', csrfToken: 'csrf-token' });
    res.json({ ok: true });
  });
  app.get('/clear', (req, res) => {
    clearAuthCookies(res);
    res.json({ ok: true });
  });

  const previousSecure = process.env.COOKIE_SECURE;
  delete process.env.COOKIE_SECURE;
  const response = await request(app).get('/set');
  const cookies = response.headers['set-cookie'];
  const access = cookies.find((line) => line.startsWith('ir_access='));
  const refresh = cookies.find((line) => line.startsWith('ir_refresh='));
  const csrf = cookies.find((line) => line.startsWith('ir_csrf='));
  assert.match(access, /HttpOnly/);
  assert.match(access, /Path=\//);
  assert.match(refresh, /HttpOnly/);
  assert.match(refresh, /Path=\/api\/auth/);
  assert.equal(/HttpOnly/.test(csrf), false);
  assert.match(csrf, /SameSite=Lax/);
  assert.equal(/Secure/.test(access), false);

  process.env.COOKIE_SECURE = 'true';
  const secureResponse = await request(app).get('/set');
  const secureAccess = secureResponse.headers['set-cookie'].find((line) => line.startsWith('ir_access='));
  assert.match(secureAccess, /Secure/);
  if (previousSecure === undefined) delete process.env.COOKIE_SECURE;
  else process.env.COOKIE_SECURE = previousSecure;

  const cleared = await request(app).get('/clear');
  assert.ok(cleared.headers['set-cookie'].every((line) => /Max-Age=0|Expires=Thu, 01 Jan 1970/.test(line)));
});

test('CSRF middleware blocks unsafe requests without a matching token or origin', async () => {
  const app = express();
  app.use(cookieParser());
  app.use(requireCsrf);
  app.get('/read', (req, res) => res.json({ ok: true }));
  app.post('/write', (req, res) => res.json({ ok: true }));

  await request(app).get('/read').expect(200);
  await request(app).post('/write').expect(403);
  await request(app).post('/write').set('Cookie', 'ir_csrf=tokenvalue').expect(403);
  await request(app)
    .post('/write')
    .set('Cookie', 'ir_csrf=tokenvalue')
    .set('X-CSRF-Token', 'tokenvalue')
    .expect(200);
  await request(app)
    .post('/write')
    .set('Cookie', 'ir_csrf=tokenvalue')
    .set('X-CSRF-Token', 'tokenvalue')
    .set('Origin', 'http://evil.example')
    .expect(403);
  await request(app)
    .post('/write')
    .set('Cookie', 'ir_csrf=tokenvalue')
    .set('X-CSRF-Token', 'tokenvalue')
    .set('Origin', 'http://localhost:3000')
    .expect(200);
});

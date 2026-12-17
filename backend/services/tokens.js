// Token, cookie and CSRF helpers.

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const ACCESS_COOKIE = 'ir_access';
const REFRESH_COOKIE = 'ir_refresh';
const CSRF_COOKIE = 'ir_csrf';

const JWT_ISSUER = 'ir-drill';
const JWT_AUDIENCE = 'ir-drill-web';

function getAccessExpiresIn() {
  return process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || '15m';
}

function getAccessMaxAgeMs() {
  const raw = getAccessExpiresIn();
  const match = /^(\d+)([smhd])$/.exec(raw);
  if (!match) return 15 * 60 * 1000;
  const value = Number(match[1]);
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]];
  return value * unit;
}

function getRefreshDays() {
  const days = parseInt(process.env.REFRESH_TOKEN_DAYS, 10);
  return Number.isFinite(days) && days > 0 ? days : 7;
}

function getRefreshMaxAgeMs() {
  return getRefreshDays() * 86400000;
}

function signAccessToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role, tokenType: 'access' },
    process.env.JWT_SECRET,
    { expiresIn: getAccessExpiresIn(), issuer: JWT_ISSUER, audience: JWT_AUDIENCE }
  );
}

function verifyAccessToken(token) {
  const decoded = jwt.verify(token, process.env.JWT_SECRET, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
  if (!decoded || decoded.tokenType !== 'access' || !decoded.userId) {
    const error = new Error('Invalid token type');
    error.name = 'JsonWebTokenError';
    throw error;
  }
  return decoded;
}

function generateRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function refreshExpiryDate() {
  return new Date(Date.now() + getRefreshMaxAgeMs());
}

function isCookieSecure() {
  if (process.env.COOKIE_SECURE !== undefined && process.env.COOKIE_SECURE !== '') {
    return process.env.COOKIE_SECURE === 'true';
  }
  return process.env.NODE_ENV === 'production';
}

function baseCookieOptions({ httpOnly, path = '/', maxAge }) {
  const options = {
    httpOnly,
    secure: isCookieSecure(),
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
    path,
    maxAge,
  };
  if (process.env.COOKIE_DOMAIN) {
    options.domain = process.env.COOKIE_DOMAIN;
  }
  return options;
}

function setAuthCookies(res, { accessToken, refreshToken, csrfToken }) {
  res.cookie(ACCESS_COOKIE, accessToken, baseCookieOptions({
    httpOnly: true,
    path: '/',
    maxAge: getAccessMaxAgeMs(),
  }));
  res.cookie(REFRESH_COOKIE, refreshToken, baseCookieOptions({
    httpOnly: true,
    path: '/api/auth',
    maxAge: getRefreshMaxAgeMs(),
  }));
  res.cookie(CSRF_COOKIE, csrfToken, baseCookieOptions({
    httpOnly: false,
    path: '/',
    maxAge: getRefreshMaxAgeMs(),
  }));
}

function setCsrfCookie(res, csrfToken) {
  res.cookie(CSRF_COOKIE, csrfToken, baseCookieOptions({
    httpOnly: false,
    path: '/',
    maxAge: getRefreshMaxAgeMs(),
  }));
}

function clearAuthCookies(res) {
  const expired = { httpOnly: true, path: '/', maxAge: 0 };
  res.clearCookie(ACCESS_COOKIE, baseCookieOptions(expired));
  res.clearCookie(REFRESH_COOKIE, baseCookieOptions({ httpOnly: true, path: '/api/auth', maxAge: 0 }));
  res.clearCookie(CSRF_COOKIE, baseCookieOptions({ httpOnly: false, path: '/', maxAge: 0 }));
}

// Minimal cookie header parser used by the Socket.IO handshake.
function parseCookieHeader(header) {
  const cookies = {};
  if (!header || typeof header !== 'string') return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch (error) {
      cookies[name] = value;
    }
  }
  return cookies;
}

function timingSafeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  CSRF_COOKIE,
  getAccessExpiresIn,
  getAccessMaxAgeMs,
  getRefreshDays,
  getRefreshMaxAgeMs,
  signAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashToken,
  generateCsrfToken,
  refreshExpiryDate,
  isCookieSecure,
  setAuthCookies,
  setCsrfCookie,
  clearAuthCookies,
  parseCookieHeader,
  timingSafeEqualStrings,
};

const { CSRF_COOKIE, timingSafeEqualStrings } = require('../services/tokens');
const { getAllowedOrigins } = require('../config/security');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Double-submit CSRF protection for state-changing requests.
// Requires the X-CSRF-Token header to match the readable ir_csrf cookie.
function requireCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return next();
  }
  const cookieToken = req.cookies && req.cookies[CSRF_COOKIE];
  const headerToken = req.get('X-CSRF-Token');
  if (!cookieToken || !headerToken || !timingSafeEqualStrings(cookieToken, headerToken)) {
    return res.status(403).json({
      success: false,
      message: 'Invalid or missing CSRF token.',
    });
  }
  const origin = req.get('Origin');
  if (origin && !getAllowedOrigins().includes(origin)) {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed.',
    });
  }
  return next();
}

module.exports = {
  requireCsrf,
  SAFE_METHODS,
};

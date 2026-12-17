const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const Joi = require('joi');
const { Op } = require('sequelize');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const { authMiddleware } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { validatePasswordPolicy } = require('../services/password');
const {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  CSRF_COOKIE,
  signAccessToken,
  generateRefreshToken,
  hashToken,
  generateCsrfToken,
  refreshExpiryDate,
  setAuthCookies,
  setCsrfCookie,
  clearAuthCookies,
} = require('../services/tokens');

const router = express.Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

// A valid bcrypt hash used only to equalise timing for unknown usernames.
const DUMMY_HASH = '$2b$12$nPfgxyVIA8cdenj7QCn6Q.D.HsOTtLYiCLGzUOxshpaCct/pFEIUC';

const passwordRule = (value, helpers) => {
  const problem = validatePasswordPolicy(value);
  return problem ? helpers.message(problem) : value;
};

const registerSchema = Joi.object({
  username: Joi.string().alphanum().min(3).max(50).required(),
  email: Joi.string().email().max(100).required(),
  password: Joi.string().max(128).required().custom(passwordRule),
  firstName: Joi.string().trim().min(1).max(50).optional(),
  lastName: Joi.string().trim().min(1).max(50).optional(),
});

const loginSchema = Joi.object({
  username: Joi.string().min(1).max(50).required(),
  password: Joi.string().max(128).required(),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().max(128).required(),
  newPassword: Joi.string().max(128).required().custom(passwordRule),
});

const toJSONSafe = (user) => (user && typeof user.toJSON === 'function' ? user.toJSON() : user);

async function startSession(user, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  const csrfToken = generateCsrfToken();
  await RefreshToken.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiryDate(),
  });
  setAuthCookies(res, { accessToken, refreshToken, csrfToken });
  return csrfToken;
}

async function revokeAllSessions(userId) {
  await RefreshToken.update(
    { revokedAt: new Date() },
    { where: { userId, revokedAt: null } }
  );
}

// GET /api/auth/csrf — issues a CSRF cookie and token before login/register.
router.get('/csrf', (req, res) => {
  const existing = req.cookies && req.cookies[CSRF_COOKIE];
  const csrfToken = existing && /^[a-f0-9]{64}$/.test(existing) ? existing : generateCsrfToken();
  setCsrfCookie(res, csrfToken);
  res.json({ success: true, data: { csrfToken } });
});

// POST /api/auth/register
router.post(
  '/register',
  validateRequest({ body: registerSchema }),
  async (req, res, next) => {
    try {
      const { username, email, password, firstName, lastName } = req.body;
      const existingUser = await User.findOne({
        where: { [Op.or]: [{ username }, { email }] },
      });
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: existingUser.username === username
            ? 'Username already exists'
            : 'Email already exists',
        });
      }

      // Public registration always creates a student account.
      const user = await User.create({
        username,
        email,
        passwordHash: password,
        firstName,
        lastName,
        role: 'student',
      });

      const csrfToken = await startSession(user, res);
      return res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: { user: toJSONSafe(user), csrfToken },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// POST /api/auth/demo — starts a temporary student session without personal data.
// Guests are rate-limited, can use every drill feature and cannot author scenarios.
router.post('/demo', async (req, res, next) => {
  try {
    const suffix = crypto.randomBytes(8).toString('hex');
    const username = `guest${suffix}`;
    const user = await User.create({
      username,
      email: `${username}@demo.local`,
      passwordHash: `${crypto.randomBytes(24).toString('hex')}Aa1!`,
      firstName: 'Guest',
      role: 'student',
    });
    const csrfToken = await startSession(user, res);
    return res.status(201).json({
      success: true,
      message: 'Guest demo session started',
      data: { user: toJSONSafe(user), csrfToken, demo: true },
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/auth/login
router.post(
  '/login',
  validateRequest({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const { username, password } = req.body;
      const user = await User.findOne({ where: { username, isActive: true } });
      if (!user) {
        await bcrypt.compare(password, DUMMY_HASH);
        return res.status(401).json({
          success: false,
          message: 'Invalid username or password',
        });
      }

      if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
        return res.status(423).json({
          success: false,
          message: 'Account temporarily locked after too many failed attempts. Try again later.',
        });
      }

      const isValidPassword = await user.validatePassword(password);
      if (!isValidPassword) {
        const attempts = Number(user.failedLoginAttempts || 0) + 1;
        if (attempts >= MAX_FAILED_ATTEMPTS) {
          await user.update({
            failedLoginAttempts: 0,
            lockedUntil: new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000),
          });
        } else {
          await user.update({ failedLoginAttempts: attempts });
        }
        return res.status(401).json({
          success: false,
          message: 'Invalid username or password',
        });
      }

      await user.update({
        lastLogin: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
      const csrfToken = await startSession(user, res);
      return res.json({
        success: true,
        message: 'Login successful',
        data: { user: toJSONSafe(user), csrfToken },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// POST /api/auth/refresh — rotates the refresh token and issues new cookies.
router.post('/refresh', async (req, res, next) => {
  try {
    const rawToken = req.cookies && req.cookies[REFRESH_COOKIE];
    if (!rawToken) {
      return res.status(401).json({ success: false, message: 'Refresh token missing' });
    }
    const tokenHash = hashToken(rawToken);
    const record = await RefreshToken.findOne({ where: { tokenHash } });
    if (!record) {
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }
    if (record.revokedAt) {
      // Reuse of a rotated token: revoke every session for this user.
      await revokeAllSessions(record.userId);
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'Refresh token reuse detected' });
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'Refresh token expired' });
    }
    const user = await User.findByPk(record.userId);
    if (!user || !user.isActive) {
      clearAuthCookies(res);
      return res.status(401).json({ success: false, message: 'User not found or inactive' });
    }
    await record.update({ revokedAt: new Date() });
    const csrfToken = await startSession(user, res);
    return res.json({
      success: true,
      data: { user: toJSONSafe(user), csrfToken },
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/auth/logout
router.post('/logout', async (req, res, next) => {
  try {
    const rawToken = req.cookies && req.cookies[REFRESH_COOKIE];
    if (rawToken) {
      const record = await RefreshToken.findOne({ where: { tokenHash: hashToken(rawToken) } });
      if (record && !record.revokedAt) {
        await record.update({ revokedAt: new Date() });
      }
    }
    clearAuthCookies(res);
    return res.json({ success: true, message: 'Logged out' });
  } catch (error) {
    return next(error);
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json({
    success: true,
    data: { user: req.user.toJSON() },
  });
});

// POST /api/auth/change-password
router.post(
  '/change-password',
  authMiddleware,
  validateRequest({ body: changePasswordSchema }),
  async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const user = await User.findByPk(req.user.id);
      if (!user || !user.isActive) {
        return res.status(401).json({ success: false, message: 'Account not found' });
      }
      const matches = await user.validatePassword(currentPassword);
      if (!matches) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect' });
      }
      if (await user.validatePassword(newPassword)) {
        return res.status(400).json({
          success: false,
          message: 'New password must be different from the current password',
        });
      }
      await user.update({ passwordHash: newPassword });
      await revokeAllSessions(user.id);
      const csrfToken = await startSession(user, res);
      return res.json({
        success: true,
        message: 'Password changed. Other sessions were signed out.',
        data: { user: toJSONSafe(user), csrfToken },
      });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
module.exports.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
module.exports.LOCKOUT_MINUTES = LOCKOUT_MINUTES;

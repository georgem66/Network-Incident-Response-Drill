const User = require('../models/User');
const { ACCESS_COOKIE, verifyAccessToken } = require('../services/tokens');

// Authenticates requests from the httpOnly access cookie.
// Sets req.user and req.tokenPayload on success.
async function authMiddleware(req, res, next) {
  try {
    const token = req.cookies && req.cookies[ACCESS_COOKIE];
    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        message: 'Authentication required.',
      });
    }
    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          message: 'Access token expired.',
        });
      }
      return res.status(401).json({
        success: false,
        code: 'TOKEN_INVALID',
        message: 'Invalid access token.',
      });
    }
    const user = await User.findByPk(decoded.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        message: 'User not found or inactive.',
      });
    }
    req.user = user;
    req.tokenPayload = decoded;
    return next();
  } catch (error) {
    return next(error);
  }
}

const requireRole = (roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions.',
    });
  }
  return next();
};

module.exports = {
  authMiddleware,
  requireRole,
};

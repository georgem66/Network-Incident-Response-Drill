// Shared HTTP security helpers.

function getAllowedOrigins() {
  return (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function corsOriginChecker() {
  const allowed = getAllowedOrigins();
  return (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowed.includes(origin)) return callback(null, true);
    const error = new Error('Origin not allowed by CORS');
    error.statusCode = 403;
    return callback(error);
  };
}

function isProduction() {
  return process.env.NODE_ENV === 'production';
}

module.exports = {
  getAllowedOrigins,
  corsOriginChecker,
  isProduction,
};

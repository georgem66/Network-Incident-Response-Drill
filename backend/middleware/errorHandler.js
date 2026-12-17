// Central error handler. Never leaks stack traces or internals to clients.

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }
  let statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  let message = 'Internal server error';
  let errors = null;

  if (error.name === 'SequelizeValidationError') {
    statusCode = 400;
    message = 'Validation error';
    errors = error.errors.map((item) => ({ field: item.path, message: item.message }));
  } else if (error.name === 'SequelizeUniqueConstraintError') {
    statusCode = 409;
    message = 'Duplicate entry error';
    errors = error.errors.map((item) => ({ field: item.path, message: `${item.path} already exists` }));
  } else if (error.name === 'SequelizeForeignKeyConstraintError') {
    statusCode = 400;
    message = 'Invalid reference';
  } else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation error';
  } else if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  } else if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  } else if (error.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    message = 'File too large';
  } else if (statusCode >= 400 && statusCode < 500 && error.expose !== false) {
    message = error.message || 'Bad request';
  } else if (error.message && error.statusCode) {
    message = error.message;
  }

  if (statusCode >= 500) {
    console.error('Server error:', {
      name: error.name,
      message: error.message,
      method: req.method,
      path: req.originalUrl,
    });
  }

  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors ? { errors } : {}),
  });
}

module.exports = errorHandler;

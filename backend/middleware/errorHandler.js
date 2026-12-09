/**
 * Central Express error handler.
 * Maps known operational/validation errors to clean HTTP status codes
 * and hides internal details in production.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const nodeEnv =
    (req.app && req.app.locals && req.app.locals.config && req.app.locals.config.nodeEnv) ||
    process.env.NODE_ENV ||
    'development';
  const isProd = nodeEnv === 'production';

  if (err && err.isCorsError) {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed',
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload',
    });
  }

  if (err && (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413)) {
    return res.status(413).json({
      success: false,
      message: 'Payload too large',
    });
  }

  if (err && err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors,
    });
  }

  if (err && err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier or parameter format',
    });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Duplicate resource already exists',
    });
  }

  if (err && (err.status === 429 || err.statusCode === 429)) {
    return res.status(429).json({
      success: false,
      message: err.message || 'Too many requests, please try again later',
    });
  }

  // Log unexpected errors server-side without exposing secrets
  console.error('[ERROR]', err && err.message ? err.message : 'Unknown error');

  const payload = {
    success: false,
    message: isProd ? 'Internal server error' : err.message || 'Internal server error',
  };

  if (!isProd && err && err.stack) {
    payload.stack = err.stack;
  }

  return res.status(500).json(payload);
}

module.exports = { errorHandler };

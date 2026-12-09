const jwt = require('jsonwebtoken');

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
}

function getJwtSecret(req) {
  return (
    (req.app && req.app.locals && req.app.locals.config && req.app.locals.config.jwtSecret) ||
    process.env.JWT_SECRET
  );
}

/**
 * Verifies Bearer JWT (HS256) and ensures role === 'admin'.
 * Missing/invalid/expired -> 401; valid token with non-admin role -> 403.
 */
function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret(req), { algorithms: ['HS256'] });
    if (!payload || payload.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: admin access required',
      });
    }

    req.admin = {
      email: payload.sub,
      name: payload.name || 'Lab Admin',
      role: payload.role,
    };
    return next();
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please sign in again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid token',
    });
  }
}

/**
 * Optional admin authentication for endpoints with public/admin views.
 * - No Authorization header -> continues as public (req.admin = null)
 * - Valid admin JWT -> attaches req.admin
 * - Invalid/expired/malformed token -> 401 (never silently downgrades)
 * - Valid non-admin token -> 403
 */
function optionalAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader === undefined) {
    req.admin = null;
    return next();
  }

  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Malformed authorization header',
    });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret(req), { algorithms: ['HS256'] });
    if (!payload || payload.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: admin access required',
      });
    }

    req.admin = {
      email: payload.sub,
      name: payload.name || 'Lab Admin',
      role: payload.role,
    };
    return next();
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please sign in again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid token',
    });
  }
}

module.exports = { requireAdmin, optionalAdmin };

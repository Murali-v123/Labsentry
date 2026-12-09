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
  const secret = req.app?.locals?.config?.jwtSecret;
  if (typeof secret !== 'string' || !secret.trim()) {
    throw new Error('JWT_SECRET is not configured');
  }
  return secret;
}

function verifyAndAttachAdmin(req, res, next, token) {
  try {
    const payload = jwt.verify(token, getJwtSecret(req), {
      algorithms: ['HS256'],
    });

    if (!payload || typeof payload.sub !== 'string' || !payload.sub.trim()) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
      });
    }

    if (payload.role !== 'admin') {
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

    if (err && err.message === 'JWT_SECRET is not configured') {
      console.error('[AUTH] JWT_SECRET is not configured');
      return res.status(500).json({
        success: false,
        message: 'Authentication configuration error',
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid token',
    });
  }
}

/**
 * Verifies Bearer JWT (HS256) and ensures role === 'admin'.
 * Missing/invalid/expired token -> 401; valid token with non-admin role -> 403.
 */
function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }
  return verifyAndAttachAdmin(req, res, next, token);
}

/**
 * Optional admin authentication for endpoints with public/admin views.
 * - No Authorization header -> public access (req.admin = null)
 * - Valid admin JWT -> attaches req.admin
 * - Malformed/invalid/expired token -> 401 (never silently downgrades)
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

  return verifyAndAttachAdmin(req, res, next, token);
}

module.exports = {
  requireAdmin,
  optionalAdmin,
};

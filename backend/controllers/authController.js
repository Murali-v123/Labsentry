const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { isString } = require('../utils/validators');

// Pre-computed valid bcrypt hash (cost 10) used when email does not match
// so timing remains uniform regardless of whether the email exists.
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

/**
 * POST /api/auth/login (Public, rate-limited)
 * Authenticates the admin account via email + password and issues an HS256 JWT.
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (
      !isString(email) ||
      !isString(password) ||
      email.trim().length === 0 ||
      password.length === 0 ||
      email.length > 200 ||
      password.length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password must be non-empty strings (max 200 chars)',
      });
    }

    const config = req.app.locals.config;
    if (!config || typeof config.jwtSecret !== 'string' || !config.jwtSecret.trim()) {
      console.error('[AUTH] JWT_SECRET is not configured');
      return res.status(500).json({
        success: false,
        message: 'Authentication configuration error',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const emailMatches = normalizedEmail === config.adminEmail;
    const hashToCompare = emailMatches ? config.adminPasswordHash : DUMMY_BCRYPT_HASH;

    const passwordMatches = await bcrypt.compare(password, hashToCompare);

    if (!emailMatches || !passwordMatches) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    const token = jwt.sign(
      {
        sub: config.adminEmail,
        name: config.adminName,
        role: 'admin',
      },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: config.jwtExpiresIn,
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: 'admin',
          name: config.adminName,
          email: config.adminEmail,
          role: config.adminDisplayRole,
        },
        expiresIn: config.jwtExpiresIn,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { login };

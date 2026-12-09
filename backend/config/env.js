const dotenv = require('dotenv');

dotenv.config();

const REQUIRED_VARS = [
  'MONGO_URI',
  'JWT_SECRET',
  'ADMIN_EMAIL',
  'ADMIN_NAME',
  'ADMIN_PASSWORD_HASH',
];

/**
 * Validates required environment variables and returns a normalized config object.
 * Exits with code 1 if any required variable is missing or invalid.
 *
 * @param {{ required?: string[] }} [options]
 */
function loadEnv(options = {}) {
  const required = options.required || REQUIRED_VARS;

  for (const key of required) {
    const val = process.env[key];
    if (typeof val !== 'string' || val.trim().length === 0) {
      console.error(`[ENV ERROR] Missing required environment variable: ${key}`);
      process.exit(1);
    }
  }

  const nodeEnv = (process.env.NODE_ENV || 'development').trim();
  const jwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';

  if (required.includes('JWT_SECRET') && nodeEnv === 'production' && jwtSecret.length < 32) {
    console.error('[ENV ERROR] JWT_SECRET must be at least 32 characters in production.');
    process.exit(1);
  }

  const port = Number.parseInt(process.env.PORT || '5000', 10);
  const complaintWindowMs = Number.parseInt(
    process.env.COMPLAINT_RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000),
    10
  );
  const complaintMax = Number.parseInt(process.env.COMPLAINT_RATE_LIMIT_MAX || '30', 10);

  return {
    port: Number.isFinite(port) && port > 0 ? port : 5000,
    nodeEnv,
    mongoUri: process.env.MONGO_URI ? process.env.MONGO_URI.trim() : '',
    studentFrontendUrl: (process.env.STUDENT_FRONTEND_URL || 'http://localhost:5500')
      .trim()
      .replace(/\/+$/, ''),
    frontendUrl:
      process.env.FRONTEND_URL ||
      'http://localhost:8080,http://127.0.0.1:8080,http://localhost:3000,http://localhost:5500,http://127.0.0.1:5500',
    jwtSecret,
    jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '2h').trim(),
    adminEmail: process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.trim().toLowerCase() : '',
    adminName: process.env.ADMIN_NAME ? process.env.ADMIN_NAME.trim() : '',
    adminDisplayRole: (process.env.ADMIN_DISPLAY_ROLE || 'Lab Administrator').trim(),
    adminPasswordHash: process.env.ADMIN_PASSWORD_HASH
      ? process.env.ADMIN_PASSWORD_HASH.trim()
      : '',
    complaintRateLimitWindowMs:
      Number.isFinite(complaintWindowMs) && complaintWindowMs > 0
        ? complaintWindowMs
        : 15 * 60 * 1000,
    complaintRateLimitMax:
      Number.isFinite(complaintMax) && complaintMax > 0 ? complaintMax : 30,
  };
}

module.exports = { loadEnv };

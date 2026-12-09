const rateLimit = require('express-rate-limit');

/**
 * Creates the rate limiters for login and complaint submission.
 * Options allow tests to inject low limits.
 *
 * @param {ReturnType<import('../config/env').loadEnv>} config
 * @param {{
 *   loginRateLimitWindowMs?: number,
 *   loginRateLimitMax?: number,
 *   complaintRateLimitWindowMs?: number,
 *   complaintRateLimitMax?: number
 * }} [options]
 */
function createRateLimiters(config, options = {}) {
  const loginLimiter = rateLimit({
    windowMs: options.loginRateLimitWindowMs ?? 15 * 60 * 1000,
    max: options.loginRateLimitMax ?? 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      return res.status(429).json({
        success: false,
        message: 'Too many login attempts, please try again later',
      });
    },
  });

  const complaintLimiter = rateLimit({
    windowMs: options.complaintRateLimitWindowMs ?? config.complaintRateLimitWindowMs,
    max: options.complaintRateLimitMax ?? config.complaintRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      return res.status(429).json({
        success: false,
        message: 'Too many complaints submitted from this IP, please try again later',
      });
    },
  });

  return { loginLimiter, complaintLimiter };
}

module.exports = { createRateLimiters };

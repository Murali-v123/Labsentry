const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const { parseAllowedOrigins } = require('./utils/normalize');
const { createRateLimiters } = require('./middleware/rateLimiters');
const createAuthRouter = require('./routes/authRoutes');
const createEquipmentRouter = require('./routes/equipmentRoutes');
const createComplaintRouter = require('./routes/complaintRoutes');
const createDashboardRouter = require('./routes/dashboardRoutes');
const { notFound } = require('./middleware/notFound');
const { errorHandler } = require('./middleware/errorHandler');

/**
 * Creates a configured Express application without starting an HTTP listener.
 *
 * @param {ReturnType<import('./config/env').loadEnv>} config
 * @param {{
 *   loginRateLimitWindowMs?: number,
 *   loginRateLimitMax?: number,
 *   complaintRateLimitWindowMs?: number,
 *   complaintRateLimitMax?: number,
 * }} [options]
 */
function createApp(config, options = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.locals.config = config;

  const allowedOrigins = parseAllowedOrigins(config.frontendUrl);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        const normalizedOrigin = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }
        const err = new Error('Origin not allowed');
        err.statusCode = 403;
        err.isCorsError = true;
        return callback(err);
      },
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '10kb' }));

  // Health check never depends on DB state (Render health check)
  app.get('/', (req, res) => {
    return res.status(200).json({
      success: true,
      message: 'LabSentry API is running!',
    });
  });

  // Readiness endpoint reports live MongoDB connection state
  app.get('/api/ready', (req, res) => {
    const readyState = mongoose.connection.readyState;
    if (readyState === 1) {
      return res.status(200).json({
        success: true,
        message: 'Database connected',
        data: { readyState },
      });
    }
    return res.status(503).json({
      success: false,
      message: 'Database unavailable',
      data: { readyState },
    });
  });

  // Fail fast on all other /api routes when DB is disconnected
  app.use('/api', (req, res, next) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Database unavailable',
      });
    }
    return next();
  });

  const { loginLimiter, complaintLimiter } = createRateLimiters(config, options);

  app.use('/api/auth', createAuthRouter(loginLimiter));
  app.use('/api/equipment', createEquipmentRouter());
  app.use('/api/complaints', createComplaintRouter(complaintLimiter));
  app.use('/api/dashboard', createDashboardRouter());

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };

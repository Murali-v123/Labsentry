const express = require('express');
const { login } = require('../controllers/authController');

/**
 * Creates the auth router.
 *
 * @param {import('express').RequestHandler} loginLimiter
 */
function createAuthRouter(loginLimiter) {
  const router = express.Router();

  router.post('/login', loginLimiter, login);

  return router;
}

module.exports = createAuthRouter;

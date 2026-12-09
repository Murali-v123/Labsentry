const express = require('express');
const { getStats } = require('../controllers/statsController');
const { requireAdmin } = require('../middleware/authMiddleware');

function createDashboardRouter() {
  const router = express.Router();

  router.get('/stats', requireAdmin, getStats);

  return router;
}

module.exports = createDashboardRouter;

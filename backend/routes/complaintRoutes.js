const express = require('express');
const {
  createComplaint,
  listComplaints,
  getComplaintById,
  updateComplaintStatus,
  updateComplaintPriority,
} = require('../controllers/complaintController');
const { getStats } = require('../controllers/statsController');
const { requireAdmin } = require('../middleware/authMiddleware');

/**
 * Creates the complaints router.
 * Route order is significant: /stats must precede /:id.
 *
 * @param {import('express').RequestHandler} complaintLimiter
 */
function createComplaintRouter(complaintLimiter) {
  const router = express.Router();

  router.post('/', complaintLimiter, createComplaint);
  router.get('/stats', requireAdmin, getStats);
  router.get('/', requireAdmin, listComplaints);
  router.get('/:id', requireAdmin, getComplaintById);
  router.patch('/:id/status', requireAdmin, updateComplaintStatus);
  router.patch('/:id/priority', requireAdmin, updateComplaintPriority);

  return router;
}

module.exports = createComplaintRouter;

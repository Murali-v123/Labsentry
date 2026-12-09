const express = require('express');
const {
  listEquipment,
  getEquipmentById,
  getEquipmentQr,
  regenerateEquipmentQr,
  getEquipmentComplaints,
  createEquipment,
  updateEquipment,
} = require('../controllers/equipmentController');
const { requireAdmin, optionalAdmin } = require('../middleware/authMiddleware');

function createEquipmentRouter() {
  const router = express.Router();

  router.get('/', optionalAdmin, listEquipment);
  router.get('/:id/qr', requireAdmin, getEquipmentQr);
  router.post('/:id/regenerate-qr', requireAdmin, regenerateEquipmentQr);
  router.get('/:id/complaints', requireAdmin, getEquipmentComplaints);
  router.get('/:id', optionalAdmin, getEquipmentById);
  router.post('/', requireAdmin, createEquipment);
  router.patch('/:id', requireAdmin, updateEquipment);

  return router;
}

module.exports = createEquipmentRouter;

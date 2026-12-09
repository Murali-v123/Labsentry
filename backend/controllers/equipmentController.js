const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');
const { CONDITIONS, MAINTENANCE_STATUSES } = require('../models/Equipment');
const { normalizeEquipmentId } = require('../utils/normalize');
const { isValidEquipmentId, isString, isStrictBoolean } = require('../utils/validators');

const PUBLIC_EQUIPMENT_PROJECTION = 'equipmentId equipmentName equipmentType labNumber -_id';

function validateOptionalEquipmentFields(body, target, errors) {
  if (Object.prototype.hasOwnProperty.call(body, 'equipmentType')) {
    if (!isString(body.equipmentType) || body.equipmentType.trim().length > 60) {
      errors.push('equipmentType must be a string up to 60 characters');
    } else {
      target.equipmentType = body.equipmentType.trim();
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'purchaseDate')) {
    if (body.purchaseDate === null || body.purchaseDate === '') {
      target.purchaseDate = null;
    } else {
      const parsed = new Date(body.purchaseDate);
      if (!isString(body.purchaseDate) && !(body.purchaseDate instanceof Date)) {
        errors.push('purchaseDate must be a valid date string or null');
      } else if (Number.isNaN(parsed.getTime())) {
        errors.push('purchaseDate must be a valid date');
      } else {
        target.purchaseDate = parsed;
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'condition')) {
    if (!isString(body.condition) || !CONDITIONS.includes(body.condition)) {
      errors.push(`condition must be one of: ${CONDITIONS.join(', ')}`);
    } else {
      target.condition = body.condition;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'previousRepairs')) {
    if (
      typeof body.previousRepairs !== 'number' ||
      !Number.isInteger(body.previousRepairs) ||
      body.previousRepairs < 0
    ) {
      errors.push('previousRepairs must be an integer >= 0');
    } else {
      target.previousRepairs = body.previousRepairs;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'maintenanceStatus')) {
    if (
      !isString(body.maintenanceStatus) ||
      !MAINTENANCE_STATUSES.includes(body.maintenanceStatus)
    ) {
      errors.push(`maintenanceStatus must be one of: ${MAINTENANCE_STATUSES.join(', ')}`);
    } else {
      target.maintenanceStatus = body.maintenanceStatus;
    }
  }

  for (const costField of ['estimatedRepairCost', 'estimatedReplacementCost']) {
    if (Object.prototype.hasOwnProperty.call(body, costField)) {
      const val = body[costField];
      if (val === null) {
        target[costField] = null;
      } else if (typeof val !== 'number' || Number.isNaN(val) || val < 0) {
        errors.push(`${costField} must be a non-negative number or null`);
      } else {
        target[costField] = val;
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'specs')) {
    if (!isString(body.specs) || body.specs.trim().length > 300) {
      errors.push('specs must be a string up to 300 characters');
    } else {
      target.specs = body.specs.trim();
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'qrCodeId')) {
    if (!isString(body.qrCodeId) || body.qrCodeId.trim().length > 60) {
      errors.push('qrCodeId must be a string up to 60 characters');
    } else {
      target.qrCodeId = body.qrCodeId.trim();
    }
  }
}

/**
 * GET /api/equipment (Public limited / Admin full)
 */
async function listEquipment(req, res, next) {
  try {
    const isAdmin = Boolean(req.admin);
    const includeInactiveParam = req.query.includeInactive;

    if (includeInactiveParam !== undefined && !isString(includeInactiveParam)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid includeInactive query parameter',
      });
    }

    const filter = {};
    if (!isAdmin || includeInactiveParam !== 'true') {
      filter.isActive = true;
    }

    let query = Equipment.find(filter).sort({ equipmentId: 1 });
    if (!isAdmin) {
      query = query.select(PUBLIC_EQUIPMENT_PROJECTION);
    }

    const equipment = await query.lean();
    return res.status(200).json({
      success: true,
      message: 'Equipment retrieved',
      data: equipment,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/equipment/:id (Public limited / Admin full)
 */
async function getEquipmentById(req, res, next) {
  try {
    const isAdmin = Boolean(req.admin);
    const normalizedId = normalizeEquipmentId(req.params.id);

    if (!normalizedId || !isValidEquipmentId(normalizedId)) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found or inactive',
      });
    }

    const filter = { equipmentId: normalizedId };
    if (!isAdmin) {
      filter.isActive = true;
    }

    let query = Equipment.findOne(filter);
    if (!isAdmin) {
      query = query.select(PUBLIC_EQUIPMENT_PROJECTION);
    }

    const equipment = await query.lean();
    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: isAdmin ? 'Equipment not found' : 'Equipment not found or inactive',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Equipment retrieved',
      data: equipment,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/equipment/:id/complaints (Admin)
 * Returns complaint history for an equipment ID (newest first, max 500).
 */
async function getEquipmentComplaints(req, res, next) {
  try {
    const normalizedId = normalizeEquipmentId(req.params.id);
    if (!normalizedId || !isValidEquipmentId(normalizedId)) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found',
      });
    }

    const equipment = await Equipment.findOne({ equipmentId: normalizedId }).lean();
    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found',
      });
    }

    const MAX_HISTORY = 500;
    const [total, complaints] = await Promise.all([
      Complaint.countDocuments({ equipmentId: normalizedId }),
      Complaint.find({ equipmentId: normalizedId })
        .sort({ createdAt: -1, _id: -1 })
        .limit(MAX_HISTORY)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Equipment complaint history retrieved',
      data: complaints,
      meta: {
        total,
        returned: complaints.length,
        truncated: total > MAX_HISTORY,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/equipment (Admin)
 */
async function createEquipment(req, res, next) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request body',
      });
    }

    const errors = [];
    const normalizedId = normalizeEquipmentId(body.equipmentId);
    if (!normalizedId || !isValidEquipmentId(normalizedId)) {
      errors.push(
        'equipmentId must be a string of 3-40 characters (A-Z, 0-9, _, -), starting with alphanumeric'
      );
    }

    if (
      !isString(body.equipmentName) ||
      body.equipmentName.trim().length === 0 ||
      body.equipmentName.trim().length > 100
    ) {
      errors.push('equipmentName must be a non-empty string up to 100 characters');
    }

    if (
      !isString(body.labNumber) ||
      body.labNumber.trim().length === 0 ||
      body.labNumber.trim().length > 60
    ) {
      errors.push('labNumber must be a non-empty string up to 60 characters');
    }

    const doc = {
      equipmentId: normalizedId,
      equipmentName: isString(body.equipmentName) ? body.equipmentName.trim() : '',
      labNumber: isString(body.labNumber) ? body.labNumber.trim() : '',
      qrCodeId: normalizedId ? `QR-${normalizedId}` : '',
    };

    if (Object.prototype.hasOwnProperty.call(body, 'isActive')) {
      if (!isStrictBoolean(body.isActive)) {
        errors.push('isActive must be a boolean');
      } else {
        doc.isActive = body.isActive;
      }
    }

    validateOptionalEquipmentFields(body, doc, errors);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    const existing = await Equipment.findOne({ equipmentId: normalizedId }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Equipment '${normalizedId}' already exists`,
      });
    }

    const equipment = await Equipment.create(doc);
    return res.status(201).json({
      success: true,
      message: 'Equipment registered',
      data: equipment,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/equipment/:id (Admin)
 * Lookup ignores isActive so deactivated equipment can be reactivated.
 */
async function updateEquipment(req, res, next) {
  try {
    const normalizedId = normalizeEquipmentId(req.params.id);
    if (!normalizedId || !isValidEquipmentId(normalizedId)) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found',
      });
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request body',
      });
    }

    if (Object.prototype.hasOwnProperty.call(body, 'equipmentId')) {
      return res.status(400).json({
        success: false,
        message: 'equipmentId is immutable and cannot be changed',
      });
    }

    const updates = {};
    const errors = [];

    if (Object.prototype.hasOwnProperty.call(body, 'equipmentName')) {
      if (
        !isString(body.equipmentName) ||
        body.equipmentName.trim().length === 0 ||
        body.equipmentName.trim().length > 100
      ) {
        errors.push('equipmentName must be a non-empty string up to 100 characters');
      } else {
        updates.equipmentName = body.equipmentName.trim();
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'labNumber')) {
      if (
        !isString(body.labNumber) ||
        body.labNumber.trim().length === 0 ||
        body.labNumber.trim().length > 60
      ) {
        errors.push('labNumber must be a non-empty string up to 60 characters');
      } else {
        updates.labNumber = body.labNumber.trim();
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'isActive')) {
      if (!isStrictBoolean(body.isActive)) {
        errors.push('isActive must be a boolean');
      } else {
        updates.isActive = body.isActive;
      }
    }

    validateOptionalEquipmentFields(body, updates, errors);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid update fields provided',
      });
    }

    const updated = await Equipment.findOneAndUpdate(
      { equipmentId: normalizedId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Equipment updated',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEquipment,
  getEquipmentById,
  getEquipmentComplaints,
  createEquipment,
  updateEquipment,
};

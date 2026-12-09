const QRCode = require('qrcode');
const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');
const { CONDITIONS, MAINTENANCE_STATUSES } = require('../models/Equipment');
const { normalizeEquipmentId } = require('../utils/normalize');
const { isValidEquipmentId, isString, isStrictBoolean } = require('../utils/validators');

const PUBLIC_EQUIPMENT_PROJECTION = 'equipmentId equipmentName equipmentType labNumber isActive -_id';

function getStudentBaseUrl(req) {
  const configured =
    (req.app && req.app.locals && req.app.locals.config && req.app.locals.config.studentFrontendUrl) ||
    process.env.STUDENT_FRONTEND_URL ||
    'http://localhost:5500';
  return String(configured).trim().replace(/\/+$/, '');
}

function buildQrTargetUrl(equipmentId, studentBaseUrl) {
  return `${studentBaseUrl}/complaint.html?equipmentId=${encodeURIComponent(equipmentId)}`;
}

async function generateQrDataUrl(targetUrl) {
  return QRCode.toDataURL(targetUrl, {
    type: 'image/png',
    width: 420,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1E293B',
      light: '#FFFFFF',
    },
  });
}

function validateOptionalEquipmentFields(body, target, errors) {
  if (Object.prototype.hasOwnProperty.call(body, 'serialNumber')) {
    if (body.serialNumber === null || body.serialNumber === '') {
      target.serialNumber = '';
    } else if (!isString(body.serialNumber) || body.serialNumber.trim().length > 100) {
      errors.push('serialNumber must be a string up to 100 characters');
    } else {
      target.serialNumber = body.serialNumber.trim();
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

    if (isAdmin) {
      const studentBaseUrl = getStudentBaseUrl(req);
      const enriched = equipment.map((item) => ({
        ...item,
        qrTargetUrl: buildQrTargetUrl(item.equipmentId, studentBaseUrl),
      }));
      return res.status(200).json({
        success: true,
        message: 'Equipment retrieved',
        data: enriched,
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

    const data = isAdmin
      ? {
          ...equipment,
          qrTargetUrl: buildQrTargetUrl(equipment.equipmentId, getStudentBaseUrl(req)),
        }
      : equipment;

    return res.status(200).json({
      success: true,
      message: 'Equipment retrieved',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/equipment/:id/qr (Admin)
 * Dynamically generates a PNG QR data URL for an equipment record.
 */
async function getEquipmentQr(req, res, next) {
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

    const qrTargetUrl = buildQrTargetUrl(equipment.equipmentId, getStudentBaseUrl(req));
    const qrDataUrl = await generateQrDataUrl(qrTargetUrl);

    return res.status(200).json({
      success: true,
      message: 'QR code generated',
      data: {
        equipmentId: equipment.equipmentId,
        equipmentName: equipment.equipmentName,
        labNumber: equipment.labNumber,
        equipmentType: equipment.equipmentType,
        isActive: equipment.isActive !== false,
        qrCodeId: equipment.qrCodeId || `QR-${equipment.equipmentId}`,
        qrVersion: equipment.qrVersion || 1,
        qrTargetUrl,
        qrDataUrl,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/equipment/:id/regenerate-qr (Admin)
 * Increments qrVersion and returns a fresh QR without duplicating equipment or losing history.
 */
async function regenerateEquipmentQr(req, res, next) {
  try {
    const normalizedId = normalizeEquipmentId(req.params.id);
    if (!normalizedId || !isValidEquipmentId(normalizedId)) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found',
      });
    }

    const updated = await Equipment.findOneAndUpdate(
      { equipmentId: normalizedId },
      {
        $inc: { qrVersion: 1 },
        $set: { qrCodeId: `QR-${normalizedId}` },
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found',
      });
    }

    const qrTargetUrl = buildQrTargetUrl(updated.equipmentId, getStudentBaseUrl(req));
    const qrDataUrl = await generateQrDataUrl(qrTargetUrl);

    return res.status(200).json({
      success: true,
      message: 'QR code regenerated',
      data: {
        ...updated.toObject(),
        qrTargetUrl,
        qrDataUrl,
      },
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
 * Registers equipment with the finalized 5 fields (equipmentName, equipmentId, labNumber, equipmentType, optional serialNumber)
 * and dynamically generates its QR code.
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
      errors.push('labNumber (Lab Name) must be a non-empty string up to 60 characters');
    }

    if (
      !isString(body.equipmentType) ||
      body.equipmentType.trim().length === 0 ||
      body.equipmentType.trim().length > 60
    ) {
      errors.push('equipmentType must be a non-empty string up to 60 characters');
    }

    const doc = {
      equipmentId: normalizedId,
      equipmentName: isString(body.equipmentName) ? body.equipmentName.trim() : '',
      labNumber: isString(body.labNumber) ? body.labNumber.trim() : '',
      equipmentType: isString(body.equipmentType) ? body.equipmentType.trim() : '',
      qrCodeId: normalizedId ? `QR-${normalizedId}` : '',
      qrVersion: 1,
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
    const qrTargetUrl = buildQrTargetUrl(equipment.equipmentId, getStudentBaseUrl(req));
    const qrDataUrl = await generateQrDataUrl(qrTargetUrl);

    return res.status(201).json({
      success: true,
      message: 'Equipment registered and QR code generated',
      data: {
        ...equipment.toObject(),
        qrTargetUrl,
        qrDataUrl,
      },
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
        errors.push('labNumber (Lab Name) must be a non-empty string up to 60 characters');
      } else {
        updates.labNumber = body.labNumber.trim();
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'equipmentType')) {
      if (
        !isString(body.equipmentType) ||
        body.equipmentType.trim().length === 0 ||
        body.equipmentType.trim().length > 60
      ) {
        errors.push('equipmentType must be a non-empty string up to 60 characters');
      } else {
        updates.equipmentType = body.equipmentType.trim();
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
      data: {
        ...updated.toObject(),
        qrTargetUrl: buildQrTargetUrl(updated.equipmentId, getStudentBaseUrl(req)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEquipment,
  getEquipmentById,
  getEquipmentQr,
  regenerateEquipmentQr,
  getEquipmentComplaints,
  createEquipment,
  updateEquipment,
};

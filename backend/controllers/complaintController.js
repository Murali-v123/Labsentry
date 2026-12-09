const Complaint = require('../models/Complaint');
const Equipment = require('../models/Equipment');
const { CATEGORIES, SEVERITIES, PRIORITIES, STATUSES } = require('../models/Complaint');
const { normalizeEquipmentId } = require('../utils/normalize');
const {
  isValidEquipmentId,
  buildComplaintLookupQuery,
  isString,
  isStrictBoolean,
  isValidImageUrl,
} = require('../utils/validators');
const { calculatePriority } = require('../utils/priorityEngine');
const { generateComplaintId } = require('../utils/complaintId');

const SERVER_CONTROLLED_FIELDS = [
  'complaintId',
  'labNumber',
  'status',
  'priority',
  'priorityScore',
  'priorityOverridden',
  'isDuplicate',
  'isWithdrawn',
  'resolvedAt',
  'maintenanceNotes',
  'createdAt',
  'updatedAt',
];

/**
 * POST /api/complaints (Public, rate-limited)
 */
async function createComplaint(req, res, next) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request body',
      });
    }

    const forbiddenPresent = SERVER_CONTROLLED_FIELDS.filter((field) =>
      Object.prototype.hasOwnProperty.call(body, field)
    );
    if (forbiddenPresent.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Server-controlled fields cannot be set on creation: ${forbiddenPresent.join(', ')}`,
      });
    }

    const {
      equipmentId,
      category,
      description,
      severity,
      safetyConcern,
      multipleUsersAffected,
      equipmentUnavailable,
      imageUrl,
      submittedBy,
    } = body;

    const errors = [];

    const normalizedId = normalizeEquipmentId(equipmentId);
    if (!normalizedId || !isValidEquipmentId(normalizedId)) {
      errors.push('equipmentId must be a valid equipment identifier string');
    }

    if (!isString(category) || !CATEGORIES.includes(category)) {
      errors.push(`category must be one of: ${CATEGORIES.join(', ')}`);
    }

    if (
      !isString(description) ||
      description.trim().length < 5 ||
      description.trim().length > 1000
    ) {
      errors.push('description must be a string between 5 and 1000 characters');
    }

    const resolvedSeverity = severity === undefined ? 'Minor' : severity;
    if (!isString(resolvedSeverity) || !SEVERITIES.includes(resolvedSeverity)) {
      errors.push(`severity must be one of: ${SEVERITIES.join(', ')}`);
    }

    const boolFields = {
      safetyConcern: safetyConcern === undefined ? false : safetyConcern,
      multipleUsersAffected:
        multipleUsersAffected === undefined ? false : multipleUsersAffected,
      equipmentUnavailable:
        equipmentUnavailable === undefined ? false : equipmentUnavailable,
    };

    for (const [key, val] of Object.entries(boolFields)) {
      if (!isStrictBoolean(val)) {
        errors.push(`${key} must be a boolean`);
      }
    }

    const nodeEnv =
      (req.app && req.app.locals && req.app.locals.config && req.app.locals.config.nodeEnv) ||
      process.env.NODE_ENV ||
      'development';
    const allowLocalhostHttp = nodeEnv === 'development' || nodeEnv === 'test';

    let cleanImageUrl = null;
    if (imageUrl !== undefined && imageUrl !== null && imageUrl !== '') {
      if (!isValidImageUrl(imageUrl, allowLocalhostHttp)) {
        errors.push('imageUrl must be a valid https URL (max 500 chars)');
      } else {
        cleanImageUrl = imageUrl.trim();
      }
    }

    let cleanSubmittedBy = '';
    if (submittedBy !== undefined && submittedBy !== null) {
      if (!isString(submittedBy) || submittedBy.trim().length > 50) {
        errors.push('submittedBy must be a string up to 50 characters');
      } else {
        cleanSubmittedBy = submittedBy.trim();
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    const equipment = await Equipment.findOne({
      equipmentId: normalizedId,
      isActive: true,
    }).lean();

    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found or inactive',
      });
    }

    const computedPriority = calculatePriority({
      severity: resolvedSeverity,
      safetyConcern: boolFields.safetyConcern,
      multipleUsersAffected: boolFields.multipleUsersAffected,
      equipmentUnavailable: boolFields.equipmentUnavailable,
    });

    const baseDoc = {
      equipmentId: normalizedId,
      labNumber: equipment.labNumber,
      category,
      description: description.trim(),
      severity: resolvedSeverity,
      safetyConcern: boolFields.safetyConcern,
      multipleUsersAffected: boolFields.multipleUsersAffected,
      equipmentUnavailable: boolFields.equipmentUnavailable,
      status: 'Pending',
      isDuplicate: false,
      isWithdrawn: false,
      priority: computedPriority.level,
      priorityScore: computedPriority.score,
      priorityOverridden: false,
      imageUrl: cleanImageUrl,
      submittedBy: cleanSubmittedBy,
      resolvedAt: null,
      maintenanceNotes: [],
    };

    let complaint;
    try {
      const complaintId = await generateComplaintId();
      complaint = await Complaint.create({ ...baseDoc, complaintId });
    } catch (err) {
      if (err && err.code === 11000) {
        const retryId = await generateComplaintId();
        complaint = await Complaint.create({ ...baseDoc, complaintId: retryId });
      } else {
        throw err;
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Complaint submitted',
      data: complaint,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/complaints (Admin)
 */
async function listComplaints(req, res, next) {
  try {
    const { page: rawPage, limit: rawLimit, status, category, equipmentId } = req.query;
    const errors = [];

    let page = 1;
    if (rawPage !== undefined) {
      if (!isString(rawPage) || !/^\d+$/.test(rawPage.trim())) {
        errors.push('page must be a positive integer');
      } else {
        page = Number.parseInt(rawPage.trim(), 10);
        if (page < 1) errors.push('page must be at least 1');
      }
    }

    let limit = 100;
    if (rawLimit !== undefined) {
      if (!isString(rawLimit) || !/^\d+$/.test(rawLimit.trim())) {
        errors.push('limit must be a positive integer between 1 and 100');
      } else {
        limit = Number.parseInt(rawLimit.trim(), 10);
        if (limit < 1 || limit > 100) errors.push('limit must be between 1 and 100');
      }
    }

    const filter = {};
    if (status !== undefined) {
      if (!isString(status) || !STATUSES.includes(status)) {
        errors.push(`status must be one of: ${STATUSES.join(', ')}`);
      } else {
        filter.status = status;
      }
    }

    if (category !== undefined) {
      if (!isString(category) || !CATEGORIES.includes(category)) {
        errors.push(`category must be one of: ${CATEGORIES.join(', ')}`);
      } else {
        filter.category = category;
      }
    }

    if (equipmentId !== undefined) {
      const normalizedId = normalizeEquipmentId(equipmentId);
      if (!normalizedId || !isValidEquipmentId(normalizedId)) {
        errors.push('equipmentId must be a valid equipment identifier string');
      } else {
        filter.equipmentId = normalizedId;
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query parameters',
        errors,
      });
    }

    const skip = (page - 1) * limit;
    const [total, complaints] = await Promise.all([
      Complaint.countDocuments(filter),
      Complaint.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Complaints retrieved',
      data: complaints,
      pagination: {
        total,
        page,
        limit,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/complaints/:id (Admin)
 */
async function getComplaintById(req, res, next) {
  try {
    const lookupQuery = buildComplaintLookupQuery(req.params.id);
    if (!lookupQuery) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID',
      });
    }

    const complaint = await Complaint.findOne(lookupQuery).lean();
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Complaint retrieved',
      data: complaint,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/complaints/:id/status (Admin)
 */
async function updateComplaintStatus(req, res, next) {
  try {
    const lookupQuery = buildComplaintLookupQuery(req.params.id);
    if (!lookupQuery) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID',
      });
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request body',
      });
    }

    const {
      status,
      note,
      severity,
      safetyConcern,
      multipleUsersAffected,
      equipmentUnavailable,
    } = body;

    const errors = [];
    const setFields = {};
    let hasAnyField = false;

    if (status !== undefined) {
      hasAnyField = true;
      if (!isString(status) || !STATUSES.includes(status)) {
        errors.push(`status must be one of: ${STATUSES.join(', ')}`);
      } else {
        setFields.status = status;
        setFields.resolvedAt = status === 'Resolved' ? new Date() : null;
        setFields.isDuplicate = status === 'Duplicate';
        setFields.isWithdrawn = status === 'Withdrawn';
      }
    }

    let trimmedNote = '';
    if (note !== undefined) {
      if (!isString(note)) {
        errors.push('note must be a string');
      } else {
        trimmedNote = note.trim();
        if (trimmedNote.length > 500) {
          errors.push('note cannot exceed 500 characters');
        } else if (trimmedNote.length > 0) {
          hasAnyField = true;
        }
      }
    }

    let priorityInputsChanged = false;

    if (severity !== undefined) {
      hasAnyField = true;
      priorityInputsChanged = true;
      if (!isString(severity) || !SEVERITIES.includes(severity)) {
        errors.push(`severity must be one of: ${SEVERITIES.join(', ')}`);
      } else {
        setFields.severity = severity;
      }
    }

    for (const [key, val] of Object.entries({
      safetyConcern,
      multipleUsersAffected,
      equipmentUnavailable,
    })) {
      if (val !== undefined) {
        hasAnyField = true;
        priorityInputsChanged = true;
        if (!isStrictBoolean(val)) {
          errors.push(`${key} must be a boolean`);
        } else {
          setFields[key] = val;
        }
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    if (!hasAnyField) {
      return res.status(400).json({
        success: false,
        message: 'At least one valid update field (status, note, severity, or impact flag) is required',
      });
    }

    const existing = await Complaint.findOne(lookupQuery).lean();
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    if (
      trimmedNote &&
      Array.isArray(existing.maintenanceNotes) &&
      existing.maintenanceNotes.length >= 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Maximum limit of 100 maintenance notes reached for this complaint',
      });
    }

    if (priorityInputsChanged && !existing.priorityOverridden) {
      const nextPriority = calculatePriority({
        severity: setFields.severity !== undefined ? setFields.severity : existing.severity,
        safetyConcern:
          setFields.safetyConcern !== undefined ? setFields.safetyConcern : existing.safetyConcern,
        multipleUsersAffected:
          setFields.multipleUsersAffected !== undefined
            ? setFields.multipleUsersAffected
            : existing.multipleUsersAffected,
        equipmentUnavailable:
          setFields.equipmentUnavailable !== undefined
            ? setFields.equipmentUnavailable
            : existing.equipmentUnavailable,
      });
      setFields.priority = nextPriority.level;
      setFields.priorityScore = nextPriority.score;
    }

    const updateOps = {};
    if (Object.keys(setFields).length > 0) {
      updateOps.$set = setFields;
    }
    if (trimmedNote) {
      updateOps.$push = {
        maintenanceNotes: {
          note: trimmedNote,
          addedBy: (req.admin && req.admin.name) || 'Lab Admin',
          createdAt: new Date(),
        },
      };
    }

    const updated = await Complaint.findOneAndUpdate(lookupQuery, updateOps, {
      new: true,
      runValidators: true,
    });

    return res.status(200).json({
      success: true,
      message: 'Complaint status updated',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/complaints/:id/priority (Admin)
 * Manually overrides complaint priority and sets priorityOverridden = true.
 */
async function updateComplaintPriority(req, res, next) {
  try {
    const lookupQuery = buildComplaintLookupQuery(req.params.id);
    if (!lookupQuery) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID',
      });
    }

    const body = req.body || {};
    const { priority, priorityScore } = body;
    const errors = [];

    if (!isString(priority) || !PRIORITIES.includes(priority)) {
      errors.push(`priority must be one of: ${PRIORITIES.join(', ')}`);
    }

    const setFields = {
      priority,
      priorityOverridden: true,
    };

    if (priorityScore !== undefined) {
      if (
        typeof priorityScore !== 'number' ||
        Number.isNaN(priorityScore) ||
        priorityScore < 0 ||
        priorityScore > 100
      ) {
        errors.push('priorityScore must be a number between 0 and 100');
      } else {
        setFields.priorityScore = priorityScore;
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    const updated = await Complaint.findOneAndUpdate(
      lookupQuery,
      { $set: setFields },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Complaint priority updated',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createComplaint,
  listComplaints,
  getComplaintById,
  updateComplaintStatus,
  updateComplaintPriority,
};

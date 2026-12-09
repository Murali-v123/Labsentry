const mongoose = require('mongoose');
const { EQUIPMENT_ID_REGEX } = require('../utils/validators');

const CONDITIONS = ['Good', 'Fair', 'Poor', 'Critical'];
const MAINTENANCE_STATUSES = [
  'Operational',
  'Under Inspection',
  'Needs Repair',
  'Replacement Review',
];

const equipmentSchema = new mongoose.Schema(
  {
    equipmentId: {
      type: String,
      required: [true, 'equipmentId is required'],
      unique: true,
      trim: true,
      uppercase: true,
      match: [
        EQUIPMENT_ID_REGEX,
        'equipmentId must be 3-40 chars (A-Z, 0-9, _, -), starting with alphanumeric',
      ],
    },
    equipmentName: {
      type: String,
      required: [true, 'equipmentName is required'],
      trim: true,
      maxlength: [100, 'equipmentName cannot exceed 100 characters'],
    },
    equipmentType: {
      type: String,
      trim: true,
      maxlength: [60, 'equipmentType cannot exceed 60 characters'],
      default: '',
    },
    labNumber: {
      type: String,
      required: [true, 'labNumber is required'],
      trim: true,
      maxlength: [60, 'labNumber cannot exceed 60 characters'],
    },
    purchaseDate: {
      type: Date,
      default: null,
    },
    condition: {
      type: String,
      enum: {
        values: CONDITIONS,
        message: `condition must be one of: ${CONDITIONS.join(', ')}`,
      },
      default: 'Good',
    },
    previousRepairs: {
      type: Number,
      min: [0, 'previousRepairs must be >= 0'],
      validate: {
        validator: Number.isInteger,
        message: 'previousRepairs must be an integer',
      },
      default: 0,
    },
    maintenanceStatus: {
      type: String,
      enum: {
        values: MAINTENANCE_STATUSES,
        message: `maintenanceStatus must be one of: ${MAINTENANCE_STATUSES.join(', ')}`,
      },
      default: 'Operational',
    },
    estimatedRepairCost: {
      type: Number,
      min: [0, 'estimatedRepairCost must be >= 0'],
      default: null,
    },
    estimatedReplacementCost: {
      type: Number,
      min: [0, 'estimatedReplacementCost must be >= 0'],
      default: null,
    },
    specs: {
      type: String,
      trim: true,
      maxlength: [300, 'specs cannot exceed 300 characters'],
      default: '',
    },
    serialNumber: {
      type: String,
      trim: true,
      maxlength: [100, 'serialNumber cannot exceed 100 characters'],
      default: '',
    },
    qrCodeId: {
      type: String,
      trim: true,
      maxlength: [60, 'qrCodeId cannot exceed 60 characters'],
      default: '',
    },
    qrVersion: {
      type: Number,
      min: [1, 'qrVersion must be >= 1'],
      default: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

const Equipment = mongoose.model('Equipment', equipmentSchema);

module.exports = Equipment;
module.exports.CONDITIONS = CONDITIONS;
module.exports.MAINTENANCE_STATUSES = MAINTENANCE_STATUSES;

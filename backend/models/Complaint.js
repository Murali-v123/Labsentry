const mongoose = require('mongoose');

const CATEGORIES = ['Hardware', 'Software', 'Network', 'Electrical', 'Other'];
const SEVERITIES = ['Critical', 'Moderate', 'Minor'];
const PRIORITIES = ['Low', 'Medium', 'High'];
const STATUSES = ['Pending', 'In Progress', 'Resolved', 'Duplicate', 'Withdrawn'];

const maintenanceNoteSchema = new mongoose.Schema(
  {
    note: {
      type: String,
      required: true,
      trim: true,
      minlength: [1, 'Note cannot be empty'],
      maxlength: [500, 'Note cannot exceed 500 characters'],
    },
    addedBy: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintId: {
      type: String,
      required: [true, 'complaintId is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    equipmentId: {
      type: String,
      required: [true, 'equipmentId is required'],
      trim: true,
      uppercase: true,
    },
    labNumber: {
      type: String,
      required: [true, 'labNumber is required'],
      trim: true,
      maxlength: 60,
    },
    category: {
      type: String,
      required: [true, 'category is required'],
      enum: {
        values: CATEGORIES,
        message: `category must be one of: ${CATEGORIES.join(', ')}`,
      },
    },
    description: {
      type: String,
      required: [true, 'description is required'],
      trim: true,
      minlength: [5, 'description must be at least 5 characters'],
      maxlength: [1000, 'description cannot exceed 1000 characters'],
    },
    severity: {
      type: String,
      enum: {
        values: SEVERITIES,
        message: `severity must be one of: ${SEVERITIES.join(', ')}`,
      },
      default: 'Minor',
    },
    safetyConcern: {
      type: Boolean,
      default: false,
    },
    multipleUsersAffected: {
      type: Boolean,
      default: false,
    },
    equipmentUnavailable: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: {
        values: STATUSES,
        message: `status must be one of: ${STATUSES.join(', ')}`,
      },
      default: 'Pending',
    },
    isDuplicate: {
      type: Boolean,
      default: false,
    },
    isWithdrawn: {
      type: Boolean,
      default: false,
    },
    priority: {
      type: String,
      enum: {
        values: PRIORITIES,
        message: `priority must be one of: ${PRIORITIES.join(', ')}`,
      },
      default: 'Medium',
    },
    priorityScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    priorityOverridden: {
      type: Boolean,
      default: false,
    },
    imageUrl: {
      type: String,
      trim: true,
      maxlength: [500, 'imageUrl cannot exceed 500 characters'],
      default: null,
    },
    submittedBy: {
      type: String,
      trim: true,
      maxlength: [50, 'submittedBy cannot exceed 50 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    maintenanceNotes: {
      type: [maintenanceNoteSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 100,
        message: 'maintenanceNotes cannot exceed 100 entries',
      },
    },
  },
  {
    timestamps: true,
  }
);

complaintSchema.index({ equipmentId: 1 });
complaintSchema.index({ status: 1 });
complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ priority: 1 });
complaintSchema.index({ equipmentId: 1, createdAt: -1 });

const Complaint = mongoose.model('Complaint', complaintSchema);

module.exports = Complaint;
module.exports.CATEGORIES = CATEGORIES;
module.exports.SEVERITIES = SEVERITIES;
module.exports.PRIORITIES = PRIORITIES;
module.exports.STATUSES = STATUSES;

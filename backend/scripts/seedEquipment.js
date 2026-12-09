const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mongoose = require('mongoose');
const { loadEnv } = require('../config/env');
const { connectDB } = require('../config/db');
const Equipment = require('../models/Equipment');
const { normalizeEquipmentId } = require('../utils/normalize');

const FALLBACK_EQUIPMENT = [
  { equipmentId: 'LAB-101-PC-04', equipmentName: 'Dell OptiPlex 7090 Tower', equipmentType: 'Desktop Workstation', labNumber: 'Lab 101' },
  { equipmentId: 'LAB-102-PC-07', equipmentName: 'HP ProDesk 600 G6', equipmentType: 'Desktop Workstation', labNumber: 'Lab 102' },
  { equipmentId: 'LAB-201-PC-03', equipmentName: 'Lenovo ThinkCentre M70q', equipmentType: 'Desktop Workstation', labNumber: 'Lab 201' },
  { equipmentId: 'LAB-101-SW-01', equipmentName: 'Cisco Catalyst 2960-X 24-Port', equipmentType: 'Network Switch', labNumber: 'Lab 101' },
  { equipmentId: 'LAB-202-PC-11', equipmentName: 'Dell OptiPlex 7010 SFF', equipmentType: 'Desktop Workstation', labNumber: 'Lab 202' },
  { equipmentId: 'LAB-102-PRJ-01', equipmentName: 'Epson EB-X51 Lab Projector', equipmentType: 'Projector', labNumber: 'Lab 102' },
  { equipmentId: 'LAB-201-PC-09', equipmentName: 'Lenovo ThinkCentre M70q', equipmentType: 'Desktop Workstation', labNumber: 'Lab 201' },
  { equipmentId: 'LAB-202-PC-02', equipmentName: 'Dell OptiPlex 7010 SFF', equipmentType: 'Desktop Workstation', labNumber: 'Lab 202' },
];

function loadCanonicalDatasetFromAdmin() {
  const sampleDataPath = path.resolve(
    __dirname,
    '..',
    '..',
    'frontend',
    'admin',
    'js',
    'sampleData.js'
  );

  if (!fs.existsSync(sampleDataPath)) {
    return null;
  }

  const code = fs.readFileSync(sampleDataPath, 'utf8');
  const store = {};
  const sandbox = {
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    window: {
      LabSentryConfig: { SAMPLE_STATE_KEY: 'seed_tmp' },
      localStorage: {
        getItem: (k) => store[k] || null,
        setItem: (k, v) => {
          store[k] = v;
        },
      },
    },
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(code, sandbox);

  if (!sandbox.window.LabSentrySampleData) {
    return null;
  }

  return {
    equipment: sandbox.window.LabSentrySampleData.getAllEquipment(),
    complaints: sandbox.window.LabSentrySampleData.getAllComplaints(),
  };
}

async function seedEquipment() {
  const config = loadEnv({ required: ['MONGO_URI'] });
  await connectDB(config.mongoUri);

  let items;
  try {
    const dataset = loadCanonicalDatasetFromAdmin();
    if (dataset && Array.isArray(dataset.equipment) && dataset.equipment.length > 0) {
      items = dataset.equipment;
      console.info(`[SEED] Loaded ${items.length} canonical assets from frontend/admin/js/sampleData.js`);
    } else {
      items = FALLBACK_EQUIPMENT;
      console.warn('[SEED] sampleData.js unreadable; using fallback 8-asset list');
    }
  } catch (err) {
    items = FALLBACK_EQUIPMENT;
    console.warn(`[SEED] Failed to read sampleData.js (${err.message}); using fallback 8-asset list`);
  }

  let created = 0;
  let skipped = 0;

  try {
    for (const raw of items) {
      const normalizedId = normalizeEquipmentId(raw.equipmentId);
      const doc = {
        equipmentId: normalizedId,
        equipmentName: String(raw.equipmentName || '').trim(),
        equipmentType: String(raw.equipmentType || '').trim(),
        labNumber: String(raw.labNumber || '').trim(),
        purchaseDate: raw.purchaseDate ? new Date(raw.purchaseDate) : null,
        condition: raw.condition || 'Good',
        previousRepairs: typeof raw.previousRepairs === 'number' ? raw.previousRepairs : 0,
        maintenanceStatus: raw.maintenanceStatus || 'Operational',
        estimatedRepairCost:
          typeof raw.estimatedRepairCost === 'number' ? raw.estimatedRepairCost : null,
        estimatedReplacementCost:
          typeof raw.estimatedReplacementCost === 'number' ? raw.estimatedReplacementCost : null,
        specs: String(raw.specs || '').trim(),
        qrCodeId: String(raw.qrCodeId || `QR-${normalizedId}`).trim(),
        isActive: true,
      };

      const result = await Equipment.updateOne(
        { equipmentId: normalizedId },
        { $setOnInsert: doc },
        { upsert: true }
      );

      if (result.upsertedCount > 0) {
        created += 1;
      } else {
        skipped += 1;
      }
    }

    console.info(`[SEED] Done. Created: ${created}, Skipped (already existed): ${skipped}`);
  } finally {
    await mongoose.connection.close();
    console.info('[DB] MongoDB connection closed');
  }
}

if (require.main === module) {
  seedEquipment()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED] Error:', err.message);
      process.exit(1);
    });
}

module.exports = { loadCanonicalDatasetFromAdmin, FALLBACK_EQUIPMENT };

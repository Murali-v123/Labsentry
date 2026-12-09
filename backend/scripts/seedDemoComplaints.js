const mongoose = require('mongoose');
const { loadEnv } = require('../config/env');
const { connectDB } = require('../config/db');
const Complaint = require('../models/Complaint');
const Counter = require('../models/Counter');
const { calculatePriority } = require('../utils/priorityEngine');
const { loadCanonicalDatasetFromAdmin } = require('./seedEquipment');

async function seedDemoComplaints() {
  const force = process.argv.includes('--force');
  if (process.env.NODE_ENV === 'production' && !force) {
    console.error('[SEED:DEMO] Refusing to run in NODE_ENV=production without --force.');
    process.exit(1);
  }

  const config = loadEnv({ required: ['MONGO_URI'] });
  const dataset = loadCanonicalDatasetFromAdmin();
  if (!dataset || !Array.isArray(dataset.complaints)) {
    console.error('[SEED:DEMO] Could not load sample complaints from frontend/admin/js/sampleData.js');
    process.exit(1);
  }

  await connectDB(config.mongoUri);

  let created = 0;
  let skipped = 0;
  const maxSeqByYear = {};

  try {
    for (const raw of dataset.complaints) {
      const complaintId = String(raw.complaintId || '').trim().toUpperCase();
      const match = /^CMP-(\d{4})-(\d+)$/.exec(complaintId);
      if (match) {
        const yr = match[1];
        const seq = Number.parseInt(match[2], 10);
        maxSeqByYear[yr] = Math.max(maxSeqByYear[yr] || 0, seq);
      }

      const priority = calculatePriority({
        severity: raw.severity,
        safetyConcern: raw.safetyConcern,
        multipleUsersAffected: raw.multipleUsersAffected,
        equipmentUnavailable: raw.equipmentUnavailable,
      });

      const doc = {
        complaintId,
        equipmentId: String(raw.equipmentId || '').trim().toUpperCase(),
        labNumber: String(raw.labNumber || 'Unknown').trim(),
        category: raw.category || 'Other',
        description: String(raw.description || '').trim(),
        severity: raw.severity || 'Minor',
        safetyConcern: Boolean(raw.safetyConcern),
        multipleUsersAffected: Boolean(raw.multipleUsersAffected),
        equipmentUnavailable: Boolean(raw.equipmentUnavailable),
        status: raw.status || 'Pending',
        isDuplicate: Boolean(raw.isDuplicate) || raw.status === 'Duplicate',
        isWithdrawn: Boolean(raw.isWithdrawn) || raw.status === 'Withdrawn',
        priority: priority.level,
        priorityScore: priority.score,
        priorityOverridden: false,
        imageUrl:
          typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith('https://')
            ? raw.imageUrl
            : null,
        submittedBy: String(raw.submittedBy || '').trim().slice(0, 50),
        resolvedAt: raw.resolvedAt ? new Date(raw.resolvedAt) : null,
        maintenanceNotes: Array.isArray(raw.maintenanceNotes)
          ? raw.maintenanceNotes.map((n) => ({
              note: String(n.note || '').trim().slice(0, 500),
              addedBy: String(n.addedBy || 'Lab Admin').trim(),
              createdAt: n.createdAt ? new Date(n.createdAt) : new Date(),
            }))
          : [],
        createdAt: raw.createdAt ? new Date(raw.createdAt) : new Date(),
        updatedAt: raw.resolvedAt ? new Date(raw.resolvedAt) : new Date(raw.createdAt || Date.now()),
      };

      const res = await Complaint.collection.updateOne(
        { complaintId },
        { $setOnInsert: doc },
        { upsert: true }
      );

      if (res.upsertedCount > 0) {
        created += 1;
      } else {
        skipped += 1;
      }
    }

    for (const [yr, maxSeq] of Object.entries(maxSeqByYear)) {
      await Counter.updateOne(
        { _id: `complaint-${yr}` },
        { $max: { seq: maxSeq } },
        { upsert: true }
      );
    }

    console.info(`[SEED:DEMO] Done. Created: ${created}, Skipped: ${skipped}`);
  } finally {
    await mongoose.connection.close();
    console.info('[DB] MongoDB connection closed');
  }
}

seedDemoComplaints()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[SEED:DEMO] Error:', err.message);
    process.exit(1);
  });

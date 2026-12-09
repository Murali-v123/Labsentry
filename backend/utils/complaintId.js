const Counter = require('../models/Counter');

/**
 * Atomically generates the next sequential complaint ID for the given year
 * in the format CMP-<YYYY>-<seq padded to at least 4 digits>.
 *
 * @param {number} [year]
 * @returns {Promise<string>}
 */
async function generateComplaintId(year = new Date().getUTCFullYear()) {
  const counterId = `complaint-${year}`;
  const doc = await Counter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );

  const padded = String(doc.seq).padStart(4, '0');
  return `CMP-${year}-${padded}`;
}

module.exports = { generateComplaintId };

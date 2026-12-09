/**
 * Verifies that Member 1's equipment registry (scripts/equipment.js)
 * matches Member 3's canonical equipment list (frontend/admin/js/sampleData.js).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { getAllEquipment } = require('./equipment');

function main() {
  const adminSamplePath = path.resolve(
    __dirname,
    '..',
    '..',
    'admin',
    'js',
    'sampleData.js'
  );

  if (!fs.existsSync(adminSamplePath)) {
    throw new Error(`Admin sampleData.js not found at ${adminSamplePath}`);
  }

  const code = fs.readFileSync(adminSamplePath, 'utf8');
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
      LabSentryConfig: { SAMPLE_STATE_KEY: 'consistency_tmp' },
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

  const adminEquipment = sandbox.window.LabSentrySampleData.getAllEquipment();
  const studentEquipment = getAllEquipment();

  const adminIds = adminEquipment.map((e) => e.equipmentId).sort();
  const studentIds = studentEquipment.map((e) => e.equipmentId).sort();

  if (JSON.stringify(adminIds) !== JSON.stringify(studentIds)) {
    throw new Error(
      `Equipment ID mismatch!\nAdmin: ${adminIds.join(', ')}\nStudent: ${studentIds.join(', ')}`
    );
  }

  console.log(`[CONSISTENCY OK] Student and Admin equipment lists match (${studentIds.length} assets): ${studentIds.join(', ')}`);
}

main();

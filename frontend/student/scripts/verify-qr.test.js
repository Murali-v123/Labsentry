const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const QRCode = require('qrcode');
const jsQR = require('jsqr');
const { PNG } = require('pngjs');

// Load backend app & models (with mocked DB) for end-to-end QR scan + submit simulation
const backendDir = path.resolve(__dirname, '..', '..', '..', 'backend');
const request = require(path.join(backendDir, 'node_modules', 'supertest'));
const mongoose = require(path.join(backendDir, 'node_modules', 'mongoose'));
const jwt = require(path.join(backendDir, 'node_modules', 'jsonwebtoken'));
const bcrypt = require(path.join(backendDir, 'node_modules', 'bcryptjs'));
const { createApp } = require(path.join(backendDir, 'app'));
const Equipment = require(path.join(backendDir, 'models', 'Equipment'));
const Complaint = require(path.join(backendDir, 'models', 'Complaint'));
const Counter = require(path.join(backendDir, 'models', 'Counter'));

const config = require('../config/config');
const {
  getAllEquipment,
  validateEquipmentList,
  isValidEquipmentIdFormat,
} = require('./equipment');

function decodeQrPng(filePath) {
  const buffer = fs.readFileSync(filePath);
  const png = PNG.sync.read(buffer);
  const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  return code ? code.data : null;
}

describe('LabSentry QR Generation, Content & Scanning Verification', () => {
  let app;
  let adminToken;
  let originalReadyStateDescriptor;
  const TEST_SECRET = 'qr_audit_test_secret_at_least_32_characters_long';

  function setReadyState(state) {
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      get: () => state,
    });
  }

  before(async () => {
    originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(mongoose.connection),
      'readyState'
    );
    const hash = await bcrypt.hash('TestPass123!', 10);
    app = createApp({
      port: 0,
      nodeEnv: 'test',
      mongoUri: 'mongodb://mocked/labsentry',
      frontendUrl: 'https://labsentry-student.onrender.com,http://localhost:8080',
      jwtSecret: TEST_SECRET,
      jwtExpiresIn: '1h',
      adminEmail: 'admin@labsentry.edu',
      adminName: 'Test Admin',
      adminDisplayRole: 'Lab Administrator',
      adminPasswordHash: hash,
      complaintRateLimitWindowMs: 900000,
      complaintRateLimitMax: 30,
    });
    adminToken = jwt.sign({ sub: 'admin@labsentry.edu', name: 'Test Admin', role: 'admin' }, TEST_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
  });

  afterEach(() => {
    mock.restoreAll();
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', originalReadyStateDescriptor);
    }
  });

  it('Task 1: Rejects duplicate equipment IDs and auto-assigns qrCodeId on new equipment creation', async () => {
    assert.throws(
      () =>
        validateEquipmentList([
          { equipmentId: 'LAB-101-PC-04', computerName: 'A', labName: 'Lab 1' },
          { equipmentId: 'lab-101-pc-04', computerName: 'B', labName: 'Lab 1' },
        ]),
      /Duplicate Equipment ID/
    );

    setReadyState(1);
    mock.method(Equipment, 'findOne', () => ({ lean: async () => null }));
    mock.method(Equipment, 'create', async (doc) => ({
      _id: 'eq1',
      ...doc,
      isActive: true,
      toObject() {
        return { _id: 'eq1', ...doc, isActive: true };
      },
    }));

    const res = await request(app)
      .post('/api/equipment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        equipmentId: 'LAB-999-TEST-01',
        equipmentName: 'QR Audit Test PC',
        labNumber: 'Lab 999',
        equipmentType: 'Desktop Computer',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.equipmentId, 'LAB-999-TEST-01');
    assert.equal(res.body.data.qrCodeId, 'QR-LAB-999-TEST-01');
  });

  it('Task 1 & 2: Generates QR PNG for new equipment with production URL, decodes it, and verifies no localhost', async () => {
    const prodBaseUrl = 'https://labsentry-student.onrender.com';
    const testEqId = 'LAB-999-TEST-01';
    const expectedUrl = config.buildComplaintPageUrl(testEqId, prodBaseUrl);

    const tmpPng = path.join(__dirname, '_tmp_test_qr.png');
    try {
      await QRCode.toFile(tmpPng, expectedUrl, {
        type: 'png',
        width: 420,
        margin: 2,
        errorCorrectionLevel: 'M',
      });

      assert.ok(fs.existsSync(tmpPng) && fs.statSync(tmpPng).size > 0);
      const decoded = decodeQrPng(tmpPng);
      assert.equal(decoded, 'https://labsentry-student.onrender.com/complaint.html?equipmentId=LAB-999-TEST-01');
      assert.ok(!/localhost|127\.0\.0\.1/i.test(decoded));
    } finally {
      if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
    }

    // Verify all 8 committed canonical QR PNGs exist in both folders and decode to their exact equipmentId
    const canonical = getAllEquipment();
    const seenDecodedUrls = new Set();
    for (const item of canonical) {
      const printPng = path.resolve(__dirname, '..', 'qr-codes', `${item.equipmentId}.png`);
      const publicPng = path.resolve(
        __dirname,
        '..',
        'public',
        'assets',
        'qr-codes',
        `${item.equipmentId}.png`
      );
      assert.ok(fs.existsSync(printPng), `Missing ${printPng}`);
      assert.ok(fs.existsSync(publicPng), `Missing ${publicPng}`);

      const decoded = decodeQrPng(printPng);
      assert.ok(decoded, `Failed to decode ${printPng}`);
      const parsed = new URL(decoded);
      assert.equal(parsed.pathname, '/complaint.html');
      assert.equal(parsed.searchParams.get('equipmentId'), item.equipmentId);
      assert.ok(!seenDecodedUrls.has(decoded), `Duplicate QR URL detected: ${decoded}`);
      seenDecodedUrls.add(decoded);
    }
  });

  it('Task 3: Simulates QR scan -> equipment lookup -> complaint submission -> invalid/unknown handling', async () => {
    setReadyState(1);
    const scannedUrl = new URL(
      'https://labsentry-student.onrender.com/complaint.html?equipmentId=LAB-999-TEST-01'
    );
    const scannedId = scannedUrl.searchParams.get('equipmentId');
    assert.equal(isValidEquipmentIdFormat(scannedId), true);

    mock.method(Equipment, 'findOne', (filter) => {
      const match =
        filter.equipmentId === 'LAB-999-TEST-01' && filter.isActive === true
          ? {
              equipmentId: 'LAB-999-TEST-01',
              equipmentName: 'QR Audit Test PC',
              equipmentType: 'Desktop Workstation',
              labNumber: 'Lab 999',
              isActive: true,
            }
          : null;
      return {
        select: () => ({ lean: async () => match }),
        lean: async () => match,
      };
    });

    // Step 1: Student form looks up scanned equipmentId
    const lookupRes = await request(app).get(`/api/equipment/${encodeURIComponent(scannedId)}`);
    assert.equal(lookupRes.status, 200);
    assert.equal(lookupRes.body.data.equipmentId, 'LAB-999-TEST-01');
    assert.equal(lookupRes.body.data.equipmentName, 'QR Audit Test PC');
    assert.equal(lookupRes.body.data.labNumber, 'Lab 999');

    // Step 2: Student submits complaint from the QR destination
    mock.method(Counter, 'findOneAndUpdate', async () => ({ seq: 101 }));
    mock.method(Complaint, 'create', async (doc) => ({ _id: 'c101', ...doc }));

    const submitRes = await request(app).post('/api/complaints').send({
      equipmentId: scannedId,
      category: 'Hardware',
      description: 'QR scan simulated complaint test',
      severity: 'Moderate',
      safetyConcern: false,
      multipleUsersAffected: false,
      equipmentUnavailable: true,
      submittedBy: '22CS045',
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.body.data.equipmentId, 'LAB-999-TEST-01');
    assert.equal(submitRes.body.data.labNumber, 'Lab 999');

    // Step 3: Invalid, missing, and unknown equipment IDs handled gracefully
    assert.equal(isValidEquipmentIdFormat(''), false);
    assert.equal(isValidEquipmentIdFormat('BAD ID!!'), false);

    const invalidLookup = await request(app).get('/api/equipment/BAD%20ID!!');
    assert.equal(invalidLookup.status, 404);

    const unknownLookup = await request(app).get('/api/equipment/LAB-404-NONE');
    assert.equal(unknownLookup.status, 404);

    const unknownSubmit = await request(app).post('/api/complaints').send({
      equipmentId: 'LAB-404-NONE',
      category: 'Hardware',
      description: 'Should fail because equipment is unknown',
      severity: 'Minor',
      safetyConcern: false,
      multipleUsersAffected: false,
      equipmentUnavailable: false,
    });
    assert.equal(unknownSubmit.status, 404);
  });
});

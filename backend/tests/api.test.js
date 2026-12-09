const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Load .env.test first if present, otherwise .env (never prints credentials)
const testEnvPath = path.resolve(__dirname, '..', '.env.test');
const defaultEnvPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(testEnvPath)) {
  dotenv.config({ path: testEnvPath });
} else if (fs.existsSync(defaultEnvPath)) {
  dotenv.config({ path: defaultEnvPath });
}

mongoose.set('bufferCommands', false);

const { createApp } = require('../app');
const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');

const TEST_SECRET = 'test_super_secret_key_that_is_at_least_32_characters_long';
const ADMIN_EMAIL = 'test-admin@labsentry.local';
const ADMIN_NAME = 'Test Admin';
const ADMIN_PASSWORD = 'TestPassword123!';

let mongod;
let app;
let testConfig;

// Track only records created by this test suite so cleanup never touches unrelated data
const createdEquipmentIds = [];
const createdComplaintIds = [];

function assertSafeTestMongoUri(testUri, prodUri) {
  if (prodUri && testUri === prodUri) {
    throw new Error('Safety abort: TEST_MONGO_URI must not be identical to MONGO_URI.');
  }
  let dbName = '';
  try {
    const parsed = new URL(testUri);
    dbName = parsed.pathname.replace(/^\//, '').toLowerCase();
  } catch {
    throw new Error('Invalid TEST_MONGO_URI format.');
  }
  if (!dbName || !dbName.includes('test')) {
    throw new Error(
      'Safety abort: TEST_MONGO_URI database name must include "test" (e.g. /labsentry_test).'
    );
  }
}

describe('LabSentry API Integration Tests (Real MongoDB)', () => {
  before(async () => {
    const adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    testConfig = {
      port: 0,
      nodeEnv: 'test',
      mongoUri: '',
      frontendUrl: 'http://localhost:8080, http://localhost:5500/',
      jwtSecret: TEST_SECRET,
      jwtExpiresIn: '2h',
      adminEmail: ADMIN_EMAIL,
      adminName: ADMIN_NAME,
      adminDisplayRole: 'Lab Administrator',
      adminPasswordHash,
      complaintRateLimitWindowMs: 15 * 60 * 1000,
      complaintRateLimitMax: 100,
    };

    if (process.env.TEST_MONGO_URI && process.env.TEST_MONGO_URI.trim()) {
      const testUri = process.env.TEST_MONGO_URI.trim();
      assertSafeTestMongoUri(testUri, process.env.MONGO_URI && process.env.MONGO_URI.trim());
      testConfig.mongoUri = testUri;
    } else {
      mongod = await MongoMemoryServer.create();
      testConfig.mongoUri = mongod.getUri();
    }

    await mongoose.connect(testConfig.mongoUri, { serverSelectionTimeoutMS: 10000 });
    app = createApp(testConfig);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      if (createdComplaintIds.length > 0) {
        await Complaint.deleteMany({ complaintId: { $in: createdComplaintIds } });
      }
      if (createdEquipmentIds.length > 0) {
        await Equipment.deleteMany({ equipmentId: { $in: createdEquipmentIds } });
      }
      await mongoose.connection.close();
    }
    if (mongod) {
      await mongod.stop();
    }
  });

  it('verifies end-to-end persistence: admin login, equipment, complaint, status, priority, and dashboard stats', async () => {
    // 1. Admin login
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.data.token;
    assert.ok(token);

    // 2. Equipment creation & retrieval
    const eqId = `TEST-PC-${Date.now().toString().slice(-6)}`;
    createdEquipmentIds.push(eqId);

    const createEq = await request(app)
      .post('/api/equipment')
      .set('Authorization', `Bearer ${token}`)
      .send({
        equipmentId: eqId,
        equipmentName: 'Atlas Integration Test PC',
        equipmentType: 'Desktop Workstation',
        labNumber: 'Test Lab',
      });
    assert.equal(createEq.status, 201);

    const getEq = await request(app).get(`/api/equipment/${eqId}`);
    assert.equal(getEq.status, 200);
    assert.equal(getEq.body.data.equipmentId, eqId);

    // 3. Complaint submission & persistence
    const createComp = await request(app).post('/api/complaints').send({
      equipmentId: eqId,
      category: 'Hardware',
      description: 'Atlas integration test power issue',
      severity: 'Minor',
      safetyConcern: false,
      multipleUsersAffected: false,
      equipmentUnavailable: false,
      submittedBy: 'TEST001',
    });
    assert.equal(createComp.status, 201);
    const cmpId = createComp.body.data.complaintId;
    createdComplaintIds.push(cmpId);
    assert.equal(createComp.body.data.priority, 'Low');

    // 4. Status update with note + persistence check
    const statusRes = await request(app)
      .patch(`/api/complaints/${cmpId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Resolved', note: 'Replaced cable', safetyConcern: true });
    assert.equal(statusRes.status, 200);
    assert.ok(statusRes.body.data.resolvedAt);
    assert.equal(statusRes.body.data.priority, 'Medium');

    // 5. Priority override + persistence check
    const prioRes = await request(app)
      .patch(`/api/complaints/${cmpId}/priority`)
      .set('Authorization', `Bearer ${token}`)
      .send({ priority: 'High' });
    assert.equal(prioRes.status, 200);
    assert.equal(prioRes.body.data.priorityOverridden, true);

    const fetchBack = await request(app)
      .get(`/api/complaints/${cmpId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(fetchBack.status, 200);
    assert.equal(fetchBack.body.data.status, 'Resolved');
    assert.equal(fetchBack.body.data.priority, 'High');

    // 6. Dashboard stats
    const statsRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.body.data.totalComplaints >= 1);
  });

  it('generates unique CMP-YYYY-NNNN IDs under 20 concurrent complaint submissions', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const token = loginRes.body.data.token;

    const eqId = `TEST-CONC-${Date.now().toString().slice(-5)}`;
    createdEquipmentIds.push(eqId);

    const createEq = await request(app)
      .post('/api/equipment')
      .set('Authorization', `Bearer ${token}`)
      .send({
        equipmentId: eqId,
        equipmentName: 'Concurrent Test PC',
        labNumber: 'Test Lab',
        equipmentType: 'Desktop Computer',
      });
    assert.equal(createEq.status, 201);

    const submissions = Array.from({ length: 20 }, (_, i) =>
      request(app).post('/api/complaints').send({
        equipmentId: eqId,
        category: 'Hardware',
        description: `Concurrent complaint #${i + 1}`,
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
      })
    );

    const results = await Promise.all(submissions);
    results.forEach((res) => {
      assert.equal(res.status, 201);
      createdComplaintIds.push(res.body.data.complaintId);
    });
    const ids = new Set(results.map((r) => r.body.data.complaintId));
    assert.equal(ids.size, 20);
  });
});

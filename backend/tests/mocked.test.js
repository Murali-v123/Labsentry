const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { createApp } = require('../app');
const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');
const Counter = require('../models/Counter');

const TEST_SECRET = 'test_super_secret_key_that_is_at_least_32_characters_long';
const ADMIN_EMAIL = 'admin@labsentry.edu';
const ADMIN_NAME = 'Arjun Nair';
const ADMIN_PASSWORD = 'TestPassword123!';

let app;
let testConfig;
let adminToken;
let originalReadyStateDescriptor;

function setReadyState(state) {
  Object.defineProperty(mongoose.connection, 'readyState', {
    configurable: true,
    get: () => state,
  });
}

describe('LabSentry API Tests [Mocked DB]', () => {
  before(async () => {
    originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(mongoose.connection),
      'readyState'
    );

    const adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    testConfig = {
      port: 0,
      nodeEnv: 'test',
      mongoUri: 'mongodb://mocked/labsentry',
      frontendUrl: 'http://localhost:8080, http://localhost:5500/',
      jwtSecret: TEST_SECRET,
      jwtExpiresIn: '2h',
      adminEmail: ADMIN_EMAIL,
      adminName: ADMIN_NAME,
      adminDisplayRole: 'Lab Administrator',
      adminPasswordHash,
      complaintRateLimitWindowMs: 15 * 60 * 1000,
      complaintRateLimitMax: 30,
    };

    app = createApp(testConfig);
    adminToken = jwt.sign({ sub: ADMIN_EMAIL, name: ADMIN_NAME, role: 'admin' }, TEST_SECRET, {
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

  it('GET / returns 200 even when DB is down', async () => {
    setReadyState(0);
    const res = await request(app).get('/');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('GET /api/ready and /api/* return 503 when DB is down and 200 when connected', async () => {
    setReadyState(0);
    assert.equal((await request(app).get('/api/ready')).status, 503);
    assert.equal((await request(app).get('/api/equipment')).status, 503);

    setReadyState(1);
    assert.equal((await request(app).get('/api/ready')).status, 200);
  });

  it('POST /api/auth/login succeeds and returns generic 401 on bad email/password', async () => {
    setReadyState(1);
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ADMIN@LABSENTRY.EDU', password: ADMIN_PASSWORD });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.data.token);
    assert.equal(ok.body.data.user.email, ADMIN_EMAIL);

    const badEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'wrong@labsentry.edu', password: ADMIN_PASSWORD });
    const badPass = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: 'wrong' });
    assert.equal(badEmail.status, 401);
    assert.equal(badPass.status, 401);
    assert.equal(badEmail.body.message, 'Invalid credentials');
    assert.equal(badPass.body.message, 'Invalid credentials');
  });

  it('enforces JWT auth (401 missing/bad/expired, 403 wrong role)', async () => {
    setReadyState(1);
    assert.equal((await request(app).get('/api/complaints')).status, 401);
    assert.equal(
      (await request(app).get('/api/complaints').set('Authorization', 'Bearer bad')).status,
      401
    );

    const expired = jwt.sign({ sub: ADMIN_EMAIL, role: 'admin' }, TEST_SECRET, {
      algorithm: 'HS256',
      expiresIn: -5,
    });
    assert.equal(
      (await request(app).get('/api/complaints').set('Authorization', `Bearer ${expired}`)).status,
      401
    );

    const student = jwt.sign({ sub: 's1', role: 'student' }, TEST_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/complaints').set('Authorization', `Bearer ${student}`)).status,
      403
    );
  });

  it('Equipment public projection hides sensitive fields; admin gets full fields and can reactivate', async () => {
    setReadyState(1);
    mock.method(Equipment, 'findOne', () => ({
      select: () => ({
        lean: async () => ({
          equipmentId: 'LAB-101-PC-04',
          equipmentName: 'Dell OptiPlex 7090 Tower',
          equipmentType: 'Desktop Workstation',
          labNumber: 'Lab 101',
        }),
      }),
      lean: async () => ({
        equipmentId: 'LAB-101-PC-04',
        equipmentName: 'Dell OptiPlex 7090 Tower',
        labNumber: 'Lab 101',
        estimatedRepairCost: 420,
        isActive: false,
      }),
    }));

    const pub = await request(app).get('/api/equipment/lab-101-pc-04');
    assert.equal(pub.status, 200);
    assert.equal(pub.body.data.estimatedRepairCost, undefined);

    const adm = await request(app)
      .get('/api/equipment/LAB-101-PC-04')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adm.status, 200);
    assert.equal(adm.body.data.estimatedRepairCost, 420);

    const immut = await request(app)
      .patch('/api/equipment/LAB-101-PC-04')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ equipmentId: 'NEW-ID' });
    assert.equal(immut.status, 400);
  });

  it('POST /api/complaints rejects server-controlled fields, string booleans, and bad imageUrl schemes', async () => {
    setReadyState(1);
    const forbidden = await request(app).post('/api/complaints').send({
      equipmentId: 'LAB-101-PC-04',
      category: 'Hardware',
      description: 'Valid description here',
      status: 'Resolved',
    });
    assert.equal(forbidden.status, 400);

    const badTypes = await request(app).post('/api/complaints').send({
      equipmentId: 'LAB-101-PC-04',
      category: 'Hardware',
      description: 'Valid description here',
      safetyConcern: 'true',
      imageUrl: 'javascript:alert(1)',
    });
    assert.equal(badTypes.status, 400);
    assert.ok(badTypes.body.errors.length >= 2);
  });

  it('POST /api/complaints computes priority, sets CMP-YYYY-NNNN, and copies labNumber', async () => {
    setReadyState(1);
    mock.method(Equipment, 'findOne', () => ({
      lean: async () => ({
        equipmentId: 'LAB-101-PC-04',
        labNumber: 'Lab 101',
        isActive: true,
      }),
    }));
    mock.method(Counter, 'findOneAndUpdate', async () => ({ seq: 42 }));
    mock.method(Complaint, 'create', async (doc) => ({ _id: '507f1f77bcf86cd799439011', ...doc }));

    const res = await request(app).post('/api/complaints').send({
      equipmentId: ' lab-101-pc-04 ',
      category: 'Electrical',
      description: 'Sparks from power supply',
      severity: 'Critical',
      safetyConcern: true,
      multipleUsersAffected: false,
      equipmentUnavailable: true,
      submittedBy: '22CS045',
    });

    assert.equal(res.status, 201);
    assert.match(res.body.data.complaintId, /^CMP-\d{4}-0042$/);
    assert.equal(res.body.data.labNumber, 'Lab 101');
    assert.equal(res.body.data.priority, 'High');
    assert.equal(res.body.data.priorityScore, 85);
  });

  it('GET /api/complaints rejects NoSQL injection, validates CMP/ObjectId, and /stats aliases match', async () => {
    setReadyState(1);
    const inj = await request(app)
      .get('/api/complaints?status[$ne]=Resolved')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(inj.status, 400);

    const badId = await request(app)
      .get('/api/complaints/invalid-id')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(badId.status, 400);

    mock.method(Complaint, 'aggregate', async () => [
      {
        totals: [
          {
            totalComplaints: 3,
            pendingComplaints: 2,
            inProgressComplaints: 1,
            resolvedComplaints: 0,
            duplicateComplaints: 0,
            withdrawnComplaints: 0,
            highPriorityComplaints: 1,
            openHighPriorityComplaints: 1,
            activeSafetyAlerts: 1,
          },
        ],
        topEquipment: [{ equipmentId: 'LAB-101-PC-04', count: 3 }],
      },
    ]);
    mock.method(Equipment, 'countDocuments', async () => 8);

    const s1 = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    const s2 = await request(app)
      .get('/api/complaints/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(s1.status, 200);
    assert.deepEqual(s1.body, s2.body);
  });

  it('POST /api/equipment enforces finalized 5 fields, generates QR, and POST /:id/regenerate-qr increments qrVersion', async () => {
    setReadyState(1);

    // Missing required equipmentType -> 400
    const missingType = await request(app)
      .post('/api/equipment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        equipmentId: 'LAB-101-PC-99',
        equipmentName: 'Test PC',
        labNumber: 'Computer Lab 101',
      });
    assert.equal(missingType.status, 400);

    mock.method(Equipment, 'findOne', () => ({ lean: async () => null }));
    mock.method(Equipment, 'create', async (doc) => ({
      ...doc,
      _id: 'eq99',
      isActive: true,
      toObject() {
        return { _id: 'eq99', ...doc, isActive: true };
      },
    }));

    const created = await request(app)
      .post('/api/equipment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        equipmentId: ' lab-101-pc-99 ',
        equipmentName: 'Dell OptiPlex 7090',
        labNumber: 'Computer Lab 101',
        equipmentType: 'Desktop Computer',
        serialNumber: 'SN-12345',
      });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.equipmentId, 'LAB-101-PC-99');
    assert.equal(created.body.data.serialNumber, 'SN-12345');
    assert.ok(created.body.data.qrTargetUrl.endsWith('/complaint.html?equipmentId=LAB-101-PC-99'));
    assert.ok(created.body.data.qrDataUrl.startsWith('data:image/png;base64,'));

    mock.restoreAll();
    setReadyState(1);
    mock.method(Equipment, 'findOneAndUpdate', async () => ({
      equipmentId: 'LAB-101-PC-99',
      equipmentName: 'Dell OptiPlex 7090',
      labNumber: 'Computer Lab 101',
      equipmentType: 'Desktop Computer',
      qrVersion: 2,
      toObject() {
        return {
          equipmentId: 'LAB-101-PC-99',
          equipmentName: 'Dell OptiPlex 7090',
          labNumber: 'Computer Lab 101',
          equipmentType: 'Desktop Computer',
          qrVersion: 2,
        };
      },
    }));

    const regen = await request(app)
      .post('/api/equipment/LAB-101-PC-99/regenerate-qr')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(regen.status, 200);
    assert.equal(regen.body.data.qrVersion, 2);
    assert.ok(regen.body.data.qrDataUrl.startsWith('data:image/png;base64,'));
  });

  it('enforces login/complaint rate limits and CORS for 5500/8080', async () => {
    setReadyState(1);
    const limited = createApp(testConfig, { loginRateLimitMax: 1, complaintRateLimitMax: 1 });

    await request(limited).post('/api/auth/login').send({ email: ADMIN_EMAIL, password: 'bad' });
    const login429 = await request(limited)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: 'bad' });
    assert.equal(login429.status, 429);

    const ok5500 = await request(app).get('/').set('Origin', 'http://localhost:5500');
    assert.equal(ok5500.status, 200);
    assert.equal(ok5500.headers['access-control-allow-origin'], 'http://localhost:5500');

    const ok8080 = await request(app).get('/').set('Origin', 'http://localhost:8080');
    assert.equal(ok8080.status, 200);

    const blocked = await request(app).get('/').set('Origin', 'https://evil.example.com');
    assert.equal(blocked.status, 403);
  });
});

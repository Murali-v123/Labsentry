const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { createApp } = require('../app');
const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');

const TEST_SECRET = 'audit_test_super_secret_key_at_least_32_characters_long';
const ADMIN_EMAIL = 'admin@labsentry.edu';
const ADMIN_NAME = 'Arjun Nair';
const ADMIN_PASSWORD = 'AuditTestPassword123!';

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

describe('LabSentry Authentication & Authorization Audit Suite', () => {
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
      frontendUrl: 'http://localhost:8080,http://localhost:5500',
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

  it('1. Valid admin login returns 200 with HS256 JWT and user object', async () => {
    setReadyState(1);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, ADMIN_EMAIL);

    const decoded = jwt.verify(res.body.data.token, TEST_SECRET, { algorithms: ['HS256'] });
    assert.equal(decoded.role, 'admin');
    assert.equal(decoded.sub, ADMIN_EMAIL);
  });

  it('2. Invalid password returns 401 with generic message', async () => {
    setReadyState(1);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: 'WrongPassword!' });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Invalid credentials');
  });

  it('3. Missing credentials returns 400 validation error', async () => {
    setReadyState(1);
    const missingPass = await request(app)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL });
    assert.equal(missingPass.status, 400);

    const emptyBody = await request(app).post('/api/auth/login').send({});
    assert.equal(emptyBody.status, 400);
  });

  it('4. Dashboard (/api/dashboard/stats) without token returns 401', async () => {
    setReadyState(1);
    const res = await request(app).get('/api/dashboard/stats');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('5. Dashboard with valid admin token returns 200', async () => {
    setReadyState(1);
    mock.method(Complaint, 'aggregate', async () => [
      {
        totals: [
          {
            totalComplaints: 1,
            pendingComplaints: 1,
            inProgressComplaints: 0,
            resolvedComplaints: 0,
            duplicateComplaints: 0,
            withdrawnComplaints: 0,
            highPriorityComplaints: 0,
            openHighPriorityComplaints: 0,
            activeSafetyAlerts: 0,
          },
        ],
        topEquipment: [],
      },
    ]);
    mock.method(Equipment, 'countDocuments', async () => 8);

    const res = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.totalComplaints, 1);
    assert.equal(res.body.data.totalEquipment, 8);
  });

  it('6. Dashboard with invalid/tampered/wrong-algorithm token returns 401', async () => {
    setReadyState(1);
    const invalidRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalidRes.status, 401);

    const wrongSecretToken = jwt.sign({ sub: ADMIN_EMAIL, role: 'admin' }, 'wrong_secret_key', {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    const wrongSigRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${wrongSecretToken}`);
    assert.equal(wrongSigRes.status, 401);

    const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const algNonePayload = Buffer.from(JSON.stringify({ sub: ADMIN_EMAIL, role: 'admin' })).toString('base64url');
    const algNoneRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${algNoneHeader}.${algNonePayload}.`);
    assert.equal(algNoneRes.status, 401);
  });

  it('7. Dashboard with malformed Bearer header returns 401', async () => {
    setReadyState(1);
    const noBearer = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', adminToken);
    assert.equal(noBearer.status, 401);

    const emptyBearer = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', 'Bearer   ');
    assert.equal(emptyBearer.status, 401);
  });

  it('8. Dashboard with expired token returns 401', async () => {
    setReadyState(1);
    const expired = jwt.sign({ sub: ADMIN_EMAIL, role: 'admin' }, TEST_SECRET, {
      algorithm: 'HS256',
      expiresIn: -10,
    });
    const res = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${expired}`);

    assert.equal(res.status, 401);
    assert.match(res.body.message, /expired/i);
  });

  it('9. Dashboard with valid non-admin token returns 403', async () => {
    setReadyState(1);
    const studentToken = jwt.sign({ sub: 'student@college.edu', role: 'student' }, TEST_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    const res = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${studentToken}`);

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  it('10. Missing JWT_SECRET fails securely at startup (env.js) and at runtime (authMiddleware/login)', async () => {
    const envPath = path.resolve(__dirname, '..', 'config', 'env.js');
    const proc = spawnSync(
      process.execPath,
      ['-e', `require(${JSON.stringify(envPath)}).loadEnv()`],
      {
        env: {
          ...process.env,
          MONGO_URI: 'mongodb://127.0.0.1:27017/test',
          JWT_SECRET: '',
          ADMIN_EMAIL: 'admin@test.local',
          ADMIN_NAME: 'Admin',
          ADMIN_PASSWORD_HASH: '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        },
        encoding: 'utf8',
      }
    );
    assert.equal(proc.status, 1);
    assert.match(proc.stderr, /JWT_SECRET/);

    // Runtime check when jwtSecret is absent in app config
    setReadyState(1);
    const unconfiguredApp = createApp({ ...testConfig, jwtSecret: '' });
    const runtimeProtected = await request(unconfiguredApp)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(runtimeProtected.status, 500);
    assert.equal(runtimeProtected.body.message, 'Authentication configuration error');

    const runtimeLogin = await request(unconfiguredApp)
      .post('/api/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    assert.equal(runtimeLogin.status, 500);
    assert.equal(runtimeLogin.body.message, 'Authentication configuration error');
  });

  it('11. Public endpoints work without token and optionalAdmin rejects invalid tokens', async () => {
    setReadyState(1);
    const health = await request(app).get('/');
    assert.equal(health.status, 200);

    const ready = await request(app).get('/api/ready');
    assert.equal(ready.status, 200);

    mock.method(Equipment, 'find', () => ({
      sort: () => ({
        select: () => ({
          lean: async () => [{ equipmentId: 'LAB-101-PC-04', equipmentName: 'PC', labNumber: 'Lab 101' }],
        }),
      }),
    }));
    const eqList = await request(app).get('/api/equipment');
    assert.equal(eqList.status, 200);

    // optionalAdmin must NOT silently downgrade an invalid/expired token
    const eqBadToken = await request(app)
      .get('/api/equipment')
      .set('Authorization', 'Bearer bad.token');
    assert.equal(eqBadToken.status, 401);

    const eqNonAdmin = await request(app)
      .get('/api/equipment')
      .set(
        'Authorization',
        `Bearer ${jwt.sign({ sub: 'u1', role: 'student' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: '1h' })}`
      );
    assert.equal(eqNonAdmin.status, 403);
  });

  it('12. Protected equipment endpoints without token return 401', async () => {
    setReadyState(1);
    assert.equal((await request(app).post('/api/equipment').send({})).status, 401);
    assert.equal((await request(app).patch('/api/equipment/LAB-101-PC-04').send({})).status, 401);
    assert.equal((await request(app).get('/api/equipment/LAB-101-PC-04/complaints')).status, 401);
  });

  it('13. Protected complaint endpoints without token return 401', async () => {
    setReadyState(1);
    assert.equal((await request(app).get('/api/complaints')).status, 401);
    assert.equal((await request(app).get('/api/complaints/stats')).status, 401);
    assert.equal((await request(app).get('/api/complaints/CMP-2026-0001')).status, 401);
    assert.equal(
      (await request(app).patch('/api/complaints/CMP-2026-0001/status').send({ status: 'Resolved' })).status,
      401
    );
    assert.equal(
      (await request(app).patch('/api/complaints/CMP-2026-0001/priority').send({ priority: 'High' })).status,
      401
    );
  });
});

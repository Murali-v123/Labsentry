const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

mongoose.set('bufferCommands', false);

const { createApp } = require('../app');
const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');
const Counter = require('../models/Counter');

const TEST_SECRET = 'test_super_secret_key_that_is_at_least_32_characters_long';
const ADMIN_EMAIL = 'admin@labsentry.edu';
const ADMIN_NAME = 'Arjun Nair';
const ADMIN_PASSWORD = 'TestPassword123!';

let mongod;
let app;
let testConfig;
let adminToken;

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
      complaintRateLimitMax: 30,
    };

    if (process.env.TEST_MONGO_URI) {
      testConfig.mongoUri = process.env.TEST_MONGO_URI;
    } else {
      mongod = await MongoMemoryServer.create();
      testConfig.mongoUri = mongod.getUri();
    }
    await mongoose.connect(testConfig.mongoUri);
    app = createApp(testConfig);
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    if (mongod) {
      await mongod.stop();
    }
  });

  beforeEach(async () => {
    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        Equipment.deleteMany({}),
        Complaint.deleteMany({}),
        Counter.deleteMany({}),
      ]);
    }
    adminToken = jwt.sign({ sub: ADMIN_EMAIL, name: ADMIN_NAME, role: 'admin' }, TEST_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
  });

  it('generates unique CMP-YYYY-NNNN IDs under 20 concurrent complaint submissions', async () => {
    await Equipment.create({
      equipmentId: 'LAB-101-PC-04',
      equipmentName: 'Dell OptiPlex 7090 Tower',
      labNumber: 'Lab 101',
    });

    const submissions = Array.from({ length: 20 }, (_, i) =>
      request(app).post('/api/complaints').send({
        equipmentId: 'LAB-101-PC-04',
        category: 'Hardware',
        description: `Concurrent complaint #${i + 1}`,
        severity: 'Moderate',
        safetyConcern: false,
        multipleUsersAffected: false,
        equipmentUnavailable: false,
      })
    );

    const results = await Promise.all(submissions);
    results.forEach((res) => assert.equal(res.status, 201));
    const ids = new Set(results.map((r) => r.body.data.complaintId));
    assert.equal(ids.size, 20);
  });

  it('supports status updates, resolvedAt, notes, priority recompute, and priority override', async () => {
    await Equipment.create({
      equipmentId: 'LAB-102-PC-07',
      equipmentName: 'HP ProDesk 600 G6',
      labNumber: 'Lab 102',
    });

    const created = await request(app).post('/api/complaints').send({
      equipmentId: 'LAB-102-PC-07',
      category: 'Electrical',
      description: 'Loose power cable',
      severity: 'Minor',
      safetyConcern: false,
      multipleUsersAffected: false,
      equipmentUnavailable: false,
    });
    const cmpId = created.body.data.complaintId;
    assert.equal(created.body.data.priority, 'Low');

    const resolved = await request(app)
      .patch(`/api/complaints/${cmpId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Resolved', note: 'Replaced cable', safetyConcern: true });
    assert.equal(resolved.status, 200);
    assert.ok(resolved.body.data.resolvedAt);
    assert.equal(resolved.body.data.priority, 'Medium');
    assert.equal(resolved.body.data.maintenanceNotes[0].addedBy, ADMIN_NAME);

    const overridden = await request(app)
      .patch(`/api/complaints/${cmpId}/priority`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'High' });
    assert.equal(overridden.status, 200);
    assert.equal(overridden.body.data.priorityOverridden, true);

    const reopened = await request(app)
      .patch(`/api/complaints/${cmpId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'In Progress', safetyConcern: false });
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.data.resolvedAt, null);
    assert.equal(reopened.body.data.priority, 'High');
  });
});

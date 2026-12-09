const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const { createApp } = require('../app');
const Equipment = require('../models/Equipment');
const Complaint = require('../models/Complaint');
const Counter = require('../models/Counter');

const TEST_SECRET = 'test_super_secret_key_that_is_at_least_32_characters_long';
const ADMIN_EMAIL = 'admin@labsentry.edu';
const ADMIN_NAME = 'Arjun Nair';
const ADMIN_PASSWORD = 'TestPassword123!';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

function loadMember3Modules(app) {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const basePath = path.resolve(__dirname, '..', '..', 'frontend', 'admin', 'js');

  const sandbox = {
    URLSearchParams,
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage,
      sessionStorage,
      location: { pathname: '/dashboard.html', replace: () => {} },
      setTimeout,
      clearTimeout,
      fetch: async (url, init = {}) => {
        const parsed = new URL(url);
        const pathWithQuery = parsed.pathname + parsed.search;
        const method = (init.method || 'GET').toLowerCase();
        let req = request(app)[method](pathWithQuery);
        if (init.headers) {
          for (const [k, v] of Object.entries(init.headers)) {
            req = req.set(k, v);
          }
        }
        if (init.body) {
          req = req.send(JSON.parse(init.body));
        }
        const res = await req;
        return {
          ok: res.status >= 200 && res.status < 300,
          status: res.status,
          json: async () => res.body,
        };
      },
    },
  };
  sandbox.window.window = sandbox.window;

  vm.runInNewContext(fs.readFileSync(path.join(basePath, 'config.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(basePath, 'priorityEngine.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(basePath, 'api.js'), 'utf8'), sandbox);

  return {
    api: sandbox.window.LabSentryAPI,
    sessionStorage,
    config: sandbox.window.LabSentryConfig,
  };
}

describe('Cross-Module Contract Tests [Mocked DB]', () => {
  let app;
  let originalReadyStateDescriptor;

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
    const adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    app = createApp({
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
      complaintRateLimitWindowMs: 900000,
      complaintRateLimitMax: 30,
    });
  });

  afterEach(() => {
    mock.restoreAll();
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', originalReadyStateDescriptor);
    }
  });

  it('Member 1 payload submits cleanly (201) and is retrievable via Member 3 API', async () => {
    setReadyState(1);

    const storedComplaints = [];
    mock.method(Equipment, 'findOne', () => ({
      lean: async () => ({
        equipmentId: 'LAB-101-PC-04',
        equipmentName: 'Dell OptiPlex 7090 Tower',
        labNumber: 'Lab 101',
        isActive: true,
      }),
    }));
    mock.method(Counter, 'findOneAndUpdate', async () => ({ seq: 1 }));
    mock.method(Complaint, 'create', async (doc) => {
      const saved = { _id: '507f1f77bcf86cd799439011', createdAt: new Date().toISOString(), ...doc };
      storedComplaints.push(saved);
      return saved;
    });

    // Exact payload shape built by frontend/student/public/complaint.js
    const studentPayload = {
      equipmentId: 'LAB-101-PC-04',
      category: 'Electrical',
      description: 'Power strip sparking under desk',
      severity: 'Critical',
      safetyConcern: true,
      multipleUsersAffected: false,
      equipmentUnavailable: true,
      submittedBy: '22CS045',
    };

    const submitRes = await request(app).post('/api/complaints').send(studentPayload);
    assert.equal(submitRes.status, 201);
    assert.match(submitRes.body.data.complaintId, /^CMP-\d{4}-0001$/);
    assert.equal(submitRes.body.data.priority, 'High');
    assert.equal(submitRes.body.data.priorityScore, 85);

    // Now test Member 3 api.js login + getAllComplaints pagination + stats
    const m3 = loadMember3Modules(app);
    const loginRes = await m3.api.login({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    assert.equal(loginRes.user.name, ADMIN_NAME);
    assert.ok(m3.sessionStorage.getItem(m3.config.AUTH_TOKEN_KEY));

    mock.method(Complaint, 'countDocuments', async () => storedComplaints.length);
    mock.method(Complaint, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => storedComplaints,
          }),
        }),
      }),
    }));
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
            highPriorityComplaints: 1,
            openHighPriorityComplaints: 1,
            activeSafetyAlerts: 1,
          },
        ],
        topEquipment: [{ equipmentId: 'LAB-101-PC-04', count: 1 }],
      },
    ]);
    mock.method(Equipment, 'countDocuments', async () => 8);

    const dash = await m3.api.getDashboardStats();
    assert.equal(dash.stats.totalComplaints, 1);
    assert.equal(dash.stats.activeSafetyAlerts, 1);
    assert.equal(dash.complaints.length, 1);
    assert.equal(dash.complaints[0].complaintId, submitRes.body.data.complaintId);
  });
});

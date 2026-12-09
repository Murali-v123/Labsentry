/**
 * Live smoke test against a running LabSentry backend (localhost or Render URL).
 *
 * Usage:
 *   BASE_URL=http://localhost:5000 ADMIN_EMAIL=admin@labsentry.edu ADMIN_PASSWORD=secret npm run test:smoke
 */

const baseUrl = (process.argv[2] || process.env.BASE_URL || 'http://localhost:5000').replace(
  /\/+$/,
  ''
);
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  console.error('Error: ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.');
  process.exit(1);
}

async function request(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function run() {
  console.info(`[SMOKE] Target: ${baseUrl}`);

  const health = await request('/');
  assert(health.status === 200 && health.body.success === true, `Health failed: ${health.status}`);
  console.info('PASS: GET /');

  const ready = await request('/api/ready');
  assert(ready.status === 200 && ready.body.success === true, `Ready failed: ${ready.status}`);
  console.info('PASS: GET /api/ready');

  const login = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  assert(
    login.status === 200 && login.body.success === true && login.body.data.token,
    `Login failed: ${login.status} ${login.body.message || ''}`
  );
  const token = login.body.data.token;
  const authHeaders = { Authorization: `Bearer ${token}` };
  console.info('PASS: POST /api/auth/login');

  const tempId = `SMOKE-PC-${Date.now().toString().slice(-6)}`;
  const createEq = await request('/api/equipment', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      equipmentId: tempId,
      equipmentName: 'Smoke Test PC',
      equipmentType: 'Desktop Workstation',
      labNumber: 'Smoke Lab',
    }),
  });
  assert(
    createEq.status === 201 && createEq.body.data.equipmentId === tempId,
    `Create equipment failed: ${createEq.status} ${createEq.body.message || ''}`
  );
  console.info(`PASS: POST /api/equipment (${tempId})`);

  const getEq = await request(`/api/equipment/${tempId}`);
  assert(
    getEq.status === 200 && getEq.body.data.equipmentId === tempId,
    'Public equipment lookup failed'
  );
  console.info(`PASS: GET /api/equipment/${tempId}`);

  // Exact payload structure used by Member 1's student form
  const createComp = await request('/api/complaints', {
    method: 'POST',
    body: JSON.stringify({
      equipmentId: tempId,
      category: 'Hardware',
      description: 'Smoke test monitor flickering issue',
      severity: 'Critical',
      safetyConcern: false,
      multipleUsersAffected: false,
      equipmentUnavailable: true,
      submittedBy: '22CS045',
    }),
  });
  assert(
    createComp.status === 201 &&
      /^CMP-\d{4}-\d{4,}$/.test(createComp.body.data.complaintId) &&
      createComp.body.data.status === 'Pending' &&
      createComp.body.data.priority === 'Medium',
    `Create complaint failed: ${createComp.status} ${createComp.body.message || ''}`
  );
  const complaintId = createComp.body.data.complaintId;
  console.info(`PASS: POST /api/complaints (${complaintId})`);

  const listComp = await request(`/api/complaints?equipmentId=${tempId}`, {
    headers: authHeaders,
  });
  assert(
    listComp.status === 200 &&
      Array.isArray(listComp.body.data) &&
      listComp.body.data.some((c) => c.complaintId === complaintId),
    'List complaints failed'
  );
  console.info('PASS: GET /api/complaints');

  const patchStat = await request(`/api/complaints/${complaintId}/status`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({
      status: 'In Progress',
      note: 'Smoke test technician assigned',
    }),
  });
  assert(
    patchStat.status === 200 &&
      patchStat.body.data.status === 'In Progress' &&
      patchStat.body.data.maintenanceNotes.length === 1,
    'Patch status + note failed'
  );
  console.info('PASS: PATCH /api/complaints/:id/status');

  const patchPrio = await request(`/api/complaints/${complaintId}/priority`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ priority: 'High' }),
  });
  assert(
    patchPrio.status === 200 &&
      patchPrio.body.data.priority === 'High' &&
      patchPrio.body.data.priorityOverridden === true,
    'Patch priority failed'
  );
  console.info('PASS: PATCH /api/complaints/:id/priority');

  const stats = await request('/api/dashboard/stats', { headers: authHeaders });
  assert(
    stats.status === 200 && typeof stats.body.data.totalComplaints === 'number',
    'Dashboard stats failed'
  );
  console.info('PASS: GET /api/dashboard/stats');

  await request(`/api/equipment/${tempId}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ isActive: false }),
  });
  console.info(`CLEANUP: Deactivated ${tempId}`);

  console.info('[SMOKE] All smoke checks passed!');
}

run().catch((err) => {
  console.error('[SMOKE] FAILED:', err.message);
  process.exit(1);
});

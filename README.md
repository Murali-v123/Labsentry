# LabSentry — QR-Based Computer Laboratory Complaint & Maintenance Management System

**LabSentry** is a full-stack QR-based laboratory equipment issue reporting and maintenance management system built with **Node.js / Express / MongoDB Atlas** and two **vanilla HTML / CSS / JavaScript** frontends.

---

## Main Features
- **Student Complaint Portal (`frontend/student/`)**: Public, mobile-friendly form (no login required). Scanning an equipment QR code opens `complaint.html?equipmentId=...`, validates the equipment live via `GET /api/equipment/:id`, collects severity & boolean impact flags, and submits JSON complaints.
- **Admin Dashboard (`frontend/admin/`)**: Protected by HS256 JWT (`sessionStorage`). Includes KPIs, Chart.js analytics, rule-based priority engine, repeated failure detection, maintenance recommendations, complaint status/notes updates, and manual priority overrides.
- **5-Field Equipment Registration & Dynamic QR Management**: Register equipment (`Equipment Name`, `Equipment ID`, `Lab Name`, `Equipment Type` with custom `Other`, optional `Serial Number`), preview QR codes, download **PNG / JPG / individual PDF**, export **bulk printable PDFs** (active equipment only), regenerate QRs, and soft-deactivate/reactivate equipment while preserving complaint history.

---

## Technology Stack
- **Backend**: Node.js (`>= 18`), Express, Mongoose, MongoDB Atlas, `jsonwebtoken` (HS256), `bcryptjs`, `cors`, `express-rate-limit`, `qrcode`, `dotenv`
- **Frontends**: Vanilla HTML5, CSS3, ES6+ JavaScript, Bootstrap 5, Chart.js, `qrcode` (browser/CLI), `jsPDF`
- **Testing**: Node.js built-in test runner (`node --test`), `supertest`, `jsqr`, `pngjs`

---

## Project Folder Structure
```text
LabSentry/
├── backend/
│   ├── config/          # env.js, db.js
│   ├── controllers/     # authController.js, equipmentController.js, complaintController.js, statsController.js
│   ├── middleware/      # authMiddleware.js, errorHandler.js, notFound.js, rateLimiters.js
│   ├── models/          # Equipment.js, Complaint.js, Counter.js
│   ├── routes/          # authRoutes.js, equipmentRoutes.js, complaintRoutes.js, dashboardRoutes.js
│   ├── utils/           # normalize.js, validators.js, priorityEngine.js, complaintId.js
│   ├── scripts/         # seedEquipment.js, seedDemoComplaints.js, hashPassword.js, smokeTest.js
│   ├── tests/           # api.test.js, auth.audit.test.js, integration.contract.test.js, mocked.test.js, priorityEngine.test.js
│   ├── postman/         # LabSentry.postman_collection.json
│   ├── app.js
│   ├── server.js
│   ├── package.json
│   ├── .env.example
│   └── README.md
├── frontend/
│   ├── student/         # public/ (index.html, complaint.html, success.html, complaint.js, style.css), config/, scripts/, qr-codes/
│   └── admin/           # login.html, dashboard.html, complaints.html, complaint-details.html, equipment.html, analytics.html, css/, js/, assets/
├── docs/
├── DEPLOYMENT.md
├── .gitignore
└── README.md
```

---

## Workflows
- **Admin Workflow**: Login (`login.html`) → Register equipment (`equipment.html`) → Preview/download QR PNG, JPG, individual PDF, or bulk active PDF → Print & attach QR → Triage complaints, add maintenance notes, update status/priority, and monitor analytics.
- **Student Workflow**: Scan equipment QR → `complaint.html?equipmentId=<ID>` verifies active equipment via backend → Submit category, severity, impact flags, description, and roll number → View generated `CMP-YYYY-NNNN` ID on `success.html`.

---

## Local Setup & Startup

### 1. Backend (`http://localhost:5000`)
```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD_HASH
npm run seed
npm run dev
```

### 2. Student Frontend (`http://localhost:5500`)
```bash
npx serve frontend/student/public -l 5500
```

### 3. Admin Frontend (`http://localhost:8080`)
```bash
npx serve frontend/admin -l 8080
```
Open `http://localhost:8080/login.html`.

---

## Environment Variables (`backend/.env.example`)
- `PORT` (default `5000`)
- `NODE_ENV` (`development` or `production`; `JWT_SECRET >= 32` chars required in production)
- `MONGO_URI` — MongoDB Atlas connection string with DB name (e.g., `/labsentry`)
- `STUDENT_FRONTEND_URL` — Deployed student frontend URL encoded into dynamic QRs (default `http://localhost:5500`)
- `FRONTEND_URL` — Comma-separated allowed CORS origins
- `JWT_SECRET` — Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- `JWT_EXPIRES_IN` (default `2h`)
- `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_DISPLAY_ROLE`
- `ADMIN_PASSWORD_HASH` — Generate with `node backend/scripts/hashPassword.js "<password>"` (wrap in single quotes in local `.env`; paste unquoted in Render)
- `COMPLAINT_RATE_LIMIT_MAX` (default `30`), `COMPLAINT_RATE_LIMIT_WINDOW_MS` (default `900000`)
- `TEST_MONGO_URI` — Optional dedicated test DB URI (e.g., `/labsentry_test`) for `tests/api.test.js`

---

## MongoDB Atlas Configuration
1. Create an M0 cluster in MongoDB Atlas.
2. Add a Database User (URL-encode special characters in the password).
3. In **Network Access**, allow `0.0.0.0/0` (required for Render's dynamic outbound IPs).
4. Include `/labsentry` in `MONGO_URI`.

---

## API Overview
- **Public**: `GET /`, `GET /api/ready`, `POST /api/auth/login`, `GET /api/equipment`, `GET /api/equipment/:id`, `POST /api/complaints`
- **Admin JWT (`Authorization: Bearer <token>`)**: `POST /api/equipment`, `PATCH /api/equipment/:id`, `GET /api/equipment/:id/qr`, `POST /api/equipment/:id/regenerate-qr`, `GET /api/equipment/:id/complaints`, `GET /api/complaints`, `GET /api/complaints/:id`, `PATCH /api/complaints/:id/status`, `PATCH /api/complaints/:id/priority`, `GET /api/dashboard/stats`, `GET /api/complaints/stats`

Full request/response contracts are in [backend/README.md](backend/README.md).

---

## Testing
```bash
# Backend unit, auth/RBAC audit, contract, and mocked API tests
cd backend
node --test tests/auth.audit.test.js tests/priorityEngine.test.js tests/integration.contract.test.js tests/mocked.test.js

# QR generation, decoding, and scanning verification
cd ../frontend/student
node --test scripts/verify-qr.test.js

# Real MongoDB integration test (requires dedicated TEST_MONGO_URI)
cd ../../backend
node --test tests/api.test.js
```

---

## Render Blueprint & GitHub Deployment
The repository includes a root [render.yaml](render.yaml) Blueprint defining all three Render services (`labsentry-backend`, `labsentry-student`, and `labsentry-admin`).

See [DEPLOYMENT.md](DEPLOYMENT.md) for the complete Render Blueprint guide, including:
1. Connecting `Murali-v123/Labsentry` (`main`) via **New + → Blueprint** on Render
2. Entering manual `sync: false` secrets (`MONGO_URI`, `ADMIN_*`) and wiring post-deploy URLs (`FRONTEND_URL`, `STUDENT_FRONTEND_URL`, `API_BASE_URL`, `BASE_URL`, `STUDENT_BASE_URL`)
3. One-time Atlas seeding (`npm run seed`) and generating final production QR codes (never `localhost`).

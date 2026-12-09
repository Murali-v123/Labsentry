# LabSentry Backend & Full-Stack Integration

## 1. Overview & Stack
**LabSentry** is a QR-based Computer Laboratory Complaint Management System connecting:
- **Backend** (`backend/`): Node.js (`>= 18`), Express, MongoDB Atlas, Mongoose (`bufferCommands: false`), CommonJS, `jsonwebtoken` (HS256), `bcryptjs`, `cors`, `express-rate-limit`.
- **Member 1 Student Form & QR Generator** (`frontend/student/`): Static HTML/CSS/JS + Node QR PNG generator (`qrcode`).
- **Member 3 Admin Dashboard** (`frontend/admin/`): Static HTML/CSS/Bootstrap/Chart.js/vanilla JS dashboard with priority engine, failure detection, and maintenance recommendations.

---

## 2. Monorepo Structure
```text
LabSentry/
├── backend/
│   ├── config/db.js, env.js
│   ├── controllers/authController.js, complaintController.js, equipmentController.js, statsController.js
│   ├── middleware/authMiddleware.js, errorHandler.js, notFound.js, rateLimiters.js
│   ├── models/Complaint.js, Counter.js, Equipment.js
│   ├── postman/LabSentry.postman_collection.json
│   ├── routes/authRoutes.js, complaintRoutes.js, dashboardRoutes.js, equipmentRoutes.js
│   ├── scripts/hashPassword.js, seedDemoComplaints.js, seedEquipment.js, smokeTest.js
│   ├── tests/api.test.js, integration.contract.test.js, mocked.test.js, priorityEngine.test.js
│   ├── utils/complaintId.js, normalize.js, priorityEngine.js, validators.js
│   ├── app.js, server.js, package.json, .env.example, .gitignore, README.md
├── frontend/
│   ├── admin/       (Member 3 dashboard)
│   └── student/     (Member 1 student form & QR generator)
├── docs/
├── DEPLOYMENT.md
└── .gitignore
```

---

## 3. Local Install & Run Commands
1. **Backend**:
   ```bash
   cd backend
   npm install
   cp .env.example .env
   # Configure MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD_HASH
   npm run seed
   npm run dev
   ```
2. **Admin Dashboard** (from repo root):
   ```bash
   npx serve frontend/admin -l 8080
   ```
3. **Student Site** (from repo root):
   ```bash
   npx serve frontend/student/public -l 5500
   ```

---

## 4. Environment Variables
| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `5000` | HTTP port (`0.0.0.0`) |
| `NODE_ENV` | No | `development` | `development` or `production` (`JWT_SECRET >= 32` chars in production) |
| `MONGO_URI` | **Yes** | — | MongoDB Atlas connection string with DB name (e.g. `/labsentry`) |
| `FRONTEND_URL` | No | `http://localhost:8080,...` | Comma-separated allowed CORS origins |
| `JWT_SECRET` | **Yes** | — | HS256 signing secret |
| `JWT_EXPIRES_IN` | No | `2h` | Token expiry |
| `ADMIN_EMAIL` | **Yes** | — | Admin login email |
| `ADMIN_NAME` | **Yes** | — | Admin display name (stored in maintenance notes) |
| `ADMIN_DISPLAY_ROLE` | No | `Lab Administrator` | Display role in login response |
| `ADMIN_PASSWORD_HASH` | **Yes** | — | Bcrypt hash (cost >= 10) |
| `COMPLAINT_RATE_LIMIT_MAX` | No | `30` | Max complaint POSTs per IP per window |
| `COMPLAINT_RATE_LIMIT_WINDOW_MS` | No | `900000` | Window in ms (15 min) |

> **Bcrypt `$` Quoting:** Wrap `ADMIN_PASSWORD_HASH` in **single quotes** in local `.env` (`ADMIN_PASSWORD_HASH='$2a$10$...'`) so `dotenv` does not expand `$`. Paste it **unquoted** in Render's Environment Variables dashboard.

---

## 5. Atlas Setup, Password Hash & JWT Secret
1. Create an Atlas cluster, add a DB user (URL-encode special characters in password), allow `0.0.0.0/0` in Network Access (for Render dynamic IPs), and append `/labsentry` to your connection string.
2. Generate `ADMIN_PASSWORD_HASH`:
   ```bash
   node scripts/hashPassword.js "your-strong-password"
   ```
3. Generate `JWT_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

---

## 6. Seeding
- `npm run seed`: Idempotently upserts the 8 canonical assets from `frontend/admin/js/sampleData.js` (never overwrites existing/deactivated equipment).
- `npm run seed:demo`: Idempotently loads sample complaints with original timestamps and advances `Counter` sequences (refuses in `NODE_ENV=production` unless `--force`).

---

## 7. API Reference
- `GET /` — Public health check (`200`, no DB dependency).
- `GET /api/ready` — Public DB readiness (`200` connected, `503` disconnected).
- `POST /api/auth/login` — Public (rate-limited 10/15m). Body `{ email, password }` → `200 { token, user, expiresIn }` or `401 "Invalid credentials"`.
- `GET /api/equipment` — Public gets active-only limited fields (`equipmentId, equipmentName, equipmentType, labNumber`); Admin gets full records (`?includeInactive=true` supported).
- `GET /api/equipment/:id` — Public limited (`404` if missing/inactive); Admin full.
- `GET /api/equipment/:id/complaints` — Admin complaint history (newest first, max 500, `meta.truncated`).
- `POST /api/equipment` — Admin; requires `equipmentId, equipmentName, labNumber` (`201` / `409`).
- `PATCH /api/equipment/:id` — Admin; `equipmentId` immutable (`400`); lookup ignores `isActive` so reactivation works.
- `POST /api/complaints` — Public (rate-limited 30/15m). JSON `{ equipmentId, category, description, severity, safetyConcern, multipleUsersAffected, equipmentUnavailable, imageUrl?, submittedBy? }` → `201` with `CMP-YYYY-NNNN` ID, server-copied `labNumber`, `status: "Pending"`, and computed `priority`/`priorityScore`.
- `GET /api/complaints` — Admin; paginated (`limit` default 100, max 100), filters `status`, `category`, `equipmentId`.
- `GET /api/complaints/:id` — Admin; accepts `CMP-YYYY-NNNN` or 24-hex ObjectId.
- `PATCH /api/complaints/:id/status` — Admin; updates `status`, `note`, `severity`, and/or impact flags; manages `resolvedAt`, `isDuplicate`, `isWithdrawn`, and recomputes priority unless `priorityOverridden` is true.
- `PATCH /api/complaints/:id/priority` — Admin; `{ priority, priorityScore? }`, sets `priorityOverridden: true`.
- `GET /api/dashboard/stats` & `GET /api/complaints/stats` — Admin all-time stats.

---

## 8. Testing, Postman & Smoke Test
- `npm test`: Runs Node test runner across `tests/*.test.js` (`priorityEngine.test.js`, `integration.contract.test.js`, `mocked.test.js`, and `api.test.js` when MongoDB is available).
- `npm run test:smoke`: Runs live end-to-end smoke checks against `BASE_URL` using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- Postman: Import `backend/postman/LabSentry.postman_collection.json`.

---

## 9. Member 1 & Member 3 Integration Summary
- **Member 1**: Switched to canonical 8 IDs (`^[A-Z0-9][A-Z0-9_-]{2,39}$`), live `GET /api/equipment/:id` lookup, JSON `POST /api/complaints` with `severity`, 3 impact booleans, `submittedBy` (from `rollNumber`), removed `studentName` and photo upload, added `npm run check-consistency`, and regenerated QR PNGs. **Regenerate QR codes with `--base-url=https://YOUR-STUDENT-URL` before printing!**
- **Member 3**: Defaulted to `'api'` mode, moved JWT/user storage to `sessionStorage`, separated `401` (redirect) vs `403` (access denied), added `getAllComplaints()` pagination loop, preserved backend `priority`/`priorityOverridden`, added manual priority override + equipment register/deactivate/reactivate UI, and hardened `imageUrl` against XSS.

---

## 10. Render Blueprint Deployment
Use the root `render.yaml` Blueprint (**New + → Blueprint** on Render) to provision `labsentry-backend`, `labsentry-student`, and `labsentry-admin` together. See [../DEPLOYMENT.md](../DEPLOYMENT.md) for exact environment variable wiring, Atlas setup, and post-deploy QR regeneration.

---

## 11. Security & Limitations
- Public endpoints are strictly limited to `GET /`, `GET /api/ready`, `POST /api/auth/login`, `GET /api/equipment`, `GET /api/equipment/:id`, and `POST /api/complaints`.
- Stateless JWT logout (tokens remain valid until expiry; no revocation list).
- Single admin account; in-memory per-IP rate limiter (resets on restart); no image upload; no email notifications.
- Priority engine exists in both `backend/utils/priorityEngine.js` and `frontend/admin/js/priorityEngine.js` and must stay in sync.
- Deployed preview URLs (Vercel/Netlify/Render) must be added to `FRONTEND_URL`.

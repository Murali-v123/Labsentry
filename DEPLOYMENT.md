# LabSentry Deployment Guide (GitHub + MongoDB Atlas + Render)

## 1. GitHub Repository Structure
- Repository: `https://github.com/Murali-v123/cechack.git`
- `backend/` — Node.js + Express + Mongoose API
- `frontend/admin/` — Member 3 static admin dashboard
- `frontend/student/` — Member 1 static student complaint form + QR generator
- `docs/` — Architecture and API documentation

---

## 2. MongoDB Atlas Configuration
1. Create a free M0 cluster in MongoDB Atlas.
2. **Database Access**: Create a database user with a strong password. URL-encode any special characters in the password when building `MONGO_URI`.
3. **Network Access**: Add `0.0.0.0/0` so Render's dynamic outbound IPs can connect.
4. Copy the connection string and include the database name (`/labsentry`):
   ```text
   mongodb+srv://<user>:<url_encoded_password>@cluster0.xxxxx.mongodb.net/labsentry?retryWrites=true&w=majority
   ```

---

## 3. Backend Deployment on Render (Web Service)
1. In Render, click **New +** → **Web Service** → select `Murali-v123/cechack`.
2. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/`
3. Add **Environment Variables** (paste `ADMIN_PASSWORD_HASH` **unquoted**):
   - `NODE_ENV=production`
   - `MONGO_URI=<your Atlas URI>`
   - `JWT_SECRET=<96-char hex from crypto.randomBytes(48).toString('hex')>`
   - `JWT_EXPIRES_IN=2h`
   - `ADMIN_EMAIL=<your admin email>`
   - `ADMIN_NAME=<your admin name>`
   - `ADMIN_DISPLAY_ROLE=Lab Administrator`
   - `ADMIN_PASSWORD_HASH=<bcrypt hash from node scripts/hashPassword.js>`
   - `FRONTEND_URL=https://<your-admin-domain>,https://<your-student-domain>`
   - `COMPLAINT_RATE_LIMIT_MAX=30`
   - `COMPLAINT_RATE_LIMIT_WINDOW_MS=900000`
4. After first deploy, seed the 8 canonical equipment items:
   ```bash
   MONGO_URI="<your Atlas URI>" npm run seed
   ```
5. **Free-Tier Cold Start**: Render free-tier services sleep after 15 minutes of inactivity and take **30–60 seconds** to wake up. Hit `https://<your-backend>.onrender.com/` before a live demo.

---

## 4. Student Frontend Deployment (Render Static Site)
1. Update `API_BASE_URL` and `BASE_URL` in `frontend/student/config/config.js` (or pass `--api-base-url` and `--base-url` during build).
2. In Render, click **New +** → **Static Site** → select `Murali-v123/cechack`.
   - **Root Directory**: `frontend/student`
   - **Build Command**: `npm install && npm run generate-qr -- --base-url=https://<your-student-domain> --api-base-url=https://<your-backend>.onrender.com`
   - **Publish Directory**: `public`

---

## 5. Admin Dashboard Deployment (Render Static Site)
1. Set `LABSENTRY_ADMIN_API_BASE_URL` or update `API_BASE_URL` in `frontend/admin/js/config.js` to `https://<your-backend>.onrender.com/api`.
2. In Render, click **New +** → **Static Site** → select `Murali-v123/cechack`.
   - **Root Directory**: `frontend/admin`
   - **Build Command**: *(leave empty)*
   - **Publish Directory**: `.`

---

## 6. QR Code Regeneration (Required Before Printing)
Localhost QR codes must **never** be printed for lab desks. After deploying the student site:
```bash
cd frontend/student
npm run generate-qr -- --base-url=https://<your-student-domain> --api-base-url=https://<your-backend>.onrender.com
```
Print the generated PNGs from `frontend/student/qr-codes/*.png`.

---

## 7. CORS & Verification Checklist
1. Ensure `FRONTEND_URL` on Render includes **both** `https://<your-student-domain>` and `https://<your-admin-domain>` (comma-separated, no trailing slashes).
2. Run the live smoke test against Render:
   ```bash
   cd backend
   BASE_URL=https://<your-backend>.onrender.com ADMIN_EMAIL=<email> ADMIN_PASSWORD=<pw> npm run test:smoke
   ```
3. **Troubleshooting**:
   - `503 Database unavailable`: Check Atlas Network Access (`0.0.0.0/0`), URL-encoded password, and `/labsentry` in `MONGO_URI`.
   - `403 Origin not allowed`: Add the exact browser origin (scheme + host) to `FRONTEND_URL`.
   - `401 Invalid credentials`: Verify `ADMIN_PASSWORD_HASH` is unquoted in Render.

# LabSentry Student Module (Member 1)

## Overview
Static HTML/CSS/JS student complaint form and Node.js QR code generator.

## Canonical Equipment IDs
Matches `frontend/admin/js/sampleData.js` and the backend seed (`LAB-101-PC-04`, `LAB-102-PC-07`, `LAB-201-PC-03`, `LAB-101-SW-01`, `LAB-202-PC-11`, `LAB-102-PRJ-01`, `LAB-201-PC-09`, `LAB-202-PC-02`).

Verify consistency at any time:
```bash
npm run check-consistency
```

## Local Development
1. Start the backend on `http://localhost:5000` (with CORS allowing `http://localhost:5500`).
2. Serve `public/` on port `5500`:
   ```bash
   npx serve public -l 5500
   ```

## Submission Contract (`POST /api/complaints`)
Sends `Content-Type: application/json`:
```json
{
  "equipmentId": "LAB-101-PC-04",
  "category": "Hardware",
  "description": "Monitor flickers intermittently",
  "severity": "Critical",
  "safetyConcern": false,
  "multipleUsersAffected": false,
  "equipmentUnavailable": true,
  "submittedBy": "22CS045"
}
```
Before submitting, the form verifies equipment via `GET /api/equipment/:id`.

## Regenerating QR Codes for Production
Before printing QR codes for lab desks, regenerate them with your deployed URLs:
```bash
npm run generate-qr -- --base-url=https://your-student-domain.com --api-base-url=https://your-backend.onrender.com
```

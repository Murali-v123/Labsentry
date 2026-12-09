# LabSentry — Member 3: Admin Dashboard & Intelligence System

Responsive Admin Dashboard, Complaint Management, Rule-Based Priority Engine, Repeated Failure Detection, and Maintenance Recommendation module for **LabSentry**.

## Directory Structure

```text
cechack/
├── README.md
├── docs/
│   ├── API_REQUIREMENTS.md
│   ├── SCHEMA_REQUIREMENTS.md
│   └── TESTING_REPORT.md
└── frontend/
    └── admin/
        ├── login.html
        ├── dashboard.html
        ├── complaints.html
        ├── complaint-details.html
        ├── equipment.html
        ├── analytics.html
        ├── assets/
        │   ├── icons/labsentry-logo.svg
        │   └── images/
        ├── css/
        │   ├── dashboard.css
        │   ├── complaints.css
        │   └── responsive.css
        └── js/
            ├── config.js
            ├── sampleData.js
            ├── api.js
            ├── ui.js
            ├── priorityEngine.js
            ├── failureDetection.js
            ├── maintenanceRecommendation.js
            ├── login.js
            ├── dashboard.js
            ├── complaints.js
            ├── complaintDetails.js
            ├── equipment.js
            └── analytics.js
```

## Switching Between Sample Data Mode and Live Backend API Mode

1. Open [config.js](file:///c:/Users/abhib/Desktop/cechack/frontend/admin/js/config.js).
2. Set `DATA_MODE`:
   - `'sample'` — Uses temporary local data from `sampleData.js` (development fallback; clearly flagged in the UI as not connected to MongoDB).
   - `'api'` — Connects to Member 2's shared Express + MongoDB backend at `API_BASE_URL` (default `http://localhost:5000/api`).
3. You can also toggle modes at runtime from the profile dropdown in the dashboard header or on `login.html`.

## Running Locally

Serve the `frontend` folder with any static HTTP server (so browser `fetch` and query parameters work identically to Express `express.static`):

```powershell
# Using Node.js (if installed)
npx serve frontend

# Or using Python 3 (if installed)
python -m http.server 8080 --directory frontend
```

Then open `http://localhost:8080/admin/dashboard.html` (or `login.html`).

# LabSentry Member 2 Backend API Contract (Express.js + MongoDB)

This document defines the exact REST API endpoints, authentication headers, JSON request payloads, and JSON response formats expected by Member 3's Admin Dashboard (`frontend/admin/js/api.js`).

## Base Configuration

- **Base URL:** `http://localhost:5000/api` (configured in `frontend/admin/js/config.js` via `API_BASE_URL`)
- **Content-Type:** `application/json`
- **Authorization Header (for all protected admin endpoints):**
  ```http
  Authorization: Bearer <jwt_token>
  ```
- **Unauthorized Responses:** Return HTTP `401` or `403`. Member 3's `api.js` clears the admin session and redirects to `login.html`.
- **Response Envelope:** `api.js` supports either `{ "data": ... }` or direct JSON objects/arrays, as shown below.

---

## 1. Admin Authentication

### `POST /api/auth/login`
Authenticates a lab assistant or admin user.

**Request Body:**
```json
{
  "email": "admin@labsentry.edu",
  "password": "********"
}
```

**Response (`200 OK`):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "66f10a...",
    "name": "Arjun Nair",
    "email": "admin@labsentry.edu",
    "role": "Lab Assistant"
  }
}
```

---

## 2. Dashboard Statistics

### `GET /api/dashboard/stats`
Returns aggregated complaint counts for the Admin Dashboard KPI cards.

**Response (`200 OK`):**
```json
{
  "totalComplaints": 20,
  "pendingComplaints": 5,
  "inProgressComplaints": 2,
  "resolvedComplaints": 11,
  "highPriorityComplaints": 3,
  "activeSafetyAlerts": 1
}
```

> Note: Member 3's `api.js` also calculates fallback counts client-side from `/api/complaints` if any optional field is omitted.

---

## 3. Complaints Endpoints

### `GET /api/complaints`
Returns all complaints (optionally filtered by query parameters `status`, `category`).

**Response (`200 OK`):**
```json
{
  "complaints": [
    {
      "complaintId": "CMP-2026-0118",
      "equipmentId": "LAB-102-PC-07",
      "labNumber": "Lab 102",
      "category": "Electrical",
      "description": "Power strip beneath workstation sparking intermittently.",
      "severity": "Critical",
      "safetyConcern": true,
      "multipleUsersAffected": true,
      "equipmentUnavailable": true,
      "status": "Pending",
      "isDuplicate": false,
      "isWithdrawn": false,
      "imageUrl": "/uploads/cmp-2026-0118.jpg",
      "submittedBy": "Student #CS24-08",
      "createdAt": "2026-12-08T10:15:00.000Z",
      "resolvedAt": null,
      "maintenanceNotes": [
        {
          "note": "Workstation isolated pending electrical inspection.",
          "addedBy": "Arjun Nair",
          "createdAt": "2026-12-08T11:00:00.000Z"
        }
      ]
    }
  ]
}
```

### `GET /api/complaints/:id`
Fetches a single complaint by `complaintId` (e.g., `CMP-2026-0118`) or MongoDB `_id`.

**Response (`200 OK`):**
```json
{
  "complaint": {
    "complaintId": "CMP-2026-0118",
    "equipmentId": "LAB-102-PC-07",
    "labNumber": "Lab 102",
    "category": "Electrical",
    "description": "Power strip beneath workstation sparking intermittently.",
    "severity": "Critical",
    "safetyConcern": true,
    "multipleUsersAffected": true,
    "equipmentUnavailable": true,
    "status": "Pending",
    "isDuplicate": false,
    "isWithdrawn": false,
    "imageUrl": "/uploads/cmp-2026-0118.jpg",
    "submittedBy": "Student #CS24-08",
    "createdAt": "2026-12-08T10:15:00.000Z",
    "resolvedAt": null,
    "maintenanceNotes": []
  }
}
```

### `PATCH /api/complaints/:id/status`
Updates complaint status, optional admin-verified priority factors, and appends a maintenance note.

**Request Body:**
```json
{
  "status": "In Progress",
  "note": "Ordered replacement power strip and inspected wall outlet.",
  "severity": "Critical",
  "safetyConcern": true,
  "multipleUsersAffected": true,
  "equipmentUnavailable": true
}
```

**Backend Rules Required from Member 2:**
- Allowed `status` values: `"Pending"`, `"In Progress"`, `"Resolved"`, `"Duplicate"`, `"Withdrawn"`.
- When `status` becomes `"Resolved"`, set `resolvedAt = new Date()`. If reopened from `"Resolved"`, clear `resolvedAt = null`.
- When `status` is `"Duplicate"` or `"Withdrawn"`, set `isDuplicate` / `isWithdrawn` flags accordingly so Failure Detection excludes them.
- If `note` is non-empty, push `{ note, addedBy: req.user.name, createdAt: new Date() }` to `maintenanceNotes`.

**Response (`200 OK`):**
```json
{
  "complaint": {
    "complaintId": "CMP-2026-0118",
    "status": "In Progress",
    "resolvedAt": null,
    "maintenanceNotes": [
      {
        "note": "Ordered replacement power strip and inspected wall outlet.",
        "addedBy": "Arjun Nair",
        "createdAt": "2026-12-09T09:00:00.000Z"
      }
    ]
  }
}
```

---

## 4. Equipment Endpoints

### `GET /api/equipment`
Returns all registered laboratory equipment items.

**Response (`200 OK`):**
```json
{
  "equipment": [
    {
      "equipmentId": "LAB-101-PC-04",
      "equipmentName": "Dell OptiPlex 7090 Tower",
      "equipmentType": "Desktop Workstation",
      "labNumber": "Lab 101",
      "purchaseDate": "2020-06-15",
      "condition": "Poor",
      "previousRepairs": 4,
      "maintenanceStatus": "Needs Repair",
      "estimatedRepairCost": 420,
      "estimatedReplacementCost": 780,
      "specs": "Intel Core i7-10700, 16GB RAM, 512GB NVMe SSD",
      "qrCodeId": "QR-LAB-101-PC-04"
    }
  ]
}
```

### `GET /api/equipment/:id`
Returns details for a single equipment asset by `equipmentId` (e.g., `LAB-101-PC-04`) or `_id`.

### `GET /api/equipment/:id/complaints`
Returns all complaints associated with `equipmentId` (sorted newest first).

---

## 5. Standard Error Format

For `4xx` and `5xx` responses, return JSON with a clear `message`:
```json
{
  "message": "Complaint CMP-2026-9999 not found"
}
```

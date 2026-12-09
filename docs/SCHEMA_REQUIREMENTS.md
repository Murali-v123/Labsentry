# LabSentry Shared Data & Schema Requirements (Member 1 & Member 2)

To integrate Member 1 (Student QR Complaint Form), Member 2 (Express + MongoDB Backend), and Member 3 (Admin Dashboard & Intelligence System) without schema mismatches, all modules must agree on the identifiers and fields below.

---

## 1. Identifier Conventions

- **Equipment ID Format:** `LAB-<LAB_NO>-<TYPE>-<UNIT>`
  - Examples: `LAB-101-PC-04`, `LAB-102-PC-07`, `LAB-101-SW-01`, `LAB-102-PRJ-01`
  - QR codes attached to equipment should encode or resolve directly to this exact `equipmentId`.
- **Complaint ID Format:** `CMP-YYYY-NNNN` (e.g., `CMP-2026-0118`), stored alongside MongoDB's `_id`.

---

## 2. Fields Required from Member 1 (Student Complaint Submission Form)

When a student scans a QR code and submits a complaint, Member 1's form must collect and send:

| Field | Type | Required | Allowed Values / Notes | Used By Member 3 For |
|---|---|---|---|---|
| `equipmentId` | String | Yes | Auto-filled from QR scan (e.g., `LAB-101-PC-04`) | Grouping, Failure Detection, Asset Linking |
| `labNumber` | String | Yes | e.g., `Lab 101` (auto-filled from QR/equipment lookup) | Filtering & Reporting |
| `category` | String | Yes | `Hardware`, `Software`, `Network`, `Electrical` | Category Chart, Recurring Category Detection |
| `description` | String | Yes | Plain text problem description | Triage & Complaint Details |
| `severity` | String | Yes | `Critical`, `Moderate`, `Minor` | **Priority Engine** (`40 / 25 / 10` pts) |
| `safetyConcern` | Boolean | Yes | `true` / `false` (e.g., sparks, smoke, exposed wiring) | **Priority Engine** (`+30` pts & Immediate Safety Alert) |
| `multipleUsersAffected` | Boolean | Yes | `true` / `false` | **Priority Engine** (`+15` pts) |
| `equipmentUnavailable` | Boolean | Yes | `true` / `false` (cannot be used at all) | **Priority Engine** (`+15` pts) |
| `image` / `imageUrl` | File / String | Optional | Photo evidence upload | Admin Complaint Details Review |
| `submittedBy` | String | Optional | Non-sensitive tag (e.g., roll/session label, no phone/email leak) | Audit reference |

---

## 3. Fields Required from Member 2 (MongoDB Schemas)

### A. `Complaint` Collection Additions / Confirmations
In addition to Member 1's fields, Member 2's MongoDB `Complaint` schema must include:

| Field | Type | Default | Notes |
|---|---|---|---|
| `complaintId` | String (Unique) | Auto-generated | Human-readable ID (`CMP-2026-XXXX`) |
| `status` | String | `"Pending"` | Enum: `Pending`, `In Progress`, `Resolved`, `Duplicate`, `Withdrawn` |
| `isDuplicate` | Boolean | `false` | Used by `failureDetection.js` to avoid counting duplicates |
| `isWithdrawn` | Boolean | `false` | Used by `failureDetection.js` to avoid counting withdrawn tickets |
| `createdAt` | Date | `Date.now` | Used for 30-day failure window & monthly trends |
| `resolvedAt` | Date / null | `null` | Used by `analytics.js` to compute Average Resolution Time |
| `maintenanceNotes` | Array | `[]` | Subdocuments: `{ note: String, addedBy: String, createdAt: Date }` |

### B. `Equipment` Collection Additions / Confirmations
Member 2's MongoDB `Equipment` schema must include:

| Field | Type | Required | Notes |
|---|---|---|---|
| `equipmentId` | String (Unique) | Yes | Matches QR code & Complaint `equipmentId` |
| `equipmentName` | String | Yes | e.g., `Dell OptiPlex 7090 Tower` |
| `equipmentType` | String | Optional | e.g., `Desktop Workstation`, `Network Switch`, `Projector` |
| `labNumber` | String | Yes | e.g., `Lab 101` |
| `purchaseDate` | Date / ISO String | Recommended | Used by `maintenanceRecommendation.js` to compute asset age |
| `condition` | String | Recommended | Enum: `Good`, `Fair`, `Poor`, `Critical` |
| `previousRepairs` | Number | Recommended | Integer count of prior completed repairs |
| `maintenanceStatus` | String | Recommended | `Operational`, `Under Inspection`, `Needs Repair`, `Replacement Review` |
| `estimatedRepairCost` | Number / null | Optional | Used for repair vs. replacement cost comparison |
| `estimatedReplacementCost` | Number / null | Optional | Used for repair vs. replacement cost comparison |
| `specs` | String | Optional | Hardware specifications |
| `qrCodeId` | String | Optional | QR label identifier |

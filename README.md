# CivicAI — Smart Citizen Complaint Management System (SCMS)

**CivicAI** is a full-stack, AI-assisted municipal grievance redressal platform built as a university **Final Year Project (FYP)**. It enables citizens across Pakistan to report infrastructure and civic issues in **English, Urdu script, and Roman Urdu**, pairs deterministic municipal department routing with **XLM-RoBERTa** classification, **E5 v2.1** semantic duplicate detection, and **DBSCAN** spatial hotspot clustering, and enforces human-in-the-loop governance and SLA accountability.

---

## Table of Contents

- [Project Objectives](#-project-objectives)
- [Implemented vs. Placeholder AI Scope (Honest Disclosure)](#-implemented-vs-placeholder-ai-scope-honest-disclosure)
- [Core Features by Role](#-core-features-by-role)
- [End-to-End Complaint Workflow](#-end-to-end-complaint-workflow)
- [System Architecture](#-system-architecture)
- [Technology Stack](#-technology-stack)
- [AI & Spatial Analytics Components + Verified Metrics](#-ai--spatial-analytics-components--verified-metrics)
- [Database Architecture](#-database-architecture)
- [Repository Structure](#-repository-structure)
- [Screenshots](#-screenshots)
- [Quick Start (Windows)](#-quick-start-windows)
- [Testing & Quality Checks](#-testing--quality-checks)
- [Academic & Team Disclosure](#-academic--team-disclosure)

---

## Project Objectives

1. **Multilingual Citizen Access:** Support real-world Pakistani complaint descriptions written in **English**, **Urdu script**, **Roman Urdu**, and mixed code-switched phrasing.
2. **Audit-Safe Department Routing:** Route submitted complaints deterministically to municipal departments via configurable category mappings while surfacing XLM-RoBERTa confidence flags when predictions fall below `0.60`.
3. **Human-Reviewed Duplicate Detection:** Detect semantically equivalent complaints using fine-tuned **E5 v2.1** embeddings + structured `incident_date` conflict guards, flagging candidates strictly for Officer/Admin review (**never auto-merging**).
4. **Spatial Hotspot Discovery:** Group recurring unresolved complaints by Haversine geographic proximity using **DBSCAN** while stripping citizen PII and isolating scattered complaints as noise (`-1`).
5. **Accountable Resolution & SLA Governance:** Track category-based SLA deadlines (`due_at`), cap Officer active workloads (`< 20` active complaints), log every status/reassignment/override in `complaint_history`, require formal resolution proof images, and support citizen feedback + complaint reopening.

---

## Implemented vs. Placeholder AI Scope (Honest Disclosure)

| Component | Status | Implementation in Repository |
|---|---|---|
| **XLM-RoBERTa Text Classifier** | **Fully Implemented** | `backend/app/ai/providers/xlmr_text_classifier.py` + `ai_text_service.py` + `POST /complaints/classify-preview` + post-commit persistence |
| **E5 v2.1 Semantic Duplicate Detector** | **Fully Implemented** | `backend/app/ai/providers/st_duplicate_detector.py` + `ai_duplicate_service.py` + Officer/Admin review endpoints & UI |
| **DBSCAN Geographic Hotspot Clustering** | **Fully Implemented** | `backend/app/services/hotspot_service.py` + `GET /admin/analytics/hotspots` + interactive Leaflet Cluster/Noise explorer |
| **XGBoost Priority Prediction** | **Not Integrated (Placeholder)** | Enum (`AITaskType.PRIORITY_PREDICTION`), placeholder setting (`AI_PRIORITY_MODE="placeholder"`), UI contract card (`PriorityIntelligenceCard.tsx`); defaults to `medium` with audited Admin overrides |
| **YOLO Image Detection** | **Not Integrated (Placeholder)** | Enum (`AITaskType.IMAGE_DETECTION`), placeholder setting (`AI_IMAGE_MODE="placeholder"`), UI contract card (`YoloImageAnalysisCard.tsx`); image uploads/storage work independently |

*This documentation never claims XGBoost or YOLO inference is trained or active.*

---

## Core Features by Role

### Citizen (`citizen`)
- Self-registration & Argon2 + JWT authentication (`POST /auth/register`, `POST /auth/login`)
- Pre-submission live AI category prediction preview (`POST /complaints/classify-preview`) while retaining manual category choice
- Interactive Leaflet + OpenStreetMap coordinate picker with Pakistan-scoped Nominatim address search (`GET /locations/search`)
- Up to 5 complaint evidence photo uploads (`.jpg`, `.jpeg`, `.png`, `.webp`, max 5 MB each) and unique `SCMS-YYYY-XXXXXXXX` tracking IDs
- Live 7-stage timeline inspection, notification bell, post-resolution 1–5 star feedback, and complaint reopening

### Department Officer (`officer`)
- Provisioned by Admin and strictly scoped to a single department
- View complaints assigned personally (`/complaints/assigned`) and across their department (`/complaints/department`)
- Review E5 duplicate candidate pairs within their department and confirm/dismiss candidates
- Update complaint lifecycle (`under_review`, `in_progress`, or `rejected_by_officer` with mandatory remarks)
- Submit formal resolution notes and upload before/after resolution evidence photos

### Administrator (`admin`)
- Full department, category (with SLA hours), user, and officer lifecycle management
- Review low-confidence AI classifications, reopen `rejected_by_officer` cases, perform audited department reassignments, and assign officers within the **20-active-complaint** capacity cap
- Override complaint priority (`low`, `medium`, `high`, `critical`) with mandatory audit reasons and trigger overdue SLA escalation scans
- Review the system-wide E5 duplicate queue (`#/admin/duplicates`)
- Inspect privacy-safe **DBSCAN Hotspot Analytics** (`#/admin/analytics`): clickable cluster & noise breakdown cards, map zoom/highlight filtering, individual complaint marker popups, and automatic exclusion of resolved/terminal complaints
- View trend/department/AI operational dashboards and export CSV/JSON complaint reports

---

## End-to-End Complaint Workflow

```text
Citizen submits complaint (+ title, description, category, lat/lng, optional incident_date)
   │
   ▼
[1] Atomic DB Transaction (complaint_service.create_complaint)
    • Maps category -> default department & SLA due_at
    • Generates tracking_id (SCMS-YYYY-XXXXXXXX), creates initial assignment & audit history
   │
   ▼ (Post-commit, savepoint-isolated — AI failures never fail submission)
[2] XLM-RoBERTa Classifier (xlm-roberta-base-scms)
    • Predicts category across 8 municipal classes; checks >= 0.60 threshold
    • Saves AIAnalysis record
   │
[3] E5 v2.1 Duplicate Detector (civic-dup-e5-qp_swapped-cosentloss-v2.1)
    • Filters active same-category complaints within 90 days
    • Suppresses matches with conflicting incident_dates; ranks cosine similarity >= 0.51
    • Saves top 5 FLAGGED DuplicateMatch rows for human review (never auto-merges)
   │
   ▼
[4] Officer Dispatch & Field Resolution -> Evidence Photos -> Citizen Feedback / Reopen
   │
   ▼
[5] Admin DBSCAN Hotspots (Unresolved complaints only: excludes resolved/closed/rejected_by_officer)
```

---

## System Architecture

```text
+-------------------------------------------------------------------+
|               CivicAI Frontend (React 19 + Vite 8)                |
|  Tailwind CSS v4 • HashRouter • Leaflet Maps • Recharts • Axios   |
|  URL: http://localhost:5173                                       |
+---------------------------------+---------------------------------+
                                  | REST JSON + JWT Bearer (HTTP)
                                  v
+-------------------------------------------------------------------+
|              CivicAI Backend (FastAPI + Uvicorn)                  |
|  79 OpenAPI Paths (90 Operations) • RBAC • Service Layer          |
|  URL: http://127.0.0.1:8000  |  Swagger: /docs                    |
+--------+--------------------+----------------------+--------------+
         |                    |                      |
         v                    v                      v
+----------------+   +--------------------+   +---------------------+
| PostgreSQL 18  |   | Local AI Models    |   | Spatial Analytics   |
| SQLAlchemy 2.x |   | XLM-RoBERTa (1.06G)|   | scikit-learn DBSCAN |
| 12 Tables      |   | E5 v2.1    (1.06G)|   | Haversine Metric    |
| 4 Migrations   |   | (Lazy CPU/GPU)     |   | OSM Nominatim Proxy |
+----------------+   +--------------------+   +---------------------+
```

---

## Technology Stack

| Layer | Technologies Used |
|---|---|
| **Frontend** | React `19.3.1`, TypeScript (`~7.0.2`), Vite `8.4.3`, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7 (`HashRouter`), Axios `1.22`, Leaflet `1.9.4`, Recharts `3.11.3`, Lucide React, Framer Motion, GSAP |
| **UI Theme** | Warm Porcelain (`#F7F6F0`), Secondary Sage (`#DFEAE0`), Deep Forest Green (`#123B32`), Fresh Emerald (`#16866A`), Electric Lime (`#C9E76A`) |
| **Backend API** | Python `3.12.10` (`3.11+`), FastAPI, Uvicorn, Pydantic v2 + `pydantic-settings`, PyJWT (`HS256`), `pwdlib[argon2]`, Pillow |
| **Database** | PostgreSQL `18`, SQLAlchemy `2.x`, Alembic, `psycopg[binary]` |
| **AI & ML** | PyTorch `2.16.0+cpu`, Hugging Face `transformers` `5.27.1`, `safetensors` `0.8.0`, `scikit-learn` `1.10.0`, NumPy, SciPy |
| **Testing & Lint** | `pytest`, FastAPI `TestClient` + `httpx`, `oxlint`, `tsc -b` |

---

## AI & Spatial Analytics Components + Verified Metrics

### 1. XLM-RoBERTa Multilingual Classifier (`xlm-roberta-base-scms`)
- **Base Model:** `FacebookAI/xlm-roberta-base` | **Selected Run:** `exp03_lr3e5_wd001_s42_s1024`
- **8 Supported Categories:** `Roads`, `Garbage`, `Water`, `Sewerage`, `Streetlights`, `Electricity`, `Public Safety`, `Other`
- **Runtime Threshold:** `AI_TEXT_CONFIDENCE_THRESHOLD=0.60` (configurable; raw softmax scores)
- **Verified Untouched Test Metrics** (`final_test_evaluation.json`):
  - **Test Macro-F1:** `0.90834` (95% CI: `[0.87944, 0.93399]`) | **Baseline Delta:** `+0.09592`
  - **Test Accuracy:** `0.90848` (95% CI: `[0.87946, 0.93309]`)
  - **By Language:** English `0.94191` F1 (`108` samples) | Urdu `0.87757` F1 (`109` samples) | Roman Urdu `0.89021` F1 (`108` samples, `+0.18655` vs baseline) | Mixed `0.91865` F1 (`123` samples)
  - *Honest Dataset Disclosure:* Evaluated on a `3,000`-record synthetic + limited US 311 public dataset (`human_written=0`, external field evaluation not yet measured).

### 2. E5 v2.1 Semantic Duplicate Detector (`civic-dup-e5-qp_swapped-cosentloss-v2.1`)
- **Base Model:** `intfloat/multilingual-e5-base` | **Loss:** `CoSENTLoss` | **Prefix:** `e5_query_passage` (`symmetric_scoring=True`)
- **Runtime Threshold:** `0.51` primary cosine threshold (with optional `0.61` precision-oriented and `0.48` recall-oriented operating points)
- **Safety Guards:** Same-category filtering (`90`-day lookback), structured `incident_date` conflict suppression (`AI_DUPLICATE_DATE_CONFLICT_DAYS=0`), and strict **human review only** (no automatic merging)
- **Verified Untouched Test Metrics** (`test_metrics.json`, `n = 1,236` pairs):
  - **Macro-F1:** `0.9325` | **Binary F1:** `0.92098` | **Accuracy:** `0.93447`
  - **PR-AUC:** `0.96497` | **ROC-AUC:** `0.98145` | **Hard-Negative FPR:** `0.06167` (`37/600`)
  - **Confusion Matrix:** `TN=683`, `FP=37`, `FN=44`, `TP=472`
  - *Honest Dataset Disclosure:* Evaluated on untouched synthetic `pairs_test.csv` (`human_verified_count = 0`).

### 3. DBSCAN Geographic Hotspot Detection (`scikit-learn` Haversine)
- **Parameters:** `eps_km=0.5`, `min_samples=3`, Earth radius `6371.0088 km` (`HOTSPOT_MAX_POINTS=5000`, `60s` watermarked cache)
- **Active Unresolved Scope:** Excludes `resolved`, `closed`, and `rejected_by_officer` complaints on the backend before clustering; includes `submitted`, `under_review`, `assigned`, `in_progress`, and `reopened` complaints
- **Privacy Guarantee:** Strips all citizen PII (`full_name`, `email`, `phone`, `address_text`) from `/admin/analytics/hotspots`

---

## Database Architecture

CivicAI uses **12 normalized PostgreSQL tables** managed by **4 Alembic migrations** (`backend/alembic/versions/`):
- `departments`, `categories`, `users`, `complaints`
- `ai_analyses`, `complaint_assignments`, `complaint_history`, `duplicate_matches`
- `notifications`, `resolutions`, `complaint_images`, `feedback`

Full database creation, migration, seeding, and 3-database test safety documentation is in **[DATABASE_SETUP.md](./DATABASE_SETUP.md)**.

---

## Repository Structure

```text
CivicAI-GitHub/
├── README.md                     # Project overview, architecture & verified metrics
├── INSTALLATION_GUIDE.md         # Step-by-step Windows setup for collaborators
├── DATABASE_SETUP.md             # PostgreSQL 18 creation, Alembic migrations & seed guide
├── AI_MODELS_SETUP.md            # External AI checkpoint setup, sizes & fallback mode
├── .env.example                  # Unified reference template (safe placeholders only)
├── .gitignore                    # Excludes .env, venv, node_modules, weights, uploads, logs
├── docs/
│   └── screenshots/              # Verified UI screenshots
├── backend/                      # FastAPI + SQLAlchemy + Alembic + AI Providers + Pytest
│   ├── alembic/                  # 4 schema migrations (12 PostgreSQL tables)
│   ├── app/
│   │   ├── ai/                   # XLM-R & E5 providers + placeholder modules
│   │   ├── api/v1/               # 13 modular REST routers (79 paths / 90 ops)
│   │   ├── core/                 # Config, DB engine, JWT/Argon2 security, logging
│   │   ├── models/               # SQLAlchemy 2.x ORM models & enums
│   │   ├── schemas/              # Pydantic v2 request/response contracts
│   │   ├── scripts/              # Idempotent seed_data script
│   │   └── services/             # Business workflows, AI orchestration, DBSCAN hotspots
│   ├── dataset_design/           # Category schema & annotation design docs
│   ├── docs/                     # API endpoint reference, OpenAPI spec & audit docs
│   ├── tests/                    # Automated Pytest suite (3-DB safety enforced)
│   ├── uploads/.gitkeep          # Preserves upload root cleanly
│   ├── alembic.ini
│   ├── pytest.ini
│   ├── requirements.txt
│   └── requirements-ai.txt
└── frontend/                     # React 19 + TypeScript + Vite 8 + Tailwind v4 SPA
    ├── docs/                     # Remaining issue notes
    ├── public/                   # Static icons
    └── src/
        ├── assets/               # UI images and background demo videos
        ├── components/           # Reusable UI, AI cards, charts, CivicMap, portals
        ├── context/              # AuthContext session management
        ├── data/                 # Preview mode datasets
        ├── hooks/                # Custom auth & toast hooks
        ├── pages/                # Public, Auth, Citizen, Officer, Admin & Preview pages
        ├── routes/               # ProtectedRoute RBAC & HashRouter definitions
        ├── services/api/         # Typed Axios services
        ├── styles/               # Warm Porcelain + Forest Green theme & CSS
        ├── types/                # TypeScript API & domain contracts
        └── utils/                # Formatters, officer workload helpers & env helpers
```

---

## Screenshots

### Admin DBSCAN Geographic Hotspot Analytics (Cluster Selection & Marker Popup)
![Admin DBSCAN Cluster Map and Complaint List](./docs/screenshots/dbscan_hotspot_analytics.png)

### DBSCAN Noise / Outlier Inspection
![DBSCAN Noise Inspection](./docs/screenshots/dbscan_noise_inspection.png)

---

## Quick Start (Windows)

See **[INSTALLATION_GUIDE.md](./INSTALLATION_GUIDE.md)** for full details. Summary commands:

```powershell
# 1. Backend Setup & Run (Terminal 1)
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install --index-url https://download.pytorch.org/whl/cpu torch==2.16.0
pip install -r requirements-ai.txt
Copy-Item .env.example .env       # Configure PostgreSQL password & AI checkpoint paths
alembic upgrade head              # Requires PostgreSQL DB `complaint_db`
python -m app.scripts.seed_data
.\venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend Setup & Run (Terminal 2)
cd frontend
npm.cmd install
Copy-Item .env.example .env       # Set VITE_API_BASE_URL=http://localhost:8000/api/v1
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

- **Frontend App:** `http://localhost:5173/`
- **Backend Swagger Docs:** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/api/v1/health`

---

## Testing & Quality Checks

- **Backend (`pytest`):** Runs exclusively against an isolated disposable PostgreSQL database (`complaint_auto_test_db`), never touching `complaint_db` or `complaint_test_db`.
  ```powershell
  cd backend
  .\venv\Scripts\pytest.exe -k "not live_xlmr and not live_e5"
  ```
- **Frontend (`oxlint` + TypeScript + Vite production build):**
  ```powershell
  cd frontend
  npm.cmd run lint
  npm.cmd run build
  ```

---

## Academic & Team Disclosure

- **Project Type:** University Final Year Project (FYP) — CivicAI / Smart Citizen Complaint Management System (SCMS).
- **Team & Academic Metadata:** Private university FYP submission; collaborator access managed via private GitHub repository permissions.
- **License & Data Notice:** Intended strictly for academic demonstration and collaborative development. No private citizen records, personal credentials, or trained multi-gigabyte model binaries are bundled in this repository.

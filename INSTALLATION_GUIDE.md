# CivicAI Windows Installation & Startup Guide

Follow this exact guide to install, configure, and run both the **CivicAI Backend (FastAPI + PostgreSQL + AI)** and **CivicAI Frontend (React + Vite)** on a fresh Windows 10/11 laptop.

---

## 1. Software Prerequisites (Windows)

Install the following before cloning:

1. **Git for Windows** — https://git-scm.com/download/win
2. **Python 3.11 or 3.12 (64-bit, standard CPython from python.org)** — https://www.python.org/downloads/
   - Tested on **Python `3.12.10`**. Check *"Add Python to PATH"* during installation.
3. **Node.js (LTS recommended)** & **npm** — https://nodejs.org/
   - Tested on **Node `v26.15.1` / `npm 11.21.3`**.
4. **PostgreSQL 16–18 (with pgAdmin 4)** — https://www.postgresql.org/download/windows/
   - Tested on **PostgreSQL `18`**. Remember the `postgres` superuser password you choose during setup.
5. *(Optional for real AI inference)* **~2.2 GB free disk space** + CPU RAM (`8 GB+` recommended, `16 GB` ideal) for the XLM-RoBERTa and E5 v2.1 checkpoints (see [AI_MODELS_SETUP.md](./AI_MODELS_SETUP.md)).

---

## 2. Accept Invitation & Clone the Repository

Once invited as a collaborator on the private GitHub repository:

```powershell
git clone https://github.com/<OWNER>/<REPO_NAME>.git
cd <REPO_NAME>
```

---

## 3. Backend Setup (FastAPI + Python Dependencies)

Open **PowerShell Terminal 1** inside `backend\`:

### Step 3.1 — Create & Activate Virtual Environment

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
```

> If PowerShell blocks script activation (`PSSecurityException`), run once in PowerShell:
> ```powershell
> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
> ```

### Step 3.2 — Install Core & AI Python Dependencies

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

To enable **DBSCAN Hotspot Clustering** and **real XLM-RoBERTa / E5 AI inference**, also install the CPU-only ML stack from `requirements-ai.txt`:

```powershell
pip install --index-url https://download.pytorch.org/whl/cpu torch==2.16.0
pip install -r requirements-ai.txt
```

*(Note: Installing `requirements-ai.txt` is required for `scikit-learn` if you intend to use the Admin DBSCAN Hotspot Analytics endpoint `/api/v1/admin/analytics/hotspots`.)*

### Step 3.3 — Configure `backend\.env`

```powershell
Copy-Item .env.example .env
```

Open `backend\.env` in Notepad or VS Code and update:
- `DATABASE_URL` (replace `YOUR_POSTGRES_PASSWORD` with your PostgreSQL password)
- `TEST_DATABASE_URL` & `AUTOMATED_TEST_DATABASE_URL` (if running `pytest`)
- `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD` (choose your own initial Admin login)
- `AI_TEXT_MODE` / `AI_TEXT_MODEL_PATH` and `AI_DUPLICATE_MODE` / `AI_DUPLICATE_MODEL_PATH` (see [AI_MODELS_SETUP.md](./AI_MODELS_SETUP.md); leave `"placeholder"` if checkpoints are not yet downloaded)

---

## 4. Database Setup & Seeding

1. Create local PostgreSQL database `complaint_db` (plus `complaint_test_db` and `complaint_auto_test_db` if running automated tests) following **[DATABASE_SETUP.md](./DATABASE_SETUP.md)**.
2. Run Alembic migrations and seed departments, categories, and the initial Admin account:

```powershell
# Inside backend\ with venv activated:
alembic upgrade head
python -m app.scripts.seed_data
```

---

## 5. Frontend Setup (React 19 + Vite + TypeScript)

Open **PowerShell Terminal 2** inside `frontend\`:

```powershell
cd frontend
npm.cmd install
Copy-Item .env.example .env
```

Verify `frontend\.env` points to the local backend:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

*(Using `npm.cmd` avoids Windows PowerShell `npm.ps1` execution-policy blocks while producing identical behavior to `npm`.)*

---

## 6. Start the Complete Application (Two Terminals)

### Terminal 1 — Start Backend (`http://127.0.0.1:8000`)

```powershell
cd backend
.\venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

*(Add `--reload` during active development if preferred.)*

### Terminal 2 — Start Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

---

## 7. Access URLs & Initial Testing Flow

| Surface | URL | Notes |
|---|---|---|
| **Frontend App (Citizens)** | `http://localhost:5173/` | Register a Citizen account or log in |
| **Officer Login** | `http://localhost:5173/#/officer/login` | Accounts created by Admin inside dashboard |
| **Admin Login** | `http://localhost:5173/#/admin/login` | Uses `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD` |
| **Admin DBSCAN Hotspots** | `http://localhost:5173/#/admin/analytics` | Requires Admin sign-in |
| **FastAPI Swagger UI** | `http://127.0.0.1:8000/docs` | Interactive API documentation (`79` paths) |
| **API Health Check** | `http://127.0.0.1:8000/api/v1/health` | Confirms PostgreSQL `"connected"` |

### Recommended First-Run Verification Flow
1. Log in as Admin at `http://localhost:5173/#/admin/login`.
2. Open **Officer Management** (`#/admin/officers`) and create 1–2 Department Officers bound to departments (e.g., Public Works `PWD`, Solid Waste `SWM`).
3. Open a new Citizen session (or Incognito window) at `http://localhost:5173/#/register` and register a Citizen user.
4. Submit a complaint at `#/citizen/complaints/new` — verify live XLM-RoBERTa category suggestion, map coordinate pin, and `SCMS-YYYY-XXXXXXXX` confirmation.
5. Submit a second similar complaint to see E5 v2.1 duplicate candidate detection in **Admin → Duplicate Review** (`#/admin/duplicates`), then inspect spatial clusters on **Admin → Hotspot Analytics** (`#/admin/analytics`).

---

## 8. Running Tests & Frontend Checks

### Backend Automated Tests (`pytest`)
Requires `complaint_auto_test_db` created in PostgreSQL:

```powershell
cd backend
.\venv\Scripts\pytest.exe
```

> **Portability Note for Checkpoint Tests:**  
> `tests/test_ai_text_classification.py` and `tests/test_ai_duplicate_detection.py` contain live-checkpoint verification tests referencing `D:\New folder\Ai models\...`. If your local checkpoints live in a different folder, exclude live-checkpoint tests with:
> ```powershell
> .\venv\Scripts\pytest.exe -k "not live_xlmr and not live_e5"
> ```
> Or place the two checkpoints at `D:\New folder\Ai models\xlm_roberta_optimization_v2\final_selected_checkpoint` and `D:\New folder\Ai models\semantic_duplicate_training_v2_1\results_v2_1` to run the full test suite including SHA256 checkpoint integrity verification.

### Frontend Lint & Type-Check Build

```powershell
cd frontend
npm.cmd run lint
npm.cmd run build
```

---

## 9. Common Windows Errors & Solutions

| Error | Cause | Fix |
|---|---|---|
| `npm.ps1 cannot be loaded because running scripts is disabled` | PowerShell execution policy | Run `npm.cmd` instead of `npm`, or set `RemoteSigned` execution policy |
| `[WinError 10048] only one usage of each socket address ... 8000` | Backend already running on port 8000 | Stop the existing Python/uvicorn process or change `PORT` (and `VITE_API_BASE_URL`) |
| `psycopg.OperationalError: password authentication failed` | Wrong PostgreSQL password in `backend\.env` | Update `DATABASE_URL` with your actual `postgres` password |
| `psycopg.OperationalError: database "complaint_db" does not exist` | PostgreSQL database not created yet | Run `CREATE DATABASE complaint_db;` (see [DATABASE_SETUP.md](./DATABASE_SETUP.md)) |
| Frontend displays `"BACKEND_UNAVAILABLE"` | Backend not running or `frontend\.env` missing | Start uvicorn on port `8000` and confirm `VITE_API_BASE_URL=http://localhost:8000/api/v1` |
| CORS error in browser console | Frontend URL not in `ALLOWED_ORIGINS` | Ensure `ALLOWED_ORIGINS` in `backend\.env` includes `http://localhost:5173` |
| First complaint submission times out or takes 30s | First-time CPU loading of `1.06 GB` XLM-R + `1.06 GB` E5 weights | Wait ~30–60s on first call; subsequent requests use cached in-memory models |
| `503 Service Unavailable` on `/admin/analytics/hotspots` | `scikit-learn` not installed in `venv` | Run `pip install -r requirements-ai.txt` inside `backend\venv` |
| Nominatim location search returns no results offline | `/locations/search` proxies OpenStreetMap Nominatim | Check internet access or drag/click directly on the Leaflet map to set coordinates |

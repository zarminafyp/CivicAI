# CivicAI Database Setup Guide (PostgreSQL 18+)

This project uses **PostgreSQL** (`SQLAlchemy 2.x` + `psycopg` + `Alembic` migrations). Local developer databases are **never** uploaded to GitHub, so each contributor creates and migrates a fresh database on their own laptop.

---

## 1. Required Databases

Create up to three local PostgreSQL databases using **pgAdmin 4** or **psql**:

| Database Name | Purpose | Required? |
|---|---|---|
| `complaint_db` | Main local development database used by `DATABASE_URL` | **Yes** |
| `complaint_test_db` | Secondary manual/interactive test database (`TEST_DATABASE_URL`) | Recommended |
| `complaint_auto_test_db` | Isolated disposable schema wiped & migrated before every `pytest` run | Only to run `pytest` |

> **Built-in Database Protection (`tests/conftest.py`):**  
> Automated tests strictly refuse to run against `complaint_db`, `complaint_test_db`, `complaint_demo_db`, or `postgres`. Pytest only resets and runs destructive tests against `complaint_auto_test_db`.

### Create Databases via SQL (`psql` or pgAdmin Query Tool)

```sql
CREATE DATABASE complaint_db;
CREATE DATABASE complaint_test_db;
CREATE DATABASE complaint_auto_test_db;
```

Or from PowerShell (if `C:\Program Files\PostgreSQL\18\bin` is in `PATH`):

```powershell
psql -U postgres -c "CREATE DATABASE complaint_db;"
psql -U postgres -c "CREATE DATABASE complaint_test_db;"
psql -U postgres -c "CREATE DATABASE complaint_auto_test_db;"
```

---

## 2. Configure Your `backend/.env`

Inside `backend/`, copy `backend/.env.example` to `backend/.env` and replace `YOUR_POSTGRES_PASSWORD` with the password you set when installing PostgreSQL:

```env
DATABASE_URL="postgresql+psycopg://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/complaint_db"
TEST_DATABASE_URL="postgresql+psycopg://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/complaint_test_db"
AUTOMATED_TEST_DATABASE_URL="postgresql+psycopg://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/complaint_auto_test_db"

SEED_ADMIN_FULL_NAME="System Administrator"
SEED_ADMIN_EMAIL="admin@smartcomplaints.org"
SEED_ADMIN_PASSWORD="ChooseYourOwnStrongPassword123!"
SEED_ADMIN_PHONE="+92-300-0000000"
```

> **Important Note on `alembic.ini`:**  
> `backend/alembic/env.py` automatically overrides `alembic.ini`'s default URL with `settings.DATABASE_URL` loaded from `backend/.env`. You do **not** need to edit `alembic.ini`.

---

## 3. Run Database Migrations (`alembic upgrade head`)

From `backend/` with the Python virtual environment activated:

```powershell
cd backend
.\venv\Scripts\Activate.ps1
alembic upgrade head
```

This applies the **4 Alembic migrations** in `backend/alembic/versions/`:
1. `fa36ff2dfff9_initial_schema_12_tables.py` — creates the 12 core tables
2. `f8a568d5bc72_add_unique_feedback_per_resolution.py` — unique citizen feedback per resolution constraint
3. `91ab1bebf2ba_add_complaint_incident_date.py` — optional structured `incident_date` column on `complaints`
4. `29a0cf8d3f94_add_notification_event_key_idempotency.py` — `event_key` notification idempotency support

### All 12 PostgreSQL Tables Created

| Table | Role |
|---|---|
| `departments` | Municipal departments (`PWD`, `SWM`, `WSD`, `SAN`, `STL`, `ELC`, `PSF`, `GEN`) |
| `categories` | 8 configurable complaint categories mapped to default departments & SLAs |
| `users` | Citizens, Department Officers, and Admins (Argon2 password hashes + role) |
| `complaints` | Core civic grievance records (`SCMS-YYYY-XXXXXXXX`, GPS coords, SLA `due_at`, `incident_date`, statuses) |
| `ai_analyses` | Versioned AI inference outputs (XLM-R predictions, confidence scores, status) |
| `complaint_assignments` | Department & officer assignment records with workload enforcement (`< 20` active) |
| `complaint_history` | Immutable audit log of status changes, rejections, reopenings, and priority overrides |
| `duplicate_matches` | E5 semantic similarity candidate pairs & human review decisions (`flagged`, `confirmed_duplicate`, `dismissed`) |
| `notifications` | In-app notifications for citizens, officers, and admins with event idempotency |
| `resolutions` | Formal officer resolution records before closure |
| `complaint_images` | Citizen evidence & officer before/after resolution image paths/metadata |
| `feedback` | Post-resolution citizen 1–5 star ratings and comments |

---

## 4. Seed Initial Reference Data

Run the idempotent seeding script once after migrating:

```powershell
python -m app.scripts.seed_data
```

This creates (if missing):
- **8 Municipal Departments:** `PWD`, `SWM`, `WSD`, `SAN`, `STL`, `ELC`, `PSF`, `GEN`
- **8 Complaint Categories:** `Roads` (`72h` SLA), `Garbage` (`24h`), `Water` (`36h`), `Sewerage` (`36h`), `Streetlights` (`48h`), `Electricity` (`24h`), `Public Safety` (`12h`), `Other` (`72h`)
- **1 Initial Admin User:** configured from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `backend/.env`

Officers and additional citizens are **not** hardcoded by `seed_data`:
- **Citizens** register directly via `http://localhost:5173/#/register` (`POST /api/v1/auth/register`).
- **Department Officers** are provisioned by the Admin after logging in at `http://localhost:5173/#/admin/officers` (`POST /api/v1/admin/officers`).

---

## 5. Verify Database Connectivity

Start the backend server and visit `http://127.0.0.1:8000/api/v1/health`:

```json
{
  "status": "ok",
  "database": "connected"
}
```

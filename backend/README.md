# AI-Powered Citizen Complaint Management System — Backend

FastAPI + PostgreSQL backend for our university Final Year Project (FYP), designed with modular services, role-based access control, and clean integration interfaces for AI models (XLM-RoBERTa, Sentence Transformers, DBSCAN, YOLO, and XGBoost).

---

## Tech Stack

- **Python** (3.11+ recommended; standard Windows CPython 3.12 recommended for ML libraries)
- **FastAPI** & **Uvicorn**
- **PostgreSQL** + **SQLAlchemy 2.x** + **Alembic**
- **Pydantic v2** & **pydantic-settings**
- **Pytest** & **HTTPX**

---

## Project Setup (Windows PowerShell)

### 1. Create and Activate a Virtual Environment

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

### 2. Install Dependencies

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` (already created for local development) and update `DATABASE_URL` and `SECRET_KEY` as needed:

```powershell
Copy-Item .env.example .env
```

### 4. PostgreSQL Setup (Required from Phase 2 onward)

Create two local PostgreSQL databases (development and isolated test database):

```sql
CREATE DATABASE complaint_db;
CREATE DATABASE complaint_test_db;
```

Update `DATABASE_URL`, `TEST_DATABASE_URL`, and `SEED_ADMIN_*` in `.env`, then run database migrations with Alembic:

```powershell
alembic upgrade head
```

Seed initial departments, the 8 configurable complaint categories, and the initial admin user:

```powershell
python -m app.scripts.seed_data
```

### 5. Run the Backend Server

```powershell
uvicorn app.main:app --reload
```

- API Root: `http://127.0.0.1:8000/`
- Health Check: `http://127.0.0.1:8000/api/v1/health`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

### 6. Run Tests

```powershell
pytest
```

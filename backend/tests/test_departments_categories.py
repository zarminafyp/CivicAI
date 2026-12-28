"""Phase 4 tests for Department and Configurable Category management."""

from collections.abc import Generator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.models import Category, Complaint, Department, User
from app.models.enums import ComplaintStatus
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def dept_cat_engine() -> Generator[Engine, None, None]:
    """Provide a PostgreSQL engine on the disposable automated test DB with migrations at head."""
    disposable_url = get_disposable_test_db_url()
    engine = create_engine(disposable_url, pool_pre_ping=True, future=True)
    verify_disposable_db_connection(engine)
    command.upgrade(build_disposable_alembic_config(), "head")
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(dept_cat_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with initial departments, categories, and admin."""
    connection = dept_cat_engine.connect()
    transaction = connection.begin()
    testing_session_local = sessionmaker(
        bind=connection,
        autoflush=False,
        autocommit=False,
        join_transaction_mode="create_savepoint",
        class_=Session,
    )
    session = testing_session_local()
    seed_all(session)
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def api_client(db_session: Session) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated, rolled-back DB session."""

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _login_admin(client: TestClient) -> str:
    """Log in with the seeded Admin account and return its JWT."""
    res = client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.SEED_ADMIN_EMAIL,
            "password": settings.SEED_ADMIN_PASSWORD,
        },
    )
    assert res.status_code == 200
    return res.json()["access_token"]


def _create_citizen_token(client: TestClient, email: str = "citizen.p4@example.com") -> tuple[dict, str]:
    """Register and log in a Citizen account."""
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen Phase4",
            "email": email,
            "password": "StrongPassword123!",
        },
    )
    assert reg_res.status_code == 201
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert login_res.status_code == 200
    return login_res.json()["user"], login_res.json()["access_token"]


def _create_officer_token(
    client: TestClient,
    admin_token: str,
    department_id: int,
    email: str = "officer.p4@example.com",
) -> str:
    """Create an Officer via Admin API and log in."""
    create_res = client.post(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "full_name": "Officer Phase4",
            "email": email,
            "password": "OfficerPassword123!",
            "role": "officer",
            "department_id": department_id,
        },
    )
    assert create_res.status_code == 201
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "OfficerPassword123!"},
    )
    assert login_res.status_code == 200
    return login_res.json()["access_token"]


# ---------------------------------------------------------------------------
# Department Tests
# ---------------------------------------------------------------------------


def test_admin_department_crud_search_and_pagination(api_client: TestClient) -> None:
    """Admin can create, list/search/paginate, retrieve by ID, update, and toggle status."""
    admin_headers = {"Authorization": f"Bearer {_login_admin(api_client)}"}

    # Create
    create_res = api_client.post(
        "/api/v1/admin/departments",
        headers=admin_headers,
        json={
            "name": "Parks and Horticulture Authority",
            "code": "pha",
            "description": "Manages public parks and green belts.",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["code"] == "PHA"
    assert created["is_active"] is True
    dept_id = created["id"]

    # Retrieve by ID
    get_res = api_client.get(f"/api/v1/admin/departments/{dept_id}", headers=admin_headers)
    assert get_res.status_code == 200
    assert get_res.json()["name"] == "Parks and Horticulture Authority"

    # Search & pagination (8 seeded + 1 created = 9 total)
    page_res = api_client.get(
        "/api/v1/admin/departments?skip=0&limit=5", headers=admin_headers
    )
    assert page_res.status_code == 200
    assert page_res.json()["total"] == 9
    assert len(page_res.json()["items"]) == 5

    search_res = api_client.get(
        "/api/v1/admin/departments?search=PHA", headers=admin_headers
    )
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["code"] == "PHA"

    # Update
    patch_res = api_client.patch(
        f"/api/v1/admin/departments/{dept_id}",
        headers=admin_headers,
        json={"description": "Updated parks and horticulture mandate."},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["description"] == "Updated parks and horticulture mandate."

    # Deactivate & invalid redundant deactivation check
    deact_res = api_client.patch(
        f"/api/v1/admin/departments/{dept_id}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact_res.status_code == 200
    assert deact_res.json()["is_active"] is False

    redundant_res = api_client.patch(
        f"/api/v1/admin/departments/{dept_id}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert redundant_res.status_code == 400

    # Filter by is_active=false
    inactive_res = api_client.get(
        "/api/v1/admin/departments?is_active=false", headers=admin_headers
    )
    assert inactive_res.status_code == 200
    assert inactive_res.json()["total"] == 1

    # Reactivate
    react_res = api_client.patch(
        f"/api/v1/admin/departments/{dept_id}/status",
        headers=admin_headers,
        json={"is_active": True},
    )
    assert react_res.status_code == 200
    assert react_res.json()["is_active"] is True


def test_department_duplicate_code_and_not_found(api_client: TestClient) -> None:
    """Duplicate department codes return 409 and invalid department IDs return 404."""
    admin_headers = {"Authorization": f"Bearer {_login_admin(api_client)}"}

    dup_res = api_client.post(
        "/api/v1/admin/departments",
        headers=admin_headers,
        json={"name": "Another Water Dept", "code": "wsd"},
    )
    assert dup_res.status_code == 409
    assert dup_res.json()["error"]["code"] == "CONFLICT"

    not_found = api_client.get("/api/v1/admin/departments/999999", headers=admin_headers)
    assert not_found.status_code == 404
    assert not_found.json()["error"]["code"] == "NOT_FOUND"


def test_department_rbac_and_authentication_enforcement(
    api_client: TestClient, db_session: Session
) -> None:
    """Citizens and Officers can read active departments but cannot manage admin routes."""
    admin_token = _login_admin(api_client)
    _citizen, citizen_token = _create_citizen_token(api_client)
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    assert wsd is not None
    officer_token = _create_officer_token(api_client, admin_token, wsd.id)

    # Unauthenticated rejected
    assert api_client.get("/api/v1/departments").status_code == 401
    assert api_client.get("/api/v1/admin/departments").status_code == 401
    assert (
        api_client.post(
            "/api/v1/admin/departments", json={"name": "Test", "code": "TST"}
        ).status_code
        == 401
    )

    # Citizen & Officer allowed on active read endpoint
    for token in (citizen_token, officer_token):
        headers = {"Authorization": f"Bearer {token}"}
        assert api_client.get("/api/v1/departments", headers=headers).status_code == 200
        assert api_client.get("/api/v1/admin/departments", headers=headers).status_code == 403
        assert (
            api_client.post(
                "/api/v1/admin/departments",
                headers=headers,
                json={"name": "Blocked Dept", "code": "BLK"},
            ).status_code
            == 403
        )
        assert (
            api_client.patch(
                f"/api/v1/admin/departments/{wsd.id}",
                headers=headers,
                json={"name": "Hacked"},
            ).status_code
            == 403
        )


# ---------------------------------------------------------------------------
# Category Tests
# ---------------------------------------------------------------------------


def test_admin_category_crud_search_filter_and_pagination(
    api_client: TestClient, db_session: Session
) -> None:
    """Admin can create, retrieve, filter, search, paginate, update, and toggle categories."""
    admin_headers = {"Authorization": f"Bearer {_login_admin(api_client)}"}
    swm = db_session.scalar(select(Department).where(Department.code == "SWM"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    assert swm is not None and pwd is not None

    # Create
    create_res = api_client.post(
        "/api/v1/admin/categories",
        headers=admin_headers,
        json={
            "name": "Illegal Dumping",
            "description": "Large-scale construction debris dumping.",
            "default_department_id": swm.id,
            "default_sla_hours": 48,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["slug"] == "illegal-dumping"
    assert created["default_department"]["code"] == "SWM"
    cat_id = created["id"]

    # Retrieve by ID
    get_res = api_client.get(f"/api/v1/admin/categories/{cat_id}", headers=admin_headers)
    assert get_res.status_code == 200
    assert get_res.json()["name"] == "Illegal Dumping"

    # Search, department filter & pagination
    search_res = api_client.get(
        "/api/v1/admin/categories?search=Dumping", headers=admin_headers
    )
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1

    dept_filter = api_client.get(
        f"/api/v1/admin/categories?department_id={swm.id}", headers=admin_headers
    )
    assert dept_filter.status_code == 200
    assert dept_filter.json()["total"] == 2  # Garbage + Illegal Dumping

    page_res = api_client.get(
        "/api/v1/admin/categories?skip=0&limit=4", headers=admin_headers
    )
    assert page_res.status_code == 200
    assert page_res.json()["total"] == 9
    assert len(page_res.json()["items"]) == 4

    # Update department & SLA
    patch_res = api_client.patch(
        f"/api/v1/admin/categories/{cat_id}",
        headers=admin_headers,
        json={"default_department_id": pwd.id, "default_sla_hours": 36},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["default_department"]["code"] == "PWD"
    assert patch_res.json()["default_sla_hours"] == 36

    # Deactivate & reactivate
    deact_res = api_client.patch(
        f"/api/v1/admin/categories/{cat_id}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact_res.status_code == 200
    assert deact_res.json()["is_active"] is False

    react_res = api_client.patch(
        f"/api/v1/admin/categories/{cat_id}/status",
        headers=admin_headers,
        json={"is_active": True},
    )
    assert react_res.status_code == 200
    assert react_res.json()["is_active"] is True


def test_category_duplicate_and_invalid_department_rejected(
    api_client: TestClient, db_session: Session
) -> None:
    """Duplicate category names return 409 and invalid department IDs return 404."""
    admin_headers = {"Authorization": f"Bearer {_login_admin(api_client)}"}
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    assert pwd is not None

    # Duplicate seeded category name (case-insensitive)
    dup_res = api_client.post(
        "/api/v1/admin/categories",
        headers=admin_headers,
        json={"name": "roads", "default_department_id": pwd.id},
    )
    assert dup_res.status_code == 409

    # Nonexistent department
    bad_dept = api_client.post(
        "/api/v1/admin/categories",
        headers=admin_headers,
        json={"name": "Tree Hazards", "default_department_id": 999999},
    )
    assert bad_dept.status_code == 404


def test_category_rbac_and_authentication_enforcement(
    api_client: TestClient, db_session: Session
) -> None:
    """Citizens and Officers can read active categories but cannot manage admin routes."""
    admin_token = _login_admin(api_client)
    _citizen, citizen_token = _create_citizen_token(api_client, email="cit.cat@example.com")
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd is not None and water_cat is not None
    officer_token = _create_officer_token(
        api_client, admin_token, wsd.id, email="off.cat@example.com"
    )

    assert api_client.get("/api/v1/categories").status_code == 401
    assert api_client.get("/api/v1/admin/categories").status_code == 401

    for token in (citizen_token, officer_token):
        headers = {"Authorization": f"Bearer {token}"}
        res = api_client.get(f"/api/v1/categories?department_id={wsd.id}", headers=headers)
        assert res.status_code == 200
        assert res.json()["total"] == 1
        assert res.json()["items"][0]["default_department"]["code"] == "WSD"

        assert api_client.get("/api/v1/admin/categories", headers=headers).status_code == 403
        assert (
            api_client.post(
                "/api/v1/admin/categories",
                headers=headers,
                json={"name": "Blocked Cat", "default_department_id": wsd.id},
            ).status_code
            == 403
        )
        assert (
            api_client.patch(
                f"/api/v1/admin/categories/{water_cat.id}",
                headers=headers,
                json={"description": "Hacked"},
            ).status_code
            == 403
        )


# ---------------------------------------------------------------------------
# Data Integrity & Seed Preservation Tests
# ---------------------------------------------------------------------------


def test_deactivation_excludes_from_active_lists_and_preserves_complaints(
    api_client: TestClient, db_session: Session
) -> None:
    """Deactivating a department/category hides it from active lists without harming complaints."""
    admin_headers = {"Authorization": f"Bearer {_login_admin(api_client)}"}
    citizen, citizen_token = _create_citizen_token(api_client, email="integrity.cit@example.com")
    citizen_headers = {"Authorization": f"Bearer {citizen_token}"}

    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None

    # Create a historical complaint referencing the Water category & WSD department
    complaint = Complaint(
        tracking_id="CMP-2026-88888",
        citizen_id=citizen["id"],
        category_id=water_cat.id,
        department_id=water_cat.default_department_id,
        title="Existing water complaint",
        description="Pipe leak before category deactivation.",
        latitude=33.6844,
        longitude=73.0479,
        status=ComplaintStatus.SUBMITTED,
    )
    db_session.add(complaint)
    db_session.flush()

    # Deactivate Water category and WSD department
    assert (
        api_client.patch(
            f"/api/v1/admin/categories/{water_cat.id}/status",
            headers=admin_headers,
            json={"is_active": False},
        ).status_code
        == 200
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/departments/{water_cat.default_department_id}/status",
            headers=admin_headers,
            json={"is_active": False},
        ).status_code
        == 200
    )

    # Active listings exclude them (7 active remaining out of 8)
    active_cats = api_client.get("/api/v1/categories", headers=citizen_headers).json()
    assert active_cats["total"] == 7
    assert all(item["id"] != water_cat.id for item in active_cats["items"])

    active_depts = api_client.get("/api/v1/departments", headers=citizen_headers).json()
    assert active_depts["total"] == 7
    assert all(
        item["id"] != water_cat.default_department_id for item in active_depts["items"]
    )

    # Existing complaint record remains completely intact
    persisted = db_session.scalar(
        select(Complaint).where(Complaint.tracking_id == "CMP-2026-88888")
    )
    assert persisted is not None
    assert persisted.category_id == water_cat.id
    assert persisted.department_id == water_cat.default_department_id

    # Seed preservation & idempotency check
    reseed = seed_all(db_session)
    assert reseed.departments_created == 0
    assert reseed.categories_created == 0
    assert reseed.admin_created == 0

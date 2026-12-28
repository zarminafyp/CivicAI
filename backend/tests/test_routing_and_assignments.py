"""Phase 7 tests for automatic department routing, admin reassignment, and department visibility."""

from collections.abc import Generator
from pathlib import Path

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
from app.models import (
    Category,
    Complaint,
    ComplaintAssignment,
    ComplaintHistory,
    Department,
)
from app.models.enums import ComplaintActionType, ComplaintStatus
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def routing_test_engine() -> Generator[Engine, None, None]:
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
def db_session(routing_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = routing_test_engine.connect()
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
def api_client(
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated, rolled-back DB session."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _login_admin(client: TestClient) -> str:
    """Log in as seeded Admin and return JWT token."""
    res = client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.SEED_ADMIN_EMAIL,
            "password": settings.SEED_ADMIN_PASSWORD,
        },
    )
    assert res.status_code == 200
    return res.json()["access_token"]


def _register_and_login_citizen(
    client: TestClient, email: str = "citizen.p7@example.com"
) -> tuple[dict, str]:
    """Register and authenticate a Citizen account."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen Phase7",
            "email": email,
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert login.status_code == 200
    return login.json()["user"], login.json()["access_token"]


def _create_officer_token(
    client: TestClient, admin_token: str, dept_id: int, email: str
) -> str:
    """Create an Officer assigned to dept_id via Admin API and log in."""
    res = client.post(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "full_name": "Officer Phase7",
            "email": email,
            "password": "OfficerPassword123!",
            "role": "officer",
            "department_id": dept_id,
        },
    )
    assert res.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "OfficerPassword123!"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def _submit_complaint(
    client: TestClient, citizen_token: str, category_id: int, title: str = "Burst water main"
) -> dict:
    """Submit a valid complaint as Citizen and assert 201."""
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {citizen_token}"},
        json={
            "title": title,
            "description": "Major civic issue requiring department routing.",
            "category_id": category_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "address_text": "Sector G-11, Islamabad",
        },
    )
    assert res.status_code == 201
    return res.json()


# ---------------------------------------------------------------------------
# Automatic Department Routing Tests
# ---------------------------------------------------------------------------


def test_automatic_routing_creates_assignment_and_history(
    api_client: TestClient, db_session: Session
) -> None:
    """Complaint routes automatically to category's default department with assignment & history."""
    _citizen, citizen_token = _register_and_login_citizen(api_client)
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None

    body = _submit_complaint(api_client, citizen_token, water_cat.id)
    assert body["department_id"] == water_cat.default_department_id
    assert body["department"]["code"] == "WSD"
    assert body["status"] == "submitted"

    assignments = db_session.scalars(
        select(ComplaintAssignment).where(ComplaintAssignment.complaint_id == body["id"])
    ).all()
    assert len(assignments) == 1
    assert assignments[0].department_id == water_cat.default_department_id
    assert assignments[0].officer_id is None
    assert assignments[0].is_current is True

    history = db_session.scalars(
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == body["id"])
        .order_by(ComplaintHistory.id)
    ).all()
    assert [h.action_type for h in history] == [
        ComplaintActionType.CREATED,
        ComplaintActionType.MAPPED_DEPARTMENT,
    ]
    assert history[1].new_value == "WSD"


def test_inactive_category_and_inactive_default_department_rejected(
    api_client: TestClient, db_session: Session
) -> None:
    """Reject complaint submission when category or its default department is inactive."""
    admin_token = _login_admin(api_client)
    _citizen, citizen_token = _register_and_login_citizen(
        api_client, email="inactive.route@example.com"
    )
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    cit_hdr = {"Authorization": f"Bearer {citizen_token}"}

    # 1. Deactivate Garbage category -> rejected (400)
    garbage_cat = db_session.scalar(select(Category).where(Category.slug == "garbage"))
    assert garbage_cat is not None
    assert (
        api_client.patch(
            f"/api/v1/admin/categories/{garbage_cat.id}/status",
            headers=admin_hdr,
            json={"is_active": False},
        ).status_code
        == 200
    )

    res_cat = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Garbage pile near park",
            "description": "Uncollected trash blocking the pedestrian walkway.",
            "category_id": garbage_cat.id,
            "latitude": 33.68,
            "longitude": 73.04,
        },
    )
    assert res_cat.status_code == 400

    # 2. Deactivate Water Supply Department while Water category stays active -> rejected (400)
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None
    assert (
        api_client.patch(
            f"/api/v1/admin/departments/{water_cat.default_department_id}/status",
            headers=admin_hdr,
            json={"is_active": False},
        ).status_code
        == 200
    )

    res_dept = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Water shortage on street",
            "description": "No water supply for the past two days.",
            "category_id": water_cat.id,
            "latitude": 33.68,
            "longitude": 73.04,
        },
    )
    assert res_dept.status_code == 400
    assert "inactive" in res_dept.json()["error"]["message"].lower()


def test_rollback_on_failed_assignment_leaves_no_partial_complaint(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If assignment recording fails mid-transaction, complaint creation rolls back cleanly."""
    _citizen, citizen_token = _register_and_login_citizen(
        api_client, email="rollback.p7@example.com"
    )
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None

    from app.services import routing_service

    def _boom(*_args, **_kwargs) -> None:
        raise RuntimeError("Simulated assignment failure")

    monkeypatch.setattr(routing_service, "record_initial_department_routing", _boom)

    with TestClient(app, raise_server_exceptions=False) as no_raise_client:
        res = no_raise_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {citizen_token}"},
            json={
                "title": "Rollback verification road issue",
                "description": "Should not leave partial DB rows if assignment fails.",
                "category_id": roads_cat.id,
                "latitude": 33.68,
                "longitude": 73.04,
            },
        )
    assert res.status_code == 500
    assert (
        db_session.scalar(
            select(Complaint).where(Complaint.title == "Rollback verification road issue")
        )
        is None
    )


# ---------------------------------------------------------------------------
# Admin Department Reassignment Tests
# ---------------------------------------------------------------------------


def test_admin_department_reassignment_preserves_history_and_prevents_duplicates(
    api_client: TestClient, db_session: Session
) -> None:
    """Admin can reassign department, preserving history and rejecting invalid/duplicate targets."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _citizen, citizen_token = _register_and_login_citizen(
        api_client, email="reassign.cit@example.com"
    )

    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    san_dept = db_session.scalar(select(Department).where(Department.code == "SAN"))
    stl_dept = db_session.scalar(select(Department).where(Department.code == "STL"))
    assert water_cat is not None and san_dept is not None and stl_dept is not None

    created = _submit_complaint(api_client, citizen_token, water_cat.id)
    complaint_id = created["id"]
    assert created["department"]["code"] == "WSD"

    # Reassign from WSD -> SAN
    reassign_res = api_client.patch(
        f"/api/v1/admin/complaints/{complaint_id}/department",
        headers=admin_hdr,
        json={
            "department_id": san_dept.id,
            "reason": "Inspection showed sewage pipe issue rather than clean water supply.",
        },
    )
    assert reassign_res.status_code == 200
    assert reassign_res.json()["department_id"] == san_dept.id
    assert reassign_res.json()["department"]["code"] == "SAN"

    # Assignment history endpoint shows 2 rows: current=SAN, previous=WSD (is_current=False)
    assign_res = api_client.get(
        f"/api/v1/admin/complaints/{complaint_id}/assignments", headers=admin_hdr
    )
    assert assign_res.status_code == 200
    rows = assign_res.json()
    assert len(rows) == 2
    assert rows[0]["department"]["code"] == "SAN"
    assert rows[0]["is_current"] is True
    assert rows[1]["department"]["code"] == "WSD"
    assert rows[1]["is_current"] is False

    # Audit history contains REASSIGNED with old_value=WSD and new_value=SAN
    history = db_session.scalars(
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == complaint_id)
        .order_by(ComplaintHistory.id)
    ).all()
    assert history[-1].action_type == ComplaintActionType.REASSIGNED
    assert history[-1].old_value == "WSD"
    assert history[-1].new_value == "SAN"

    # Duplicate reassignment to same department (SAN) is rejected (400)
    dup_res = api_client.patch(
        f"/api/v1/admin/complaints/{complaint_id}/department",
        headers=admin_hdr,
        json={"department_id": san_dept.id},
    )
    assert dup_res.status_code == 400

    # Nonexistent department (404) and nonexistent complaint (404)
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{complaint_id}/department",
            headers=admin_hdr,
            json={"department_id": 999999},
        ).status_code
        == 404
    )
    assert (
        api_client.patch(
            "/api/v1/admin/complaints/999999/department",
            headers=admin_hdr,
            json={"department_id": san_dept.id},
        ).status_code
        == 404
    )

    # Inactive target department rejected (400)
    assert (
        api_client.patch(
            f"/api/v1/admin/departments/{stl_dept.id}/status",
            headers=admin_hdr,
            json={"is_active": False},
        ).status_code
        == 200
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{complaint_id}/department",
            headers=admin_hdr,
            json={"department_id": stl_dept.id},
        ).status_code
        == 400
    )


# ---------------------------------------------------------------------------
# Role & Department-Level Visibility Tests
# ---------------------------------------------------------------------------


def test_department_visibility_and_rbac_restrictions(
    api_client: TestClient, db_session: Session
) -> None:
    """Officers only access their own department's complaints; Admins see all; Citizens cannot."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert wsd and pwd and water_cat and roads_cat

    wsd_officer_token = _create_officer_token(
        api_client, admin_token, wsd.id, email="wsd.off@example.com"
    )
    pwd_officer_token = _create_officer_token(
        api_client, admin_token, pwd.id, email="pwd.off@example.com"
    )
    _c1, c1_token = _register_and_login_citizen(api_client, email="vis.cit1@example.com")

    water_comp = _submit_complaint(
        api_client, c1_token, water_cat.id, title="Water pipe leak sector F"
    )
    road_comp = _submit_complaint(
        api_client, c1_token, roads_cat.id, title="Road pothole sector G"
    )

    # Citizens & Officers cannot call Admin complaint routes
    for non_admin_tok in (c1_token, wsd_officer_token):
        hdr = {"Authorization": f"Bearer {non_admin_tok}"}
        assert api_client.get("/api/v1/admin/complaints", headers=hdr).status_code == 403
        assert (
            api_client.patch(
                f"/api/v1/admin/complaints/{water_comp['id']}/department",
                headers=hdr,
                json={"department_id": pwd.id},
            ).status_code
            == 403
        )

    # Citizens cannot call Officer department endpoints
    assert (
        api_client.get(
            "/api/v1/complaints/department",
            headers={"Authorization": f"Bearer {c1_token}"},
        ).status_code
        == 403
    )

    # WSD Officer sees only Water complaint, blocked from Road complaint (403)
    wsd_hdr = {"Authorization": f"Bearer {wsd_officer_token}"}
    wsd_list = api_client.get("/api/v1/complaints/department", headers=wsd_hdr)
    assert wsd_list.status_code == 200
    assert wsd_list.json()["total"] == 1
    assert wsd_list.json()["items"][0]["id"] == water_comp["id"]

    assert (
        api_client.get(
            f"/api/v1/complaints/department/{water_comp['id']}", headers=wsd_hdr
        ).status_code
        == 200
    )
    assert (
        api_client.get(
            f"/api/v1/complaints/department/{road_comp['id']}", headers=wsd_hdr
        ).status_code
        == 403
    )

    # PWD Officer sees only Road complaint
    pwd_hdr = {"Authorization": f"Bearer {pwd_officer_token}"}
    pwd_list = api_client.get("/api/v1/complaints/department", headers=pwd_hdr)
    assert pwd_list.status_code == 200
    assert pwd_list.json()["total"] == 1
    assert pwd_list.json()["items"][0]["id"] == road_comp["id"]

    # Admin sees complaints across all departments and can filter by department_id
    admin_all = api_client.get("/api/v1/admin/complaints", headers=admin_hdr)
    assert admin_all.status_code == 200
    assert admin_all.json()["total"] == 2

    admin_wsd = api_client.get(
        f"/api/v1/admin/complaints?department_id={wsd.id}", headers=admin_hdr
    )
    assert admin_wsd.status_code == 200
    assert admin_wsd.json()["total"] == 1
    assert admin_wsd.json()["items"][0]["id"] == water_comp["id"]


def test_rejected_by_officer_governance_reopen_reassign_and_full_lifecycle(
    api_client: TestClient, db_session: Session
) -> None:
    """Admin can reopen rejected_by_officer with audit reason, review dept, assign new officer, and resolve."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    san = db_session.scalar(select(Department).where(Department.code == "SAN"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and san and water_cat

    wsd_off_token = _create_officer_token(api_client, admin_token, wsd.id, "gov.wsd@example.com")
    san_off_token = _create_officer_token(api_client, admin_token, san.id, "gov.san@example.com")
    wsd_off_hdr = {"Authorization": f"Bearer {wsd_off_token}"}
    san_off_hdr = {"Authorization": f"Bearer {san_off_token}"}

    wsd_me = api_client.get("/api/v1/auth/me", headers=wsd_off_hdr).json()
    san_me = api_client.get("/api/v1/auth/me", headers=san_off_hdr).json()

    _cit, cit_token = _register_and_login_citizen(api_client, "gov.cit@example.com")
    comp = _submit_complaint(api_client, cit_token, water_cat.id, title="Sewage overflow near main water valve")
    cid = comp["id"]

    # Assign initial officer -> officer rejects complaint
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/officer",
            headers=admin_hdr,
            json={"officer_id": wsd_me["id"], "reason": "Initial water dept dispatch"},
        ).status_code
        == 200
    )
    rej = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=wsd_off_hdr,
        json={
            "status": "rejected_by_officer",
            "remarks": "Field check shows municipal sewage line, not clean water.",
        },
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected_by_officer"

    # Direct department/officer edits remain blocked while rejected_by_officer
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/department",
            headers=admin_hdr,
            json={"department_id": san.id, "reason": "Bypass attempt"},
        ).status_code
        == 400
    )
    assert (
        api_client.post(
            f"/api/v1/admin/complaints/{cid}/department-review",
            headers=admin_hdr,
            json={"department_id": san.id, "reason": "Bypass review attempt"},
        ).status_code
        == 400
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/officer",
            headers=admin_hdr,
            json={"officer_id": wsd_me["id"]},
        ).status_code
        == 400
    )

    # Officer cannot reopen rejected complaint (403); Admin without remarks >= 5 chars fails (400)
    assert (
        api_client.patch(
            f"/api/v1/complaints/assigned/{cid}/status",
            headers=wsd_off_hdr,
            json={"status": "reopened", "remarks": "Officer trying reopen"},
        ).status_code
        == 403
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/status",
            headers=admin_hdr,
            json={"status": "reopened", "remarks": "ok"},
        ).status_code
        == 400
    )

    # Admin reopens rejected complaint with explicit governance remarks -> detaches rejecting officer
    reopen_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/status",
        headers=admin_hdr,
        json={
            "status": "reopened",
            "remarks": "Reopened by Admin after officer misrouting report.",
        },
    )
    assert reopen_res.status_code == 200, reopen_res.text
    reopen_body = reopen_res.json()
    assert reopen_body["status"] == "reopened"
    assert reopen_body["assigned_officer_id"] is None

    # Admin performs audited department review & correction WSD -> SAN
    review_res = api_client.post(
        f"/api/v1/admin/complaints/{cid}/department-review",
        headers=admin_hdr,
        json={
            "department_id": san.id,
            "reason": "Corrected from Water to Sanitation based on field inspection.",
        },
    )
    assert review_res.status_code == 200, review_res.text
    assert review_res.json()["department_id"] == san.id
    assert review_res.json()["status"] == "submitted"

    # Admin assigns eligible Sanitation officer -> complaint becomes ASSIGNED
    assign_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=admin_hdr,
        json={"officer_id": san_me["id"], "reason": "Assigned to Sanitation officer."},
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["status"] == "assigned"

    # Officer moves ASSIGNED -> IN_PROGRESS -> RESOLVED
    assert (
        api_client.patch(
            f"/api/v1/complaints/assigned/{cid}/status",
            headers=san_off_hdr,
            json={"status": "in_progress", "remarks": "Sanitation crew dispatched on site."},
        ).status_code
        == 200
    )
    res_submit = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=san_off_hdr,
        json={
            "resolution_notes": "Cleared blocked sewage line and sanitized area.",
            "action_taken": "Jetting crew cleared blockage and replaced broken seal.",
        },
    )
    assert res_submit.status_code in {200, 201}, res_submit.text
    detail_after = api_client.get(f"/api/v1/admin/complaints/{cid}", headers=admin_hdr)
    assert detail_after.status_code == 200
    assert detail_after.json()["status"] == "resolved"


def test_ai_department_review_confirmation_same_department(
    api_client: TestClient, db_session: Session
) -> None:
    """Admin can confirm the current AI-routed department with mandatory audit reason."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat

    _cit, cit_token = _register_and_login_citizen(api_client, "confirm.cit@example.com")
    comp = _submit_complaint(api_client, cit_token, water_cat.id, title="Broken neighborhood water supply")

    # Short reason rejected by Pydantic validation (422)
    bad = api_client.post(
        f"/api/v1/admin/complaints/{comp['id']}/department-review",
        headers=admin_hdr,
        json={"department_id": wsd.id, "reason": "ok"},
    )
    assert bad.status_code == 422

    # Valid confirmation preserves department and appends audited MAPPED_DEPARTMENT history
    ok = api_client.post(
        f"/api/v1/admin/complaints/{comp['id']}/department-review",
        headers=admin_hdr,
        json={
            "department_id": wsd.id,
            "reason": "Verified street water main leak matches Water Supply Department.",
        },
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["department_id"] == wsd.id

    history = db_session.scalars(
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == comp["id"])
        .order_by(ComplaintHistory.id.desc())
    ).all()
    assert history[0].action_type == ComplaintActionType.MAPPED_DEPARTMENT
    assert "Admin confirmed department" in (history[0].remarks or "")
    assert "Verified street water main leak" in (history[0].remarks or "")


def test_officer_capacity_limit_20_enforced_and_exposed(
    api_client: TestClient, db_session: Session
) -> None:
    """Backend exposes active_complaints_count and blocks assigning a 21st active complaint."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat

    off_token = _create_officer_token(api_client, admin_token, wsd.id, "cap.officer@example.com")
    off_me = api_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {off_token}"}).json()
    cit_user, cit_token = _register_and_login_citizen(api_client, "cap.cit@example.com")

    # Seed 20 active complaints assigned to officer
    first_active_id = None
    for idx in range(20):
        row = Complaint(
            tracking_id=f"CMP-CAP-{idx:03d}",
            citizen_id=cit_user["id"],
            category_id=water_cat.id,
            department_id=wsd.id,
            assigned_officer_id=off_me["id"],
            title=f"Workload complaint #{idx + 1}",
            description="Testing officer active capacity enforcement on server.",
            latitude=33.6844,
            longitude=73.0479,
            status=ComplaintStatus.ASSIGNED,
        )
        db_session.add(row)
        db_session.flush()
        if first_active_id is None:
            first_active_id = row.id

    # Verify Admin officer directory reports active_complaints_count == 20
    officers_res = api_client.get(
        f"/api/v1/admin/officers?search=cap.officer@example.com",
        headers=admin_hdr,
    )
    assert officers_res.status_code == 200
    assert officers_res.json()["items"][0]["active_complaints_count"] == 20

    # 21st active complaint must be rejected by server (400)
    extra_comp = _submit_complaint(api_client, cit_token, water_cat.id, title="21st active issue")
    blocked = api_client.patch(
        f"/api/v1/admin/complaints/{extra_comp['id']}/officer",
        headers=admin_hdr,
        json={"officer_id": off_me["id"], "reason": "Should exceed 20 cap"},
    )
    assert blocked.status_code == 400
    assert "maximum capacity" in blocked.json()["error"]["message"].lower()

    # Marking 1 existing complaint RESOLVED frees capacity to 19/20 -> assignment succeeds
    first_row = db_session.scalar(select(Complaint).where(Complaint.id == first_active_id))
    assert first_row is not None
    first_row.status = ComplaintStatus.RESOLVED
    db_session.flush()

    allowed = api_client.patch(
        f"/api/v1/admin/complaints/{extra_comp['id']}/officer",
        headers=admin_hdr,
        json={"officer_id": off_me["id"], "reason": "Capacity available now"},
    )
    assert allowed.status_code == 200
    assert allowed.json()["assigned_officer_id"] == off_me["id"]

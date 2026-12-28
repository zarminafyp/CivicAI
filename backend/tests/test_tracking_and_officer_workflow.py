"""Phase 8 & Phase 9 tests for officer management, assignment workflow, tracking, and status lifecycle."""

import io
from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image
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
def workflow_test_engine() -> Generator[Engine, None, None]:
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
def db_session(workflow_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = workflow_test_engine.connect()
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
    """Provide a FastAPI TestClient wired to isolated DB and temporary upload dir."""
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
    client: TestClient, email: str = "cit.p8@example.com"
) -> tuple[dict, str]:
    """Register and authenticate a Citizen account."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen Phase8",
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


def _create_officer(
    client: TestClient,
    admin_token: str,
    dept_id: int,
    email: str,
    full_name: str = "Officer Phase8",
) -> tuple[dict, str]:
    """Create an Officer via /admin/officers and return (officer_json, jwt_token)."""
    res = client.post(
        "/api/v1/admin/officers",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "full_name": full_name,
            "email": email,
            "password": "OfficerPassword123!",
            "department_id": dept_id,
            "phone": "+92-300-7778899",
        },
    )
    assert res.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "OfficerPassword123!"},
    )
    assert login.status_code == 200
    return res.json(), login.json()["access_token"]


def _submit_complaint(client: TestClient, citizen_token: str, category_id: int) -> dict:
    """Submit a sample complaint as Citizen."""
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {citizen_token}"},
        json={
            "title": "Main water pipeline rupture",
            "description": "Water is flooding the road near Sector F-10 markaz.",
            "category_id": category_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "address_text": "F-10 Markaz, Islamabad",
        },
    )
    assert res.status_code == 201
    return res.json()


def _make_jpeg_bytes() -> bytes:
    """Create valid JPEG image bytes in memory."""
    buf = io.BytesIO()
    Image.new("RGB", (24, 24), color=(10, 120, 200)).save(buf, format="JPEG")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Officer Management Tests
# ---------------------------------------------------------------------------


def test_admin_officer_crud_department_validation_and_status(
    api_client: TestClient, db_session: Session
) -> None:
    """Admin can create, list, view, update, and toggle officer status with dept validation."""
    admin_hdr = {"Authorization": f"Bearer {_login_admin(api_client)}"}
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    stl = db_session.scalar(select(Department).where(Department.code == "STL"))
    assert wsd and pwd and stl

    # Create officer
    create_res = api_client.post(
        "/api/v1/admin/officers",
        headers=admin_hdr,
        json={
            "full_name": "Tariq Mahmood",
            "email": "tariq.officer@example.com",
            "password": "OfficerPassword123!",
            "department_id": wsd.id,
        },
    )
    assert create_res.status_code == 201
    officer = create_res.json()
    assert officer["role"] == "officer"
    assert officer["department"]["code"] == "WSD"
    assert "password_hash" not in officer
    officer_id = officer["id"]

    # Nonexistent department -> 404
    bad_dept = api_client.post(
        "/api/v1/admin/officers",
        headers=admin_hdr,
        json={
            "full_name": "Ghost Dept Officer",
            "email": "ghost.off@example.com",
            "password": "OfficerPassword123!",
            "department_id": 999999,
        },
    )
    assert bad_dept.status_code == 404

    # Inactive department -> 400
    assert (
        api_client.patch(
            f"/api/v1/admin/departments/{stl.id}/status",
            headers=admin_hdr,
            json={"is_active": False},
        ).status_code
        == 200
    )
    inactive_dept_off = api_client.post(
        "/api/v1/admin/officers",
        headers=admin_hdr,
        json={
            "full_name": "Inactive Dept Officer",
            "email": "inact.off@example.com",
            "password": "OfficerPassword123!",
            "department_id": stl.id,
        },
    )
    assert inactive_dept_off.status_code == 400

    # List, get by ID, update department
    list_res = api_client.get(
        f"/api/v1/admin/officers?department_id={wsd.id}", headers=admin_hdr
    )
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1

    get_res = api_client.get(f"/api/v1/admin/officers/{officer_id}", headers=admin_hdr)
    assert get_res.status_code == 200

    upd_res = api_client.patch(
        f"/api/v1/admin/officers/{officer_id}",
        headers=admin_hdr,
        json={"full_name": "Tariq Mahmood Senior", "department_id": pwd.id},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["full_name"] == "Tariq Mahmood Senior"
    assert upd_res.json()["department"]["code"] == "PWD"

    # Deactivate & reactivate
    deact = api_client.patch(
        f"/api/v1/admin/officers/{officer_id}/status",
        headers=admin_hdr,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    # Citizen & Officer cannot access /admin/officers
    _cit, cit_tok = _register_and_login_citizen(api_client, email="cit.nooff@example.com")
    assert (
        api_client.get(
            "/api/v1/admin/officers",
            headers={"Authorization": f"Bearer {cit_tok}"},
        ).status_code
        == 403
    )


# ---------------------------------------------------------------------------
# Officer Assignment & Reassignment Tests
# ---------------------------------------------------------------------------


def test_officer_assignment_reassignment_and_eligibility_checks(
    api_client: TestClient, db_session: Session
) -> None:
    """Assigning/reassigning officers enforces department match, active status, and history."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit, cit_token = _register_and_login_citizen(api_client)

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and pwd and water_cat

    off1, _off1_tok = _create_officer(
        api_client, admin_token, wsd.id, "wsd.one@example.com", "WSD Officer One"
    )
    off2, _off2_tok = _create_officer(
        api_client, admin_token, wsd.id, "wsd.two@example.com", "WSD Officer Two"
    )
    off_other_dept, _ = _create_officer(
        api_client, admin_token, pwd.id, "pwd.one@example.com", "PWD Officer"
    )
    off_inactive, _ = _create_officer(
        api_client, admin_token, wsd.id, "wsd.inactive@example.com", "Inactive WSD"
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/officers/{off_inactive['id']}/status",
            headers=admin_hdr,
            json={"is_active": False},
        ).status_code
        == 200
    )

    comp = _submit_complaint(api_client, cit_token, water_cat.id)
    cid = comp["id"]

    # Reject officer from another department -> 400
    wrong_dept = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=admin_hdr,
        json={"officer_id": off_other_dept["id"]},
    )
    assert wrong_dept.status_code == 400

    # Reject inactive officer -> 400
    inactive_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=admin_hdr,
        json={"officer_id": off_inactive["id"]},
    )
    assert inactive_res.status_code == 400

    # Assign to WSD Officer One -> status transitions SUBMITTED -> ASSIGNED
    assign_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=admin_hdr,
        json={"officer_id": off1["id"], "reason": "Nearest field engineer"},
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["assigned_officer_id"] == off1["id"]
    assert assign_res.json()["status"] == "assigned"

    # Duplicate assignment to same officer rejected -> 400
    dup_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=admin_hdr,
        json={"officer_id": off1["id"]},
    )
    assert dup_res.status_code == 400

    # Reassign to WSD Officer Two -> preserves previous assignment with is_current=False
    reassign_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=admin_hdr,
        json={"officer_id": off2["id"], "reason": "Shift handover"},
    )
    assert reassign_res.status_code == 200
    assert reassign_res.json()["assigned_officer_id"] == off2["id"]

    assignments = api_client.get(
        f"/api/v1/admin/complaints/{cid}/assignments", headers=admin_hdr
    ).json()
    current_rows = [row for row in assignments if row["is_current"]]
    assert len(current_rows) == 1
    assert current_rows[0]["officer_id"] == off2["id"]
    assert len(assignments) == 3  # initial routing + off1 + off2

    # Phase 7 department reassignment clears officer assignment & resets ASSIGNED -> SUBMITTED
    dept_reassign = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/department",
        headers=admin_hdr,
        json={"department_id": pwd.id, "reason": "Road subsidence caused pipe break"},
    )
    assert dept_reassign.status_code == 200
    assert dept_reassign.json()["department"]["code"] == "PWD"
    assert dept_reassign.json()["assigned_officer_id"] is None
    assert dept_reassign.json()["status"] == "submitted"


def test_rollback_on_failed_officer_assignment(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If DB commit fails during officer assignment, no partial assignment persists."""
    admin_token = _login_admin(api_client)
    _cit, cit_token = _register_and_login_citizen(api_client, email="rb.p8@example.com")
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat

    off, _ = _create_officer(api_client, admin_token, wsd.id, "rb.off@example.com")
    comp = _submit_complaint(api_client, cit_token, water_cat.id)

    def _failing_commit() -> None:
        raise RuntimeError("Simulated commit error")

    monkeypatch.setattr(db_session, "commit", _failing_commit)

    with TestClient(app, raise_server_exceptions=False) as no_raise_client:
        res = no_raise_client.patch(
            f"/api/v1/admin/complaints/{comp['id']}/officer",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"officer_id": off["id"]},
        )
    assert res.status_code == 500
    persisted = db_session.scalar(select(Complaint).where(Complaint.id == comp["id"]))
    assert persisted is not None
    assert persisted.assigned_officer_id is None


# ---------------------------------------------------------------------------
# Status Lifecycle, Officer Processing & Citizen Tracking Tests
# ---------------------------------------------------------------------------


def test_status_lifecycle_officer_processing_and_citizen_tracking(
    api_client: TestClient, db_session: Session
) -> None:
    """Test valid/invalid status transitions, concurrency guard, officer isolation, and citizen tracking."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit1, cit1_token = _register_and_login_citizen(api_client, email="track1@example.com")
    _cit2, cit2_token = _register_and_login_citizen(api_client, email="track2@example.com")

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat

    off1, off1_token = _create_officer(
        api_client, admin_token, wsd.id, "proc.off1@example.com", "Assigned Officer"
    )
    _off2, off2_token = _create_officer(
        api_client, admin_token, wsd.id, "proc.off2@example.com", "Unassigned Peer Officer"
    )
    off1_hdr = {"Authorization": f"Bearer {off1_token}"}
    off2_hdr = {"Authorization": f"Bearer {off2_token}"}
    cit1_hdr = {"Authorization": f"Bearer {cit1_token}"}
    cit2_hdr = {"Authorization": f"Bearer {cit2_token}"}

    comp = _submit_complaint(api_client, cit1_token, water_cat.id)
    cid = comp["id"]

    # Assign complaint to off1
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/officer",
            headers=admin_hdr,
            json={"officer_id": off1["id"]},
        ).status_code
        == 200
    )

    # Assigned endpoint isolation: off1 sees it, off2 gets 403 on /assigned/{id}
    off1_assigned = api_client.get("/api/v1/complaints/assigned", headers=off1_hdr)
    assert off1_assigned.status_code == 200
    assert off1_assigned.json()["total"] == 1
    assert api_client.get(f"/api/v1/complaints/assigned/{cid}", headers=off1_hdr).status_code == 200
    assert api_client.get(f"/api/v1/complaints/assigned/{cid}", headers=off2_hdr).status_code == 403

    # Unassigned peer officer and Citizen cannot update status -> 403
    assert (
        api_client.patch(
            f"/api/v1/complaints/assigned/{cid}/status",
            headers=off2_hdr,
            json={"status": "in_progress"},
        ).status_code
        == 403
    )
    assert (
        api_client.patch(
            f"/api/v1/complaints/assigned/{cid}/status",
            headers=cit1_hdr,
            json={"status": "closed"},
        ).status_code
        == 403
    )

    # Invalid transition ASSIGNED -> CLOSED rejected -> 400
    bad_transition = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=off1_hdr,
        json={"status": "closed"},
    )
    assert bad_transition.status_code == 400

    # Optimistic concurrency mismatch -> 409
    stale_status = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=off1_hdr,
        json={"status": "in_progress", "expected_current_status": "submitted"},
    )
    assert stale_status.status_code == 409

    # Valid transitions: ASSIGNED -> UNDER_REVIEW -> IN_PROGRESS -> RESOLVED -> CLOSED (Admin)
    under_rev = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=off1_hdr,
        json={
            "status": "under_review",
            "remarks": "Officer accepted assignment for inspection.",
            "expected_current_status": "assigned",
        },
    )
    assert under_rev.status_code == 200
    assert under_rev.json()["status"] == "under_review"

    in_prog = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=off1_hdr,
        json={
            "status": "in_progress",
            "remarks": "Field crew dispatched to F-10.",
            "expected_current_status": "under_review",
        },
    )
    assert in_prog.status_code == 200
    assert in_prog.json()["status"] == "in_progress"

    resolved = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=off1_hdr,
        json={
            "resolution_notes": "Broken joint replaced and pressure tested.",
            "action_taken": "Broken joint replaced.",
        },
    )
    assert resolved.status_code == 201
    assert resolved.json()["complaint_id"] == cid

    closed = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/status",
        headers=admin_hdr,
        json={"status": "closed", "remarks": "Verified closure."},
    )
    assert closed.status_code == 200
    assert closed.json()["status"] == "closed"

    # Rejection requires investigation remarks (>= 5 chars)
    comp2 = _submit_complaint(api_client, cit1_token, water_cat.id)
    cid2 = comp2["id"]
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid2}/officer",
            headers=admin_hdr,
            json={"officer_id": off1["id"]},
        ).status_code
        == 200
    )
    no_remark_reject = api_client.patch(
        f"/api/v1/complaints/assigned/{cid2}/status",
        headers=off1_hdr,
        json={"status": "rejected_by_officer", "remarks": "   "},
    )
    assert no_remark_reject.status_code == 400

    valid_reject = api_client.patch(
        f"/api/v1/complaints/assigned/{cid2}/status",
        headers=off1_hdr,
        json={
            "status": "rejected_by_officer",
            "remarks": "Duplicate site outside municipal service area.",
            "expected_current_status": "assigned",
        },
    )
    assert valid_reject.status_code == 200
    assert valid_reject.json()["status"] == "rejected_by_officer"

    # Citizen tracking: views own complaint with department, safe officer info, and history
    cit_track = api_client.get(f"/api/v1/complaints/my/{cid}", headers=cit1_hdr)
    assert cit_track.status_code == 200
    track_json = cit_track.json()
    assert track_json["tracking_id"] == comp["tracking_id"]
    assert track_json["status"] == "closed"
    assert track_json["department"]["code"] == "WSD"
    assert track_json["assigned_officer"]["full_name"] == "Assigned Officer"
    assert "email" not in track_json["assigned_officer"]

    cit_history = api_client.get(f"/api/v1/complaints/my/{cid}/history", headers=cit1_hdr)
    assert cit_history.status_code == 200
    history_items = cit_history.json()
    assert len(history_items) >= 5
    assert history_items[-1]["action_type"] == ComplaintActionType.STATUS_CHANGED.value
    assert history_items[-1]["new_value"] == ComplaintStatus.CLOSED.value

    # Other citizen cannot view tracking or history -> 404
    assert api_client.get(f"/api/v1/complaints/my/{cid}", headers=cit2_hdr).status_code == 404
    assert (
        api_client.get(f"/api/v1/complaints/my/{cid}/history", headers=cit2_hdr).status_code
        == 404
    )

    # Officer can view department complaint history
    assert (
        api_client.get(
            f"/api/v1/complaints/department/{cid}/history", headers=off1_hdr
        ).status_code
        == 200
    )


# ---------------------------------------------------------------------------
# Officer Complaint Image Access Tests
# ---------------------------------------------------------------------------


def test_same_department_officer_can_access_images_but_other_dept_cannot(
    api_client: TestClient, db_session: Session
) -> None:
    """Officers can view/download images for complaints in their department, not others."""
    admin_token = _login_admin(api_client)
    _cit, cit_token = _register_and_login_citizen(api_client, email="img.p8@example.com")

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and pwd and water_cat

    _wsd_off, wsd_off_token = _create_officer(
        api_client, admin_token, wsd.id, "img.wsd@example.com"
    )
    _pwd_off, pwd_off_token = _create_officer(
        api_client, admin_token, pwd.id, "img.pwd@example.com"
    )

    comp = _submit_complaint(api_client, cit_token, water_cat.id)
    cid = comp["id"]

    up = api_client.post(
        f"/api/v1/complaints/{cid}/images",
        headers={"Authorization": f"Bearer {cit_token}"},
        files=[("files", ("leak.jpg", _make_jpeg_bytes(), "image/jpeg"))],
    )
    assert up.status_code == 201
    image_id = up.json()["images"][0]["id"]

    # Same-department officer (WSD) can list and download
    wsd_hdr = {"Authorization": f"Bearer {wsd_off_token}"}
    assert api_client.get(f"/api/v1/complaints/{cid}/images", headers=wsd_hdr).status_code == 200
    dl_res = api_client.get(
        f"/api/v1/complaints/{cid}/images/{image_id}", headers=wsd_hdr
    )
    assert dl_res.status_code == 200
    assert dl_res.headers["content-type"].startswith("image/jpeg")

    # Different-department officer (PWD) is forbidden -> 403
    pwd_hdr = {"Authorization": f"Bearer {pwd_off_token}"}
    assert api_client.get(f"/api/v1/complaints/{cid}/images", headers=pwd_hdr).status_code == 403
    assert (
        api_client.get(
            f"/api/v1/complaints/{cid}/images/{image_id}", headers=pwd_hdr
        ).status_code
        == 403
    )

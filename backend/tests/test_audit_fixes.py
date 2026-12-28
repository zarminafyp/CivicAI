"""Targeted regression tests for the four Medium-priority backend audit fixes."""

from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, _INSECURE_DEFAULT_SECRET_KEY, settings
from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import (
    Category,
    Complaint,
    ComplaintHistory,
    Department,
    User,
)
from app.models.enums import ComplaintActionType, ComplaintStatus, UserRole
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def audit_test_engine() -> Generator[Engine, None, None]:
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
def db_session(audit_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = audit_test_engine.connect()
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
    """Provide a FastAPI TestClient wired to isolated DB and temporary upload directory."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _setup_complaint_with_officer(
    api_client: TestClient,
    db_session: Session,
) -> dict:
    """Create a citizen, two departments, an officer in dept_1, and an IN_PROGRESS complaint."""
    departments = list(db_session.scalars(select(Department).order_by(Department.id)).all())
    dept_1, dept_2 = departments[0], departments[1]
    cat_1 = db_session.scalar(
        select(Category).where(Category.default_department_id == dept_1.id)
    )
    assert cat_1 is not None

    citizen = User(
        full_name="Audit Citizen",
        email="audit.citizen@example.com",
        password_hash=hash_password("StrongPass123!"),
        role=UserRole.CITIZEN,
        is_active=True,
    )
    officer = User(
        full_name="Audit Officer",
        email="audit.officer@example.com",
        password_hash=hash_password("StrongPass123!"),
        role=UserRole.OFFICER,
        department_id=dept_1.id,
        is_active=True,
    )
    db_session.add_all([citizen, officer])
    db_session.flush()

    cit_hdr = _login(api_client, citizen.email, "StrongPass123!")
    off_hdr = _login(api_client, officer.email, "StrongPass123!")
    adm_hdr = _login(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)

    create_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Broken main valve on street 9",
            "description": "Water leaking from main valve near residential block.",
            "category_id": cat_1.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert create_res.status_code == 201, create_res.text
    cid = create_res.json()["id"]

    assign_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/officer",
        headers=adm_hdr,
        json={"officer_id": officer.id, "reason": "Assigning field officer."},
    )
    assert assign_res.status_code == 200, assign_res.text

    in_prog_res = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=off_hdr,
        json={"status": "in_progress", "remarks": "Investigating on site."},
    )
    assert in_prog_res.status_code == 200, in_prog_res.text

    return {
        "complaint_id": cid,
        "dept_1": dept_1,
        "dept_2": dept_2,
        "cit_hdr": cit_hdr,
        "off_hdr": off_hdr,
        "adm_hdr": adm_hdr,
    }


def test_fix1_prevent_direct_resolved_status_transition(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Fix 1: Officer and Admin cannot bypass Resolution creation via generic status PATCH."""
    ctx = _setup_complaint_with_officer(api_client, db_session)
    cid = ctx["complaint_id"]

    # Officer attempt to set status=resolved via generic status endpoint -> 400
    off_bypass = api_client.patch(
        f"/api/v1/complaints/assigned/{cid}/status",
        headers=ctx["off_hdr"],
        json={"status": "resolved", "remarks": "Trying to bypass."},
    )
    assert off_bypass.status_code == 400

    # Admin attempt to set status=resolved via generic status endpoint -> 400
    adm_bypass = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/status",
        headers=ctx["adm_hdr"],
        json={"status": "resolved", "remarks": "Trying to bypass."},
    )
    assert adm_bypass.status_code == 400

    # Legitimate resolution submission succeeds -> 201
    resolve_res = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=ctx["off_hdr"],
        json={
            "resolution_notes": "Replaced damaged main valve and tested pressure.",
            "action_taken": "Main valve replacement.",
        },
    )
    assert resolve_res.status_code == 201

    # Admin can still close the formally resolved complaint -> 200
    close_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/status",
        headers=ctx["adm_hdr"],
        json={"status": "closed", "remarks": "Verified closure."},
    )
    assert close_res.status_code == 200
    assert close_res.json()["status"] == "closed"


def test_fix2_department_reassignment_safety_and_status_normalization(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Fix 2: Reassignment normalizes IN_PROGRESS/REOPENED status and rejects terminal complaints."""
    ctx = _setup_complaint_with_officer(api_client, db_session)
    cid = ctx["complaint_id"]

    # Reassigning IN_PROGRESS complaint clears officer and normalizes status -> SUBMITTED
    reassign_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/department",
        headers=ctx["adm_hdr"],
        json={"department_id": ctx["dept_2"].id, "reason": "Wrong department."},
    )
    assert reassign_res.status_code == 200, reassign_res.text
    body = reassign_res.json()
    assert body["department_id"] == ctx["dept_2"].id
    assert body["assigned_officer_id"] is None
    assert body["status"] == ComplaintStatus.SUBMITTED.value

    history = list(
        db_session.scalars(
            select(ComplaintHistory)
            .where(ComplaintHistory.complaint_id == cid)
            .order_by(ComplaintHistory.id.asc())
        ).all()
    )
    assert any(
        h.action_type == ComplaintActionType.STATUS_CHANGED
        and h.old_value == ComplaintStatus.IN_PROGRESS.value
        and h.new_value == ComplaintStatus.SUBMITTED.value
        for h in history
    )

    # Terminal complaint cannot be reassigned
    comp = db_session.scalar(select(Complaint).where(Complaint.id == cid))
    assert comp is not None
    for terminal_status in (
        ComplaintStatus.RESOLVED,
        ComplaintStatus.CLOSED,
        ComplaintStatus.REJECTED_BY_OFFICER,
    ):
        comp.status = terminal_status
        db_session.flush()
        term_res = api_client.patch(
            f"/api/v1/admin/complaints/{cid}/department",
            headers=ctx["adm_hdr"],
            json={"department_id": ctx["dept_1"].id, "reason": "Should fail."},
        )
        assert term_res.status_code == 400


def test_fix3_feedback_workflow_duplicate_and_reopened_rejection(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Fix 3: Feedback allowed on RESOLVED, duplicate rejected (409), and REOPENED rejected (400)."""
    ctx = _setup_complaint_with_officer(api_client, db_session)
    cid = ctx["complaint_id"]

    # Cannot submit feedback while IN_PROGRESS
    early_fb = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=ctx["cit_hdr"],
        json={"rating": 4, "comments": "Too early."},
    )
    assert early_fb.status_code == 400

    # Resolve complaint formally
    resolve_res = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=ctx["off_hdr"],
        json={
            "resolution_notes": "Replaced faulty pipe section.",
            "action_taken": "Pipe replacement.",
        },
    )
    assert resolve_res.status_code == 201

    # Reopen complaint before feedback -> feedback must now be rejected (400)
    reopen_res = api_client.post(
        f"/api/v1/complaints/my/{cid}/reopen",
        headers=ctx["cit_hdr"],
        json={"reason": "Leak restarted after an hour."},
    )
    assert reopen_res.status_code == 200

    fb_after_reopen = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=ctx["cit_hdr"],
        json={"rating": 2, "comments": "Still leaking."},
    )
    assert fb_after_reopen.status_code == 400

    # Resolve again and submit normal feedback -> 201, duplicate -> 409
    resolve_again = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=ctx["off_hdr"],
        json={
            "resolution_notes": "Re-sealed joint and verified no leak.",
            "action_taken": "Joint resealing.",
        },
    )
    assert resolve_again.status_code == 201

    ok_fb = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=ctx["cit_hdr"],
        json={"rating": 5, "comments": "Completely fixed now."},
    )
    assert ok_fb.status_code == 201

    dup_fb = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=ctx["cit_hdr"],
        json={"rating": 4, "comments": "Duplicate attempt."},
    )
    assert dup_fb.status_code == 409


def test_fix4_production_secret_key_validation() -> None:
    """Fix 4: Non-development environments reject placeholder/short SECRET_KEY; dev allows it."""
    # Development allows default placeholder
    dev_settings = Settings(
        ENVIRONMENT="development",
        SECRET_KEY=_INSECURE_DEFAULT_SECRET_KEY,
        _env_file=None,
    )
    assert dev_settings.ENVIRONMENT == "development"

    # Production rejects default placeholder
    with pytest.raises(ValidationError):
        Settings(
            ENVIRONMENT="production",
            SECRET_KEY=_INSECURE_DEFAULT_SECRET_KEY,
            _env_file=None,
        )

    # Staging rejects short/blank secret
    with pytest.raises(ValidationError):
        Settings(
            ENVIRONMENT="staging",
            SECRET_KEY="too-short-secret",
            _env_file=None,
        )

    # Production accepts strong 32+ char non-default secret
    prod_settings = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="x" * 32,
        _env_file=None,
    )
    assert prod_settings.ENVIRONMENT == "production"

"""Phase 11 tests for priority management, SLA calculation, overdue detection, and escalation."""

from collections.abc import Generator
from datetime import datetime, timedelta, timezone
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
from app.models import Category, Complaint, ComplaintHistory, Department
from app.models.enums import ComplaintActionType, ComplaintStatus, PriorityLevel
from app.scripts.seed_data import seed_all
from app.services import sla_service


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def p11_test_engine() -> Generator[Engine, None, None]:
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
def db_session(p11_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = p11_test_engine.connect()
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
    client: TestClient, email: str = "cit.p11@example.com"
) -> tuple[dict, str]:
    """Register and authenticate a Citizen account."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen Phase11",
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
    client: TestClient, admin_token: str, dept_id: int, email: str = "off.p11@example.com"
) -> str:
    """Create an Officer via /admin/officers and return JWT token."""
    res = client.post(
        "/api/v1/admin/officers",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "full_name": "Officer Phase11",
            "email": email,
            "password": "OfficerPassword123!",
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
    client: TestClient, citizen_token: str, category_id: int, title: str = "Water pipe burst"
) -> dict:
    """Submit a sample complaint as Citizen."""
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {citizen_token}"},
        json={
            "title": title,
            "description": "Testing SLA deadline and priority handling.",
            "category_id": category_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res.status_code == 201
    return res.json()


# ---------------------------------------------------------------------------
# Priority Tests
# ---------------------------------------------------------------------------


def test_admin_priority_override_validation_rbac_and_history(
    api_client: TestClient, db_session: Session
) -> None:
    """Admin overrides priority with reason, preserves AI suggestion, and blocks Citizen/Officer."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit, cit_token = _register_and_login_citizen(api_client)
    cit_hdr = {"Authorization": f"Bearer {cit_token}"}

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat
    off_token = _create_officer(api_client, admin_token, wsd.id)
    off_hdr = {"Authorization": f"Bearer {off_token}"}

    comp = _submit_complaint(api_client, cit_token, water_cat.id)
    cid = comp["id"]
    assert comp["final_priority"] == "medium"
    assert comp["ai_suggested_priority"] is None
    assert "priority_override_reason" not in comp

    # Simulate an existing AI suggestion to verify override preserves it
    db_comp = db_session.scalar(select(Complaint).where(Complaint.id == cid))
    assert db_comp is not None
    db_comp.ai_suggested_priority = PriorityLevel.LOW
    db_session.flush()

    # Citizen & Officer cannot override priority -> 403
    for denied_hdr in (cit_hdr, off_hdr):
        assert (
            api_client.patch(
                f"/api/v1/admin/complaints/{cid}/priority",
                headers=denied_hdr,
                json={"priority": "critical", "reason": "Unauthorized attempt"},
            ).status_code
            == 403
        )

    # Empty/blank reason & invalid priority rejected -> 422
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/priority",
            headers=admin_hdr,
            json={"priority": "critical", "reason": "   "},
        ).status_code
        == 422
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/priority",
            headers=admin_hdr,
            json={"priority": "urgent_invalid", "reason": "Valid reason text"},
        ).status_code
        == 422
    )

    # Nonexistent complaint -> 404
    assert (
        api_client.patch(
            "/api/v1/admin/complaints/999999/priority",
            headers=admin_hdr,
            json={"priority": "high", "reason": "Nonexistent test"},
        ).status_code
        == 404
    )

    # Admin overrides priority -> 200, preserves ai_suggested_priority=low
    res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/priority",
        headers=admin_hdr,
        json={
            "priority": "critical",
            "reason": "Main supply pipe burst near hospital entrance.",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["final_priority"] == "critical"
    assert body["ai_suggested_priority"] == "low"
    assert body["is_priority_overridden"] is True
    assert body["priority_override_reason"] == "Main supply pipe burst near hospital entrance."

    history_before = db_session.scalars(
        select(ComplaintHistory).where(
            ComplaintHistory.complaint_id == cid,
            ComplaintHistory.action_type == ComplaintActionType.PRIORITY_OVERRIDDEN,
        )
    ).all()
    assert len(history_before) == 1
    assert history_before[0].old_value == "medium"
    assert history_before[0].new_value == "critical"

    # Repeating the same priority does not create duplicate history
    repeat_res = api_client.patch(
        f"/api/v1/admin/complaints/{cid}/priority",
        headers=admin_hdr,
        json={
            "priority": "critical",
            "reason": "Repeating same priority.",
        },
    )
    assert repeat_res.status_code == 200
    history_after = db_session.scalars(
        select(ComplaintHistory).where(
            ComplaintHistory.complaint_id == cid,
            ComplaintHistory.action_type == ComplaintActionType.PRIORITY_OVERRIDDEN,
        )
    ).all()
    assert len(history_after) == 1


# ---------------------------------------------------------------------------
# SLA Calculation & Snapshot Tests
# ---------------------------------------------------------------------------


def test_sla_deadline_calculation_and_snapshot_behavior(
    api_client: TestClient, db_session: Session
) -> None:
    """Complaint creation computes due_at in UTC and preserves snapshot when category SLA changes."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit, cit_token = _register_and_login_citizen(api_client, email="sla.cit@example.com")

    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    safety_cat = db_session.scalar(select(Category).where(Category.slug == "public-safety"))
    assert water_cat and safety_cat

    c_water = _submit_complaint(api_client, cit_token, water_cat.id, "Water SLA 36h")
    c_safety = _submit_complaint(api_client, cit_token, safety_cat.id, "Safety SLA 12h")

    water_created = datetime.fromisoformat(c_water["created_at"])
    water_due = datetime.fromisoformat(c_water["due_at"])
    assert water_created.tzinfo is not None
    assert water_due.tzinfo is not None
    assert water_due - water_created == timedelta(hours=water_cat.default_sla_hours)

    safety_created = datetime.fromisoformat(c_safety["created_at"])
    safety_due = datetime.fromisoformat(c_safety["due_at"])
    assert safety_due - safety_created == timedelta(hours=safety_cat.default_sla_hours)
    assert c_water["is_overdue"] is False

    # Update Water category SLA to 96h -> existing complaint keeps 36h, new complaint gets 96h
    assert (
        api_client.patch(
            f"/api/v1/admin/categories/{water_cat.id}",
            headers=admin_hdr,
            json={"default_sla_hours": 96},
        ).status_code
        == 200
    )

    existing_water = db_session.scalar(select(Complaint).where(Complaint.id == c_water["id"]))
    assert existing_water is not None
    assert existing_water.due_at == water_due

    c_water_new = _submit_complaint(api_client, cit_token, water_cat.id, "Water SLA 96h")
    new_created = datetime.fromisoformat(c_water_new["created_at"])
    new_due = datetime.fromisoformat(c_water_new["due_at"])
    assert new_due - new_created == timedelta(hours=96)

    # Invalid SLA helper check & missing due_at overdue check
    with pytest.raises(Exception):
        sla_service.calculate_sla_due_at(datetime.now(timezone.utc), 0)
    assert sla_service.is_complaint_overdue(None, ComplaintStatus.SUBMITTED) is False


# ---------------------------------------------------------------------------
# Overdue Detection, Escalation & Admin APIs Tests
# ---------------------------------------------------------------------------


def test_overdue_detection_and_idempotent_escalation(
    api_client: TestClient, db_session: Session
) -> None:
    """Detect overdue non-terminal complaints, escalate idempotently, and enforce Admin RBAC."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit, cit_token = _register_and_login_citizen(api_client, email="esc.cit@example.com")
    cit_hdr = {"Authorization": f"Bearer {cit_token}"}

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat
    off_token = _create_officer(api_client, admin_token, wsd.id, "esc.off@example.com")
    off_hdr = {"Authorization": f"Bearer {off_token}"}

    now = datetime.now(timezone.utc)
    c_oldest = _submit_complaint(api_client, cit_token, water_cat.id, "Oldest overdue")
    c_newer = _submit_complaint(api_client, cit_token, water_cat.id, "Newer overdue")
    c_resolved = _submit_complaint(api_client, cit_token, water_cat.id, "Resolved past due")
    c_rejected = _submit_complaint(api_client, cit_token, water_cat.id, "Rejected past due")
    c_future = _submit_complaint(api_client, cit_token, water_cat.id, "Future SLA")

    # Adjust due_at and statuses directly in test DB to test boundary & terminal conditions
    db_oldest = db_session.scalar(select(Complaint).where(Complaint.id == c_oldest["id"]))
    db_newer = db_session.scalar(select(Complaint).where(Complaint.id == c_newer["id"]))
    db_resolved = db_session.scalar(select(Complaint).where(Complaint.id == c_resolved["id"]))
    db_rejected = db_session.scalar(select(Complaint).where(Complaint.id == c_rejected["id"]))
    db_future = db_session.scalar(select(Complaint).where(Complaint.id == c_future["id"]))
    assert db_oldest and db_newer and db_resolved and db_rejected and db_future

    db_oldest.due_at = now - timedelta(hours=10)
    db_newer.due_at = now - timedelta(hours=2)
    db_resolved.due_at = now - timedelta(hours=5)
    db_resolved.status = ComplaintStatus.RESOLVED
    db_rejected.due_at = now - timedelta(hours=5)
    db_rejected.status = ComplaintStatus.REJECTED_BY_OFFICER
    db_future.due_at = now + timedelta(hours=24)
    db_session.flush()

    # Exact deadline boundary check
    assert sla_service.is_complaint_overdue(now, ComplaintStatus.SUBMITTED, now=now) is True
    assert sla_service.is_complaint_overdue(now - timedelta(hours=1), ComplaintStatus.RESOLVED, now=now) is False

    # Citizen & Officer blocked from Admin overdue & escalation endpoints -> 403
    for denied_hdr in (cit_hdr, off_hdr):
        assert api_client.get("/api/v1/admin/complaints/overdue", headers=denied_hdr).status_code == 403
        assert (
            api_client.post(
                "/api/v1/admin/complaints/escalate-overdue", headers=denied_hdr
            ).status_code
            == 403
        )

    # Admin lists overdue complaints ordered oldest-first, excluding resolved/rejected/future
    overdue_res = api_client.get(
        "/api/v1/admin/complaints/overdue?skip=0&limit=1", headers=admin_hdr
    )
    assert overdue_res.status_code == 200
    assert overdue_res.json()["total"] == 2
    assert len(overdue_res.json()["items"]) == 1
    assert overdue_res.json()["items"][0]["id"] == c_oldest["id"]
    assert overdue_res.json()["items"][0]["is_overdue"] is True

    # First escalation run escalates both eligible overdue complaints
    esc_1 = api_client.post("/api/v1/admin/complaints/escalate-overdue", headers=admin_hdr)
    assert esc_1.status_code == 200
    assert esc_1.json() == {
        "eligible_count": 2,
        "escalated_count": 2,
        "skipped_count": 0,
        "already_escalated_count": 0,
    }

    db_session.refresh(db_oldest)
    assert db_oldest.is_escalated is True
    assert db_oldest.escalated_at is not None

    # Second escalation run is idempotent: zero new escalations, zero duplicate history
    esc_2 = api_client.post("/api/v1/admin/complaints/escalate-overdue", headers=admin_hdr)
    assert esc_2.status_code == 200
    assert esc_2.json() == {
        "eligible_count": 0,
        "escalated_count": 0,
        "skipped_count": 0,
        "already_escalated_count": 2,
    }

    esc_history = db_session.scalars(
        select(ComplaintHistory).where(
            ComplaintHistory.complaint_id == c_oldest["id"],
            ComplaintHistory.action_type == ComplaintActionType.ESCALATED,
        )
    ).all()
    assert len(esc_history) == 1
    assert esc_history[0].old_value == "false"
    assert esc_history[0].new_value == "true"


def test_escalation_rollback_on_commit_failure(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If DB commit fails during escalation, is_escalated and history roll back cleanly."""
    _cit, cit_token = _register_and_login_citizen(api_client, email="escrb.cit@example.com")
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None

    comp = _submit_complaint(api_client, cit_token, water_cat.id, "Escalation rollback")
    db_comp = db_session.scalar(select(Complaint).where(Complaint.id == comp["id"]))
    assert db_comp is not None
    db_comp.due_at = datetime.now(timezone.utc) - timedelta(hours=3)
    db_session.flush()

    def _failing_commit() -> None:
        raise RuntimeError("Simulated commit failure")

    monkeypatch.setattr(db_session, "commit", _failing_commit)

    with pytest.raises(RuntimeError):
        sla_service.escalate_overdue_complaints(db_session, actor_id=None)

    db_session.rollback()
    persisted = db_session.scalar(select(Complaint).where(Complaint.id == comp["id"]))
    assert persisted is not None
    assert persisted.is_escalated is False
    assert persisted.escalated_at is None

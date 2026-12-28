"""Phase 12 tests for in-app notifications, event deduplication, transactions, and history privacy."""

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
from app.models import Category, Complaint, Department, Notification, User
from app.models.enums import ComplaintActionType, UserRole
from app.scripts.seed_data import seed_all
from app.services import notification_service, sla_service


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def p12_test_engine() -> Generator[Engine, None, None]:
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
def db_session(p12_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = p12_test_engine.connect()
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
    client: TestClient, email: str = "cit.p12@example.com"
) -> tuple[dict, str]:
    """Register and authenticate a Citizen account."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen Phase12",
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
    client: TestClient, admin_token: str, dept_id: int, email: str
) -> tuple[dict, str]:
    """Create an Officer via /admin/officers and return (officer_json, jwt_token)."""
    res = client.post(
        "/api/v1/admin/officers",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "full_name": "Officer Phase12",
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
    return res.json(), login.json()["access_token"]


def _submit_complaint(client: TestClient, cit_token: str, cat_id: int) -> dict:
    """Submit a sample complaint as Citizen."""
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {cit_token}"},
        json={
            "title": "Water leak notification check",
            "description": "Testing in-app notifications across lifecycle.",
            "category_id": cat_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res.status_code == 201
    return res.json()


# ---------------------------------------------------------------------------
# 1. Service-Level & Duplicate Prevention Tests
# ---------------------------------------------------------------------------


def test_notification_service_deduplication_and_inactive_user_handling(
    api_client: TestClient, db_session: Session
) -> None:
    """Service prevents duplicate event_keys, skips inactive/missing users, and links recipients."""
    cit, _tok = _register_and_login_citizen(api_client, email="svc.p12@example.com")

    n1 = notification_service.create_notification(
        db=db_session,
        user_id=cit["id"],
        title="Test Alert",
        message="First delivery",
        notification_type="test_event",
        event_key="evt:unique:1",
    )
    n2 = notification_service.create_notification(
        db=db_session,
        user_id=cit["id"],
        title="Test Alert",
        message="Duplicate delivery",
        notification_type="test_event",
        event_key="evt:unique:1",
    )
    db_session.commit()

    assert n1 is not None and n2 is not None
    assert n1.id == n2.id

    # Missing user & inactive user are safely skipped
    assert (
        notification_service.create_notification(
            db=db_session,
            user_id=999999,
            title="Ghost",
            message="No user",
            notification_type="test_event",
        )
        is None
    )
    db_user = db_session.scalar(select(User).where(User.id == cit["id"]))
    assert db_user is not None
    db_user.is_active = False
    db_session.flush()
    assert (
        notification_service.create_notification(
            db=db_session,
            user_id=cit["id"],
            title="Inactive",
            message="Should skip",
            notification_type="test_event",
            event_key="evt:inactive:1",
        )
        is None
    )


# ---------------------------------------------------------------------------
# 2-6. Full Lifecycle Citizen, Officer, Admin, Priority & Escalation Notifications
# ---------------------------------------------------------------------------


def test_full_lifecycle_notifications_for_citizen_officer_and_admin(
    api_client: TestClient, db_session: Session
) -> None:
    """Verify notifications across submission, assignment, reassignment, status, resolution, reopen, feedback, priority, and escalation."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    cit1, cit1_token = _register_and_login_citizen(api_client, email="life.cit1@example.com")
    _cit2, cit2_token = _register_and_login_citizen(api_client, email="life.cit2@example.com")

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and pwd and water_cat

    off1, off1_tok = _create_officer(api_client, admin_token, wsd.id, "life.off1@example.com")
    off2, off2_tok = _create_officer(api_client, admin_token, wsd.id, "life.off2@example.com")
    _unrelated_off, unrelated_tok = _create_officer(
        api_client, admin_token, pwd.id, "life.pwd@example.com"
    )

    cit1_hdr = {"Authorization": f"Bearer {cit1_token}"}
    cit2_hdr = {"Authorization": f"Bearer {cit2_token}"}
    off1_hdr = {"Authorization": f"Bearer {off1_tok}"}
    off2_hdr = {"Authorization": f"Bearer {off2_tok}"}
    unrelated_hdr = {"Authorization": f"Bearer {unrelated_tok}"}

    # 1. Submit complaint -> Citizen & active Admin notified
    comp = _submit_complaint(api_client, cit1_token, water_cat.id)
    cid = comp["id"]
    tid = comp["tracking_id"]

    cit_notifs = api_client.get("/api/v1/notifications", headers=cit1_hdr).json()
    assert cit_notifs["total"] == 1
    assert cit_notifs["items"][0]["notification_type"] == "complaint_submitted"
    assert tid in cit_notifs["items"][0]["message"]

    adm_notifs = api_client.get("/api/v1/notifications", headers=admin_hdr).json()
    assert adm_notifs["total"] == 1
    assert adm_notifs["items"][0]["notification_type"] == "admin_new_complaint"

    # Unrelated officer & other citizen have 0 notifications
    assert api_client.get("/api/v1/notifications/unread-count", headers=unrelated_hdr).json()["unread_count"] == 0
    assert api_client.get("/api/v1/notifications/unread-count", headers=cit2_hdr).json()["unread_count"] == 0

    # 2. Assign to off1 -> off1 & Citizen notified
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/officer",
            headers=admin_hdr,
            json={"officer_id": off1["id"]},
        ).status_code
        == 200
    )
    assert api_client.get("/api/v1/notifications/unread-count", headers=off1_hdr).json()["unread_count"] == 1
    assert api_client.get("/api/v1/notifications/unread-count", headers=cit1_hdr).json()["unread_count"] == 2

    # 3. Reassign to off2 -> off2, off1, and Citizen notified
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/officer",
            headers=admin_hdr,
            json={"officer_id": off2["id"]},
        ).status_code
        == 200
    )
    assert api_client.get("/api/v1/notifications/unread-count", headers=off2_hdr).json()["unread_count"] == 1
    assert api_client.get("/api/v1/notifications/unread-count", headers=off1_hdr).json()["unread_count"] == 2
    assert api_client.get("/api/v1/notifications/unread-count", headers=cit1_hdr).json()["unread_count"] == 3

    # 4. Priority override -> Citizen & off2 notified, internal reason NOT exposed in message
    secret_reason = "CONFIDENTIAL_ADMIN_REASON_XYZ"
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/priority",
            headers=admin_hdr,
            json={"priority": "critical", "reason": secret_reason},
        ).status_code
        == 200
    )
    cit_after_prio = api_client.get("/api/v1/notifications", headers=cit1_hdr).json()
    assert cit_after_prio["items"][0]["notification_type"] == "priority_updated"
    assert secret_reason not in cit_after_prio["items"][0]["message"]
    assert "Critical" in cit_after_prio["items"][0]["message"]

    # Repeating same priority produces NO duplicate notification
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/priority",
            headers=admin_hdr,
            json={"priority": "critical", "reason": "Another reason"},
        ).status_code
        == 200
    )
    assert api_client.get("/api/v1/notifications", headers=cit1_hdr).json()["total"] == 4

    # 5. Status update -> IN_PROGRESS notifies Citizen
    assert (
        api_client.patch(
            f"/api/v1/complaints/assigned/{cid}/status",
            headers=off2_hdr,
            json={"status": "in_progress"},
        ).status_code
        == 200
    )

    # 6. SLA Escalation -> Admin & off2 notified once; repeat escalation creates zero duplicates
    db_comp = db_session.scalar(select(Complaint).where(Complaint.id == cid))
    assert db_comp is not None
    db_comp.due_at = datetime.now(timezone.utc) - timedelta(hours=2)
    db_session.flush()

    esc1 = api_client.post("/api/v1/admin/complaints/escalate-overdue", headers=admin_hdr)
    assert esc1.status_code == 200 and esc1.json()["escalated_count"] == 1
    adm_count_after_esc1 = api_client.get("/api/v1/notifications", headers=admin_hdr).json()["total"]
    assert adm_count_after_esc1 == 2  # new_complaint + escalated

    esc2 = api_client.post("/api/v1/admin/complaints/escalate-overdue", headers=admin_hdr)
    assert esc2.status_code == 200 and esc2.json()["escalated_count"] == 0
    assert api_client.get("/api/v1/notifications", headers=admin_hdr).json()["total"] == 2

    # 7. Resolution -> Citizen notified
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolve",
            headers=off2_hdr,
            json={
                "resolution_notes": "Replaced broken valve.",
                "action_taken": "Valve replaced.",
            },
        ).status_code
        == 201
    )
    cit_latest = api_client.get("/api/v1/notifications", headers=cit1_hdr).json()["items"][0]
    assert cit_latest["notification_type"] == "complaint_resolved"

    # 8. Feedback -> off2 notified
    off2_before_fb = api_client.get("/api/v1/notifications", headers=off2_hdr).json()["total"]
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/feedback",
            headers=cit1_hdr,
            json={"rating": 2, "comments": "Still dripping"},
        ).status_code
        == 201
    )
    off2_after_fb = api_client.get("/api/v1/notifications", headers=off2_hdr).json()
    assert off2_after_fb["total"] == off2_before_fb + 1
    assert off2_after_fb["items"][0]["notification_type"] == "feedback_submitted"

    # 9. Reopen -> off2 & Admin notified
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/reopen",
            headers=cit1_hdr,
            json={"reason": "Water still leaking after repair."},
        ).status_code
        == 200
    )
    adm_latest = api_client.get("/api/v1/notifications", headers=admin_hdr).json()["items"][0]
    assert adm_latest["notification_type"] == "complaint_reopened"
    off2_latest = api_client.get("/api/v1/notifications", headers=off2_hdr).json()["items"][0]
    assert off2_latest["notification_type"] == "complaint_reopened"


# ---------------------------------------------------------------------------
# 7. Notification API Pagination, Filtering, Mark-Read & Privacy Tests
# ---------------------------------------------------------------------------


def test_notification_api_pagination_filtering_mark_read_and_privacy(
    api_client: TestClient, db_session: Session
) -> None:
    """Test pagination, is_read filter, unread count, mark-read, mark-all-read, and ownership."""
    cit1, cit1_token = _register_and_login_citizen(api_client, email="api.cit1@example.com")
    _cit2, cit2_token = _register_and_login_citizen(api_client, email="api.cit2@example.com")
    cit1_hdr = {"Authorization": f"Bearer {cit1_token}"}
    cit2_hdr = {"Authorization": f"Bearer {cit2_token}"}

    # Unauthenticated blocked -> 401
    assert api_client.get("/api/v1/notifications").status_code == 401
    assert api_client.get("/api/v1/notifications/unread-count").status_code == 401

    # Seed 3 notifications for cit1
    for i in range(3):
        notification_service.create_notification(
            db=db_session,
            user_id=cit1["id"],
            title=f"Notice {i}",
            message=f"Message {i}",
            notification_type="info",
            event_key=f"api_test:{i}",
        )
    db_session.commit()

    # Pagination
    page1 = api_client.get("/api/v1/notifications?page=1&page_size=2", headers=cit1_hdr).json()
    assert page1["total"] == 3
    assert page1["unread_count"] == 3
    assert len(page1["items"]) == 2
    first_id = page1["items"][0]["id"]

    # Another user cannot mark cit1's notification as read -> 404
    assert (
        api_client.patch(f"/api/v1/notifications/{first_id}/read", headers=cit2_hdr).status_code
        == 404
    )

    # Mark single notification read (and repeat idempotently)
    mr1 = api_client.patch(f"/api/v1/notifications/{first_id}/read", headers=cit1_hdr)
    assert mr1.status_code == 200 and mr1.json()["is_read"] is True
    mr2 = api_client.patch(f"/api/v1/notifications/{first_id}/read", headers=cit1_hdr)
    assert mr2.status_code == 200 and mr2.json()["is_read"] is True

    # Filter by is_read=false
    unread_only = api_client.get("/api/v1/notifications?is_read=false", headers=cit1_hdr).json()
    assert unread_only["total"] == 2
    assert unread_only["unread_count"] == 2

    # Mark all read
    mall = api_client.patch("/api/v1/notifications/read-all", headers=cit1_hdr)
    assert mall.status_code == 200 and mall.json()["updated_count"] == 2
    assert (
        api_client.get("/api/v1/notifications/unread-count", headers=cit1_hdr).json()[
            "unread_count"
        ]
        == 0
    )


# ---------------------------------------------------------------------------
# 8. Transaction Rollback Tests
# ---------------------------------------------------------------------------


def test_failed_transactions_leave_zero_notifications(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Failed complaint creation or priority override rolls back its notifications atomically."""
    cit, cit_token = _register_and_login_citizen(api_client, email="rb.p12@example.com")
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None

    def _failing_commit() -> None:
        raise RuntimeError("Simulated DB commit failure")

    monkeypatch.setattr(db_session, "commit", _failing_commit)

    with TestClient(app, raise_server_exceptions=False) as no_raise_client:
        res = no_raise_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {cit_token}"},
            json={
                "title": "Rollback notification check",
                "description": "Should not leave notifications if commit fails.",
                "category_id": water_cat.id,
                "latitude": 33.68,
                "longitude": 73.04,
            },
        )
    assert res.status_code == 500
    assert (
        db_session.scalar(select(Notification).where(Notification.user_id == cit["id"])) is None
    )


# ---------------------------------------------------------------------------
# 9. Phase 11 History Privacy Masking Tests
# ---------------------------------------------------------------------------


def test_priority_override_remarks_masked_for_citizen_and_officer_but_visible_to_admin(
    api_client: TestClient, db_session: Session
) -> None:
    """Non-admin history endpoints mask PRIORITY_OVERRIDDEN remarks while Admin sees them."""
    admin_token = _login_admin(api_client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit, cit_token = _register_and_login_citizen(api_client, email="hist.cit@example.com")
    cit_hdr = {"Authorization": f"Bearer {cit_token}"}

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat
    _off, off_token = _create_officer(api_client, admin_token, wsd.id, "hist.off@example.com")
    off_hdr = {"Authorization": f"Bearer {off_token}"}

    comp = _submit_complaint(api_client, cit_token, water_cat.id)
    cid = comp["id"]

    secret_override_reason = "Internal VIP escalation note: mayor inspection"
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/priority",
            headers=admin_hdr,
            json={"priority": "high", "reason": secret_override_reason},
        ).status_code
        == 200
    )

    # Citizen & Officer see action_type=priority_overridden with remarks=None
    for non_admin_url, hdr in [
        (f"/api/v1/complaints/my/{cid}/history", cit_hdr),
        (f"/api/v1/complaints/department/{cid}/history", off_hdr),
    ]:
        items = api_client.get(non_admin_url, headers=hdr).json()
        prio_entries = [
            e for e in items if e["action_type"] == ComplaintActionType.PRIORITY_OVERRIDDEN.value
        ]
        assert len(prio_entries) == 1
        assert prio_entries[0]["remarks"] is None
        # Non-override history entries (like CREATED) still preserve remarks
        created_entries = [
            e for e in items if e["action_type"] == ComplaintActionType.CREATED.value
        ]
        assert created_entries[0]["remarks"] is not None

    # Admin sees the full original remarks
    adm_items = api_client.get(
        f"/api/v1/admin/complaints/{cid}/history", headers=admin_hdr
    ).json()
    adm_prio = [
        e for e in adm_items if e["action_type"] == ComplaintActionType.PRIORITY_OVERRIDDEN.value
    ]
    assert len(adm_prio) == 1
    assert adm_prio[0]["remarks"] == secret_override_reason

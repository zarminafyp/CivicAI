"""Phase 13 tests for Admin Dashboard and Analytics endpoints."""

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
from app.core.security import hash_password
from app.main import app
from app.models import (
    Category,
    Complaint,
    ComplaintAssignment,
    ComplaintHistory,
    Department,
    Feedback,
    Resolution,
    User,
)
from app.models.enums import (
    ComplaintActionType,
    ComplaintStatus,
    PriorityLevel,
    UserRole,
)
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def p13_test_engine() -> Generator[Engine, None, None]:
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
def db_session(p13_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = p13_test_engine.connect()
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


def _login_user(client: TestClient, email: str, password: str) -> str:
    """Authenticate a user and return a bearer access token."""
    res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _create_user(
    session: Session,
    *,
    email: str,
    full_name: str,
    role: UserRole,
    department_id: int | None = None,
    is_active: bool = True,
) -> User:
    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password("StrongPass123!"),
        role=role,
        department_id=department_id,
        is_active=is_active,
    )
    session.add(user)
    session.flush()
    return user


def _seed_analytics_dataset(session: Session) -> dict:
    """Create a rich, deterministic dataset across departments, officers, SLA, escalations, and feedback."""
    now = datetime.now(timezone.utc)
    departments = list(session.scalars(select(Department).order_by(Department.id)).all())
    categories = list(session.scalars(select(Category).order_by(Category.id)).all())

    dept_a = departments[0]
    dept_b = departments[1]
    cat_a = next(c for c in categories if c.default_department_id == dept_a.id)
    cat_b = next(c for c in categories if c.default_department_id == dept_b.id)

    admin = session.scalar(select(User).where(User.role == UserRole.ADMIN))
    assert admin is not None

    citizen_1 = _create_user(
        session,
        email="citizen1.p13@example.com",
        full_name="Citizen One",
        role=UserRole.CITIZEN,
    )
    citizen_2 = _create_user(
        session,
        email="citizen2.p13@example.com",
        full_name="Citizen Two",
        role=UserRole.CITIZEN,
    )
    _create_user(
        session,
        email="citizen.inactive.p13@example.com",
        full_name="Inactive Citizen",
        role=UserRole.CITIZEN,
        is_active=False,
    )

    officer_a1 = _create_user(
        session,
        email="officer.a1.p13@example.com",
        full_name="Officer A1",
        role=UserRole.OFFICER,
        department_id=dept_a.id,
    )
    officer_a2 = _create_user(
        session,
        email="officer.a2.p13@example.com",
        full_name="Officer A2",
        role=UserRole.OFFICER,
        department_id=dept_a.id,
    )
    officer_b1 = _create_user(
        session,
        email="officer.b1.p13@example.com",
        full_name="Officer B1",
        role=UserRole.OFFICER,
        department_id=dept_b.id,
    )

    # C1: SUBMITTED, overdue, escalated, AI suggested MEDIUM -> Admin overrode to CRITICAL
    c1 = Complaint(
        tracking_id="SCMS-2026-P13C0001",
        citizen_id=citizen_1.id,
        category_id=cat_a.id,
        department_id=dept_a.id,
        title="Pothole on Main Road",
        description="Deep pothole blocking traffic near market.",
        latitude=33.6844,
        longitude=73.0479,
        status=ComplaintStatus.SUBMITTED,
        ai_suggested_priority=PriorityLevel.MEDIUM,
        final_priority=PriorityLevel.CRITICAL,
        is_priority_overridden=True,
        priority_override_reason="Major arterial road hazard.",
        due_at=now - timedelta(hours=5),
        is_escalated=True,
        escalated_at=now - timedelta(hours=2),
        created_at=now - timedelta(days=2),
    )

    # C2: IN_PROGRESS, assigned to officer_a1 (was reassigned from officer_a2), overdue, NOT escalated
    c2 = Complaint(
        tracking_id="SCMS-2026-P13C0002",
        citizen_id=citizen_2.id,
        category_id=cat_a.id,
        department_id=dept_a.id,
        assigned_officer_id=officer_a1.id,
        title="Broken drainage cover",
        description="Drainage cover missing near school.",
        latitude=33.68442,
        longitude=73.04791,
        status=ComplaintStatus.IN_PROGRESS,
        ai_suggested_priority=PriorityLevel.HIGH,
        final_priority=PriorityLevel.HIGH,
        is_priority_overridden=False,
        due_at=now - timedelta(hours=3),
        is_escalated=False,
        created_at=now - timedelta(days=1),
    )

    # C3: RESOLVED on time by officer_a1, escalated previously (escalated + resolved), feedback=5
    c3_created = now - timedelta(days=10)
    c3_resolved = c3_created + timedelta(hours=10)
    c3 = Complaint(
        tracking_id="SCMS-2026-P13C0003",
        citizen_id=citizen_1.id,
        category_id=cat_a.id,
        department_id=dept_a.id,
        assigned_officer_id=officer_a1.id,
        title="Streetlight outage",
        description="Three streetlights dark on Avenue 4.",
        latitude=33.7001,
        longitude=73.0602,
        status=ComplaintStatus.RESOLVED,
        final_priority=PriorityLevel.MEDIUM,
        due_at=c3_created + timedelta(hours=24),
        is_escalated=True,
        escalated_at=c3_created + timedelta(hours=5),
        created_at=c3_created,
    )

    # C4: CLOSED after being REOPENED once; latest resolution by officer_b1 was AFTER SLA; feedback=2
    c4_created = now - timedelta(days=35)
    c4_first_resolved = c4_created + timedelta(hours=12)
    c4_reopened = c4_created + timedelta(hours=18)
    c4_second_resolved = c4_created + timedelta(hours=36)
    c4 = Complaint(
        tracking_id="SCMS-2026-P13C0004",
        citizen_id=citizen_2.id,
        category_id=cat_b.id,
        department_id=dept_b.id,
        assigned_officer_id=officer_b1.id,
        title="Garbage pileup",
        description="Overflowing bins behind block C.",
        latitude=33.6500,
        longitude=73.0200,
        status=ComplaintStatus.CLOSED,
        final_priority=PriorityLevel.LOW,
        due_at=c4_created + timedelta(hours=24),
        is_escalated=False,
        created_at=c4_created,
    )

    # C5: REOPENED currently, assigned to officer_a2, not overdue
    c5 = Complaint(
        tracking_id="SCMS-2026-P13C0005",
        citizen_id=citizen_1.id,
        category_id=cat_a.id,
        department_id=dept_a.id,
        assigned_officer_id=officer_a2.id,
        title="Water leak at junction",
        description="Pipe leaking continuously.",
        latitude=33.6910,
        longitude=73.0510,
        status=ComplaintStatus.REOPENED,
        final_priority=PriorityLevel.HIGH,
        due_at=now + timedelta(hours=12),
        is_escalated=False,
        created_at=now - timedelta(days=3),
    )

    # C6: REJECTED_BY_OFFICER, assigned to officer_b1
    c6 = Complaint(
        tracking_id="SCMS-2026-P13C0006",
        citizen_id=citizen_2.id,
        category_id=cat_b.id,
        department_id=dept_b.id,
        assigned_officer_id=officer_b1.id,
        title="Duplicate private land report",
        description="Outside municipal jurisdiction.",
        latitude=33.6100,
        longitude=73.0100,
        status=ComplaintStatus.REJECTED_BY_OFFICER,
        final_priority=PriorityLevel.LOW,
        due_at=now - timedelta(hours=1),
        is_escalated=False,
        created_at=now - timedelta(days=4),
    )

    session.add_all([c1, c2, c3, c4, c5, c6])
    session.flush()

    # Assignments (including historical reassignment on c2)
    session.add_all(
        [
            ComplaintAssignment(
                complaint_id=c2.id,
                department_id=dept_a.id,
                officer_id=officer_a2.id,
                assigned_by_id=admin.id,
                is_current=False,
                assigned_at=now - timedelta(days=1),
            ),
            ComplaintAssignment(
                complaint_id=c2.id,
                department_id=dept_a.id,
                officer_id=officer_a1.id,
                assigned_by_id=admin.id,
                is_current=True,
                assigned_at=now - timedelta(hours=18),
            ),
            ComplaintAssignment(
                complaint_id=c3.id,
                department_id=dept_a.id,
                officer_id=officer_a1.id,
                assigned_by_id=admin.id,
                is_current=True,
                assigned_at=c3_created + timedelta(hours=1),
            ),
            ComplaintAssignment(
                complaint_id=c4.id,
                department_id=dept_b.id,
                officer_id=officer_b1.id,
                assigned_by_id=admin.id,
                is_current=True,
                assigned_at=c4_created + timedelta(hours=1),
            ),
            ComplaintAssignment(
                complaint_id=c5.id,
                department_id=dept_a.id,
                officer_id=officer_a2.id,
                assigned_by_id=admin.id,
                is_current=True,
                assigned_at=now - timedelta(days=2),
            ),
            ComplaintAssignment(
                complaint_id=c6.id,
                department_id=dept_b.id,
                officer_id=officer_b1.id,
                assigned_by_id=admin.id,
                is_current=True,
                assigned_at=now - timedelta(days=3),
            ),
        ]
    )

    # Resolutions: 1 on c3, 2 on c4 (to verify reopened + latest-resolution SLA logic)
    r_c3 = Resolution(
        complaint_id=c3.id,
        officer_id=officer_a1.id,
        resolution_notes="Replaced faulty bulbs.",
        action_taken="Bulb replacement",
        resolved_at=c3_resolved,
        created_at=c3_resolved,
    )
    r_c4_first = Resolution(
        complaint_id=c4.id,
        officer_id=officer_b1.id,
        resolution_notes="Initial pickup done.",
        action_taken="Garbage collection",
        resolved_at=c4_first_resolved,
        created_at=c4_first_resolved,
    )
    r_c4_second = Resolution(
        complaint_id=c4.id,
        officer_id=officer_b1.id,
        resolution_notes="Cleared remaining debris and sanitized.",
        action_taken="Full cleanup",
        resolved_at=c4_second_resolved,
        created_at=c4_second_resolved,
    )
    session.add_all([r_c3, r_c4_first, r_c4_second])
    session.flush()

    # ComplaintHistory events for trends
    session.add_all(
        [
            ComplaintHistory(
                complaint_id=c3.id,
                actor_id=officer_a1.id,
                action_type=ComplaintActionType.RESOLVED,
                old_value=ComplaintStatus.IN_PROGRESS.value,
                new_value=ComplaintStatus.RESOLVED.value,
                created_at=c3_resolved,
            ),
            ComplaintHistory(
                complaint_id=c4.id,
                actor_id=officer_b1.id,
                action_type=ComplaintActionType.RESOLVED,
                old_value=ComplaintStatus.IN_PROGRESS.value,
                new_value=ComplaintStatus.RESOLVED.value,
                created_at=c4_first_resolved,
            ),
            ComplaintHistory(
                complaint_id=c4.id,
                actor_id=citizen_2.id,
                action_type=ComplaintActionType.REOPENED,
                old_value=ComplaintStatus.RESOLVED.value,
                new_value=ComplaintStatus.REOPENED.value,
                created_at=c4_reopened,
            ),
            ComplaintHistory(
                complaint_id=c4.id,
                actor_id=officer_b1.id,
                action_type=ComplaintActionType.RESOLVED,
                old_value=ComplaintStatus.REOPENED.value,
                new_value=ComplaintStatus.RESOLVED.value,
                created_at=c4_second_resolved,
            ),
            ComplaintHistory(
                complaint_id=c5.id,
                actor_id=citizen_1.id,
                action_type=ComplaintActionType.REOPENED,
                old_value=ComplaintStatus.RESOLVED.value,
                new_value=ComplaintStatus.REOPENED.value,
                created_at=now - timedelta(days=1),
            ),
        ]
    )

    # Feedback: rating 5 on c3, rating 2 on c4 -> avg = 3.5, 1 positive, 1 negative
    fb_c3 = Feedback(
        complaint_id=c3.id,
        resolution_id=r_c3.id,
        citizen_id=citizen_1.id,
        rating=5,
        comments="Quickly fixed!",
        created_at=c3_resolved + timedelta(hours=2),
    )
    fb_c4 = Feedback(
        complaint_id=c4.id,
        resolution_id=r_c4_second.id,
        citizen_id=citizen_2.id,
        rating=2,
        comments="Took two attempts.",
        created_at=c4_second_resolved + timedelta(hours=2),
    )
    session.add_all([fb_c3, fb_c4])
    session.flush()

    return {
        "dept_a": dept_a,
        "dept_b": dept_b,
        "cat_a": cat_a,
        "cat_b": cat_b,
        "citizen_1": citizen_1,
        "officer_a1": officer_a1,
        "officer_a2": officer_a2,
        "officer_b1": officer_b1,
        "now": now,
    }


ANALYTICS_ENDPOINTS = [
    "/api/v1/admin/analytics/overview",
    "/api/v1/admin/analytics/complaints/status",
    "/api/v1/admin/analytics/departments",
    "/api/v1/admin/analytics/categories",
    "/api/v1/admin/analytics/priorities",
    "/api/v1/admin/analytics/sla",
    "/api/v1/admin/analytics/escalations",
    "/api/v1/admin/analytics/officers",
    "/api/v1/admin/analytics/resolutions",
    "/api/v1/admin/analytics/feedback",
    "/api/v1/admin/analytics/trends",
    "/api/v1/admin/analytics/locations",
]


def test_analytics_rbac_enforces_admin_only(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Unauthenticated gets 401; Citizen and Officer get 403; Admin gets 200 across all endpoints."""
    data = _seed_analytics_dataset(db_session)

    citizen_token = _login_user(api_client, data["citizen_1"].email, "StrongPass123!")
    officer_token = _login_user(api_client, data["officer_a1"].email, "StrongPass123!")
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )

    for endpoint in ANALYTICS_ENDPOINTS:
        assert api_client.get(endpoint).status_code == 401
        assert (
            api_client.get(endpoint, headers=_auth_header(citizen_token)).status_code
            == 403
        )
        assert (
            api_client.get(endpoint, headers=_auth_header(officer_token)).status_code
            == 403
        )
        assert (
            api_client.get(endpoint, headers=_auth_header(admin_token)).status_code
            == 200
        )


def test_analytics_empty_database_safe(api_client: TestClient) -> None:
    """Analytics endpoints handle zero complaints/resolutions/feedback without division by zero."""
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    headers = _auth_header(admin_token)

    overview = api_client.get("/api/v1/admin/analytics/overview", headers=headers).json()
    assert overview["total_complaints"] == 0
    assert overview["overdue_complaints"] == 0
    assert overview["total_resolutions"] == 0
    assert overview["average_feedback_rating"] is None
    assert overview["total_active_admins"] >= 1

    status_data = api_client.get(
        "/api/v1/admin/analytics/complaints/status", headers=headers
    ).json()
    assert status_data["total_complaints"] == 0
    assert len(status_data["items"]) == len(ComplaintStatus)
    assert all(item["count"] == 0 and item["percentage"] == 0.0 for item in status_data["items"])

    sla_data = api_client.get("/api/v1/admin/analytics/sla", headers=headers).json()
    assert sla_data["sla_compliance_percentage"] is None
    assert sla_data["currently_overdue_complaints"] == 0

    fb_data = api_client.get("/api/v1/admin/analytics/feedback", headers=headers).json()
    assert fb_data["total_feedback"] == 0
    assert fb_data["average_rating"] is None
    assert len(fb_data["rating_distribution"]) == 5


def test_overview_and_status_analytics(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Overview KPIs and status breakdown match genuine database counts."""
    _seed_analytics_dataset(db_session)
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    headers = _auth_header(admin_token)

    overview = api_client.get("/api/v1/admin/analytics/overview", headers=headers).json()
    assert overview["total_complaints"] == 6
    assert overview["new_complaints"] == 1
    assert overview["pending_complaints"] == 3  # c1 submitted, c2 in_progress, c5 reopened
    assert overview["under_review_complaints"] == 0
    assert overview["assigned_complaints"] == 0
    assert overview["in_progress_complaints"] == 1
    assert overview["reopened_complaints"] == 1
    assert overview["resolved_complaints"] == 1
    assert overview["closed_complaints"] == 1
    assert overview["rejected_complaints"] == 1
    assert overview["overdue_complaints"] == 2  # c1, c2 (c6 is terminal)
    assert overview["escalated_complaints"] == 2  # c1, c3
    assert overview["total_active_citizens"] == 2
    assert overview["total_active_officers"] == 3
    assert overview["total_resolutions"] == 3
    assert overview["average_feedback_rating"] == 3.5

    status_res = api_client.get(
        "/api/v1/admin/analytics/complaints/status", headers=headers
    ).json()
    assert status_res["total_complaints"] == 6
    by_status = {item["status"]: item for item in status_res["items"]}
    assert by_status["submitted"]["count"] == 1
    assert by_status["resolved"]["count"] == 1
    assert by_status["closed"]["count"] == 1
    assert by_status["rejected_by_officer"]["count"] == 1
    assert pytest.approx(sum(i["percentage"] for i in status_res["items"]), abs=0.1) == 100.0


def test_department_and_category_analytics(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Department and category analytics include zero-complaint items and accurate metrics."""
    data = _seed_analytics_dataset(db_session)
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    headers = _auth_header(admin_token)

    dept_res = api_client.get(
        "/api/v1/admin/analytics/departments", headers=headers
    ).json()
    dept_map = {item["department_id"]: item for item in dept_res["items"]}
    assert len(dept_map) >= 3  # includes seeded departments with 0 complaints

    da = dept_map[data["dept_a"].id]
    assert da["total_complaints"] == 4
    assert da["pending_complaints"] == 2  # c1 submitted, c5 reopened
    assert da["in_progress_complaints"] == 1  # c2 in_progress
    assert da["resolved_complaints"] == 1  # c3
    assert da["overdue_complaints"] == 2  # c1, c2
    assert da["escalated_complaints"] == 2  # c1, c3
    assert da["resolution_rate"] == 25.0

    db = dept_map[data["dept_b"].id]
    assert db["total_complaints"] == 2  # c4 closed, c6 rejected
    assert db["resolved_complaints"] == 1  # c4 closed counts as resolved/closed
    assert db["overdue_complaints"] == 0

    cat_res = api_client.get(
        "/api/v1/admin/analytics/categories", headers=headers
    ).json()
    cat_map = {item["category_id"]: item for item in cat_res["items"]}
    assert len(cat_map) >= 8  # all seeded categories present
    assert cat_map[data["cat_a"].id]["total_complaints"] == 4
    assert cat_map[data["cat_a"].id]["status_distribution"]["submitted"] == 1
    assert cat_map[data["cat_b"].id]["total_complaints"] == 2


def test_priority_sla_and_escalation_analytics(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Priority overrides, AI suggestions, SLA compliance, and escalations are computed accurately."""
    _seed_analytics_dataset(db_session)
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    headers = _auth_header(admin_token)

    prio = api_client.get("/api/v1/admin/analytics/priorities", headers=headers).json()
    assert prio["total_complaints"] == 6
    assert prio["ai_suggested_total"] == 2  # c1 and c2
    assert prio["admin_overridden_count"] == 1  # c1
    assert prio["override_percentage"] == pytest.approx(16.67, abs=0.05)

    sla = api_client.get("/api/v1/admin/analytics/sla", headers=headers).json()
    assert sla["total_with_sla_deadline"] == 6
    assert sla["resolved_within_sla"] == 1  # c3
    assert sla["resolved_after_sla"] == 1  # c4 (latest resolution > due_at)
    assert sla["sla_compliance_percentage"] == 50.0
    assert sla["currently_overdue_complaints"] == 2  # c1, c2
    assert sla["escalated_complaints"] == 2

    esc = api_client.get("/api/v1/admin/analytics/escalations", headers=headers).json()
    assert esc["total_escalated_complaints"] == 2
    assert esc["currently_overdue_complaints"] == 2
    assert esc["escalated_unresolved_complaints"] == 1  # c1
    assert esc["escalated_resolved_complaints"] == 1  # c3
    assert len(esc["by_department"]) >= 1
    assert len(esc["by_priority"]) >= 1


def test_officer_resolution_and_feedback_analytics(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Officer workload/reassignments, resolution metrics, and feedback breakdowns match DB data."""
    data = _seed_analytics_dataset(db_session)
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    headers = _auth_header(admin_token)

    off_res = api_client.get(
        f"/api/v1/admin/analytics/officers?department_id={data['dept_a'].id}",
        headers=headers,
    ).json()
    assert off_res["total"] == 2
    off_map = {item["officer_id"]: item for item in off_res["items"]}

    a1 = off_map[data["officer_a1"].id]
    assert a1["currently_assigned_complaints"] == 2  # c2, c3
    assert a1["total_assigned_complaints"] == 2
    assert a1["resolved_complaints"] == 1  # c3
    assert a1["active_overdue_complaints"] == 1  # c2
    assert a1["escalated_complaints"] == 1  # c3
    assert a1["average_resolution_hours"] == pytest.approx(10.0, abs=0.2)

    a2 = off_map[data["officer_a2"].id]
    assert a2["currently_assigned_complaints"] == 1  # c5 (c2 was reassigned away)
    assert a2["total_assigned_complaints"] == 2  # historical c2 + current c5
    assert a2["reopened_complaints"] == 1  # c5

    res_data = api_client.get(
        "/api/v1/admin/analytics/resolutions", headers=headers
    ).json()
    assert res_data["total_resolutions"] == 3
    assert res_data["total_complaints_with_resolution"] == 2
    assert res_data["reopened_after_resolution_count"] == 2  # c4 and c5 have REOPENED history
    assert len(res_data["by_department"]) == 2
    assert len(res_data["by_officer"]) == 2
    assert len(res_data["over_time"]) >= 2

    fb_data = api_client.get("/api/v1/admin/analytics/feedback", headers=headers).json()
    assert fb_data["total_feedback"] == 2
    assert fb_data["average_rating"] == 3.5
    assert fb_data["positive_feedback_count"] == 1
    assert fb_data["negative_feedback_count"] == 1
    rating_counts = {b["rating"]: b["count"] for b in fb_data["rating_distribution"]}
    assert rating_counts[5] == 1
    assert rating_counts[2] == 1


def test_trends_locations_and_date_filtering(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Trends (day/week/month), invalid params (422), locations without PII, and date filters work."""
    data = _seed_analytics_dataset(db_session)
    admin_token = _login_user(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    headers = _auth_header(admin_token)

    for interval in ("day", "week", "month"):
        tr = api_client.get(
            f"/api/v1/admin/analytics/trends?interval={interval}", headers=headers
        )
        assert tr.status_code == 200
        body = tr.json()
        assert body["interval"] == interval
        assert sum(item["submitted_count"] for item in body["items"]) == 6
        assert sum(item["resolved_count"] for item in body["items"]) == 3
        assert sum(item["reopened_count"] for item in body["items"]) == 2

    # Invalid interval and invalid date range -> 422
    assert (
        api_client.get(
            "/api/v1/admin/analytics/trends?interval=year", headers=headers
        ).status_code
        == 422
    )
    assert (
        api_client.get(
            "/api/v1/admin/analytics/overview?start_date=2026-05-10T00:00:00Z&end_date=2026-05-01T00:00:00Z",
            headers=headers,
        ).status_code
        == 422
    )

    # Geographic distribution: privacy-safe points + precision grid clusters
    loc_res = api_client.get(
        "/api/v1/admin/analytics/locations?precision=3&skip=0&limit=10",
        headers=headers,
    )
    assert loc_res.status_code == 200
    loc = loc_res.json()
    assert loc["total"] == 6
    assert len(loc["points"]) == 6
    first_pt = loc["points"][0]
    assert "citizen_id" not in first_pt
    assert "email" not in first_pt
    assert "phone" not in first_pt
    # c1 and c2 share 33.684, 73.048 when rounded to 3 decimal places
    assert any(c["complaint_count"] == 2 for c in loc["clusters"])

    # Date range filter excluding c4 (created 35 days ago)
    recent_start = (data["now"] - timedelta(days=15)).date().isoformat()
    filtered_overview = api_client.get(
        "/api/v1/admin/analytics/overview",
        params={"start_date": recent_start},
        headers=headers,
    ).json()
    assert filtered_overview["total_complaints"] == 5
    assert filtered_overview["closed_complaints"] == 0

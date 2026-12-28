"""Comprehensive tests for CivicAI Admin Phase 2 endpoints (Priorities 1-6)."""

import csv
import io
from collections.abc import Generator
from datetime import date, datetime, timedelta, timezone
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
    AIAnalysis,
    Category,
    Complaint,
    Department,
    DuplicateMatch,
    Feedback,
    Resolution,
    User,
)
from app.models.enums import (
    AIAnalysisStatus,
    AITaskType,
    ComplaintStatus,
    DuplicateReviewStatus,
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
def admin_p2_engine() -> Generator[Engine, None, None]:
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
def db_session(admin_p2_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = admin_p2_engine.connect()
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
    """Provide a FastAPI TestClient wired to isolated DB with AI modes safely off."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "off")
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "off")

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


def _create_user(
    session: Session,
    *,
    full_name: str,
    email: str,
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


def _seed_admin_p2_data(session: Session) -> dict:
    """Create deterministic complaints, users, duplicates, AI runs, resolutions, and feedback."""
    now = datetime.now(timezone.utc)
    departments = list(session.scalars(select(Department).order_by(Department.id)).all())
    categories = list(session.scalars(select(Category).order_by(Category.id)).all())

    dept_a, dept_b = departments[0], departments[1]
    cat_a = next(c for c in categories if c.default_department_id == dept_a.id)
    cat_b = next(c for c in categories if c.default_department_id == dept_b.id)

    admin = session.scalar(select(User).where(User.role == UserRole.ADMIN))
    assert admin is not None

    citizen = _create_user(
        session,
        full_name="Ayesha Citizen",
        email="ayesha.p2@example.com",
        role=UserRole.CITIZEN,
    )
    inactive_citizen = _create_user(
        session,
        full_name="Inactive Citizen P2",
        email="inactive.p2@example.com",
        role=UserRole.CITIZEN,
        is_active=False,
    )
    officer_a = _create_user(
        session,
        full_name="Officer Tariq A",
        email="tariq.p2@example.com",
        role=UserRole.OFFICER,
        department_id=dept_a.id,
    )
    officer_b = _create_user(
        session,
        full_name="Officer Sana B",
        email="sana.p2@example.com",
        role=UserRole.OFFICER,
        department_id=dept_b.id,
    )

    c1 = Complaint(
        tracking_id="SCMS-2026-ADM20001",
        citizen_id=citizen.id,
        category_id=cat_a.id,
        department_id=dept_a.id,
        assigned_officer_id=officer_a.id,
        title="=SUM(1+1) Escalated Main Road Hazard",
        description="Large crater on main road causing danger.",
        latitude=33.6844,
        longitude=73.0479,
        incident_date=date(2026, 12, 10),
        status=ComplaintStatus.IN_PROGRESS,
        ai_suggested_category_id=cat_a.id,
        final_priority=PriorityLevel.CRITICAL,
        is_priority_overridden=True,
        priority_override_reason="Verified arterial emergency.",
        due_at=now - timedelta(hours=2),
        is_escalated=True,
        escalated_at=now - timedelta(hours=1),
        created_at=now - timedelta(days=2),
    )
    c2 = Complaint(
        tracking_id="SCMS-2026-ADM20002",
        citizen_id=citizen.id,
        category_id=cat_a.id,
        department_id=dept_a.id,
        assigned_officer_id=None,
        title="Duplicate Road Hazard Report",
        description="Same arterial road crater reported without date.",
        latitude=33.6845,
        longitude=73.0480,
        incident_date=None,
        status=ComplaintStatus.SUBMITTED,
        final_priority=PriorityLevel.MEDIUM,
        due_at=now + timedelta(hours=24),
        is_escalated=False,
        created_at=now - timedelta(days=1),
    )
    c3 = Complaint(
        tracking_id="SCMS-2026-ADM20003",
        citizen_id=citizen.id,
        category_id=cat_b.id,
        department_id=dept_b.id,
        assigned_officer_id=officer_b.id,
        title="Resolved Garbage Accumulation",
        description="Waste pile cleared behind commercial market.",
        latitude=33.7000,
        longitude=73.0600,
        incident_date=date(2026, 11, 20),
        status=ComplaintStatus.RESOLVED,
        final_priority=PriorityLevel.LOW,
        due_at=now - timedelta(days=10),
        is_escalated=False,
        created_at=now - timedelta(days=20),
    )
    session.add_all([c1, c2, c3])
    session.flush()

    res_c3 = Resolution(
        complaint_id=c3.id,
        officer_id=officer_b.id,
        resolution_notes="Cleared waste and sanitized area.",
        action_taken="Full waste removal.",
        resolved_at=now - timedelta(days=18),
        created_at=now - timedelta(days=18),
    )
    session.add(res_c3)
    session.flush()

    fb_c3 = Feedback(
        complaint_id=c3.id,
        resolution_id=res_c3.id,
        citizen_id=citizen.id,
        rating=5,
        comments="Prompt waste cleanup!",
        created_at=now - timedelta(days=17),
    )
    session.add(fb_c3)

    dup_flagged = DuplicateMatch(
        complaint_id=c2.id,
        matched_complaint_id=c1.id,
        similarity_score=0.9125,
        model_name="civic-dup-e5-qp_swapped-cosentloss-v2.1",
        is_placeholder=False,
        review_status=DuplicateReviewStatus.FLAGGED,
    )
    dup_dismissed = DuplicateMatch(
        complaint_id=c3.id,
        matched_complaint_id=c1.id,
        similarity_score=0.615,
        model_name="civic-dup-e5-qp_swapped-cosentloss-v2.1",
        is_placeholder=False,
        review_status=DuplicateReviewStatus.DISMISSED,
        reviewed_by_id=admin.id,
        reviewed_at=now - timedelta(days=1),
    )
    session.add_all([dup_flagged, dup_dismissed])

    ai_xlmr = AIAnalysis(
        complaint_id=c1.id,
        task_type=AITaskType.TEXT_CLASSIFICATION,
        model_name="xlm-roberta-base-scms",
        model_version="exp03_lr3e5_wd001_s42_s1024",
        is_placeholder=False,
        status=AIAnalysisStatus.COMPLETED,
        predicted_label=cat_a.name,
        confidence_score=0.95,
        details={"mode": "real", "inference_ms": 120.0},
        analyzed_at=now,
    )
    ai_dup_ok = AIAnalysis(
        complaint_id=c2.id,
        task_type=AITaskType.DUPLICATE_DETECTION,
        model_name="civic-dup-e5-qp_swapped-cosentloss-v2.1",
        model_version="civic-dup-e5-qp_swapped-cosentloss-v2.1",
        is_placeholder=False,
        status=AIAnalysisStatus.COMPLETED,
        predicted_label="flagged_for_review",
        confidence_score=0.9125,
        details={"mode": "real", "inference_ms": 85.0, "date_conflicts_skipped_count": 2},
        analyzed_at=now,
    )
    ai_dup_fail = AIAnalysis(
        complaint_id=c3.id,
        task_type=AITaskType.DUPLICATE_DETECTION,
        model_name="civic-dup-e5-qp_swapped-cosentloss-v2.1",
        model_version="civic-dup-e5-qp_swapped-cosentloss-v2.1",
        is_placeholder=False,
        status=AIAnalysisStatus.FAILED,
        error_message="Simulated AI error",
        details={"mode": "real"},
        analyzed_at=now,
    )
    session.add_all([ai_xlmr, ai_dup_ok, ai_dup_fail])
    session.flush()

    return {
        "dept_a": dept_a,
        "dept_b": dept_b,
        "cat_a": cat_a,
        "cat_b": cat_b,
        "admin": admin,
        "citizen": citizen,
        "inactive_citizen": inactive_citizen,
        "officer_a": officer_a,
        "officer_b": officer_b,
        "c1": c1,
        "c2": c2,
        "c3": c3,
        "fb_c3": fb_c3,
        "dup_flagged": dup_flagged,
        "dup_dismissed": dup_dismissed,
        "now": now,
    }


def test_priority1_admin_complaint_filters_and_detail(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Priority 1: Admin complaint filters (search, priority, escalated, officer, dates) & /{id}."""
    data = _seed_admin_p2_data(db_session)
    cit_hdr = _login(api_client, data["citizen"].email, "StrongPass123!")
    off_hdr = _login(api_client, data["officer_a"].email, "StrongPass123!")
    adm_hdr = _login(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)

    # Search by tracking_id and title
    by_trk = api_client.get(
        "/api/v1/admin/complaints",
        params={"search": "ADM20001"},
        headers=adm_hdr,
    )
    assert by_trk.status_code == 200
    assert by_trk.json()["total"] == 1
    assert by_trk.json()["items"][0]["id"] == data["c1"].id

    by_title = api_client.get(
        "/api/v1/admin/complaints",
        params={"search": "Duplicate Road"},
        headers=adm_hdr,
    )
    assert by_title.status_code == 200
    assert by_title.json()["total"] == 1
    assert by_title.json()["items"][0]["id"] == data["c2"].id

    # Priority + escalated + officer filters
    by_prio_esc = api_client.get(
        "/api/v1/admin/complaints",
        params={
            "priority": "critical",
            "is_escalated": True,
            "assigned_officer_id": data["officer_a"].id,
        },
        headers=adm_hdr,
    )
    assert by_prio_esc.status_code == 200
    assert by_prio_esc.json()["total"] == 1
    assert by_prio_esc.json()["items"][0]["id"] == data["c1"].id

    # Date range filter excluding c3 (20 days ago)
    recent_start = (data["now"] - timedelta(days=5)).date().isoformat()
    recent = api_client.get(
        "/api/v1/admin/complaints",
        params={"start_date": recent_start},
        headers=adm_hdr,
    )
    assert recent.status_code == 200
    assert recent.json()["total"] == 2

    # Invalid date range -> 422
    bad_range = api_client.get(
        "/api/v1/admin/complaints",
        params={"start_date": "2026-12-20", "end_date": "2026-12-01"},
        headers=adm_hdr,
    )
    assert bad_range.status_code == 422

    # Direct HTTP tests for GET /api/v1/admin/complaints/{complaint_id}
    cid = data["c1"].id
    assert api_client.get(f"/api/v1/admin/complaints/{cid}").status_code == 401
    assert (
        api_client.get(f"/api/v1/admin/complaints/{cid}", headers=cit_hdr).status_code == 403
    )
    assert (
        api_client.get(f"/api/v1/admin/complaints/{cid}", headers=off_hdr).status_code == 403
    )
    assert (
        api_client.get("/api/v1/admin/complaints/999999", headers=adm_hdr).status_code == 404
    )

    detail = api_client.get(f"/api/v1/admin/complaints/{cid}", headers=adm_hdr)
    assert detail.status_code == 200
    body = detail.json()
    assert body["id"] == cid
    assert body["is_priority_overridden"] is True
    assert body["priority_override_reason"] == "Verified arterial emergency."


def test_priority2_admin_user_management_pagination_filters_and_patch(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Priority 2: Paginated/filtered /admin/users, GET /admin/users/{id}, and safe PATCH."""
    data = _seed_admin_p2_data(db_session)
    cit_hdr = _login(api_client, data["citizen"].email, "StrongPass123!")
    off_hdr = _login(api_client, data["officer_a"].email, "StrongPass123!")
    adm_hdr = _login(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)

    # RBAC on list/get/patch
    assert api_client.get("/api/v1/admin/users").status_code == 401
    assert api_client.get("/api/v1/admin/users", headers=cit_hdr).status_code == 403
    assert api_client.get("/api/v1/admin/users", headers=off_hdr).status_code == 403
    assert (
        api_client.get(f"/api/v1/admin/users/{data['citizen'].id}", headers=cit_hdr).status_code
        == 403
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/users/{data['citizen'].id}",
            headers=off_hdr,
            json={"full_name": "Blocked"},
        ).status_code
        == 403
    )

    # Paginated list + search + is_active
    list_res = api_client.get(
        "/api/v1/admin/users",
        params={"search": "Ayesha", "is_active": True, "skip": 0, "limit": 10},
        headers=adm_hdr,
    )
    assert list_res.status_code == 200
    list_body = list_res.json()
    assert set(list_body.keys()) == {"items", "total", "skip", "limit"}
    assert list_body["total"] == 1
    assert list_body["items"][0]["id"] == data["citizen"].id
    assert "password_hash" not in list_body["items"][0]

    inactive_res = api_client.get(
        "/api/v1/admin/users",
        params={"is_active": False},
        headers=adm_hdr,
    )
    assert inactive_res.status_code == 200
    assert inactive_res.json()["total"] == 1
    assert inactive_res.json()["items"][0]["id"] == data["inactive_citizen"].id

    # GET /api/v1/admin/users/{user_id}
    get_u = api_client.get(f"/api/v1/admin/users/{data['citizen'].id}", headers=adm_hdr)
    assert get_u.status_code == 200
    assert get_u.json()["email"] == data["citizen"].email
    assert api_client.get("/api/v1/admin/users/999999", headers=adm_hdr).status_code == 404

    # PATCH /admin/users/{id} forbids role escalation, password, or email change
    for forbidden_payload in (
        {"role": "admin"},
        {"password": "NewPassword123!"},
        {"email": "hacked@example.com"},
    ):
        rej = api_client.patch(
            f"/api/v1/admin/users/{data['citizen'].id}",
            headers=adm_hdr,
            json=forbidden_payload,
        )
        assert rej.status_code == 422

    # Self-deactivation blocked
    self_res = api_client.patch(
        f"/api/v1/admin/users/{data['admin'].id}",
        headers=adm_hdr,
        json={"is_active": False},
    )
    assert self_res.status_code == 400

    # Citizen cannot be assigned a department
    dept_cit = api_client.patch(
        f"/api/v1/admin/users/{data['citizen'].id}",
        headers=adm_hdr,
        json={"department_id": data["dept_a"].id},
    )
    assert dept_cit.status_code == 400

    # Safe citizen update works
    upd_cit = api_client.patch(
        f"/api/v1/admin/users/{data['citizen'].id}",
        headers=adm_hdr,
        json={"full_name": "Ayesha Updated", "phone": "+92-300-1112233"},
    )
    assert upd_cit.status_code == 200
    assert upd_cit.json()["full_name"] == "Ayesha Updated"
    assert upd_cit.json()["role"] == "citizen"

    # Reassigning Officer department via PATCH /admin/users/{id} unassigns open complaint in old dept
    upd_off = api_client.patch(
        f"/api/v1/admin/users/{data['officer_a'].id}",
        headers=adm_hdr,
        json={"department_id": data["dept_b"].id},
    )
    assert upd_off.status_code == 200
    assert upd_off.json()["department_id"] == data["dept_b"].id
    db_session.refresh(data["c1"])
    assert data["c1"].assigned_officer_id is None


def test_priority3_and_4_global_duplicate_queue_ai_and_duplicate_analytics(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Priority 3 & 4: /admin/duplicates, /admin/analytics/ai, and /admin/analytics/duplicates."""
    adm_hdr = _login(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)

    # Empty-DB safety checks
    empty_q = api_client.get("/api/v1/admin/duplicates", headers=adm_hdr)
    assert empty_q.status_code == 200
    assert empty_q.json()["total"] == 0 and empty_q.json()["items"] == []

    empty_dup_stats = api_client.get("/api/v1/admin/analytics/duplicates", headers=adm_hdr)
    assert empty_dup_stats.status_code == 200
    assert empty_dup_stats.json()["total_matches"] == 0
    assert empty_dup_stats.json()["average_similarity_score"] is None

    empty_ai_stats = api_client.get("/api/v1/admin/analytics/ai", headers=adm_hdr)
    assert empty_ai_stats.status_code == 200
    models_map = {m["model_key"]: m for m in empty_ai_stats.json()["models"]}
    assert models_map["xgboost_priority_prediction"]["integration_status"] == "not_integrated"
    assert models_map["yolo_image_detection"]["integration_status"] == "not_integrated"

    # Populate deterministic dataset
    data = _seed_admin_p2_data(db_session)
    cit_hdr = _login(api_client, data["citizen"].email, "StrongPass123!")
    off_hdr = _login(api_client, data["officer_a"].email, "StrongPass123!")

    # RBAC checks
    for ep in (
        "/api/v1/admin/duplicates",
        "/api/v1/admin/analytics/ai",
        "/api/v1/admin/analytics/duplicates",
    ):
        assert api_client.get(ep).status_code == 401
        assert api_client.get(ep, headers=cit_hdr).status_code == 403
        assert api_client.get(ep, headers=off_hdr).status_code == 403

    # Filter global duplicate queue
    q_flagged = api_client.get(
        "/api/v1/admin/duplicates",
        params={"review_status": "flagged", "date_uncertain": True, "min_similarity": 0.8},
        headers=adm_hdr,
    )
    assert q_flagged.status_code == 200
    q_body = q_flagged.json()
    assert q_body["total"] == 1
    item = q_body["items"][0]
    assert item["complaint_tracking_id"] == data["c2"].tracking_id
    assert item["matched_complaint_tracking_id"] == data["c1"].tracking_id
    assert item["date_assessment"]["date_uncertain"] is True
    assert item["date_assessment"]["requires_human_review"] is True

    # Review status via existing review endpoint does not auto-merge
    rev = api_client.patch(
        f"/api/v1/admin/complaints/{data['c2'].id}/duplicates/{item['id']}/review",
        headers=adm_hdr,
        json={"review_status": "confirmed_duplicate"},
    )
    assert rev.status_code == 200
    db_session.refresh(data["c2"])
    assert data["c2"].status == ComplaintStatus.SUBMITTED

    # Duplicate analytics reflects real counts + date conflicts suppressed
    dup_stats = api_client.get("/api/v1/admin/analytics/duplicates", headers=adm_hdr).json()
    assert dup_stats["total_matches"] == 2
    assert dup_stats["confirmed_duplicate_count"] == 1
    assert dup_stats["dismissed_count"] == 1
    assert dup_stats["flagged_count"] == 0
    assert dup_stats["total_detection_runs"] == 2
    assert dup_stats["completed_detection_runs"] == 1
    assert dup_stats["failed_detection_runs"] == 1
    assert dup_stats["date_conflicts_suppressed_count"] == 2

    # AI analytics reflects real DB counts and explicit integration status
    ai_stats = api_client.get("/api/v1/admin/analytics/ai", headers=adm_hdr).json()
    assert ai_stats["total_complaints"] == 3
    assert ai_stats["complaints_with_ai_suggested_category"] == 1
    assert ai_stats["complaints_with_ai_suggested_priority"] == 0
    assert ai_stats["total_ai_analysis_records"] == 3
    m = {x["model_key"]: x for x in ai_stats["models"]}
    assert m["xlmr_text_classification"]["integration_status"] == "integrated"
    assert m["xlmr_text_classification"]["completed_runs"] == 1
    assert m["e5_duplicate_detection"]["integration_status"] == "integrated"
    assert m["e5_duplicate_detection"]["failed_runs"] == 1
    assert m["dbscan_hotspot_detection"]["integration_status"] == "integrated"
    assert m["xgboost_priority_prediction"]["integration_status"] == "not_integrated"
    assert m["yolo_image_detection"]["integration_status"] == "not_integrated"


def test_priority5_and_6_admin_feedback_and_report_exports(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Priority 5 & 6: Admin feedback listing/detail and CSV/JSON privacy-safe report exports."""
    data = _seed_admin_p2_data(db_session)
    cit_hdr = _login(api_client, data["citizen"].email, "StrongPass123!")
    off_hdr = _login(api_client, data["officer_a"].email, "StrongPass123!")
    adm_hdr = _login(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)

    # RBAC checks
    for ep in (
        "/api/v1/admin/feedback",
        f"/api/v1/admin/complaints/{data['c3'].id}/feedback",
        "/api/v1/admin/reports/complaints/export",
    ):
        assert api_client.get(ep).status_code == 401
        assert api_client.get(ep, headers=cit_hdr).status_code == 403
        assert api_client.get(ep, headers=off_hdr).status_code == 403

    # Admin global feedback list & filters
    fb_res = api_client.get(
        "/api/v1/admin/feedback",
        params={"min_rating": 4, "department_id": data["dept_b"].id, "officer_id": data["officer_b"].id},
        headers=adm_hdr,
    )
    assert fb_res.status_code == 200
    fb_body = fb_res.json()
    assert fb_body["total"] == 1
    assert fb_body["items"][0]["tracking_id"] == data["c3"].tracking_id
    assert fb_body["items"][0]["rating"] == 5
    assert fb_body["items"][0]["officer_name"] == data["officer_b"].full_name

    # Invalid rating bounds -> 422
    assert (
        api_client.get(
            "/api/v1/admin/feedback",
            params={"min_rating": 5, "max_rating": 2},
            headers=adm_hdr,
        ).status_code
        == 422
    )

    # Admin complaint-specific feedback
    c_fb = api_client.get(
        f"/api/v1/admin/complaints/{data['c3'].id}/feedback",
        headers=adm_hdr,
    )
    assert c_fb.status_code == 200
    assert len(c_fb.json()) == 1
    assert (
        api_client.get("/api/v1/admin/complaints/999999/feedback", headers=adm_hdr).status_code
        == 404
    )

    # JSON complaint export (filtered, privacy-safe)
    json_exp = api_client.get(
        "/api/v1/admin/reports/complaints/export",
        params={"format": "json", "is_escalated": True},
        headers=adm_hdr,
    )
    assert json_exp.status_code == 200
    exp_body = json_exp.json()
    assert exp_body["total_matching"] == 1
    assert exp_body["exported_count"] == 1
    row = exp_body["items"][0]
    assert row["tracking_id"] == data["c1"].tracking_id
    assert "citizen_email" not in row and "email" not in row

    # CSV export neutralizes formula injection ('=SUM...) and omits citizen PII
    csv_exp = api_client.get(
        "/api/v1/admin/reports/complaints/export",
        params={"format": "csv"},
        headers=adm_hdr,
    )
    assert csv_exp.status_code == 200
    assert csv_exp.headers["content-type"].startswith("text/csv")
    assert "ayesha.p2@example.com" not in csv_exp.text
    parsed = list(csv.DictReader(io.StringIO(csv_exp.text)))
    assert len(parsed) == 3
    c1_csv = next(r for r in parsed if r["tracking_id"] == data["c1"].tracking_id)
    assert c1_csv["title"].startswith("'=SUM(1+1)")

    # Invalid export format -> 422
    assert (
        api_client.get(
            "/api/v1/admin/reports/complaints/export",
            params={"format": "xml"},
            headers=adm_hdr,
        ).status_code
        == 422
    )

"""Tests for Sentence Transformer v2.1 duplicate detection, incident_date safety, and review RBAC."""

from collections.abc import Generator
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.ai.providers import st_duplicate_detector
from app.ai.schemas import DuplicateCandidateScore, DuplicateDetectionResult
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import AIAnalysis, Category, Complaint, DuplicateMatch, User
from app.models.enums import (
    AIAnalysisStatus,
    AITaskType,
    ComplaintStatus,
    DuplicateReviewStatus,
    UserRole,
)
from app.scripts.seed_data import seed_all
from app.services import ai_duplicate_service

V21_MODEL_DIR = Path(r"D:\New folder\Ai models\semantic_duplicate_training_v2_1\results_v2_1")
HAS_V21_CHECKPOINT = (V21_MODEL_DIR / "final_model" / "model.safetensors").is_file()


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def dup_test_engine() -> Generator[Engine, None, None]:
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
def db_session(dup_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = dup_test_engine.connect()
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
    """Provide a FastAPI TestClient wired to isolated DB and safe default AI modes."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "AI_TEXT_MODE", "off")
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "placeholder")

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _register_and_login_citizen(client: TestClient, email: str) -> dict[str, str]:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Duplicate Test Citizen",
            "email": email,
            "password": "StrongPass123!",
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPass123!"},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _login_user(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _get_category(session: Session, name: str) -> Category:
    cat = session.scalar(select(Category).where(Category.name == name))
    assert cat is not None
    return cat


def test_incident_date_validation_and_backward_compatibility(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Optional incident_date persists cleanly, rejects future dates, and keeps created_at separate."""
    cit_hdr = _register_and_login_citizen(api_client, "inc.date@example.com")
    roads = _get_category(db_session, "Roads")

    # 1. Backward compatible: omitted incident_date -> NULL
    r_omitted = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Road surface cracked",
            "description": "Long crack on sector street near main junction.",
            "category_id": roads.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert r_omitted.status_code == 201, r_omitted.text
    assert r_omitted.json()["incident_date"] is None

    # 2. Valid historical incident_date persists separately from created_at
    past_day = date(2026, 12, 10)
    r_dated = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Pothole near gate 2",
            "description": "Large pothole developed last week outside gate 2.",
            "category_id": roads.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": past_day.isoformat(),
        },
    )
    assert r_dated.status_code == 201, r_dated.text
    body = r_dated.json()
    assert body["incident_date"] == "2026-12-10"
    assert body["created_at"] != body["incident_date"]

    # 3. Future incident_date -> 422 validation error
    future_day = (datetime.now(timezone.utc).date() + timedelta(days=2)).isoformat()
    r_future = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Future event complaint",
            "description": "Attempting to submit an incident date in the future.",
            "category_id": roads.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": future_day,
        },
    )
    assert r_future.status_code == 422


def test_duplicate_modes_off_placeholder_and_failure_safety(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Off, placeholder, invalid model path, and DB savepoint errors never break complaint creation."""
    cit_hdr = _register_and_login_citizen(api_client, "dup.modes@example.com")
    water = _get_category(db_session, "Water")

    # Seed an existing complaint
    base_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Burst water line on Street 7",
            "description": "Clean drinking water flooding Street 7 intersection.",
            "category_id": water.id,
            "latitude": 33.69,
            "longitude": 73.05,
        },
    )
    assert base_res.status_code == 201

    # Mode 'off' creates no matches and no AIAnalysis
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "off")
    off_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Burst water line on Street 7",
            "description": "Clean drinking water flooding Street 7 intersection.",
            "category_id": water.id,
            "latitude": 33.69,
            "longitude": 73.05,
        },
    )
    assert off_res.status_code == 201
    assert db_session.scalars(
        select(DuplicateMatch).where(DuplicateMatch.complaint_id == off_res.json()["id"])
    ).all() == []

    # Real mode with nonexistent path -> records FAILED AIAnalysis, still creates complaint
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "real")
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODEL_PATH", "Z:/nonexistent/v2_1_missing")
    st_duplicate_detector.clear_duplicate_cache()

    fail_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Burst water line on Street 7 again",
            "description": "Water gushing out of broken main pipe on Street 7.",
            "category_id": water.id,
            "latitude": 33.69,
            "longitude": 73.05,
        },
    )
    assert fail_res.status_code == 201
    fail_cid = fail_res.json()["id"]
    audit = db_session.scalar(
        select(AIAnalysis).where(
            AIAnalysis.complaint_id == fail_cid,
            AIAnalysis.task_type == AITaskType.DUPLICATE_DETECTION,
        )
    )
    assert audit is not None
    assert audit.status == AIAnalysisStatus.FAILED
    assert "Z:/" not in (audit.error_message or "")

    # Simulated DB flush error during AI persistence leaves complaint intact
    original_flush = db_session.flush

    def _failing_dup_flush(*args, **kwargs) -> None:
        if any(isinstance(obj, AIAnalysis) for obj in db_session.new):
            raise OperationalError("INSERT INTO ai_analyses ...", {}, Exception("simulated err"))
        return original_flush(*args, **kwargs)

    monkeypatch.setattr(db_session, "flush", _failing_dup_flush)
    err_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Broken pipe on Street 7",
            "description": "Water spilling near corner shop on Street 7.",
            "category_id": water.id,
            "latitude": 33.69,
            "longitude": 73.05,
        },
    )
    assert err_res.status_code == 201
    assert db_session.scalar(select(Complaint).where(Complaint.id == err_res.json()["id"])) is not None


def test_date_conflict_window_missing_dates_and_gps_filter_with_mocked_scorer(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify date-conflict suppression, missing-date human review, same-date flagging, and GPS cutoff."""
    cit_hdr = _register_and_login_citizen(api_client, "dup.rules@example.com")
    sewerage = _get_category(db_session, "Sewerage")

    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "real")
    monkeypatch.setattr(settings, "AI_DUPLICATE_THRESHOLD", 0.51)
    monkeypatch.setattr(settings, "AI_DUPLICATE_DATE_CONFLICT_DAYS", 0)
    monkeypatch.setattr(settings, "AI_DUPLICATE_MAX_DISTANCE_KM", None)

    def _high_sim_scorer(source_text, candidates, **_kwargs) -> DuplicateDetectionResult:
        return DuplicateDetectionResult(
            status=AIAnalysisStatus.COMPLETED,
            is_placeholder=False,
            model_name="civic-dup-e5-qp_swapped-cosentloss-v2.1",
            model_version="civic-dup-e5-qp_swapped-cosentloss-v2.1",
            scores=[
                DuplicateCandidateScore(matched_complaint_id=cid, similarity_score=0.91)
                for cid, _ in candidates
            ],
            details={"mode": "real", "candidates_evaluated": len(candidates)},
        )

    monkeypatch.setattr(ai_duplicate_service, "detect_duplicates_v21", _high_sim_scorer)

    # Seed C1 with Dec 10 and C2 with NULL incident_date
    c1_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Sewer blockage outside Madina Medical Store",
            "description": "Sewer line blocked on Link Road.",
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": "2026-12-10",
        },
    )
    c2_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Undated sewer overflow outside Madina Medical Store",
            "description": "Manhole overflowing outside Madina Medical Store on Link Road.",
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert c1_res.status_code == 201 and c2_res.status_code == 201
    c1_id = c1_res.json()["id"]
    c2_id = c2_res.json()["id"]

    # Submitting C3 on Dec 18:
    # - Conflicts with C1 (Dec 10 vs Dec 18 -> suppressed!)
    # - Uncertain with C2 (NULL vs Dec 18 -> flagged for mandatory human review!)
    c3_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Sewer blockage outside Madina Medical Store Dec 18",
            "description": "Sewer line blocked outside Madina Medical Store on Link Road.",
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": "2026-12-18",
        },
    )
    assert c3_res.status_code == 201
    c3_id = c3_res.json()["id"]

    matches_c3 = db_session.scalars(
        select(DuplicateMatch).where(DuplicateMatch.complaint_id == c3_id)
    ).all()
    matched_ids = {m.matched_complaint_id for m in matches_c3}
    assert c1_id not in matched_ids  # Date conflict suppressed!
    assert c2_id in matched_ids  # Missing date still flagged for human review!
    assert all(m.review_status == DuplicateReviewStatus.FLAGGED for m in matches_c3)

    audit_c3 = db_session.scalar(
        select(AIAnalysis).where(
            AIAnalysis.complaint_id == c3_id,
            AIAnalysis.task_type == AITaskType.DUPLICATE_DETECTION,
        )
    )
    assert audit_c3 is not None
    assert audit_c3.details["date_conflicts_skipped_count"] == 1
    assert audit_c3.details["date_conflicts_skipped"][0]["matched_complaint_id"] == c1_id

    # Same-date complaint (Dec 10) flags C1 and keeps optional GPS radius working
    monkeypatch.setattr(settings, "AI_DUPLICATE_MAX_DISTANCE_KM", 1.0)
    c4_res = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Blocked drain near Madina Medical Store far GPS",
            "description": "Drain overflowing same day.",
            "category_id": sewerage.id,
            "latitude": 34.5000,  # ~90km away -> filtered by GPS radius when enabled
            "longitude": 73.5000,
            "incident_date": "2026-12-10",
        },
    )
    assert c4_res.status_code == 201
    assert db_session.scalars(
        select(DuplicateMatch).where(DuplicateMatch.complaint_id == c4_res.json()["id"])
    ).all() == []


def test_duplicate_review_endpoints_rbac_and_no_auto_merge(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Admin and same-dept Officer can list and review duplicate suggestions; never auto-merges."""
    sewerage = _get_category(db_session, "Sewerage")
    roads = _get_category(db_session, "Roads")

    officer_same = User(
        full_name="Sanitation Officer",
        email="san.officer.dup@example.com",
        password_hash=hash_password("StrongPass123!"),
        role=UserRole.OFFICER,
        department_id=sewerage.default_department_id,
        is_active=True,
    )
    officer_other = User(
        full_name="Roads Officer",
        email="roads.officer.dup@example.com",
        password_hash=hash_password("StrongPass123!"),
        role=UserRole.OFFICER,
        department_id=roads.default_department_id,
        is_active=True,
    )
    db_session.add_all([officer_same, officer_other])
    db_session.flush()

    cit_hdr = _register_and_login_citizen(api_client, "dup.review.cit@example.com")
    same_off_hdr = _login_user(api_client, officer_same.email, "StrongPass123!")
    other_off_hdr = _login_user(api_client, officer_other.email, "StrongPass123!")
    admin_hdr = _login_user(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)

    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "real")
    monkeypatch.setattr(
        ai_duplicate_service,
        "detect_duplicates_v21",
        lambda source_text, candidates, **_kw: DuplicateDetectionResult(
            status=AIAnalysisStatus.COMPLETED,
            is_placeholder=False,
            model_name="civic-dup-e5-qp_swapped-cosentloss-v2.1",
            model_version="civic-dup-e5-qp_swapped-cosentloss-v2.1",
            scores=[
                DuplicateCandidateScore(matched_complaint_id=cid, similarity_score=0.88)
                for cid, _ in candidates
            ],
        ),
    )

    c1 = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Manhole overflowing on Main Street",
            "description": "Dirty sewage water flooding near clinic.",
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    ).json()
    c2 = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Blocked drain near Main Street clinic",
            "description": "Sewage overflow reported outside clinic.",
            "category_id": sewerage.id,
            "latitude": 33.6845,
            "longitude": 73.0480,
            "incident_date": "2026-12-10",
        },
    ).json()

    # Citizen -> 403; Other dept Officer -> 403
    assert (
        api_client.get(
            f"/api/v1/complaints/department/{c2['id']}/duplicates", headers=cit_hdr
        ).status_code
        == 403
    )
    assert (
        api_client.get(
            f"/api/v1/admin/complaints/{c2['id']}/duplicates", headers=same_off_hdr
        ).status_code
        == 403
    )
    assert (
        api_client.get(
            f"/api/v1/complaints/department/{c2['id']}/duplicates", headers=other_off_hdr
        ).status_code
        == 403
    )

    # Same-dept Officer sees flagged item with uncertain date assessment
    list_res = api_client.get(
        f"/api/v1/complaints/department/{c2['id']}/duplicates",
        headers=same_off_hdr,
    )
    assert list_res.status_code == 200
    items = list_res.json()["items"]
    assert len(items) == 1
    match_id = items[0]["id"]
    assert items[0]["review_status"] == "flagged"
    assert items[0]["date_assessment"]["date_uncertain"] is True
    assert items[0]["date_assessment"]["requires_human_review"] is True

    # Invalid review status ('flagged') rejected
    assert (
        api_client.patch(
            f"/api/v1/complaints/department/{c2['id']}/duplicates/{match_id}/review",
            headers=same_off_hdr,
            json={"review_status": "flagged"},
        ).status_code
        == 422
    )

    # Officer confirms duplicate -> records reviewer metadata, never auto-merges complaints
    rev_res = api_client.patch(
        f"/api/v1/complaints/department/{c2['id']}/duplicates/{match_id}/review",
        headers=same_off_hdr,
        json={"review_status": "confirmed_duplicate"},
    )
    assert rev_res.status_code == 200
    assert rev_res.json()["review_status"] == "confirmed_duplicate"
    assert rev_res.json()["reviewed_by_id"] == officer_same.id
    assert rev_res.json()["reviewed_at"] is not None

    # Admin can dismiss and inspect same record, and both complaints remain independent/SUBMITTED
    adm_rev = api_client.patch(
        f"/api/v1/admin/complaints/{c2['id']}/duplicates/{match_id}/review",
        headers=admin_hdr,
        json={"review_status": "dismissed"},
    )
    assert adm_rev.status_code == 200
    assert adm_rev.json()["review_status"] == "dismissed"

    c1_db = db_session.scalar(select(Complaint).where(Complaint.id == c1["id"]))
    c2_db = db_session.scalar(select(Complaint).where(Complaint.id == c2["id"]))
    assert c1_db is not None and c2_db is not None
    assert c1_db.status == ComplaintStatus.SUBMITTED
    assert c2_db.status == ComplaintStatus.SUBMITTED


@pytest.mark.skipif(
    not HAS_V21_CHECKPOINT,
    reason="Local v2.1 checkpoint directory is not present on disk.",
)
def test_real_v21_checkpoint_parity_multilingual_and_date_safety(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify real v2.1 model parity, symmetry, EN/UR/Roman-UR matching, and Dec 10 vs Dec 18 safety."""
    model_path = str(V21_MODEL_DIR)

    # 1. Exact symmetry and numerical parity with results_v2_1/inference.py
    p_a = "A major sewer blockage occurred outside Madina Medical Store on Link Road on 10 December 2026"
    p_b = "A major sewer blockage occurred outside Madina Medical Store on Link Road on 18 December 2026"
    s_ab = st_duplicate_detector.score_complaint_pair_v21(p_a, p_b, model_path=model_path)
    s_ba = st_duplicate_detector.score_complaint_pair_v21(p_b, p_a, model_path=model_path)
    assert s_ab == s_ba == pytest.approx(0.927672, abs=1e-5)

    # Roman Urdu <-> English parity check
    s_ru = st_duplicate_detector.score_complaint_pair_v21(
        "Broken water pipe flooding street 4",
        "Street 4 mein pani ka pipe phat gaya hai",
        model_path=model_path,
    )
    assert s_ru == pytest.approx(0.81831, abs=1e-5)

    # Urdu script <-> English cross-lingual check
    s_ur = st_duplicate_detector.score_complaint_pair_v21(
        "Street 4 water pipeline burst causing flooding",
        "اسٹریٹ 4 میں پانی کی پائپ لائن پھٹ گئی ہے اور پانی جمع ہو رہا ہے",
        model_path=model_path,
    )
    assert s_ur >= 0.51

    # Different issue at same location scores low
    s_diff = st_duplicate_detector.score_complaint_pair_v21(
        "Deep pothole on Main Road",
        "Streetlight pole sparking on Avenue 2",
        model_path=model_path,
    )
    assert s_diff == pytest.approx(0.035895, abs=1e-5)

    # 2. End-to-end API verification with real model enabled
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODE", "real")
    monkeypatch.setattr(settings, "AI_DUPLICATE_MODEL_PATH", model_path)
    monkeypatch.setattr(settings, "AI_DUPLICATE_THRESHOLD", 0.51)
    monkeypatch.setattr(settings, "AI_DUPLICATE_DATE_CONFLICT_DAYS", 0)

    cit_hdr = _register_and_login_citizen(api_client, "real.v21.cit@example.com")
    admin_hdr = _login_user(api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)
    sewerage = _get_category(db_session, "Sewerage")

    # Submit Dec 10 complaint
    dec10 = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Sewer blockage outside Madina Medical Store",
            "description": p_a,
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": "2026-12-10",
        },
    )
    assert dec10.status_code == 201
    dec10_id = dec10.json()["id"]

    # Submit Dec 18 complaint -> must NOT flag Dec 10 as duplicate suggestion
    dec18 = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Sewer blockage outside Madina Medical Store",
            "description": p_b,
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": "2026-12-18",
        },
    )
    assert dec18.status_code == 201
    dec18_id = dec18.json()["id"]

    dec18_dups = api_client.get(
        f"/api/v1/admin/complaints/{dec18_id}/duplicates", headers=admin_hdr
    )
    assert dec18_dups.status_code == 200
    assert dec18_dups.json()["total"] == 0

    # Submit same-date (Dec 10) Roman Urdu paraphrased complaint -> MUST flag Dec 10
    same_day_paraphrase = api_client.post(
        "/api/v1/complaints",
        headers=cit_hdr,
        json={
            "title": "Link Road Madina Medical Store gutter band",
            "description": "Link Road par Madina Medical Store ke bahar 10 December 2026 ko bara sewerage block hua hai",
            "category_id": sewerage.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "incident_date": "2026-12-10",
        },
    )
    assert same_day_paraphrase.status_code == 201
    para_id = same_day_paraphrase.json()["id"]

    para_dups = api_client.get(
        f"/api/v1/admin/complaints/{para_id}/duplicates", headers=admin_hdr
    )
    assert para_dups.status_code == 200
    para_items = para_dups.json()["items"]
    assert any(item["matched_complaint_id"] == dec10_id for item in para_items)
    assert all(item["review_status"] == "flagged" for item in para_items)

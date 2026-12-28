"""Phase 10 tests for resolution submission, evidence uploads, feedback, reopening, and tracking ID."""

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
    Feedback,
    Resolution,
)
from app.models.enums import ComplaintActionType, ComplaintStatus
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def p10_test_engine() -> Generator[Engine, None, None]:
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
def db_session(p10_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = p10_test_engine.connect()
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
    client: TestClient, email: str = "cit.p10@example.com"
) -> tuple[dict, str]:
    """Register and authenticate a Citizen account."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen Phase10",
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
    full_name: str = "Officer Phase10",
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
        },
    )
    assert res.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "OfficerPassword123!"},
    )
    assert login.status_code == 200
    return res.json(), login.json()["access_token"]


def _make_image_bytes(fmt: str = "JPEG") -> bytes:
    """Create valid in-memory JPEG or PNG bytes."""
    buf = io.BytesIO()
    Image.new("RGB", (24, 24), color=(15, 160, 90)).save(buf, format=fmt)
    return buf.getvalue()


def _setup_in_progress_complaint(
    client: TestClient,
    db_session: Session,
    cit_email: str = "flow.cit@example.com",
    off_email: str = "flow.off@example.com",
) -> tuple[dict, str, dict, str, str]:
    """Create a Water complaint, assign a WSD Officer, and move it to IN_PROGRESS."""
    admin_token = _login_admin(client)
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    _cit, cit_token = _register_and_login_citizen(client, email=cit_email)
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert wsd and water_cat

    off, off_token = _create_officer(client, admin_token, wsd.id, off_email)

    comp = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {cit_token}"},
        json={
            "title": "Broken water main in G-9",
            "description": "Heavy water leakage damaging pavement.",
            "category_id": water_cat.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert comp.status_code == 201
    comp_json = comp.json()
    cid = comp_json["id"]

    assert (
        client.patch(
            f"/api/v1/admin/complaints/{cid}/officer",
            headers=admin_hdr,
            json={"officer_id": off["id"]},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/complaints/assigned/{cid}/status",
            headers={"Authorization": f"Bearer {off_token}"},
            json={"status": "in_progress", "remarks": "Team on site"},
        ).status_code
        == 200
    )
    return comp_json, cit_token, off, off_token, admin_token


# ---------------------------------------------------------------------------
# A. Resolution Submission Tests
# ---------------------------------------------------------------------------


def test_officer_resolves_complaint_and_enforces_rules(
    api_client: TestClient, db_session: Session
) -> None:
    """Assigned officer resolves IN_PROGRESS complaint; unauthorized/invalid/duplicate calls fail."""
    comp, cit_token, _off, off_token, admin_token = _setup_in_progress_complaint(
        api_client, db_session
    )
    cid = comp["id"]

    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    assert wsd and pwd
    _unassigned_off, unassigned_tok = _create_officer(
        api_client, admin_token, wsd.id, "unassigned.wsd@example.com"
    )
    _other_dept_off, other_dept_tok = _create_officer(
        api_client, admin_token, pwd.id, "other.pwd@example.com"
    )

    payload = {
        "resolution_notes": "Replaced fractured main pipe joint and tested pressure.",
        "action_taken": "Pipe joint replacement and street cleanup.",
    }

    # Unassigned officer, different-dept officer, Citizen, and Admin cannot use officer resolve endpoint
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolve",
            headers={"Authorization": f"Bearer {unassigned_tok}"},
            json=payload,
        ).status_code
        == 403
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolve",
            headers={"Authorization": f"Bearer {other_dept_tok}"},
            json=payload,
        ).status_code
        == 403
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolve",
            headers={"Authorization": f"Bearer {cit_token}"},
            json=payload,
        ).status_code
        == 403
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolve",
            headers={"Authorization": f"Bearer {admin_token}"},
            json=payload,
        ).status_code
        == 403
    )

    # Assigned officer resolves successfully -> 201
    res = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers={"Authorization": f"Bearer {off_token}"},
        json=payload,
    )
    assert res.status_code == 201
    res_json = res.json()
    assert res_json["complaint_id"] == cid
    assert res_json["resolution_notes"] == payload["resolution_notes"]
    assert res_json["action_taken"] == payload["action_taken"]
    assert "email" not in res_json["officer"]

    # Complaint status is now RESOLVED and history contains RESOLVED entry
    persisted = db_session.scalar(select(Complaint).where(Complaint.id == cid))
    assert persisted is not None
    assert persisted.status == ComplaintStatus.RESOLVED

    history = db_session.scalars(
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == cid)
        .order_by(ComplaintHistory.id)
    ).all()
    assert history[-1].action_type == ComplaintActionType.RESOLVED
    assert history[-1].new_value == ComplaintStatus.RESOLVED.value

    # Duplicate resolution submission rejected -> 409
    dup = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers={"Authorization": f"Bearer {off_token}"},
        json=payload,
    )
    assert dup.status_code == 409

    # Closed complaint cannot be resolved
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/status",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "closed"},
        ).status_code
        == 200
    )
    closed_res = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers={"Authorization": f"Bearer {off_token}"},
        json=payload,
    )
    assert closed_res.status_code == 400


def test_resolution_rollback_on_commit_failure(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If DB commit fails during resolution, neither Resolution row nor RESOLVED status persists."""
    comp, _cit_tok, _off, off_token, _admin_tok = _setup_in_progress_complaint(
        api_client, db_session, "rb.cit@example.com", "rb.off10@example.com"
    )
    cid = comp["id"]

    def _failing_commit() -> None:
        raise RuntimeError("Simulated commit failure")

    monkeypatch.setattr(db_session, "commit", _failing_commit)

    with TestClient(app, raise_server_exceptions=False) as no_raise_client:
        res = no_raise_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolve",
            headers={"Authorization": f"Bearer {off_token}"},
            json={
                "resolution_notes": "Should roll back completely.",
                "action_taken": "Simulated failed action.",
            },
        )
    assert res.status_code == 500
    persisted = db_session.scalar(select(Complaint).where(Complaint.id == cid))
    assert persisted is not None
    assert persisted.status == ComplaintStatus.IN_PROGRESS
    assert db_session.scalar(select(Resolution).where(Resolution.complaint_id == cid)) is None


# ---------------------------------------------------------------------------
# B. Resolution Evidence Upload & Independent Limits Tests
# ---------------------------------------------------------------------------


def test_resolution_evidence_upload_independent_limits_and_access(
    api_client: TestClient, db_session: Session, tmp_path: Path
) -> None:
    """Resolution evidence has independent limits from citizen images and enforces access control."""
    comp, cit_token, _off, off_token, admin_token = _setup_in_progress_complaint(
        api_client, db_session, "ev.cit@example.com", "ev.off@example.com"
    )
    cid = comp["id"]
    cit_hdr = {"Authorization": f"Bearer {cit_token}"}
    off_hdr = {"Authorization": f"Bearer {off_token}"}

    # Citizen uploads max 5 COMPLAINT_EVIDENCE images
    five_cit_files = [
        ("files", (f"cit_{i}.jpg", _make_image_bytes("JPEG"), "image/jpeg"))
        for i in range(5)
    ]
    assert (
        api_client.post(
            f"/api/v1/complaints/{cid}/images", headers=cit_hdr, files=five_cit_files
        ).status_code
        == 201
    )

    # Officer resolves complaint
    res = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=off_hdr,
        json={
            "resolution_notes": "Pipe sealed and road patched.",
            "action_taken": "Sealed pipe and repaved.",
        },
    )
    assert res.status_code == 201
    rid = res.json()["id"]

    # Officer uploads JPEG + PNG resolution evidence despite 5 citizen images already existing
    up = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolutions/{rid}/images",
        headers=off_hdr,
        files=[
            ("files", ("after1.jpg", _make_image_bytes("JPEG"), "image/jpeg")),
            ("files", ("after2.png", _make_image_bytes("PNG"), "image/png")),
        ],
    )
    assert up.status_code == 201
    assert up.json()["uploaded_count"] == 2
    img_id = up.json()["images"][0]["id"]
    assert "file_path" not in up.json()["images"][0]

    # Invalid format, invalid image content, and oversized file rejected
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolutions/{rid}/images",
            headers=off_hdr,
            files=[("files", ("doc.pdf", b"%PDF-1.4", "application/pdf"))],
        ).status_code
        == 415
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolutions/{rid}/images",
            headers=off_hdr,
            files=[("files", ("fake.jpg", b"not-an-image", "image/jpeg"))],
        ).status_code
        == 415
    )
    oversized = b"\xff\xd8\xff\xe0" + (b"0" * (settings.max_upload_size_bytes + 5))
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolutions/{rid}/images",
            headers=off_hdr,
            files=[("files", ("huge.jpg", oversized, "image/jpeg"))],
        ).status_code
        == 413
    )

    # Unauthorized officer (different dept & unassigned same dept) cannot upload evidence
    pwd = db_session.scalar(select(Department).where(Department.code == "PWD"))
    assert pwd is not None
    _pwd_off, pwd_tok = _create_officer(api_client, admin_token, pwd.id, "ev.pwd@example.com")
    assert (
        api_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolutions/{rid}/images",
            headers={"Authorization": f"Bearer {pwd_tok}"},
            files=[("files", ("hack.jpg", _make_image_bytes("JPEG"), "image/jpeg"))],
        ).status_code
        == 403
    )

    # Citizen owner & Admin can view resolution & download evidence; cross-dept officer denied
    for allowed_hdr in (cit_hdr, {"Authorization": f"Bearer {admin_token}"}, off_hdr):
        assert (
            api_client.get(f"/api/v1/complaints/{cid}/resolutions", headers=allowed_hdr).status_code
            == 200
        )
        assert (
            api_client.get(
                f"/api/v1/complaints/{cid}/resolutions/{rid}/images", headers=allowed_hdr
            ).status_code
            == 200
        )
        dl = api_client.get(
            f"/api/v1/complaints/{cid}/resolutions/{rid}/images/{img_id}",
            headers=allowed_hdr,
        )
        assert dl.status_code == 200
        assert dl.headers["content-type"].startswith("image/jpeg")

    assert (
        api_client.get(
            f"/api/v1/complaints/{cid}/resolutions/{rid}/images/{img_id}",
            headers={"Authorization": f"Bearer {pwd_tok}"},
        ).status_code
        == 403
    )

    # Citizen complaint image list still has exactly 5 COMPLAINT_EVIDENCE images
    assert len(api_client.get(f"/api/v1/complaints/{cid}/images", headers=cit_hdr).json()) == 5


def test_resolution_evidence_upload_failure_cleans_up_files(
    api_client: TestClient,
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Failed DB commit during resolution evidence upload deletes saved files from disk."""
    comp, _cit_tok, _off, off_token, _admin_tok = _setup_in_progress_complaint(
        api_client, db_session, "evrb.cit@example.com", "evrb.off@example.com"
    )
    cid = comp["id"]
    off_hdr = {"Authorization": f"Bearer {off_token}"}

    rid = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=off_hdr,
        json={"resolution_notes": "Resolved note.", "action_taken": "Action completed."},
    ).json()["id"]

    def _failing_commit() -> None:
        raise RuntimeError("Simulated DB commit failure")

    monkeypatch.setattr(db_session, "commit", _failing_commit)

    with TestClient(app, raise_server_exceptions=False) as no_raise_client:
        res = no_raise_client.post(
            f"/api/v1/complaints/assigned/{cid}/resolutions/{rid}/images",
            headers=off_hdr,
            files=[("files", ("cleanup.jpg", _make_image_bytes("JPEG"), "image/jpeg"))],
        )
    assert res.status_code == 500
    res_dir = tmp_path / "complaints" / str(cid) / "resolutions" / str(rid)
    assert not res_dir.exists() or list(res_dir.iterdir()) == []


# ---------------------------------------------------------------------------
# C & D. Citizen Feedback & Complaint Reopening Tests
# ---------------------------------------------------------------------------


def test_feedback_reopening_and_multi_resolution_feedback_lifecycle(
    api_client: TestClient, db_session: Session
) -> None:
    """Test feedback validation, duplicate rejection, reopening, and feedback on new resolution."""
    comp, cit1_token, _off, off_token, admin_token = _setup_in_progress_complaint(
        api_client, db_session, "fb1.cit@example.com", "fb.off@example.com"
    )
    _cit2, cit2_token = _register_and_login_citizen(api_client, email="fb2.cit@example.com")
    cid = comp["id"]
    cit1_hdr = {"Authorization": f"Bearer {cit1_token}"}
    cit2_hdr = {"Authorization": f"Bearer {cit2_token}"}
    off_hdr = {"Authorization": f"Bearer {off_token}"}
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}

    # Feedback before resolution is rejected -> 400
    early_fb = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=cit1_hdr,
        json={"rating": 5, "comments": "Too early"},
    )
    assert early_fb.status_code == 400

    # Officer resolves complaint (Resolution #1)
    r1 = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=off_hdr,
        json={
            "resolution_notes": "Initial patch applied.",
            "action_taken": "Patched leak.",
        },
    ).json()

    # Invalid ratings rejected -> 422
    for bad_rating in (0, 6):
        assert (
            api_client.post(
                f"/api/v1/complaints/my/{cid}/feedback",
                headers=cit1_hdr,
                json={"rating": bad_rating},
            ).status_code
            == 422
        )

    # Non-owner citizen cannot submit feedback -> 404
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/feedback",
            headers=cit2_hdr,
            json={"rating": 4},
        ).status_code
        == 404
    )

    # Owner submits valid feedback for Resolution #1 -> 201
    fb1 = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=cit1_hdr,
        json={"rating": 2, "comments": "Leak started again after two hours."},
    )
    assert fb1.status_code == 201
    assert fb1.json()["resolution_id"] == r1["id"]

    # Duplicate feedback for same resolution rejected -> 409
    dup_fb = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=cit1_hdr,
        json={"rating": 3},
    )
    assert dup_fb.status_code == 409

    # Reopening: non-owner -> 404, officer -> 403, empty reason -> 422
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/reopen",
            headers=cit2_hdr,
            json={"reason": "Not my complaint"},
        ).status_code
        == 404
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/reopen",
            headers=off_hdr,
            json={"reason": "Officer cannot reopen"},
        ).status_code
        == 403
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/reopen",
            headers=cit1_hdr,
            json={"reason": "   "},
        ).status_code
        == 422
    )

    # Owner reopens RESOLVED complaint -> REOPENED
    reopen_res = api_client.post(
        f"/api/v1/complaints/my/{cid}/reopen",
        headers=cit1_hdr,
        json={"reason": "Water is still seeping out of the repaired joint."},
    )
    assert reopen_res.status_code == 200
    assert reopen_res.json()["status"] == "reopened"

    # History records REOPENED with reason; assignment & old resolution/feedback stay intact
    history = db_session.scalars(
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == cid)
        .order_by(ComplaintHistory.id)
    ).all()
    assert history[-1].action_type == ComplaintActionType.REOPENED
    assert history[-1].remarks == "Water is still seeping out of the repaired joint."
    assert db_session.scalar(select(Resolution).where(Resolution.id == r1["id"])) is not None
    assert (
        db_session.scalar(select(Feedback).where(Feedback.resolution_id == r1["id"])) is not None
    )
    current_assign = db_session.scalar(
        select(ComplaintAssignment).where(
            ComplaintAssignment.complaint_id == cid,
            ComplaintAssignment.is_current.is_(True),
        )
    )
    assert current_assign is not None

    # Officer resolves reopened complaint again (Resolution #2)
    r2 = api_client.post(
        f"/api/v1/complaints/assigned/{cid}/resolve",
        headers=off_hdr,
        json={
            "resolution_notes": "Replaced entire pipe section.",
            "action_taken": "Full section replacement.",
        },
    )
    assert r2.status_code == 201
    r2_id = r2.json()["id"]
    assert r2_id != r1["id"]

    # Citizen submits new feedback for Resolution #2 -> 201; both feedbacks preserved
    fb2 = api_client.post(
        f"/api/v1/complaints/my/{cid}/feedback",
        headers=cit1_hdr,
        json={"rating": 5, "comments": "Completely fixed now!"},
    )
    assert fb2.status_code == 201
    assert fb2.json()["resolution_id"] == r2_id

    fb_list = api_client.get(f"/api/v1/complaints/my/{cid}/feedback", headers=cit1_hdr)
    assert fb_list.status_code == 200
    assert len(fb_list.json()) == 2
    assert api_client.get(f"/api/v1/complaints/my/{cid}/feedback", headers=cit2_hdr).status_code == 404

    # Close complaint -> CLOSED complaint cannot be reopened via citizen endpoint
    assert (
        api_client.patch(
            f"/api/v1/admin/complaints/{cid}/status",
            headers=admin_hdr,
            json={"status": "closed"},
        ).status_code
        == 200
    )
    assert (
        api_client.post(
            f"/api/v1/complaints/my/{cid}/reopen",
            headers=cit1_hdr,
            json={"reason": "Trying to reopen closed complaint."},
        ).status_code
        == 400
    )


# ---------------------------------------------------------------------------
# E. Tracking ID Lookup Tests
# ---------------------------------------------------------------------------


def test_tracking_id_lookup_and_privacy_isolation(
    api_client: TestClient, db_session: Session
) -> None:
    """Citizen retrieves own complaint by tracking ID; invalid/other-user/unauth blocked."""
    _cit1, cit1_token = _register_and_login_citizen(api_client, email="tid1@example.com")
    _cit2, cit2_token = _register_and_login_citizen(api_client, email="tid2@example.com")
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None

    created = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {cit1_token}"},
        json={
            "title": "Water valve leak",
            "description": "Testing tracking ID lookup endpoint.",
            "category_id": water_cat.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    ).json()
    tid = created["tracking_id"]

    # Unauthenticated rejected -> 401
    assert api_client.get(f"/api/v1/complaints/track/{tid}").status_code == 401

    # Owner retrieves by tracking ID (case-insensitive normalization) -> 200
    ok_res = api_client.get(
        f"/api/v1/complaints/track/{tid.lower()}",
        headers={"Authorization": f"Bearer {cit1_token}"},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["id"] == created["id"]
    assert ok_res.json()["tracking_id"] == tid
    assert ok_res.json()["department"]["code"] == "WSD"

    # Another Citizen gets 404 (privacy-safe; does not reveal existence)
    assert (
        api_client.get(
            f"/api/v1/complaints/track/{tid}",
            headers={"Authorization": f"Bearer {cit2_token}"},
        ).status_code
        == 404
    )

    # Nonexistent valid-format tracking ID -> 404
    assert (
        api_client.get(
            "/api/v1/complaints/track/SCMS-2026-DEADBEEF",
            headers={"Authorization": f"Bearer {cit1_token}"},
        ).status_code
        == 404
    )

    # Invalid tracking ID format -> 422
    assert (
        api_client.get(
            "/api/v1/complaints/track/INVALID-123",
            headers={"Authorization": f"Bearer {cit1_token}"},
        ).status_code
        == 422
    )

"""Phase 5 & Phase 6 tests for complaint submission, tracking IDs, GPS, and image uploads."""

import io
import math
import re
from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.models import Category, Complaint, ComplaintHistory, Department
from app.models.enums import ComplaintActionType, ComplaintStatus
from app.scripts.seed_data import seed_all
from app.services import complaint_service


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def complaint_test_engine() -> Generator[Engine, None, None]:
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
def db_session(complaint_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with departments, categories, and admin."""
    connection = complaint_test_engine.connect()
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
    """Provide a FastAPI TestClient using isolated DB session and temporary upload directory."""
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
    client: TestClient,
    email: str = "citizen.p5@example.com",
    full_name: str = "Citizen Phase5",
) -> tuple[dict, str]:
    """Register and authenticate a Citizen account."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": full_name,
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


def _create_officer_token(client: TestClient, admin_token: str, dept_id: int) -> str:
    """Create an Officer via Admin API and log in."""
    res = client.post(
        "/api/v1/admin/users",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "full_name": "Officer P5",
            "email": "officer.p5@example.com",
            "password": "OfficerPassword123!",
            "role": "officer",
            "department_id": dept_id,
        },
    )
    assert res.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "officer.p5@example.com", "password": "OfficerPassword123!"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def _make_image_bytes(fmt: str = "JPEG", size: tuple[int, int] = (32, 32)) -> bytes:
    """Generate valid in-memory image bytes in JPEG, PNG, or WEBP format."""
    buf = io.BytesIO()
    img = Image.new("RGB", size, color=(30, 144, 255))
    img.save(buf, format=fmt)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Phase 5: Complaint Submission, Tracking IDs & GPS Validation Tests
# ---------------------------------------------------------------------------


def test_citizen_submits_complaint_with_tracking_id_and_history(
    api_client: TestClient, db_session: Session
) -> None:
    """Citizen submits a valid complaint, receives SCMS-YYYY-XXXXXXXX ID, and logs history."""
    citizen, token = _register_and_login_citizen(api_client)
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None

    res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Large pothole on main boulevard",
            "description": "Deep pothole near intersection causing traffic hazards.",
            "category_id": roads_cat.id,
            "latitude": 33.6844,
            "longitude": 73.0479,
            "address_text": "Blue Area, Islamabad",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["citizen_id"] == citizen["id"]
    assert body["category_id"] == roads_cat.id
    assert body["category"]["slug"] == "roads"
    assert body["status"] == "submitted"
    assert body["latitude"] == pytest.approx(33.6844)
    assert body["longitude"] == pytest.approx(73.0479)
    assert re.match(r"^SCMS-\d{4}-[0-9A-F]{8}$", body["tracking_id"])

    # Verify initial routing & ComplaintHistory records (CREATED + MAPPED_DEPARTMENT), no officer assigned
    persisted = db_session.scalar(select(Complaint).where(Complaint.id == body["id"]))
    assert persisted is not None
    assert persisted.department_id == roads_cat.default_department_id
    assert persisted.assigned_officer_id is None

    history_rows = db_session.scalars(
        select(ComplaintHistory)
        .where(ComplaintHistory.complaint_id == persisted.id)
        .order_by(ComplaintHistory.id)
    ).all()
    assert len(history_rows) == 2
    assert history_rows[0].action_type == ComplaintActionType.CREATED
    assert history_rows[0].new_value == ComplaintStatus.SUBMITTED.value
    assert history_rows[0].actor_id == citizen["id"]
    assert history_rows[1].action_type == ComplaintActionType.MAPPED_DEPARTMENT


def test_tracking_ids_are_unique_across_submissions_and_db_enforced(
    api_client: TestClient, db_session: Session
) -> None:
    """Multiple complaints receive unique tracking IDs and DB enforces uniqueness."""
    citizen, token = _register_and_login_citizen(api_client, email="track.cit@example.com")
    water_cat = db_session.scalar(select(Category).where(Category.slug == "water"))
    assert water_cat is not None

    tracking_ids: set[str] = set()
    for idx in range(5):
        res = api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "title": f"Water leak issue #{idx}",
                "description": "Continuous pipe leakage flooding the street corner.",
                "category_id": water_cat.id,
                "latitude": 33.70 + idx * 0.001,
                "longitude": 73.05,
            },
        )
        assert res.status_code == 201
        tracking_ids.add(res.json()["tracking_id"])

    assert len(tracking_ids) == 5

    # Direct DB duplicate tracking_id must fail IntegrityError
    existing_tid = next(iter(tracking_ids))
    dup = Complaint(
        tracking_id=existing_tid,
        citizen_id=citizen["id"],
        category_id=water_cat.id,
        title="Duplicate tracking test",
        description="Attempting duplicate tracking id at DB level.",
        latitude=33.70,
        longitude=73.05,
    )
    db_session.add(dup)
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()


def test_complaint_category_and_text_validation(
    api_client: TestClient, db_session: Session
) -> None:
    """Nonexistent/inactive categories and blank/short title or description are rejected."""
    _citizen, citizen_token = _register_and_login_citizen(api_client, email="val.cit@example.com")
    admin_token = _login_admin(api_client)
    garbage_cat = db_session.scalar(select(Category).where(Category.slug == "garbage"))
    assert garbage_cat is not None

    # Nonexistent category -> 404
    bad_cat = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {citizen_token}"},
        json={
            "title": "Valid complaint title",
            "description": "Valid complaint description with sufficient length.",
            "category_id": 999999,
            "latitude": 33.68,
            "longitude": 73.04,
        },
    )
    assert bad_cat.status_code == 404

    # Deactivate category and try to submit -> 400
    deact = api_client.patch(
        f"/api/v1/admin/categories/{garbage_cat.id}/status",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"is_active": False},
    )
    assert deact.status_code == 200

    inactive_res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {citizen_token}"},
        json={
            "title": "Uncollected garbage pile",
            "description": "Garbage has not been collected in this sector.",
            "category_id": garbage_cat.id,
            "latitude": 33.68,
            "longitude": 73.04,
        },
    )
    assert inactive_res.status_code == 400

    # Blank / too-short title or description -> 422
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None
    for bad_payload in [
        {
            "title": "     ",
            "description": "Valid complaint description with sufficient length.",
            "category_id": roads_cat.id,
            "latitude": 33.68,
            "longitude": 73.04,
        },
        {
            "title": "Valid Title",
            "description": "   short ",
            "category_id": roads_cat.id,
            "latitude": 33.68,
            "longitude": 73.04,
        },
    ]:
        res = api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {citizen_token}"},
            json=bad_payload,
        )
        assert res.status_code == 422


def test_gps_coordinate_validation_and_nan_inf_rejection(
    api_client: TestClient, db_session: Session
) -> None:
    """Reject out-of-range latitude/longitude, NaN, Infinity, and boolean coordinates."""
    _citizen, token = _register_and_login_citizen(api_client, email="gps.cit@example.com")
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None

    invalid_coords = [
        (-90.1, 73.0),
        (90.5, 73.0),
        (33.6, -180.1),
        (33.6, 181.0),
        ("nan", 73.0),
        (33.6, "inf"),
        ("-inf", 73.0),
        (True, 73.0),
    ]
    for lat, lon in invalid_coords:
        res = api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "title": "Broken pavement check",
                "description": "Testing GPS coordinate boundary validation.",
                "category_id": roads_cat.id,
                "latitude": lat,
                "longitude": lon,
            },
        )
        assert res.status_code == 422

    # Also verify schema directly rejects Python float NaN / Inf
    with pytest.raises(ValueError):
        from app.schemas.complaint import ComplaintCreateRequest

        ComplaintCreateRequest(
            title="Direct NaN test",
            description="Testing Python float nan rejection.",
            category_id=roads_cat.id,
            latitude=math.nan,
            longitude=math.inf,
        )


def test_citizen_cannot_forge_system_fields_or_other_user_identity(
    api_client: TestClient, db_session: Session
) -> None:
    """Reject payloads attempting to inject citizen_id, status, officer, dept, or tracking_id."""
    _citizen, token = _register_and_login_citizen(api_client, email="forge.cit@example.com")
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None

    base = {
        "title": "Street light failure",
        "description": "Streetlights are out along the entire block.",
        "category_id": roads_cat.id,
        "latitude": 33.68,
        "longitude": 73.04,
    }
    for forbidden_field in [
        {"citizen_id": 999},
        {"assigned_officer_id": 1},
        {"department_id": 1},
        {"status": "resolved"},
        {"tracking_id": "SCMS-2026-CUSTOM01"},
        {"final_priority": "critical"},
    ]:
        res = api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {token}"},
            json={**base, **forbidden_field},
        )
        assert res.status_code == 422


def test_complaint_ownership_pagination_and_role_restrictions(
    api_client: TestClient, db_session: Session
) -> None:
    """Citizens view only their own complaints; Officers/Admins/unauth cannot submit."""
    admin_token = _login_admin(api_client)
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert wsd is not None and roads_cat is not None
    officer_token = _create_officer_token(api_client, admin_token, wsd.id)

    _c1, c1_token = _register_and_login_citizen(api_client, email="owner1@example.com")
    _c2, c2_token = _register_and_login_citizen(api_client, email="owner2@example.com")

    # Unauthenticated and non-Citizen roles blocked from submitting
    payload = {
        "title": "Road crater on main street",
        "description": "Deep crater damaging cars near the roundabout.",
        "category_id": roads_cat.id,
        "latitude": 33.68,
        "longitude": 73.04,
    }
    assert api_client.post("/api/v1/complaints", json=payload).status_code == 401
    assert (
        api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {officer_token}"},
            json=payload,
        ).status_code
        == 403
    )
    assert (
        api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {admin_token}"},
            json=payload,
        ).status_code
        == 403
    )

    # Citizen 1 submits 3 complaints; Citizen 2 submits 1
    c1_ids: list[int] = []
    for idx in range(3):
        res = api_client.post(
            "/api/v1/complaints",
            headers={"Authorization": f"Bearer {c1_token}"},
            json={**payload, "title": f"Citizen 1 complaint #{idx}"},
        )
        assert res.status_code == 201
        c1_ids.append(res.json()["id"])

    c2_res = api_client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {c2_token}"},
        json={**payload, "title": "Citizen 2 private complaint"},
    )
    assert c2_res.status_code == 201
    c2_id = c2_res.json()["id"]

    # Citizen 1 lists own complaints with pagination
    list_res = api_client.get(
        "/api/v1/complaints/my?skip=0&limit=2",
        headers={"Authorization": f"Bearer {c1_token}"},
    )
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 3
    assert len(list_res.json()["items"]) == 2

    # Citizen 1 can view own complaint, receives 404 for Citizen 2's complaint
    assert (
        api_client.get(
            f"/api/v1/complaints/my/{c1_ids[0]}",
            headers={"Authorization": f"Bearer {c1_token}"},
        ).status_code
        == 200
    )
    assert (
        api_client.get(
            f"/api/v1/complaints/my/{c2_id}",
            headers={"Authorization": f"Bearer {c1_token}"},
        ).status_code
        == 404
    )


# ---------------------------------------------------------------------------
# Phase 6: Secure Image Upload, Storage & Access Tests
# ---------------------------------------------------------------------------


def _submit_sample_complaint(client: TestClient, token: str, category_id: int) -> int:
    """Create a sample complaint and return its ID."""
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Sample complaint for images",
            "description": "Complaint created to verify image upload and retrieval.",
            "category_id": category_id,
            "latitude": 33.6844,
            "longitude": 73.0479,
        },
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_valid_jpeg_png_webp_uploads_and_random_filenames(
    api_client: TestClient, db_session: Session, tmp_path: Path
) -> None:
    """Valid JPEG, PNG, and WEBP images upload with UUID filenames and safe metadata."""
    _citizen, token = _register_and_login_citizen(api_client, email="img.ok@example.com")
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None
    complaint_id = _submit_sample_complaint(api_client, token, roads_cat.id)

    files = [
        ("files", ("road_photo.jpg", _make_image_bytes("JPEG"), "image/jpeg")),
        ("files", ("pothole.png", _make_image_bytes("PNG"), "image/png")),
        ("files", ("street.webp", _make_image_bytes("WEBP"), "image/webp")),
    ]
    res = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers={"Authorization": f"Bearer {token}"},
        files=files,
    )
    assert res.status_code == 201
    body = res.json()
    assert body["uploaded_count"] == 3
    assert len(body["images"]) == 3

    for img_meta in body["images"]:
        assert "file_path" not in img_meta
        assert "stored_filename" not in img_meta
        assert img_meta["download_url"].startswith(
            f"/api/v1/complaints/{complaint_id}/images/"
        )

    # Confirm random UUID filenames stored inside tmp_path/complaints/{id}
    stored_files = list((tmp_path / "complaints" / str(complaint_id)).iterdir())
    assert len(stored_files) == 3
    stored_names = {p.name for p in stored_files}
    assert "road_photo.jpg" not in stored_names
    assert "pothole.png" not in stored_names
    assert "street.webp" not in stored_names


def test_image_validation_rejects_bad_extensions_fake_mime_empty_oversize_and_traversal(
    api_client: TestClient, db_session: Session
) -> None:
    """Reject unsupported extensions, spoofed image bytes/MIME, empty, oversized, and traversal."""
    _citizen, token = _register_and_login_citizen(api_client, email="img.sec@example.com")
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None
    complaint_id = _submit_sample_complaint(api_client, token, roads_cat.id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Invalid extension (.txt / .exe) -> 415
    bad_ext = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers=headers,
        files=[("files", ("script.exe", b"MZfakebinary", "application/octet-stream"))],
    )
    assert bad_ext.status_code == 415

    # 2. Fake MIME / non-image content disguised as .jpg -> 415
    fake_jpg = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers=headers,
        files=[("files", ("fake.jpg", b"not actually a jpeg image", "image/jpeg"))],
    )
    assert fake_jpg.status_code == 415

    # 3. Valid JPEG bytes with wrong declared MIME type (text/plain) -> 415
    spoofed_mime = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers=headers,
        files=[("files", ("real.jpg", _make_image_bytes("JPEG"), "text/plain"))],
    )
    assert spoofed_mime.status_code == 415

    # 4. Empty file -> 400
    empty_file = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers=headers,
        files=[("files", ("empty.jpg", b"", "image/jpeg"))],
    )
    assert empty_file.status_code == 400

    # 5. Oversized file (> MAX_UPLOAD_SIZE_MB = 5 MB) -> 413
    oversized_bytes = b"\xff\xd8\xff\xe0" + (b"0" * (settings.max_upload_size_bytes + 10))
    oversized_res = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers=headers,
        files=[("files", ("huge.jpg", oversized_bytes, "image/jpeg"))],
    )
    assert oversized_res.status_code == 413

    # 6. Path traversal filename -> 400
    traversal_res = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers=headers,
        files=[("files", ("../../evil.jpg", _make_image_bytes("JPEG"), "image/jpeg"))],
    )
    assert traversal_res.status_code == 400


def test_max_image_count_and_authorization_for_upload_and_retrieval(
    api_client: TestClient, db_session: Session
) -> None:
    """Enforce max 5 images per complaint and restrict access to owner or Admin."""
    admin_token = _login_admin(api_client)
    wsd = db_session.scalar(select(Department).where(Department.code == "WSD"))
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert wsd is not None and roads_cat is not None
    officer_token = _create_officer_token(api_client, admin_token, wsd.id)

    _c1, c1_token = _register_and_login_citizen(api_client, email="img.owner@example.com")
    _c2, c2_token = _register_and_login_citizen(api_client, email="img.other@example.com")
    complaint_id = _submit_sample_complaint(api_client, c1_token, roads_cat.id)

    # Upload 5 valid images (allowed limit)
    five_files = [
        ("files", (f"img_{i}.png", _make_image_bytes("PNG"), "image/png"))
        for i in range(5)
    ]
    res_five = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers={"Authorization": f"Bearer {c1_token}"},
        files=five_files,
    )
    assert res_five.status_code == 201
    first_image_id = res_five.json()["images"][0]["id"]

    # 6th image rejected
    res_sixth = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers={"Authorization": f"Bearer {c1_token}"},
        files=[("files", ("extra.png", _make_image_bytes("PNG"), "image/png"))],
    )
    assert res_sixth.status_code == 400

    # Other citizen cannot upload to complaint_id -> 403
    other_upload = api_client.post(
        f"/api/v1/complaints/{complaint_id}/images",
        headers={"Authorization": f"Bearer {c2_token}"},
        files=[("files", ("hack.png", _make_image_bytes("PNG"), "image/png"))],
    )
    assert other_upload.status_code == 403

    # Owner and Admin can list & download image; other citizen & officer & unauth are blocked
    for allowed_token in (c1_token, admin_token):
        hdr = {"Authorization": f"Bearer {allowed_token}"}
        list_res = api_client.get(f"/api/v1/complaints/{complaint_id}/images", headers=hdr)
        assert list_res.status_code == 200
        assert len(list_res.json()) == 5

        dl_res = api_client.get(
            f"/api/v1/complaints/{complaint_id}/images/{first_image_id}", headers=hdr
        )
        assert dl_res.status_code == 200
        assert dl_res.headers["content-type"].startswith("image/png")
        assert dl_res.headers.get("x-content-type-options") == "nosniff"

    assert api_client.get(f"/api/v1/complaints/{complaint_id}/images").status_code == 401
    for denied_token in (c2_token, officer_token):
        hdr = {"Authorization": f"Bearer {denied_token}"}
        assert api_client.get(f"/api/v1/complaints/{complaint_id}/images", headers=hdr).status_code == 403
        assert (
            api_client.get(
                f"/api/v1/complaints/{complaint_id}/images/{first_image_id}", headers=hdr
            ).status_code
            == 403
        )


def test_failed_database_commit_cleans_up_uploaded_files(
    api_client: TestClient,
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If DB commit fails during image upload, saved files on disk are cleaned up."""
    _citizen, token = _register_and_login_citizen(api_client, email="cleanup@example.com")
    roads_cat = db_session.scalar(select(Category).where(Category.slug == "roads"))
    assert roads_cat is not None
    complaint_id = _submit_sample_complaint(api_client, token, roads_cat.id)

    def _failing_commit() -> None:
        raise RuntimeError("Simulated DB commit failure")

    monkeypatch.setattr(db_session, "commit", _failing_commit)

    with TestClient(app, raise_server_exceptions=False) as no_raise_client:
        res = no_raise_client.post(
            f"/api/v1/complaints/{complaint_id}/images",
            headers={"Authorization": f"Bearer {token}"},
            files=[("files", ("cleanup_test.jpg", _make_image_bytes("JPEG"), "image/jpeg"))],
        )
    assert res.status_code == 500

    complaint_upload_dir = tmp_path / "complaints" / str(complaint_id)
    remaining_files = list(complaint_upload_dir.iterdir()) if complaint_upload_dir.exists() else []
    assert remaining_files == []


def test_tracking_id_helper_format() -> None:
    """Generated tracking IDs match expected non-sequential SCMS-YYYY-XXXXXXXX format."""
    tid = complaint_service.generate_tracking_id()
    assert re.match(r"^SCMS-\d{4}-[0-9A-F]{8}$", tid)

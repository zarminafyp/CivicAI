"""Tests for privacy-safe geographic DBSCAN hotspot detection and analytics endpoint."""

import builtins
import math
from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, settings
from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import Category, Complaint, Department, User
from app.models.enums import ComplaintStatus, PriorityLevel, UserRole
from app.scripts.seed_data import seed_all
from app.services import hotspot_service


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def hotspot_test_engine() -> Generator[Engine, None, None]:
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
def db_session(hotspot_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide an isolated transactional DB session seeded with departments, categories, and admin."""
    hotspot_service.clear_hotspot_cache()
    connection = hotspot_test_engine.connect()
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
        hotspot_service.clear_hotspot_cache()
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def api_client(
    db_session: Session,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated test DB session."""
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
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_user(
    session: Session,
    *,
    email: str,
    full_name: str,
    role: UserRole,
    department_id: int | None = None,
) -> User:
    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password("StrongPass123!"),
        role=role,
        department_id=department_id,
        is_active=True,
    )
    session.add(user)
    session.flush()
    return user


def _add_complaint(
    session: Session,
    *,
    tracking_id: str,
    citizen_id: int,
    category: Category,
    latitude: float,
    longitude: float,
    created_at: datetime,
    status_val: ComplaintStatus = ComplaintStatus.SUBMITTED,
) -> Complaint:
    c = Complaint(
        tracking_id=tracking_id,
        citizen_id=citizen_id,
        category_id=category.id,
        department_id=category.default_department_id,
        title=f"Civic issue {tracking_id}",
        description="Automated test civic issue description for geographic clustering.",
        latitude=latitude,
        longitude=longitude,
        address_text="Private Street House 99, Confidential Sector",
        status=status_val,
        final_priority=PriorityLevel.MEDIUM,
        created_at=created_at,
        updated_at=created_at,
    )
    session.add(c)
    session.flush()
    return c


def test_hotspot_settings_and_coordinate_validators() -> None:
    """Settings and coordinate validators reject invalid/missing/(0,0) coordinates safely."""
    cfg = Settings(
        HOTSPOT_DBSCAN_EPS_KM=1.25,
        HOTSPOT_DBSCAN_MIN_SAMPLES=4,
        HOTSPOT_MAX_POINTS=2000,
        HOTSPOT_CACHE_TTL_SECONDS=30,
    )
    assert cfg.HOTSPOT_DBSCAN_EPS_KM == 1.25
    assert cfg.HOTSPOT_DBSCAN_MIN_SAMPLES == 4

    with pytest.raises(ValidationError):
        Settings(HOTSPOT_DBSCAN_EPS_KM=0.0)
    with pytest.raises(ValidationError):
        Settings(HOTSPOT_DBSCAN_EPS_KM=250.0)
    with pytest.raises(ValidationError):
        Settings(HOTSPOT_DBSCAN_MIN_SAMPLES=1)

    assert hotspot_service.is_valid_coordinate(33.6844, 73.0479) is True
    assert hotspot_service.is_valid_coordinate(None, 73.0479) is False
    assert hotspot_service.is_valid_coordinate(33.6844, None) is False
    assert hotspot_service.is_valid_coordinate(0.0, 0.0) is False
    assert hotspot_service.is_valid_coordinate(float("nan"), 73.0) is False
    assert hotspot_service.is_valid_coordinate(33.6, float("inf")) is False
    assert hotspot_service.is_valid_coordinate(91.0, 73.0) is False
    assert hotspot_service.is_valid_coordinate(33.6, -181.0) is False
    assert hotspot_service.is_valid_coordinate(True, 73.0) is False


def test_hotspot_authorization_and_empty_db(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Only Admin can query hotspots (401/403 enforced), and empty DB returns 0 clusters cleanly."""
    dept = db_session.scalar(select(Department).limit(1))
    assert dept is not None
    _create_user(
        db_session,
        email="citizen.hs@example.com",
        full_name="Citizen HS",
        role=UserRole.CITIZEN,
    )
    _create_user(
        db_session,
        email="officer.hs@example.com",
        full_name="Officer HS",
        role=UserRole.OFFICER,
        department_id=dept.id,
    )

    assert api_client.get("/api/v1/admin/analytics/hotspots").status_code == 401

    citizen_headers = _login(api_client, "citizen.hs@example.com", "StrongPass123!")
    officer_headers = _login(api_client, "officer.hs@example.com", "StrongPass123!")
    assert (
        api_client.get("/api/v1/admin/analytics/hotspots", headers=citizen_headers).status_code
        == 403
    )
    assert (
        api_client.get("/api/v1/admin/analytics/hotspots", headers=officer_headers).status_code
        == 403
    )

    admin_headers = _login(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    res = api_client.get("/api/v1/admin/analytics/hotspots", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["algorithm"] == "DBSCAN"
    assert body["distance_metric"] == "haversine"
    assert body["total_matching_complaints"] == 0
    assert body["total_valid_complaints"] == 0
    assert body["excluded_invalid_count"] == 0
    assert body["cluster_count"] == 0
    assert body["noise_count"] == 0
    assert body["hotspots"] == []


def test_dbscan_clusters_nearby_separation_outliers_and_pii_exclusion(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """DBSCAN detects distinct clusters, separates nearby/noise points, excludes (0,0), and hides PII."""
    now = datetime.now(timezone.utc)
    citizen = _create_user(
        db_session,
        email="citizen.cluster@example.com",
        full_name="Confidential Citizen Name",
        role=UserRole.CITIZEN,
    )
    roads = db_session.scalar(select(Category).where(Category.name == "Roads"))
    water = db_session.scalar(select(Category).where(Category.name == "Water"))
    garbage = db_session.scalar(select(Category).where(Category.name == "Garbage"))
    assert roads is not None and water is not None and garbage is not None

    # Cluster 1 (4 complaints within ~150m in Islamabad G-10, mixed categories Roads & Water)
    c1_ids = [
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-AA000001",
            citizen_id=citizen.id,
            category=roads,
            latitude=33.68440,
            longitude=73.04790,
            created_at=now - timedelta(days=2),
        ).id,
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-AA000002",
            citizen_id=citizen.id,
            category=roads,
            latitude=33.68490,
            longitude=73.04840,
            created_at=now - timedelta(days=1),
        ).id,
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-AA000003",
            citizen_id=citizen.id,
            category=water,
            latitude=33.68410,
            longitude=73.04740,
            created_at=now - timedelta(hours=12),
        ).id,
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-AA000004",
            citizen_id=citizen.id,
            category=roads,
            latitude=33.68510,
            longitude=73.04810,
            created_at=now - timedelta(hours=4),
        ).id,
    ]

    # Cluster 2 (3 complaints within ~120m in Saddar Rawalpindi, ~10 km away from Cluster 1)
    c2_ids = [
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-BB000001",
            citizen_id=citizen.id,
            category=garbage,
            latitude=33.59730,
            longitude=73.04790,
            created_at=now - timedelta(days=3),
            status_val=ComplaintStatus.IN_PROGRESS,
        ).id,
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-BB000002",
            citizen_id=citizen.id,
            category=garbage,
            latitude=33.59780,
            longitude=73.04830,
            created_at=now - timedelta(days=2),
            status_val=ComplaintStatus.IN_PROGRESS,
        ).id,
        _add_complaint(
            db_session,
            tracking_id="SCMS-2026-BB000003",
            citizen_id=citizen.id,
            category=garbage,
            latitude=33.59710,
            longitude=73.04750,
            created_at=now - timedelta(hours=8),
            status_val=ComplaintStatus.IN_PROGRESS,
        ).id,
    ]

    # Nearby point ~1.4 km away from Cluster 1 (> eps_km=0.5) -> must be noise, not merged
    nearby_noise_id = _add_complaint(
        db_session,
        tracking_id="SCMS-2026-NN000001",
        citizen_id=citizen.id,
        category=roads,
        latitude=33.69700,
        longitude=73.04790,
        created_at=now - timedelta(hours=6),
    ).id

    # Far outlier point -> must be noise
    far_noise_id = _add_complaint(
        db_session,
        tracking_id="SCMS-2026-NN000002",
        citizen_id=citizen.id,
        category=water,
        latitude=31.52040,
        longitude=74.35870,
        created_at=now - timedelta(hours=5),
    ).id

    # Placeholder (0.0, 0.0) record -> must be excluded completely from clustering & noise
    _add_complaint(
        db_session,
        tracking_id="SCMS-2026-ZZ000000",
        citizen_id=citizen.id,
        category=roads,
        latitude=0.0,
        longitude=0.0,
        created_at=now - timedelta(hours=3),
    )

    admin_headers = _login(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    res = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3",
        headers=admin_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["cached"] is False
    assert body["total_matching_complaints"] == 10
    assert body["total_valid_complaints"] == 9
    assert body["excluded_invalid_count"] == 1
    assert body["cluster_count"] == 2
    assert body["clustered_complaint_count"] == 7
    assert body["noise_count"] == 2
    assert set(body["noise_complaint_ids"]) == {nearby_noise_id, far_noise_id}

    hs1, hs2 = body["hotspots"]
    assert hs1["cluster_id"] == 0
    assert hs1["complaint_count"] == 4
    assert hs1["complaint_ids"] == sorted(c1_ids)
    assert 33.683 <= hs1["center_latitude"] <= 33.686
    assert 73.046 <= hs1["center_longitude"] <= 73.050
    assert 0.0 <= hs1["radius_km"] <= 0.5
    cat_dist = {item["category_name"]: item for item in hs1["category_distribution"]}
    assert cat_dist["Roads"]["count"] == 3
    assert cat_dist["Roads"]["percentage"] == 75.0
    assert cat_dist["Water"]["count"] == 1
    assert cat_dist["Water"]["percentage"] == 25.0

    assert hs2["cluster_id"] == 1
    assert hs2["complaint_count"] == 3
    assert hs2["complaint_ids"] == sorted(c2_ids)

    # Strict PII check on JSON text
    raw_json = res.text
    assert "Confidential Citizen Name" not in raw_json
    assert "Confidential Sector" not in raw_json
    assert "citizen.cluster@example.com" not in raw_json

    # Repeat identical request hits cache
    res_cached = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3",
        headers=admin_headers,
    )
    assert res_cached.status_code == 200
    assert res_cached.json()["cached"] is True

    # Category filter & status filter
    res_water = api_client.get(
        f"/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3&category_id={water.id}",
        headers=admin_headers,
    )
    assert res_water.status_code == 200
    # Only 2 water complaints (< min_samples=3) -> insufficient for cluster, 0 hotspots
    assert res_water.json()["cluster_count"] == 0
    assert res_water.json()["noise_count"] == 2

    res_in_prog = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3&status=in_progress",
        headers=admin_headers,
    )
    assert res_in_prog.status_code == 200
    assert res_in_prog.json()["cluster_count"] == 1
    assert res_in_prog.json()["hotspots"][0]["complaint_ids"] == sorted(c2_ids)


def test_dbscan_zero_clusters_date_filter_and_validation_errors(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Zero clusters, insufficient records, date filtering, and invalid query params behave safely."""
    now = datetime.now(timezone.utc)
    citizen = _create_user(
        db_session,
        email="citizen.zero@example.com",
        full_name="Citizen Zero",
        role=UserRole.CITIZEN,
    )
    roads = db_session.scalar(select(Category).where(Category.name == "Roads"))
    assert roads is not None

    # 3 recent points clustered within 100m, plus 1 older point (40 days ago) in same spot
    for idx, delta_days in enumerate([1, 2, 3, 40]):
        _add_complaint(
            db_session,
            tracking_id=f"SCMS-2026-CC00000{idx}",
            citizen_id=citizen.id,
            category=roads,
            latitude=33.7100 + idx * 0.0001,
            longitude=73.0600 + idx * 0.0001,
            created_at=now - timedelta(days=delta_days),
        )

    admin_headers = _login(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )

    # Tight eps=0.005 km (5 metres) -> points (~15m apart) form 0 clusters, all 4 become noise
    res_zero = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.005&min_samples=3",
        headers=admin_headers,
    )
    assert res_zero.status_code == 200
    zero_body = res_zero.json()
    assert zero_body["cluster_count"] == 0
    assert zero_body["clustered_complaint_count"] == 0
    assert zero_body["noise_count"] == 4
    assert zero_body["hotspots"] == []

    # Date filter excludes 40-day-old complaint -> 3 recent complaints still cluster at eps=0.5
    recent_start = (now - timedelta(days=10)).date().isoformat()
    res_date = api_client.get(
        f"/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3&start_date={recent_start}",
        headers=admin_headers,
    )
    assert res_date.status_code == 200
    date_body = res_date.json()
    assert date_body["total_matching_complaints"] == 3
    assert date_body["cluster_count"] == 1
    assert date_body["hotspots"][0]["complaint_count"] == 3

    # Invalid query params -> 422
    assert (
        api_client.get(
            "/api/v1/admin/analytics/hotspots?eps_km=0",
            headers=admin_headers,
        ).status_code
        == 422
    )
    assert (
        api_client.get(
            "/api/v1/admin/analytics/hotspots?min_samples=1",
            headers=admin_headers,
        ).status_code
        == 422
    )
    assert (
        api_client.get(
            "/api/v1/admin/analytics/hotspots?start_date=2026-06-10&end_date=2026-06-01",
            headers=admin_headers,
        ).status_code
        == 422
    )


def test_hotspot_runtime_failure_does_not_affect_complaint_submission(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Clustering dependency failure returns controlled 503 without breaking complaint submission."""
    citizen = _create_user(
        db_session,
        email="citizen.safe@example.com",
        full_name="Citizen Safe",
        role=UserRole.CITIZEN,
    )
    roads = db_session.scalar(select(Category).where(Category.name == "Roads"))
    assert roads is not None

    now = datetime.now(timezone.utc)
    for idx in range(3):
        _add_complaint(
            db_session,
            tracking_id=f"SCMS-2026-DD00000{idx}",
            citizen_id=citizen.id,
            category=roads,
            latitude=33.7000 + idx * 0.0001,
            longitude=73.0500 + idx * 0.0001,
            created_at=now - timedelta(hours=idx + 1),
        )

    real_import = builtins.__import__

    def _fail_sklearn_import(name, *args, **kwargs):
        if name == "sklearn" or name.startswith("sklearn."):
            raise ImportError("Simulated missing sklearn")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", _fail_sklearn_import)

    admin_headers = _login(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    res_hs = api_client.get("/api/v1/admin/analytics/hotspots", headers=admin_headers)
    assert res_hs.status_code == 503

    # Complaint submission still works normally even when clustering runtime is unavailable.
    citizen_headers = _login(api_client, "citizen.safe@example.com", "StrongPass123!")
    res_submit = api_client.post(
        "/api/v1/complaints",
        headers=citizen_headers,
        json={
            "title": "Large pothole near main market",
            "description": "Road surface has broken apart and cars are hitting the crater.",
            "category_id": roads.id,
            "latitude": 33.7005,
            "longitude": 73.0505,
        },
    )
    assert res_submit.status_code == 201


def test_hotspot_excludes_resolved_and_terminal_complaints(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Resolved, closed, and rejected complaints are excluded before DBSCAN clustering."""
    citizen = _create_user(
        db_session,
        email="citizen.resolved.scope@example.com",
        full_name="Resolved Scope Citizen",
        role=UserRole.CITIZEN,
    )
    roads = db_session.scalar(select(Category).where(Category.name == "Roads"))
    assert roads is not None

    now = datetime.now(timezone.utc)
    # 3 unresolved complaints in Sector G-9 (forms Cluster #0 with min_samples=3)
    unresolved_cluster = [
        _add_complaint(
            db_session,
            tracking_id=f"SCMS-2026-UR0000{idx}",
            citizen_id=citizen.id,
            category=roads,
            latitude=33.6890 + idx * 0.0003,
            longitude=73.0335 + idx * 0.0003,
            created_at=now - timedelta(hours=idx + 1),
            status_val=ComplaintStatus.IN_PROGRESS if idx == 0 else ComplaintStatus.SUBMITTED,
        )
        for idx in range(3)
    ]
    # 1 unresolved isolated complaint -> Noise
    unresolved_outlier = _add_complaint(
        db_session,
        tracking_id="SCMS-2026-UR0099",
        citizen_id=citizen.id,
        category=roads,
        latitude=33.7400,
        longitude=73.1100,
        created_at=now - timedelta(hours=5),
        status_val=ComplaintStatus.ASSIGNED,
    )
    # 3 terminal complaints (RESOLVED, CLOSED, REJECTED_BY_OFFICER) -> excluded
    resolved_nearby = _add_complaint(
        db_session,
        tracking_id="SCMS-2026-RS0001",
        citizen_id=citizen.id,
        category=roads,
        latitude=33.6891,
        longitude=73.0336,
        created_at=now - timedelta(hours=6),
        status_val=ComplaintStatus.RESOLVED,
    )
    closed_nearby = _add_complaint(
        db_session,
        tracking_id="SCMS-2026-CL0002",
        citizen_id=citizen.id,
        category=roads,
        latitude=33.7110,
        longitude=73.0400,
        created_at=now - timedelta(hours=7),
        status_val=ComplaintStatus.CLOSED,
    )
    rejected_nearby = _add_complaint(
        db_session,
        tracking_id="SCMS-2026-RJ0003",
        citizen_id=citizen.id,
        category=roads,
        latitude=33.7112,
        longitude=73.0402,
        created_at=now - timedelta(hours=8),
        status_val=ComplaintStatus.REJECTED_BY_OFFICER,
    )
    db_session.commit()

    admin_headers = _login(
        api_client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD
    )
    res = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3",
        headers=admin_headers,
    )
    assert res.status_code == 200, res.text
    body = res.json()

    # Total counts reflect only unresolved complaints (4) while tracking excluded (3).
    assert body["total_matching_complaints"] == 4
    assert body["total_valid_complaints"] == 4
    assert body["excluded_resolved_count"] == 3
    assert set(body["excluded_statuses"]) == {
        "resolved",
        "closed",
        "rejected_by_officer",
    }
    assert body["cluster_count"] == 1
    assert body["clustered_complaint_count"] == 3
    assert body["noise_count"] == 1
    assert body["noise_complaint_ids"] == [unresolved_outlier.id]

    cluster = body["hotspots"][0]
    assert cluster["complaint_ids"] == sorted(c.id for c in unresolved_cluster)
    assert len(cluster["complaints"]) == 3
    assert {c["tracking_id"] for c in cluster["complaints"]} == {
        c.tracking_id for c in unresolved_cluster
    }
    for summary in cluster["complaints"]:
        assert summary["category_name"] == "Roads"
        assert summary["short_description"]
        assert summary["created_at"]

    excluded_ids = {resolved_nearby.id, closed_nearby.id, rejected_nearby.id}
    assert excluded_ids.isdisjoint(set(cluster["complaint_ids"]))
    assert excluded_ids.isdisjoint(set(body["noise_complaint_ids"]))

    # Requesting ?status=resolved must never populate active clusters/noise.
    res_resolved = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3&status=resolved",
        headers=admin_headers,
    )
    assert res_resolved.status_code == 200
    assert res_resolved.json()["total_matching_complaints"] == 0
    assert res_resolved.json()["cluster_count"] == 0
    assert res_resolved.json()["noise_count"] == 0

    # Resolve one clustered complaint -> row remains in DB, cluster recalculates away.
    unresolved_cluster[0].status = ComplaintStatus.RESOLVED
    unresolved_cluster[0].resolved_at = datetime.now(timezone.utc)
    db_session.commit()

    assert db_session.get(Complaint, unresolved_cluster[0].id) is not None

    res_after = api_client.get(
        "/api/v1/admin/analytics/hotspots?eps_km=0.5&min_samples=3",
        headers=admin_headers,
    )
    assert res_after.status_code == 200, res_after.text
    after = res_after.json()
    assert after["total_matching_complaints"] == 3
    assert after["excluded_resolved_count"] == 4
    assert after["cluster_count"] == 0
    assert after["clustered_complaint_count"] == 0
    assert after["noise_count"] == 3
    assert set(after["noise_complaint_ids"]) == {
        unresolved_cluster[1].id,
        unresolved_cluster[2].id,
        unresolved_outlier.id,
    }

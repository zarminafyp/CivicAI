"""Tests for Pakistan-scoped OpenStreetMap Nominatim geocoding and reverse-geocoding proxy."""

from collections.abc import Generator
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import User
from app.models.enums import UserRole
from app.scripts.seed_data import seed_all
from app.services import geocoding_service


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def loc_test_engine() -> Generator[Engine, None, None]:
    """Provide PostgreSQL engine on the disposable automated test DB."""
    disposable_url = get_disposable_test_db_url()
    engine = create_engine(disposable_url, pool_pre_ping=True, future=True)
    verify_disposable_db_connection(engine)
    command.upgrade(build_disposable_alembic_config(), "head")
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(loc_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide isolated transactional DB session seeded with baseline data."""
    connection = loc_test_engine.connect()
    transaction = connection.begin()
    session_factory = sessionmaker(
        bind=connection,
        autoflush=False,
        autocommit=False,
        join_transaction_mode="create_savepoint",
        class_=Session,
    )
    session = session_factory()
    seed_all(session)
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def api_client(db_session: Session) -> Generator[TestClient, None, None]:
    """Provide TestClient wired to isolated test DB session and clean geocoding cache."""
    geocoding_service.clear_geocoding_cache()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.clear()
        geocoding_service.clear_geocoding_cache()


def _create_citizen_token(api_client: TestClient, db_session: Session, email: str) -> str:
    """Register and authenticate an isolated test Citizen user."""
    user = User(
        email=email,
        password_hash=hash_password("CitizenPass123!"),
        full_name="Location Audit Citizen",
        role=UserRole.CITIZEN,
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    resp = api_client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "CitizenPass123!"},
    )
    assert resp.status_code == 200
    return str(resp.json()["access_token"])


def test_location_endpoints_auth_and_validation(
    api_client: TestClient,
    db_session: Session,
) -> None:
    """Location search & reverse endpoints enforce authentication and valid query parameters."""
    assert api_client.get("/api/v1/locations/search?q=Lahore").status_code == 401
    assert (
        api_client.get("/api/v1/locations/reverse?latitude=31.5204&longitude=74.3587").status_code
        == 401
    )

    token = _create_citizen_token(api_client, db_session, "loc.val@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Query too short -> 422
    assert api_client.get("/api/v1/locations/search?q=a", headers=headers).status_code == 422

    # Null island (0, 0) and out-of-range coordinates -> 422
    assert (
        api_client.get(
            "/api/v1/locations/reverse?latitude=0&longitude=0", headers=headers
        ).status_code
        == 422
    )
    assert (
        api_client.get(
            "/api/v1/locations/reverse?latitude=95&longitude=74.35", headers=headers
        ).status_code
        == 422
    )


def test_location_search_and_reverse_caching_and_fallback(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Proxy caches Pakistan-scoped Nominatim results, sets countrycodes=pk, and degrades gracefully."""
    token = _create_citizen_token(api_client, db_session, "loc.cache@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    upstream_calls: list[tuple[str, dict[str, Any]]] = []

    def _fake_nominatim_get(path: str, params: dict[str, Any]) -> Any:
        upstream_calls.append((path, params))
        if path == "/search":
            return [
                {
                    "lat": "32.083610",
                    "lon": "72.671120",
                    "display_name": "Satellite Town, Sargodha District, Punjab, Pakistan",
                    "category": "place",
                    "osm_type": "node",
                    "address": {
                        "suburb": "Satellite Town",
                        "city": "Sargodha",
                        "county": "Sargodha District",
                        "state": "Punjab",
                        "country_code": "pk",
                    },
                }
            ]
        return {
            "display_name": "Mall Road, Saddar, Peshawar, Khyber Pakhtunkhwa, Pakistan",
            "address": {
                "road": "Mall Road",
                "suburb": "Saddar",
                "city": "Peshawar",
                "county": "Peshawar District",
                "state": "Khyber Pakhtunkhwa",
            },
        }

    monkeypatch.setattr(geocoding_service, "_nominatim_get", _fake_nominatim_get)

    # First search -> hits upstream with countrycodes=pk
    res1 = api_client.get("/api/v1/locations/search?q=Satellite+Town+Sargodha", headers=headers)
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["available"] is True
    assert body1["cached"] is False
    assert len(body1["items"]) == 1
    assert body1["items"][0]["city"] == "Sargodha"
    assert body1["items"][0]["province"] == "Punjab"
    assert upstream_calls[0][1]["countrycodes"] == "pk"

    # Repeated normalized query -> served from cache without hitting upstream again
    res2 = api_client.get("/api/v1/locations/search?q=  satellite   town sargodha ", headers=headers)
    assert res2.status_code == 200
    assert res2.json()["cached"] is True
    assert len(upstream_calls) == 1

    # Reverse geocode + cache hit
    rev1 = api_client.get(
        "/api/v1/locations/reverse?latitude=34.0080&longitude=71.5400", headers=headers
    )
    assert rev1.status_code == 200
    rev_body = rev1.json()
    assert rev_body["available"] is True
    assert rev_body["cached"] is False
    assert rev_body["city"] == "Peshawar"
    assert "Mall Road" in rev_body["suggested_address"]

    rev2 = api_client.get(
        "/api/v1/locations/reverse?latitude=34.0080&longitude=71.5400", headers=headers
    )
    assert rev2.status_code == 200
    assert rev2.json()["cached"] is True
    assert len(upstream_calls) == 2

    # Upstream failure -> safe HTTP 200 fallback with available=False
    def _failing_nominatim_get(path: str, params: dict[str, Any]) -> Any:
        raise TimeoutError("simulated upstream timeout")

    geocoding_service.clear_geocoding_cache()
    monkeypatch.setattr(geocoding_service, "_nominatim_get", _failing_nominatim_get)
    fail_res = api_client.get("/api/v1/locations/search?q=Quetta", headers=headers)
    assert fail_res.status_code == 200
    assert fail_res.json()["available"] is False
    assert fail_res.json()["items"] == []

    # Disabled flag -> graceful fallback
    monkeypatch.setattr(settings, "GEOCODING_ENABLED", False)
    off_res = api_client.get(
        "/api/v1/locations/reverse?latitude=30.1798&longitude=66.9750", headers=headers
    )
    assert off_res.status_code == 200
    assert off_res.json()["available"] is False


def test_location_search_normalization_city_bias_and_retry(
    api_client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Normalizes leading prepositions, applies city/viewbox bias, and retries house fallback."""
    token = _create_citizen_token(api_client, db_session, "loc.norm@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    recorded_calls: list[dict[str, Any]] = []

    def _mock_search(path: str, params: dict[str, Any]) -> Any:
        recorded_calls.append(dict(params))
        q_val = params["q"]
        # First query with 'House 12' returns empty, second fallback returns Sargodha match.
        if "House 12" in q_val:
            return []
        return [
            {
                "lat": "32.073100",
                "lon": "72.679800",
                "display_name": "DHQ Hospital, Sargodha, Punjab, Pakistan",
                "category": "amenity",
                "osm_type": "way",
                "address": {
                    "amenity": "DHQ Hospital",
                    "city": "Sargodha",
                    "state": "Punjab",
                },
            }
        ]

    monkeypatch.setattr(geocoding_service, "_nominatim_get", _mock_search)

    # 1. 'Near DHQ Hospital' with city=Sargodha & lat/lng viewbox
    r1 = api_client.get(
        "/api/v1/locations/search?q=Near+DHQ+Hospital&city=Sargodha&province=Punjab&lat=32.0836&lng=72.6711",
        headers=headers,
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["available"] is True
    assert len(b1["items"]) == 1
    assert recorded_calls[0]["q"] == "DHQ Hospital, Sargodha"
    assert "viewbox" in recorded_calls[0]
    assert recorded_calls[0]["bounded"] == 0

    # 2. 'House 12 Satellite Town' triggers house-prefix fallback after 0 hits
    r2 = api_client.get(
        "/api/v1/locations/search?q=House+12+Satellite+Town&city=Sargodha",
        headers=headers,
    )
    assert r2.status_code == 200
    assert r2.json()["available"] is True
    assert len(r2.json()["items"]) == 1
    assert recorded_calls[-2]["q"] == "House 12 Satellite Town, Sargodha"
    assert recorded_calls[-1]["q"] == "Satellite Town, Sargodha"

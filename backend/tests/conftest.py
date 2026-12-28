"""Shared Pytest fixtures and 3-database isolation helpers for backend testing."""

from collections.abc import Generator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url

from app.core.config import settings
from app.main import app

PROTECTED_DATABASE_NAMES = frozenset({"complaint_db", "complaint_test_db", "complaint_demo_db", "postgres"})
ALLOWED_DISPOSABLE_DATABASE_NAMES = frozenset({"complaint_auto_test_db"})


def assert_safe_disposable_db_url(db_url: str) -> str:
    """Reject any URL targeting production or interactive test databases."""
    parsed = make_url(db_url)
    db_name = (parsed.database or "").strip()
    if not db_name or db_name in PROTECTED_DATABASE_NAMES:
        raise RuntimeError(
            f"Refusing to run automated/destructive tests against protected database '{db_name}'."
        )
    if db_name not in ALLOWED_DISPOSABLE_DATABASE_NAMES:
        raise RuntimeError(
            f"Database '{db_name}' is not an explicitly approved disposable test database "
            f"({sorted(ALLOWED_DISPOSABLE_DATABASE_NAMES)})."
        )
    if db_url == settings.DATABASE_URL or db_url == settings.TEST_DATABASE_URL:
        raise RuntimeError(
            "Disposable automated test URL must be distinct from DATABASE_URL and TEST_DATABASE_URL."
        )
    return db_url


def get_disposable_test_db_url() -> str:
    """Return the validated disposable automated test database URL (`complaint_auto_test_db`)."""
    if settings.AUTOMATED_TEST_DATABASE_URL:
        return assert_safe_disposable_db_url(settings.AUTOMATED_TEST_DATABASE_URL.strip())

    derived_url = (
        make_url(settings.TEST_DATABASE_URL)
        .set(database="complaint_auto_test_db")
        .render_as_string(hide_password=False)
    )
    return assert_safe_disposable_db_url(derived_url)


def build_disposable_alembic_config() -> Config:
    """Create an Alembic Config pointing strictly at the disposable automated test database."""
    alembic_cfg = Config("alembic.ini")
    alembic_cfg.attributes["sqlalchemy.url"] = get_disposable_test_db_url()
    return alembic_cfg


def verify_disposable_db_connection(engine: Engine) -> str:
    """Query PostgreSQL `current_database()` and abort unless connected to the disposable DB."""
    with engine.connect() as conn:
        current_db = str(conn.execute(text("SELECT current_database()")).scalar_one()).strip()
    if current_db in PROTECTED_DATABASE_NAMES or current_db not in ALLOWED_DISPOSABLE_DATABASE_NAMES:
        raise RuntimeError(
            f"Safety abort: engine connected to '{current_db}', expected one of "
            f"{sorted(ALLOWED_DISPOSABLE_DATABASE_NAMES)}."
        )
    return current_db


@pytest.fixture(scope="session", autouse=True)
def reset_disposable_database_for_session() -> None:
    """Guarantee a clean, isolated disposable DB schema at the start of every pytest session."""
    disposable_url = get_disposable_test_db_url()
    engine = create_engine(disposable_url, pool_pre_ping=True, future=True)
    try:
        verify_disposable_db_connection(engine)
        alembic_cfg = build_disposable_alembic_config()
        command.downgrade(alembic_cfg, "base")
        command.upgrade(alembic_cfg, "head")
    finally:
        engine.dispose()


@pytest.fixture(scope="module")
def client() -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient instance for endpoint tests."""
    with TestClient(app) as test_client:
        yield test_client

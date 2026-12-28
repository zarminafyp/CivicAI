"""Phase 3 tests for citizen registration, login, JWT validation, and RBAC."""

from collections.abc import Generator
from datetime import timedelta

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.database import get_db
from app.core.security import create_access_token
from app.main import app
from app.models import Department, User
from app.models.enums import UserRole
from app.scripts.seed_data import seed_all


from tests.conftest import (
    build_disposable_alembic_config,
    get_disposable_test_db_url,
    verify_disposable_db_connection,
)


@pytest.fixture(scope="module")
def auth_test_engine() -> Generator[Engine, None, None]:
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
def auth_db(auth_test_engine: Engine) -> Generator[Session, None, None]:
    """Provide a transactional test DB session seeded with initial departments and admin."""
    connection = auth_test_engine.connect()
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
def api_client(auth_db: Session) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated, rolled-back DB session."""

    def _override_get_db() -> Generator[Session, None, None]:
        yield auth_db

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _register_and_login_citizen(
    client: TestClient,
    email: str = "citizen.one@example.com",
    password: str = "StrongPass123!",
) -> tuple[dict, str]:
    """Helper to register a citizen and return (user_json, access_token)."""
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Citizen One",
            "email": email,
            "password": password,
            "phone": "+92-300-1234567",
            "address": "House 12, Sector F-8",
        },
    )
    assert reg_res.status_code == 201

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200
    body = login_res.json()
    return body["user"], body["access_token"]


def _login_seeded_admin(client: TestClient) -> str:
    """Helper to log in with the seeded Admin account and return its JWT."""
    res = client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.SEED_ADMIN_EMAIL,
            "password": settings.SEED_ADMIN_PASSWORD,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["user"]["role"] == "admin"
    return body["access_token"]


def test_citizen_registration_success_and_no_password_exposed(
    api_client: TestClient, auth_db: Session
) -> None:
    """Public citizen registration hashes password with Argon2id and hides password fields."""
    response = api_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ayesha Siddiqui",
            "email": "Ayesha@Example.COM",
            "password": "MySecurePassword1!",
            "phone": "+92-321-0001122",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "ayesha@example.com"
    assert data["role"] == "citizen"
    assert data["is_active"] is True
    assert "password" not in data
    assert "password_hash" not in data

    db_user = auth_db.scalar(select(User).where(User.email == "ayesha@example.com"))
    assert db_user is not None
    assert db_user.password_hash != "MySecurePassword1!"
    assert db_user.password_hash.startswith("$argon2id$")


def test_prevent_duplicate_email_registration(api_client: TestClient) -> None:
    """Duplicate email registration (case-insensitive) must return 409 Conflict."""
    _register_and_login_citizen(api_client, email="dup.user@example.com")

    dup_res = api_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Duplicate User",
            "email": "DUP.USER@example.com",
            "password": "AnotherPassword123!",
        },
    )
    assert dup_res.status_code == 409
    body = dup_res.json()
    assert body["success"] is False
    assert body["error"]["code"] == "CONFLICT"


def test_public_registration_cannot_self_assign_admin_or_officer(
    api_client: TestClient,
) -> None:
    """Supplying role=admin or role=officer in public registration must be rejected."""
    for attempted_role in ("admin", "officer"):
        res = api_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Privilege Escalator",
                "email": f"{attempted_role}.attempt@example.com",
                "password": "StrongPassword123!",
                "role": attempted_role,
            },
        )
        assert res.status_code == 422
        assert res.json()["error"]["code"] == "VALIDATION_ERROR"


def test_login_invalid_credentials_and_seeded_admin(api_client: TestClient) -> None:
    """Verify valid seeded admin login and 401 errors for invalid email/password."""
    _register_and_login_citizen(api_client, email="login.check@example.com")

    wrong_pw = api_client.post(
        "/api/v1/auth/login",
        json={"email": "login.check@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401
    assert wrong_pw.json()["error"]["code"] == "UNAUTHORIZED"

    unknown_email = api_client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "SomePassword123!"},
    )
    assert unknown_email.status_code == 401
    assert unknown_email.json()["error"]["code"] == "UNAUTHORIZED"

    admin_token = _login_seeded_admin(api_client)
    assert len(admin_token) > 20


def test_jwt_validation_missing_tampered_and_expired_tokens(
    api_client: TestClient,
) -> None:
    """Protected routes reject missing, malformed, and expired JWT tokens with 401."""
    no_auth = api_client.get("/api/v1/auth/me")
    assert no_auth.status_code == 401

    bad_token = api_client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer not.a.valid.jwt"},
    )
    assert bad_token.status_code == 401

    user_json, _valid_token = _register_and_login_citizen(
        api_client, email="expired.token@example.com"
    )
    expired_token = create_access_token(
        user_id=user_json["id"],
        role="citizen",
        expires_delta=timedelta(seconds=-10),
    )
    expired_res = api_client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired_res.status_code == 401
    assert "expired" in expired_res.json()["error"]["message"].lower()


def test_authenticated_profile_update_and_password_change(
    api_client: TestClient,
) -> None:
    """Authenticated users can view/update their own profile and change password."""
    _user, token = _register_and_login_citizen(
        api_client, email="profile.user@example.com", password="OldPassword123!"
    )
    headers = {"Authorization": f"Bearer {token}"}

    me_res = api_client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "profile.user@example.com"
    assert "password_hash" not in me_res.json()

    patch_res = api_client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={"full_name": "Updated Citizen Name", "phone": "+92-333-9998877"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["full_name"] == "Updated Citizen Name"
    assert patch_res.json()["phone"] == "+92-333-9998877"

    wrong_pw_change = api_client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "WrongOldPassword", "new_password": "NewPassword456!"},
    )
    assert wrong_pw_change.status_code == 401

    ok_pw_change = api_client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "OldPassword123!", "new_password": "NewPassword456!"},
    )
    assert ok_pw_change.status_code == 200

    relogin = api_client.post(
        "/api/v1/auth/login",
        json={"email": "profile.user@example.com", "password": "NewPassword456!"},
    )
    assert relogin.status_code == 200


def test_role_based_access_control_for_citizen_officer_and_admin(
    api_client: TestClient, auth_db: Session
) -> None:
    """Verify strict RBAC enforcement across CITIZEN, OFFICER, and ADMIN protected endpoints."""
    citizen_user, citizen_token = _register_and_login_citizen(
        api_client, email="rbac.citizen@example.com"
    )
    admin_token = _login_seeded_admin(api_client)

    citizen_headers = {"Authorization": f"Bearer {citizen_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Citizen allowed on citizen endpoint, forbidden on officer & admin endpoints
    assert api_client.get("/api/v1/users/citizen/profile", headers=citizen_headers).status_code == 200
    assert api_client.get("/api/v1/users/officer/department", headers=citizen_headers).status_code == 403
    assert api_client.get("/api/v1/admin/users", headers=citizen_headers).status_code == 403

    # Admin creates an Officer assigned to Water Supply Department (WSD)
    wsd_dept = auth_db.scalar(select(Department).where(Department.code == "WSD"))
    assert wsd_dept is not None

    create_officer_res = api_client.post(
        "/api/v1/admin/users",
        headers=admin_headers,
        json={
            "full_name": "Officer Bilal",
            "email": "bilal.officer@example.com",
            "password": "OfficerPass123!",
            "role": "officer",
            "department_id": wsd_dept.id,
        },
    )
    assert create_officer_res.status_code == 201
    officer_data = create_officer_res.json()
    assert officer_data["role"] == "officer"
    assert officer_data["department_id"] == wsd_dept.id
    assert "password_hash" not in officer_data

    # Officer logs in
    officer_login = api_client.post(
        "/api/v1/auth/login",
        json={"email": "bilal.officer@example.com", "password": "OfficerPass123!"},
    )
    assert officer_login.status_code == 200
    officer_headers = {"Authorization": f"Bearer {officer_login.json()['access_token']}"}

    # Officer allowed on officer endpoint, forbidden on citizen-only and admin-only endpoints
    dept_res = api_client.get("/api/v1/users/officer/department", headers=officer_headers)
    assert dept_res.status_code == 200
    assert dept_res.json()["department_code"] == "WSD"

    assert api_client.get("/api/v1/users/citizen/profile", headers=officer_headers).status_code == 403
    assert api_client.get("/api/v1/admin/users", headers=officer_headers).status_code == 403

    # Admin can list users and deactivate citizen; deactivated user cannot log in or use existing token
    list_res = api_client.get("/api/v1/admin/users", headers=admin_headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) >= 3

    deactivate_res = api_client.patch(
        f"/api/v1/admin/users/{citizen_user['id']}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deactivate_res.status_code == 200
    assert deactivate_res.json()["is_active"] is False

    # Deactivated citizen's token and login are now blocked with 403
    assert api_client.get("/api/v1/auth/me", headers=citizen_headers).status_code == 403
    assert (
        api_client.post(
            "/api/v1/auth/login",
            json={"email": "rbac.citizen@example.com", "password": "StrongPass123!"},
        ).status_code
        == 403
    )

    # Admin cannot self-deactivate
    admin_me = api_client.get("/api/v1/auth/me", headers=admin_headers).json()
    self_deactivate = api_client.patch(
        f"/api/v1/admin/users/{admin_me['id']}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert self_deactivate.status_code == 400


def test_returning_user_persistence_across_sessions_and_duplicate_conflict(
    api_client: TestClient,
) -> None:
    """Registered users persist cleanly across returning sessions and duplicate emails return 409."""
    reg_res = api_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Returning Citizen",
            "email": "Returning.User@Example.com",
            "password": "StrongPassword123!",
        },
    )
    assert reg_res.status_code == 201
    created_user = reg_res.json()
    assert created_user["email"] == "returning.user@example.com"

    # First immediate login
    first_login = api_client.post(
        "/api/v1/auth/login",
        json={"email": "returning.user@example.com", "password": "StrongPassword123!"},
    )
    assert first_login.status_code == 200
    token_one = first_login.json()["access_token"]

    # Session restoration via /auth/me
    me_res = api_client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token_one}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["id"] == created_user["id"]

    # Later returning login (with different casing/whitespace) still succeeds for the same user
    second_login = api_client.post(
        "/api/v1/auth/login",
        json={"email": "  RETURNING.USER@example.com ", "password": "StrongPassword123!"},
    )
    assert second_login.status_code == 200
    assert second_login.json()["user"]["id"] == created_user["id"]

    # Re-registering the same email returns 409 Conflict with actionable message
    dup_res = api_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Returning Citizen Again",
            "email": "returning.user@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert dup_res.status_code == 409
    assert "already exists" in dup_res.json()["error"]["message"].lower()

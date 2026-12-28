"""Password hashing (Argon2id) and JWT token utilities."""

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import jwt
from jwt import ExpiredSignatureError, InvalidTokenError
from pwdlib import PasswordHash

from app.core.config import settings
from app.core.exceptions import UnauthorizedException

_password_hash = PasswordHash.recommended()


def hash_password(plain_password: str) -> str:
    """Hash a plain-text password using Argon2id."""
    return _password_hash.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain-text password against its stored Argon2id hash."""
    return _password_hash.verify(plain_password, password_hash)


def create_access_token(
    user_id: int,
    role: str,
    department_id: Optional[int] = None,
    expires_delta: Optional[timedelta] = None,
) -> str:
    """Create a signed JWT access token for an authenticated user."""
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )

    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "department_id": department_id,
        "iat": now,
        "exp": expire,
        "type": "access",
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token, raising UnauthorizedException on failure."""
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "exp", "role"]},
        )
    except ExpiredSignatureError as exc:
        raise UnauthorizedException("Access token has expired.") from exc
    except InvalidTokenError as exc:
        raise UnauthorizedException("Invalid authentication token.") from exc

    if payload.get("type") != "access":
        raise UnauthorizedException("Invalid authentication token type.")

    return payload

"""Authentication business logic for citizen registration and JWT login."""

import logging

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import ConflictException, ForbiddenException, UnauthorizedException
from app.core.security import create_access_token, hash_password, verify_password
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.auth import CitizenRegisterRequest, LoginRequest, TokenResponse
from app.schemas.user import UserResponse

logger = logging.getLogger(__name__)


def register_citizen(db: Session, payload: CitizenRegisterRequest) -> User:
    """Register a new citizen account with Argon2id-hashed password and duplicate check."""
    normalized_email = payload.email.strip().lower()

    existing_user = db.scalar(select(User).where(func.lower(User.email) == normalized_email))
    if existing_user is not None:
        raise ConflictException(
            "An account with this email already exists. Please log in instead."
        )

    citizen = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip() if payload.phone else None,
        address=payload.address.strip() if payload.address else None,
        password_hash=hash_password(payload.password),
        role=UserRole.CITIZEN,
        department_id=None,
        is_active=True,
    )

    try:
        db.add(citizen)
        db.commit()
        db.refresh(citizen)
    except IntegrityError as exc:
        db.rollback()
        logger.warning("Duplicate registration blocked for email=%s", normalized_email)
        raise ConflictException(
            "An account with this email already exists. Please log in instead."
        ) from exc

    logger.info("Citizen registered successfully (user_id=%s)", citizen.id)
    return citizen


def authenticate_user(db: Session, payload: LoginRequest) -> TokenResponse:
    """Verify email/password credentials and return a signed JWT access token."""
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == normalized_email))

    if user is None or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedException("Invalid email or password.")

    if not user.is_active:
        raise ForbiddenException("This user account has been deactivated.")

    access_token = create_access_token(
        user_id=user.id,
        role=user.role.value,
        department_id=user.department_id,
    )

    logger.info("User logged in (user_id=%s, role=%s)", user.id, user.role.value)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=UserResponse.model_validate(user),
    )

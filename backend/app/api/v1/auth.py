"""Authentication endpoints for citizen registration, login, and self profile."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    CitizenRegisterRequest,
    LoginRequest,
    TokenResponse,
)
from app.schemas.common import APIResponse
from app.schemas.user import UserProfileUpdateRequest, UserResponse
from app.services import auth_service, user_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new citizen account",
)
def register_citizen(
    payload: CitizenRegisterRequest,
    db: Session = Depends(get_db),
) -> UserResponse:
    """Public endpoint for citizens to register; always assigns CITIZEN role."""
    citizen = auth_service.register_citizen(db, payload)
    return UserResponse.model_validate(citizen)


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate user and issue JWT token",
)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Verify email and password and return a Bearer JWT access token."""
    return auth_service.authenticate_user(db, payload)


@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get current authenticated user profile",
)
def read_current_user(
    current_user: User = Depends(get_current_user),
) -> UserResponse:
    """Return the currently authenticated user's profile without password data."""
    return UserResponse.model_validate(current_user)


@router.patch(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update current authenticated user profile",
)
def update_current_user_profile(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Allow an authenticated user to update their own profile details."""
    updated_user = user_service.update_own_profile(db, current_user, payload)
    return UserResponse.model_validate(updated_user)


@router.post(
    "/change-password",
    response_model=APIResponse[None],
    status_code=status.HTTP_200_OK,
    summary="Change current user's password",
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> APIResponse[None]:
    """Allow an authenticated user to change their password after verifying the current one."""
    user_service.change_own_password(db, current_user, payload)
    return APIResponse(message="Password updated successfully.", data=None)

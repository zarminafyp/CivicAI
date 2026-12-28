"""Pydantic schemas for citizen registration, login, password change, and JWT responses."""

from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas.user import UserResponse


class CitizenRegisterRequest(BaseModel):
    """Public registration payload for citizen accounts (role cannot be self-assigned)."""

    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=500)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        """Ensure full name contains non-whitespace characters."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password_not_blank(cls, value: str) -> str:
        """Ensure password is not purely whitespace."""
        if not value.strip():
            raise ValueError("Password cannot be blank.")
        return value


class LoginRequest(BaseModel):
    """Email and password credentials for obtaining a JWT access token."""

    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    """JWT access token response returned after successful login."""

    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserResponse


class ChangePasswordRequest(BaseModel):
    """Request payload for updating the authenticated user's password."""

    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        """Ensure new password is not purely whitespace."""
        if not value.strip():
            raise ValueError("New password cannot be blank.")
        return value

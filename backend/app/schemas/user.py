"""Pydantic schemas for user profiles and admin user management."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models.enums import UserRole


class UserResponse(BaseModel):
    """Public-safe user representation (never exposes password hashes)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    phone: Optional[str] = None
    address: Optional[str] = None
    role: UserRole
    department_id: Optional[int] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class UserProfileUpdateRequest(BaseModel):
    """Schema for an authenticated user updating their own profile."""

    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=500)


class AdminCreateUserRequest(BaseModel):
    """Schema used by Admins to create Officer or Admin accounts."""

    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole
    department_id: Optional[int] = Field(default=None, gt=0)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=500)

    @field_validator("password")
    @classmethod
    def validate_password_not_blank(cls, value: str) -> str:
        """Ensure password is not purely whitespace."""
        if not value.strip():
            raise ValueError("Password cannot be blank.")
        return value

    @model_validator(mode="after")
    def validate_officer_department(self) -> "AdminCreateUserRequest":
        """Require a department assignment when creating an officer account."""
        if self.role == UserRole.OFFICER and self.department_id is None:
            raise ValueError("department_id is required when creating an officer.")
        return self


class AdminUserStatusUpdateRequest(BaseModel):
    """Schema for activating or deactivating a user account."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool


class AdminUserUpdateRequest(BaseModel):
    """Safe Admin update payload excluding credentials, email, and role escalation."""

    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=500)
    department_id: Optional[int] = Field(default=None, gt=0)
    is_active: Optional[bool] = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: Optional[str]) -> Optional[str]:
        """Ensure provided full name is not blank."""
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        return cleaned


class PaginatedUserResponse(BaseModel):
    """Paginated Admin user listing response with total count."""

    items: list[UserResponse]
    total: int
    skip: int
    limit: int


class OfficerDepartmentContextResponse(BaseModel):
    """Summary of an officer's assigned department access."""

    user_id: int
    role: UserRole
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    department_code: Optional[str] = None

"""Pydantic schemas for Admin officer management."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import UserRole
from app.schemas.department import DepartmentSummary


class OfficerCreateRequest(BaseModel):
    """Admin request schema for creating an Officer assigned to an active department."""

    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    department_id: int = Field(gt=0)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=500)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        """Ensure officer full name is not blank."""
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


class OfficerUpdateRequest(BaseModel):
    """Admin request schema for updating an Officer's details or department."""

    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    department_id: Optional[int] = Field(default=None, gt=0)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=500)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: Optional[str]) -> Optional[str]:
        """Ensure updated full name is not blank when provided."""
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        return cleaned


class OfficerStatusUpdateRequest(BaseModel):
    """Admin request schema for activating or deactivating an Officer account."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool


class OfficerResponse(BaseModel):
    """Public-safe Officer account representation with department summary."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    phone: Optional[str] = None
    address: Optional[str] = None
    role: UserRole
    department_id: Optional[int] = None
    department: Optional[DepartmentSummary] = None
    is_active: bool
    active_complaints_count: int = 0
    created_at: datetime
    updated_at: datetime


class PaginatedOfficerResponse(BaseModel):
    """Paginated list of Officer accounts."""

    items: list[OfficerResponse]
    total: int
    skip: int
    limit: int

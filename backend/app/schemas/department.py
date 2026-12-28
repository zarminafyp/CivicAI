"""Pydantic schemas for government department management."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class DepartmentSummary(BaseModel):
    """Compact department representation embedded in related responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    is_active: bool


class DepartmentCreateRequest(BaseModel):
    """Request schema for creating a new department."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=120)
    code: str = Field(min_length=2, max_length=32)
    description: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        """Ensure department name is not blank."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Department name must contain at least 2 characters.")
        return cleaned

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: str) -> str:
        """Normalize department code to uppercase alphanumeric/hyphen/underscore."""
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("Department code must contain at least 2 characters.")
        if not all(ch.isalnum() or ch in {"-", "_"} for ch in cleaned):
            raise ValueError("Department code may only contain letters, numbers, '-' or '_'.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional description."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DepartmentUpdateRequest(BaseModel):
    """Request schema for updating an existing department."""

    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    code: Optional[str] = Field(default=None, min_length=2, max_length=32)
    description: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: Optional[str]) -> Optional[str]:
        """Ensure updated department name is not blank when provided."""
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Department name must contain at least 2 characters.")
        return cleaned

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: Optional[str]) -> Optional[str]:
        """Normalize updated department code when provided."""
        if value is None:
            return None
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("Department code must contain at least 2 characters.")
        if not all(ch.isalnum() or ch in {"-", "_"} for ch in cleaned):
            raise ValueError("Department code may only contain letters, numbers, '-' or '_'.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional description."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DepartmentStatusUpdateRequest(BaseModel):
    """Request schema for activating or deactivating a department."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool


class DepartmentResponse(BaseModel):
    """Public/Admin response representation of a department."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    description: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PaginatedDepartmentResponse(BaseModel):
    """Paginated list of departments."""

    items: list[DepartmentResponse]
    total: int
    skip: int
    limit: int

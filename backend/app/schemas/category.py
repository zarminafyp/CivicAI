"""Pydantic schemas for configurable complaint category management."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.department import DepartmentSummary


class CategoryCreateRequest(BaseModel):
    """Request schema for creating a new complaint category."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=100)
    slug: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1000)
    default_department_id: int = Field(gt=0)
    default_sla_hours: int = Field(default=72, gt=0, le=8760)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        """Ensure category name is not blank."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Category name must contain at least 2 characters.")
        return cleaned

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: Optional[str]) -> Optional[str]:
        """Normalize optional slug to lowercase hyphenated format."""
        if value is None:
            return None
        cleaned = value.strip().lower()
        if len(cleaned) < 2:
            raise ValueError("Category slug must contain at least 2 characters.")
        if not all(ch.isalnum() or ch == "-" for ch in cleaned):
            raise ValueError("Category slug may only contain lowercase letters, numbers, and '-'.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional description."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class CategoryUpdateRequest(BaseModel):
    """Request schema for updating an existing complaint category."""

    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    slug: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1000)
    default_department_id: Optional[int] = Field(default=None, gt=0)
    default_sla_hours: Optional[int] = Field(default=None, gt=0, le=8760)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: Optional[str]) -> Optional[str]:
        """Ensure updated category name is not blank when provided."""
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Category name must contain at least 2 characters.")
        return cleaned

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: Optional[str]) -> Optional[str]:
        """Normalize updated slug when provided."""
        if value is None:
            return None
        cleaned = value.strip().lower()
        if len(cleaned) < 2:
            raise ValueError("Category slug must contain at least 2 characters.")
        if not all(ch.isalnum() or ch == "-" for ch in cleaned):
            raise ValueError("Category slug may only contain lowercase letters, numbers, and '-'.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional description."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class CategoryStatusUpdateRequest(BaseModel):
    """Request schema for activating or deactivating a complaint category."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool


class CategoryResponse(BaseModel):
    """Response representation of a complaint category with its default department."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: Optional[str] = None
    default_department_id: int
    default_department: Optional[DepartmentSummary] = None
    default_sla_hours: int
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PaginatedCategoryResponse(BaseModel):
    """Paginated list of complaint categories."""

    items: list[CategoryResponse]
    total: int
    skip: int
    limit: int

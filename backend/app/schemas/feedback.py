"""Pydantic schemas for citizen feedback on resolved complaints."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class FeedbackCreateRequest(BaseModel):
    """Citizen request schema for rating and commenting on a complaint resolution."""

    model_config = ConfigDict(extra="forbid")

    rating: int = Field(ge=1, le=5)
    comments: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("comments")
    @classmethod
    def clean_comments(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional feedback comments."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class FeedbackResponse(BaseModel):
    """Structured citizen feedback response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    resolution_id: Optional[int] = None
    citizen_id: int
    rating: int
    comments: Optional[str] = None
    created_at: datetime


class AdminFeedbackResponse(BaseModel):
    """Privacy-safe Admin feedback view enriched with complaint, department, and officer metadata."""

    id: int
    complaint_id: int
    tracking_id: str
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    resolution_id: Optional[int] = None
    officer_id: Optional[int] = None
    officer_name: Optional[str] = None
    citizen_id: int
    rating: int
    comments: Optional[str] = None
    created_at: datetime


class PaginatedAdminFeedbackResponse(BaseModel):
    """Paginated list of Admin feedback entries."""

    items: list[AdminFeedbackResponse]
    total: int
    skip: int
    limit: int

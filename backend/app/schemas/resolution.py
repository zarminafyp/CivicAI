"""Pydantic schemas for officer resolution submission and resolution evidence images."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.core.config import settings
from app.models.enums import ImagePurpose
from app.schemas.complaint import AssignedOfficerSummary


class ResolutionImageResponse(BaseModel):
    """Public-safe metadata for a resolution evidence image (hides server paths)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    resolution_id: int
    uploaded_by_id: int
    image_purpose: ImagePurpose
    original_filename: str
    content_type: str
    file_size_bytes: int
    created_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def download_url(self) -> str:
        """Secure API endpoint URL for retrieving this resolution evidence image."""
        return (
            f"{settings.API_V1_PREFIX}/complaints/{self.complaint_id}"
            f"/resolutions/{self.resolution_id}/images/{self.id}"
        )


class ResolutionImageUploadResponse(BaseModel):
    """Response returned after uploading resolution evidence images."""

    complaint_id: int
    resolution_id: int
    uploaded_count: int
    images: list[ResolutionImageResponse]


class ResolutionCreateRequest(BaseModel):
    """Officer request schema for submitting a formal complaint resolution."""

    model_config = ConfigDict(extra="forbid")

    resolution_notes: str = Field(min_length=5, max_length=5000)
    action_taken: str = Field(min_length=5, max_length=2000)

    @field_validator("resolution_notes")
    @classmethod
    def validate_resolution_notes(cls, value: str) -> str:
        """Ensure resolution notes contain meaningful non-whitespace text."""
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Resolution notes must contain at least 5 characters.")
        return cleaned

    @field_validator("action_taken")
    @classmethod
    def validate_action_taken(cls, value: str) -> str:
        """Ensure action taken contains meaningful non-whitespace text."""
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Action taken must contain at least 5 characters.")
        return cleaned


class ResolutionResponse(BaseModel):
    """Structured response representing a formal complaint resolution and its evidence."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    officer_id: int
    officer: Optional[AssignedOfficerSummary] = None
    resolution_notes: str
    action_taken: str
    resolved_at: datetime
    created_at: datetime
    updated_at: datetime
    evidence_images: list[ResolutionImageResponse] = []

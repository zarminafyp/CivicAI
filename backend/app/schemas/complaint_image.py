"""Pydantic schemas for complaint image metadata responses."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, computed_field

from app.core.config import settings
from app.models.enums import ImagePurpose


class ComplaintImageResponse(BaseModel):
    """Public-safe metadata for an uploaded complaint image (hides raw filesystem paths)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    uploaded_by_id: int
    image_purpose: ImagePurpose
    original_filename: str
    content_type: str
    file_size_bytes: int
    created_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def download_url(self) -> str:
        """Secure API endpoint URL for retrieving this image."""
        return f"{settings.API_V1_PREFIX}/complaints/{self.complaint_id}/images/{self.id}"


class ComplaintImageUploadResponse(BaseModel):
    """Response returned after uploading one or more images to a complaint."""

    complaint_id: int
    uploaded_count: int
    images: list[ComplaintImageResponse]

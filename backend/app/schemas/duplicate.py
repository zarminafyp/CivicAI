"""Pydantic schemas for AI duplicate complaint suggestions and human review."""

from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, field_validator

from app.models.enums import ComplaintStatus, DuplicateReviewStatus


class DuplicateCandidateSummary(BaseModel):
    """Privacy-safe summary of a candidate duplicate complaint for Officer/Admin review."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    tracking_id: str
    category_id: int
    department_id: Optional[int] = None
    title: str
    description: str
    status: ComplaintStatus
    incident_date: Optional[date] = None
    created_at: datetime


class DuplicateDateAssessment(BaseModel):
    """Structured incident_date comparison explaining why human review is required."""

    source_incident_date: Optional[date] = None
    matched_incident_date: Optional[date] = None
    date_diff_days: Optional[int] = None
    date_safety_decision: str
    requires_human_review: bool
    date_uncertain: bool
    within_conflict_window: bool


class DuplicateMatchResponse(BaseModel):
    """Flagged duplicate match suggestion paired with candidate summary and date assessment."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    matched_complaint_id: int
    similarity_score: float
    model_name: str
    is_placeholder: bool
    review_status: DuplicateReviewStatus
    reviewed_by_id: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    matched_complaint: Optional[DuplicateCandidateSummary] = None
    date_assessment: Optional[DuplicateDateAssessment] = None


class DuplicateMatchListResponse(BaseModel):
    """List of flagged duplicate suggestions for a complaint."""

    complaint_id: int
    incident_date: Optional[date] = None
    total: int
    items: list[DuplicateMatchResponse]


class DuplicateMatchReviewRequest(BaseModel):
    """Officer/Admin human review decision on a flagged duplicate suggestion."""

    model_config = ConfigDict(extra="forbid")

    review_status: DuplicateReviewStatus

    @field_validator("review_status")
    @classmethod
    def validate_decision(cls, value: DuplicateReviewStatus) -> DuplicateReviewStatus:
        """Require an explicit human resolution decision (never back to flagged)."""
        if value not in {
            DuplicateReviewStatus.CONFIRMED_DUPLICATE,
            DuplicateReviewStatus.DISMISSED,
        }:
            raise ValueError(
                "review_status must be 'confirmed_duplicate' or 'dismissed'."
            )
        return value


class GlobalDuplicateQueueItem(BaseModel):
    """Global Admin duplicate queue entry pairing source and candidate summaries (no PII)."""

    id: int
    complaint_id: int
    complaint_tracking_id: str
    complaint_title: str
    complaint_status: ComplaintStatus
    complaint_incident_date: Optional[date] = None
    department_id: Optional[int] = None
    category_id: int
    matched_complaint_id: int
    matched_complaint_tracking_id: str
    matched_complaint_title: str
    matched_complaint_status: ComplaintStatus
    matched_complaint_incident_date: Optional[date] = None
    similarity_score: float
    model_name: str
    is_placeholder: bool
    review_status: DuplicateReviewStatus
    reviewed_by_id: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    date_assessment: DuplicateDateAssessment


class PaginatedGlobalDuplicateQueueResponse(BaseModel):
    """Paginated global duplicate review queue for Admin oversight."""

    items: list[GlobalDuplicateQueueItem]
    total: int
    skip: int
    limit: int

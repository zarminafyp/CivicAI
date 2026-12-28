"""Pydantic schemas for citizen complaint submission and retrieval."""

import math
from datetime import date, datetime, timezone
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.models.enums import (
    AIAnalysisStatus,
    AITaskType,
    ComplaintActionType,
    ComplaintStatus,
    PriorityLevel,
)
from app.schemas.complaint_image import ComplaintImageResponse
from app.schemas.department import DepartmentSummary


def _parse_finite_coordinate(value: Any, min_val: float, max_val: float, field_name: str) -> float:
    """Validate that a GPS coordinate is a finite real number within [min_val, max_val]."""
    if isinstance(value, bool) or value is None:
        raise ValueError(f"{field_name} must be a valid finite number.")

    try:
        numeric = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field_name} must be a valid number.") from exc

    if not math.isfinite(numeric):
        raise ValueError(f"{field_name} cannot be NaN or infinite.")

    if numeric < min_val or numeric > max_val:
        raise ValueError(f"{field_name} must be between {min_val} and {max_val}.")

    return numeric


class ComplaintClassifyPreviewRequest(BaseModel):
    """Read-only request schema for pre-submission XLM-RoBERTa category suggestion."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=10, max_length=5000)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        """Ensure complaint title has meaningful non-whitespace content."""
        return _clean_complaint_title(value)

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        """Ensure complaint description has meaningful non-whitespace content."""
        return _clean_complaint_description(value)


class TopCategoryPredictionResponse(BaseModel):
    """Single ranked candidate category returned in classification preview responses."""

    label: str
    probability: float
    category_id: Optional[int] = None


class ComplaintClassifyPreviewResponse(BaseModel):
    """Non-persisting XLM-RoBERTa category suggestion preview response."""

    available: bool
    mode: str
    is_placeholder: bool
    status: AIAnalysisStatus
    predicted_category: Optional[str] = None
    predicted_category_id: Optional[int] = None
    confidence_score: Optional[float] = None
    above_threshold: bool = False
    confidence_threshold: float
    top_predictions: list[TopCategoryPredictionResponse] = Field(default_factory=list)
    model_name: Optional[str] = None
    model_version: Optional[str] = None
    inference_ms: Optional[float] = None
    message: Optional[str] = None


class ComplaintCategorySummary(BaseModel):
    """Compact category summary embedded inside complaint responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str


class AssignedOfficerSummary(BaseModel):
    """Minimal safe officer summary visible during complaint tracking (hides private contact info)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    department_id: Optional[int] = None


def _clean_complaint_title(value: str) -> str:
    """Validate and strip complaint title for submission or classification preview."""
    cleaned = value.strip()
    if len(cleaned) < 5:
        raise ValueError("Complaint title must contain at least 5 characters.")
    return cleaned


def _clean_complaint_description(value: str) -> str:
    """Validate and strip complaint description for submission or classification preview."""
    cleaned = value.strip()
    if len(cleaned) < 10:
        raise ValueError("Complaint description must contain at least 10 characters.")
    return cleaned


class ComplaintCreateRequest(BaseModel):
    """Schema for citizens submitting a new complaint (rejects system-managed fields)."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=10, max_length=5000)
    category_id: int = Field(gt=0)
    latitude: float
    longitude: float
    address_text: Optional[str] = Field(default=None, max_length=255)
    incident_date: Optional[date] = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        """Ensure complaint title has meaningful non-whitespace content."""
        return _clean_complaint_title(value)

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        """Ensure complaint description has meaningful non-whitespace content."""
        return _clean_complaint_description(value)

    @field_validator("latitude", mode="before")
    @classmethod
    def validate_latitude(cls, value: Any) -> float:
        """Validate GPS latitude in [-90, 90] and reject NaN/Inf/booleans."""
        return _parse_finite_coordinate(value, -90.0, 90.0, "latitude")

    @field_validator("longitude", mode="before")
    @classmethod
    def validate_longitude(cls, value: Any) -> float:
        """Validate GPS longitude in [-180, 180] and reject NaN/Inf/booleans."""
        return _parse_finite_coordinate(value, -180.0, 180.0, "longitude")

    @field_validator("address_text")
    @classmethod
    def clean_address_text(cls, value: Optional[str]) -> Optional[str]:
        """Trim optional human-readable address text."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("incident_date")
    @classmethod
    def validate_incident_date(cls, value: Optional[date]) -> Optional[date]:
        """Reject future incident dates while allowing None or past/today dates."""
        if value is None:
            return None
        today_utc = datetime.now(timezone.utc).date()
        if value > today_utc:
            raise ValueError("incident_date cannot be in the future.")
        return value


class AITextAnalysisSummary(BaseModel):
    """Transparent summary of AI text classification, distinguishing placeholder vs real predictions."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    task_type: AITaskType
    model_name: str
    model_version: str
    is_placeholder: bool
    status: AIAnalysisStatus
    predicted_label: Optional[str] = None
    confidence_score: Optional[float] = None
    details: Optional[dict[str, Any]] = Field(default=None, exclude=True)
    error_message: Optional[str] = None
    analyzed_at: Optional[datetime] = None
    created_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def mode(self) -> str:
        """Explicitly identify whether this prediction came from placeholder or real inference."""
        if self.is_placeholder:
            return "placeholder"
        if self.details and isinstance(self.details.get("mode"), str):
            return str(self.details["mode"])
        return "real"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def threshold_applied(self) -> Optional[float]:
        """Configured confidence cutoff evaluated during persistence, if recorded."""
        if self.details is None:
            return None
        val = self.details.get("confidence_threshold")
        return float(val) if isinstance(val, (int, float)) else None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def above_threshold(self) -> Optional[bool]:
        """Whether the prediction passed the configured operational threshold."""
        if self.details is None:
            return None
        val = self.details.get("above_threshold")
        return bool(val) if isinstance(val, bool) else None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def threshold_calibrated(self) -> Optional[bool]:
        """Whether threshold calibration has been empirically verified (False by default)."""
        if self.details is None:
            return None
        val = self.details.get("threshold_calibrated")
        return bool(val) if isinstance(val, bool) else None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def top_probabilities(self) -> Optional[list[dict[str, Any]]]:
        """Top predicted category probabilities returned by real inference, if recorded."""
        if self.details is None:
            return None
        val = self.details.get("top_probabilities")
        return list(val) if isinstance(val, list) else None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def inference_ms(self) -> Optional[float]:
        """Inference runtime in milliseconds for real model predictions, if recorded."""
        if self.details is None:
            return None
        val = self.details.get("inference_ms")
        return float(val) if isinstance(val, (int, float)) else None


class ComplaintResponse(BaseModel):
    """Representation of a complaint including category, routed department, officer, priority, SLA, and images."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    tracking_id: str
    citizen_id: int
    category_id: int
    category: Optional[ComplaintCategorySummary] = None
    department_id: Optional[int] = None
    department: Optional[DepartmentSummary] = None
    assigned_officer_id: Optional[int] = None
    assigned_officer: Optional[AssignedOfficerSummary] = None
    title: str
    description: str
    latitude: float
    longitude: float
    address_text: Optional[str] = None
    incident_date: Optional[date] = None
    status: ComplaintStatus
    ai_suggested_category_id: Optional[int] = None
    final_priority: Optional[PriorityLevel] = None
    ai_suggested_priority: Optional[PriorityLevel] = None
    due_at: Optional[datetime] = None
    is_escalated: bool = False
    escalated_at: Optional[datetime] = None
    images: list[ComplaintImageResponse] = []
    ai_analyses: list[AITextAnalysisSummary] = Field(default_factory=list, exclude=True)
    created_at: datetime
    updated_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def ai_text_analysis(self) -> Optional[AITextAnalysisSummary]:
        """Return the most recent text classification analysis for this complaint, if recorded."""
        text_analyses = [
            entry
            for entry in self.ai_analyses
            if entry.task_type == AITaskType.TEXT_CLASSIFICATION
        ]
        if not text_analyses:
            return None
        return max(text_analyses, key=lambda entry: (entry.created_at, entry.id))

    @computed_field  # type: ignore[prop-decorator]
    @property
    def is_overdue(self) -> bool:
        """Compute whether the complaint has breached its SLA deadline in a non-terminal state."""
        if self.due_at is None:
            return False
        if self.status in {
            ComplaintStatus.RESOLVED,
            ComplaintStatus.CLOSED,
            ComplaintStatus.REJECTED_BY_OFFICER,
        }:
            return False
        from datetime import timezone

        due_utc = (
            self.due_at.replace(tzinfo=timezone.utc)
            if self.due_at.tzinfo is None
            else self.due_at
        )
        return due_utc <= datetime.now(timezone.utc)


class AdminComplaintResponse(ComplaintResponse):
    """Admin-facing complaint representation including internal priority override metadata."""

    is_priority_overridden: bool = False
    priority_override_reason: Optional[str] = None


class ComplaintPriorityOverrideRequest(BaseModel):
    """Admin request schema for overriding complaint priority with a mandatory reason."""

    model_config = ConfigDict(extra="forbid")

    priority: PriorityLevel
    reason: str = Field(min_length=5, max_length=1000)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        """Ensure priority override reason contains meaningful non-whitespace text."""
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Priority override reason must contain at least 5 characters.")
        return cleaned


class EscalationSummaryResponse(BaseModel):
    """Summary returned after running the idempotent overdue escalation service."""

    eligible_count: int
    escalated_count: int
    skipped_count: int
    already_escalated_count: int


class PaginatedAdminComplaintResponse(BaseModel):
    """Paginated list of admin-facing complaints."""

    items: list[AdminComplaintResponse]
    total: int
    skip: int
    limit: int


class ComplaintDepartmentReassignRequest(BaseModel):
    """Admin request schema for reassigning a complaint to another active department."""

    model_config = ConfigDict(extra="forbid")

    department_id: int = Field(gt=0)
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional reassignment reason."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ComplaintDepartmentReviewRequest(BaseModel):
    """Admin request schema for audited confirmation or correction of a complaint's routed department."""

    model_config = ConfigDict(extra="forbid")

    department_id: int = Field(gt=0)
    reason: str = Field(min_length=5, max_length=500)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        """Require a meaningful audit reason (at least 5 characters) for department review."""
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Department review reason must contain at least 5 characters.")
        return cleaned


class ComplaintAssignmentResponse(BaseModel):
    """Audit record of a complaint's department and officer assignment."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    department_id: int
    department: Optional[DepartmentSummary] = None
    officer_id: Optional[int] = None
    officer: Optional[AssignedOfficerSummary] = None
    assigned_by_id: Optional[int] = None
    assignment_reason: Optional[str] = None
    is_current: bool
    assigned_at: datetime


class ComplaintOfficerAssignRequest(BaseModel):
    """Admin request schema for assigning or reassigning an officer within the complaint's department."""

    model_config = ConfigDict(extra="forbid")

    officer_id: int = Field(gt=0)
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from optional assignment reason."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ComplaintStatusUpdateRequest(BaseModel):
    """Request schema for updating complaint lifecycle status with optional concurrency check."""

    model_config = ConfigDict(extra="forbid")

    status: ComplaintStatus
    remarks: Optional[str] = Field(default=None, max_length=1000)
    expected_current_status: Optional[ComplaintStatus] = None

    @field_validator("remarks")
    @classmethod
    def clean_remarks(cls, value: Optional[str]) -> Optional[str]:
        """Trim whitespace from optional processing remarks."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ComplaintHistoryResponse(BaseModel):
    """Chronological complaint status and assignment audit entry."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    actor_id: Optional[int] = None
    action_type: ComplaintActionType
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    remarks: Optional[str] = None
    created_at: datetime

    @classmethod
    def from_history_entry(
        cls,
        entry: object,
        include_admin_remarks: bool = False,
    ) -> "ComplaintHistoryResponse":
        """Serialize a ComplaintHistory row while masking admin priority override remarks for non-admins."""
        validated = cls.model_validate(entry)
        if (
            not include_admin_remarks
            and validated.action_type == ComplaintActionType.PRIORITY_OVERRIDDEN
        ):
            return validated.model_copy(update={"remarks": None})
        return validated


class ComplaintReopenRequest(BaseModel):
    """Citizen request schema for reopening a resolved complaint."""

    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=5, max_length=1000)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        """Ensure reopening reason contains meaningful non-whitespace text."""
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Reopening reason must contain at least 5 characters.")
        return cleaned


class PaginatedComplaintResponse(BaseModel):
    """Paginated list of complaints."""

    items: list[ComplaintResponse]
    total: int
    skip: int
    limit: int
